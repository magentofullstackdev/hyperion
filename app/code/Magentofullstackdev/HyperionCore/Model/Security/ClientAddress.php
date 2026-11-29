<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Security;

use Magento\Framework\App\CacheInterface;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\DeploymentConfig;
use Magento\Framework\App\Request\Http as HttpRequest;
use Psr\Log\LoggerInterface;
use Symfony\Component\HttpFoundation\IpUtils;

/**
 * The address of the client a request really comes from, the key of its
 * rate limit bucket.
 *
 * Behind Varnish (or any reverse proxy) PHP's REMOTE_ADDR is the proxy, so
 * every visitor would share one bucket. X-Forwarded-For carries the client,
 * but the header is written by whoever sends the request: a client can put
 * anything in front of it, only the addresses appended by the proxies on
 * the way are real. The list is therefore always read from the RIGHT, where
 * the proxies write, and never from the left, where a forger does.
 *
 * Every address is compared in its binary form: `::ffff:192.0.2.1` is
 * `192.0.2.1`, `2001:DB8:0::1` is `2001:db8::1`, and a port suffix written by
 * a proxy (`192.0.2.1:51234`, `[2001:db8::1]:443`) is dropped. An IPv6 client
 * is keyed by its /64 network, the block a single subscriber receives, so
 * rotating through the addresses of one network does not open new buckets.
 *
 * With trusted proxies configured (`hyperion/security/trusted_proxies`,
 * addresses or CIDR ranges) the header counts only when the peer is one of
 * them, and the client is the rightmost address that is not a trusted proxy.
 * A peer that is a private address and not in the list while the request
 * carries the header is almost always a proxy missing from the list (every
 * client behind it shares one bucket): that is logged as a warning, at most
 * once per ten minutes.
 *
 * Without configured proxies the peer decides:
 * - a public peer talks to PHP directly, the header is ignored and the peer
 *   is the client;
 * - a private, loopback, shared (100.64.0.0/10) or reserved peer is a local
 *   reverse proxy (Varnish, nginx, a load balancer on the internal network).
 *   The known proxies (the peer and the literal IPs of `http_cache_hosts` in
 *   env.php) are dropped from the right of the list, then AT MOST ONE
 *   undeclared hop: a private address in the peer's own /24 (IPv6: /64),
 *   when something remains to its left. That is the TLS terminator in front
 *   of Varnish. The rightmost entry left is the client, public or private;
 *   the key is the peer plus that address, a bucket key rather than an IP. A
 *   forged prefix sits to the left of the client and is not reached,
 *   whichever range the client is in.
 *
 * This is a guess at the topology, not a proof of it. Two undeclared hops
 * leave the second one as the client, so everybody behind it shares a bucket.
 * A private client talking straight to an exposed Varnish looks like a hop
 * and can choose its bucket with a forged prefix. Only the configured list
 * gives a real guarantee: set it in production. `bin/magento
 * hyperion:shield:whoami` prints the key a given peer and header resolve to.
 *
 * @internal
 */
class ClientAddress
{
    public const XML_PATH_TRUSTED_PROXIES = 'hyperion/security/trusted_proxies';

    /** The peer is a trusted proxy: the rightmost forwarded address that is not one. */
    public const REASON_TRUSTED_PROXY = 'trusted_proxy';
    /** Trusted proxies are configured and the peer is not one of them: the peer is the client. */
    public const REASON_UNTRUSTED_PEER = 'untrusted_peer';
    /** No trusted proxy is configured and the peer is public: the peer is the client. */
    public const REASON_PUBLIC_PEER = 'public_peer';
    /** No trusted proxy is configured and the peer is private: the best effort walk. */
    public const REASON_UNCONFIGURED_PROXY = 'unconfigured_proxy';
    /** The peer is not a valid address: no client is known. */
    public const REASON_UNKNOWN = 'unknown';

    private const CACHE_HOSTS_KEY = 'http_cache_hosts';
    private const SHARED_ADDRESS_SPACE = '100.64.0.0/10';
    private const WARNING_CACHE_KEY = 'hyperion_client_address_untrusted_peer';
    private const WARNING_INTERVAL = 600;

