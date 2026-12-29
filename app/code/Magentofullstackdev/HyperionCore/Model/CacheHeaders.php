<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model;

use Magento\Framework\Controller\Result\Raw;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;

/**
 * Applies cache-control headers to Raw HTMX fragment responses.
 *
 * Session-specific fragments (cart count, mini-cart, add-to-cart response) must
 * never be stored by shared caches such as Varnish or a CDN. A stale, shared
 * mini-cart would leak another customer's data.
 *
 * Type-hint CacheHeadersInterface, the public contract.
 *
 * @internal Type-hint CacheHeadersInterface.
 * @since 0.9.0
 */
class CacheHeaders implements CacheHeadersInterface
{
    /**
     * @param DegradedResponse $degradedResponse
     * @param RequestContext|null $requestContext Marks a private answer as a fragment response
     *        (the vary cookie is left alone); wired in di.xml. Without it the answer is not marked.
     */
    public function __construct(
        private readonly DegradedResponse $degradedResponse,
        private readonly ?RequestContext $requestContext = null
    ) {
    }

    /**
     * Mark the response as private and non-cacheable.
     *
     * Used for anything that depends on the current session: cart count,
     * mini-cart contents, customer dashboard fragments, etc. The request is
     * marked as a fragment response, so it does not rewrite the
     * `X-Magento-Vary` cookie (Plugin\Framework\App\Response\SendVaryGuardPlugin).
     *
     * @param Raw $result
     * @return Raw
     */
    public function applyPrivate(Raw $result): Raw
    {
        $result->setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate', true);
        $result->setHeader('Pragma', 'no-cache', true);
        $result->setHeader('Expires', '0', true);
        $this->requestContext?->markFragmentResponse();
        return $result;
    }

    /**
     * Mark the response as publicly cacheable at Varnish/CDN for the given TTL (seconds).
     *
     * Used for session-agnostic fragments such as navigation menus, category listings,
     * PDPs, and CMS content.
     *
     * Call it AFTER the fragment's blocks have rendered: a render that printed a
     * fallback marks the request degraded (DegradedResponse), and the answer is
     * then private (applyPrivate()) instead.
     *
     * The header written here is the one the page cache needs to store the
     * entry (`public` and `s-maxage`). What the client finally receives is
     * decided at send time by
     * Magentofullstackdev\HyperionCore\Plugin\Framework\App\Response\PublicRouteCacheHeadersPlugin,
     * which reads the `X-Hyperion-Public-Cache` marker: the public header behind
     * Varnish, the built-in cache's own headers with the built-in cache, a private
     * answer when the full page cache is off. The marker never reaches the wire.
     *
     * @param Raw $result
     * @param int $ttlSeconds
     * @return Raw
     */
    public function applyPublic(Raw $result, int $ttlSeconds): Raw
    {
        // A fragment that printed a fallback is shown once and never stored.
        if ($this->degradedResponse->isDegraded()) {
            return $this->applyPrivate($result);
        }
        $result->setHeader(
            'Cache-Control',
            sprintf('public, max-age=%d, s-maxage=%d', $ttlSeconds, $ttlSeconds),
            true
        );
        // Internal marker read by PublicRouteCacheHeadersPlugin just before sendResponse.
        $result->setHeader('X-Hyperion-Public-Cache', (string) $ttlSeconds, true);
        // Diagnostic marker of a public Hyperion fragment (the origin's
        // Cache-Control is authoritative for Varnish). The VCL unsets it in
        // vcl_deliver, together with the other internal headers, unless the
        // exchange is a debug one (X-Magento-Debug on the request or the
        // response), so it never leaks to the public wire.
        $result->setHeader('X-Hyperion-Edge-Cache', '1', true);
        return $result;
    }
}
