<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Framework\App\Response;

use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\PageCache\Model\Config as PageCacheConfig;
use Psr\Log\LoggerInterface;

/**
 * Final `Cache-Control` of the public HTMX fragment responses, decided at send
 * time by the full page cache in use.
 *
 * The controller signals "this response is publicly cacheable" by emitting
 * the `X-Hyperion-Public-Cache: <ttl>` marker header (set by
 * Magentofullstackdev\HyperionCore\Model\CacheHeaders::applyPublic()). This plugin reads the
 * marker at sendResponse time, strips it in every mode, and:
 *
 *   - Varnish: clears any competing Pragma / Expires / Cache-Control values
 *     that Magento's own layers have stacked onto the response (Laminas
 *     headers AND PHP's internal header() buffer) and writes the single
 *     authoritative `public, max-age, s-maxage` header Varnish stores by,
 *     unless the answer was rendered for another bucket than the one the
 *     request's `X-Magento-Vary` cookie selects (an expired session, a
 *     context the session lost): Varnish would store it under the request's
 *     cookie. Core's page cache answers a page the same way
 *     (Magento\PageCache\Model\App\Response\HttpPlugin): no-cache headers,
 *     and the vary cookie of the rendered context reaches the browser.
 *   - Built-in page cache: leaves the response alone. The kernel has stored
 *     its copy already and replaced the header with no-cache values meant for
 *     the browser, which must not keep a copy keyed by the URL only.
 *   - Full page cache off: a private answer (`private, no-store`, the
 *     semantics of CacheHeaders::applyPrivate()). Nothing in front of the
 *     origin knows the `X-Magento-Vary` buckets of these fragments.
 *
 * A proxy other than Varnish in front of the origin must not cache `/hyperion/*`
 * on `public` alone (see docs/varnish.md).
 *
 * @internal
 */
class PublicRouteCacheHeadersPlugin
{
    private const MARKER_HEADER = 'X-Hyperion-Public-Cache';

    public function __construct(
        private readonly LoggerInterface $logger,
        private readonly PageCacheConfig $pageCacheConfig,
        private readonly HttpContext $httpContext,
        private readonly HttpRequest $request
    ) {
    }

    /**
     * Runs immediately before the response bytes are written to the wire.
     *
     * @param HttpResponse $subject
     * @return array<int, mixed>
     */
    public function beforeSendResponse(HttpResponse $subject): array
    {
        try {
            $marker = $subject->getHeader(self::MARKER_HEADER);
            if (!$marker) {
                return [];
            }
            // Internal marker, never part of the answer.
            $subject->clearHeader(self::MARKER_HEADER);

            $ttl = (int) $marker->getFieldValue();
            if ($ttl <= 0) {
                return [];
            }
            if (!$this->pageCacheConfig->isEnabled()) {
                $this->replaceCacheHeaders($subject, [
                    'Cache-Control' => 'private, no-store, no-cache, must-revalidate',
                    'Pragma' => 'no-cache',
                    'Expires' => '0',
                ]);
                return [];
            }
            if ((int) $this->pageCacheConfig->getType() !== PageCacheConfig::VARNISH) {
                return [];
            }
            if ($this->isRenderedForAnotherBucket()) {
                $this->replaceCacheHeaders($subject, [
                    'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
                    'Pragma' => 'no-cache',
                ]);
                return [];
            }

            $this->replaceCacheHeaders($subject, [
                'Cache-Control' => sprintf('public, max-age=%d, s-maxage=%d', $ttl, $ttl),
            ]);
        } catch (\Throwable $e) {
            // Never break response send: worst case the client sees a
            // mixed Cache-Control which Varnish will treat as uncacheable.
            $this->logger->warning(
                'Hyperion PublicRouteCacheHeadersPlugin failed -- ' . $e->getMessage()
            );
        }

        return [];
    }

    /**
     * Same test as core's HttpPlugin: the request carries a vary cookie that
     * is not the vary string of the context the answer was rendered in. The
     * cookie is read from the request header: core's sendVary() has run
     * already, and deleting the cookie removes it from `$_COOKIE`.
     *
     * @return bool
     */
    private function isRenderedForAnotherBucket(): bool
    {
        $header = $this->request->getServer('HTTP_COOKIE');
        if (!is_string($header)
            || !preg_match('/(?:^|;)\s*' . HttpResponse::COOKIE_VARY_STRING . '=([^;]*)/', $header, $match)
        ) {
            return false;
        }

        return rawurldecode(trim($match[1])) !== (string) $this->httpContext->getVaryString();
    }

    /**
     * Drop every Pragma / Expires / Cache-Control value, then write the given ones.
     *
     * @param HttpResponse $subject
     * @param array<string, string> $headers
     * @return void
     */
    private function replaceCacheHeaders(HttpResponse $subject, array $headers): void
    {
        // PHP's internal header buffer: header_remove() is the only way
        // to drop PHP-set headers that Laminas does not know about.
        if (!headers_sent()) {
            header_remove('Pragma');
            header_remove('Expires');
            header_remove('Cache-Control');
        }

        // Laminas header collection: clearHeader then setHeader(replace)
        // guarantees a single authoritative value on the response.
        $subject->clearHeader('Pragma');
        $subject->clearHeader('Expires');
        $subject->clearHeader('Cache-Control');

        foreach ($headers as $name => $value) {
            $subject->setHeader($name, $value, true);
        }
    }
}