    public function __construct(
        private readonly HttpRequest $request,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly DeploymentConfig $deploymentConfig,
        private readonly CacheInterface $cache,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @return string The client IP (an IPv6 client as its `/64` network), or `peer/client` behind an
     *                unconfigured private proxy (a bucket key rather than an IP), or '' when no client is known.
     */
    public function get(): string
    {
        $peer = (string) $this->request->getServer('REMOTE_ADDR', '');
        $forwarded = (string) $this->request->getServer('HTTP_X_FORWARDED_FOR', '');
        $resolved = $this->resolve($peer, $forwarded);
        if ($resolved['reason'] === self::REASON_UNTRUSTED_PEER
            && !$this->isPublic($resolved['peer'])
            && $resolved['chain'] !== []
        ) {
            $this->warnUntrustedPeer($resolved['peer']);
        }

        return $resolved['client'];
    }

    /**
     * Resolves the bucket key of a peer address and an X-Forwarded-For value, without
     * reading the request (the console diagnostic uses it with the values it is given).
     *
     * @param string $peer the address PHP sees (REMOTE_ADDR)
     * @param string $forwarded the X-Forwarded-For header, '' when absent
     * @return array{client: string, reason: string, peer: string, chain: string[]}
     *         `peer` and `chain` in their normalized form (invalid entries dropped)
     */
    public function resolve(string $peer, string $forwarded): array
    {
        $remote = $this->normalize($peer);
        $chain = [];
        foreach (explode(',', $forwarded) as $entry) {
            $ip = $this->normalize($entry);
            if ($ip !== '') {
                $chain[] = $ip;
            }
        }
        if ($remote === '') {
            return ['client' => '', 'reason' => self::REASON_UNKNOWN, 'peer' => '', 'chain' => $chain];
        }
        $trusted = $this->trustedProxies();
        if ($trusted !== []) {
            if (!IpUtils::checkIp($remote, $trusted)) {
                $client = $this->bucket($remote);
                $reason = self::REASON_UNTRUSTED_PEER;
            } else {
                $client = $this->behindTrustedProxies($remote, $chain, $trusted);
                $reason = self::REASON_TRUSTED_PROXY;
            }
        } elseif ($this->isPublic($remote)) {
            // PHP faces the internet itself: nobody on the way could have written the header.
            $client = $this->bucket($remote);
            $reason = self::REASON_PUBLIC_PEER;
        } else {
            $client = $this->behindUnconfiguredProxy($remote, $chain);
            $reason = self::REASON_UNCONFIGURED_PROXY;
        }

        return ['client' => $client, 'reason' => $reason, 'peer' => $remote, 'chain' => $chain];
    }

    /**
     * The peer is a trusted proxy: the rightmost forwarded address outside the list is the
     * client; none left, the request came from the proxies themselves.
     *
     * @param string[] $chain
     * @param string[] $trusted
     */
    private function behindTrustedProxies(string $remote, array $chain, array $trusted): string
    {
        for ($i = count($chain) - 1; $i >= 0; $i--) {
            if (!IpUtils::checkIp($chain[$i], $trusted)) {
                return $this->bucket($chain[$i]);
            }
        }

        return $remote;
    }

    /**
     * The peer is a private address and no proxy is configured: drop the known proxies
     * from the right, then at most one undeclared hop next to the peer, and the rightmost
     * entry left is the client. Nothing left: the request came from the proxies themselves.
     *
     * @param string[] $chain
     */
    private function behindUnconfiguredProxy(string $remote, array $chain): string
    {
        $proxies = array_merge([$remote], $this->cacheHostAddresses());
        while ($chain !== [] && in_array($chain[count($chain) - 1], $proxies, true)) {
            array_pop($chain);
        }
        if (count($chain) > 1 && $this->isHopNextTo($remote, $chain[count($chain) - 1])) {
            array_pop($chain);
        }

        return $chain === [] ? $remote : $remote . '/' . $this->bucket($chain[count($chain) - 1]);
    }

    /**
     * A private address in the peer's /24 (IPv6: /64).
     */
    private function isHopNextTo(string $remote, string $candidate): bool
    {
        if ($this->isPublic($candidate)) {
            return false;
        }
        $peer = (string) inet_pton($remote);
        $hop = (string) inet_pton($candidate);
        $prefix = strlen($peer) === 4 ? 3 : 8;

        return strlen($peer) === strlen($hop) && strncmp($peer, $hop, $prefix) === 0;
    }

    /**
     * The configured proxies, addresses and CIDR ranges in their normalized form.
     *
     * @return string[]
     */
    public function trustedProxies(): array
    {
        $raw = (string) $this->scopeConfig->getValue(self::XML_PATH_TRUSTED_PROXIES);
        $list = [];
        foreach (preg_split('/[\s,]+/', $raw) ?: [] as $entry) {
            $proxy = $this->normalizeRange($entry);
            if ($proxy !== '') {
                $list[] = $proxy;
            }
        }

        return array_values(array_unique($list));
    }

    /**
     * The literal IP addresses of `http_cache_hosts` (hostnames are not resolved).
     *
     * @return string[]
     */
    private function cacheHostAddresses(): array
    {
        $hosts = $this->deploymentConfig->get(self::CACHE_HOSTS_KEY);
        $list = [];
        foreach (is_array($hosts) ? $hosts : [] as $entry) {
            $ip = $this->normalize((string) (is_array($entry) ? ($entry['host'] ?? '') : $entry));
            if ($ip !== '') {
                $list[] = $ip;
            }
        }

        return array_values(array_unique($list));
    }

    /**
     * Logs the untrusted private peer at most once per interval. The entry expires on its
     * own and carries no tag.
     */
    private function warnUntrustedPeer(string $peer): void
    {
        try {
            // CacheInterface::load() answers false for a missing entry.
            if ((string) $this->cache->load(self::WARNING_CACHE_KEY) !== '') {
                return;
            }
            $this->cache->save('1', self::WARNING_CACHE_KEY, [], self::WARNING_INTERVAL);
            $this->logger->warning(sprintf(
                'Hyperion client address: the peer %s is a private address missing from %s, so'
                . ' X-Forwarded-For is ignored and every client behind it shares one rate limit bucket.'
                . ' Add the proxy (an address or a CIDR range) to the list.',
                $peer,
                self::XML_PATH_TRUSTED_PROXIES
            ));
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion client address: the untrusted peer warning failed: ' . $e->getMessage());
        }
    }

    /**
     * The key of a client address: the address itself, an IPv6 address its /64 network.
     */
    private function bucket(string $ip): string
    {
        $binary = (string) inet_pton($ip);
        if (strlen($binary) !== 16) {
            return $ip;
        }

        return (string) inet_ntop(substr($binary, 0, 8) . str_repeat("\0", 8)) . '/64';
    }

    private function isPublic(string $ip): bool
    {
        return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false
            && !IpUtils::checkIp($ip, self::SHARED_ADDRESS_SPACE);
    }

    /**
     * A trusted proxy entry: an address, or a CIDR range whose prefix length fits the
     * address family; '' when invalid.
     */
    private function normalizeRange(string $entry): string
    {
        $entry = trim($entry);
        if (!str_contains($entry, '/')) {
            return $this->canonical($entry);
        }
        [$address, $length] = explode('/', $entry, 2);
        $address = $this->canonical($address);
        if ($address === '' || !ctype_digit($length)) {
            return '';
        }
        $max = str_contains($address, ':') ? 128 : 32;
        if ((int) $length > $max) {
            return '';
        }

        return $address . '/' . (int) $length;
    }

    /**
     * A forwarded or peer address without a port suffix, in canonical form; '' when invalid.
     */
    private function normalize(string $candidate): string
    {
        $candidate = trim($candidate);
        if (preg_match('/^\[([^\]]+)\](?::\d+)?$/', $candidate, $match) === 1) {
            $candidate = $match[1];
        } elseif (preg_match('/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/', $candidate, $match) === 1) {
            $candidate = $match[1];
        }

        return $this->canonical($candidate);
    }

    /**
     * The canonical text of an address, an IPv4 mapped IPv6 address as IPv4; '' when invalid.
     */
    private function canonical(string $candidate): string
    {
        if (filter_var($candidate, FILTER_VALIDATE_IP) === false) {
            return '';
        }
        $binary = (string) inet_pton($candidate);
        if (strlen($binary) === 16 && strncmp($binary, str_repeat("\0", 10) . "\xff\xff", 12) === 0) {
            $binary = substr($binary, 12);
        }

        return (string) inet_ntop($binary);
    }
}
