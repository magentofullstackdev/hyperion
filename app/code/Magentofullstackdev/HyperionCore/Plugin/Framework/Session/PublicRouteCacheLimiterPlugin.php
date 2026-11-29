<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Framework\Session;

use Magentofullstackdev\HyperionCore\Model\PublicRouteRegistry;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Session\SessionManagerInterface;
use Psr\Log\LoggerInterface;

/**
 * Suppresses PHP's default session cache_limiter=nocache headers for
 * Hyperion public HTMX endpoints.
 *
 * With the default `nocache` limiter, PHP's session_start() writes
 * `Expires`, `Cache-Control: no-store, no-cache, must-revalidate` and
 * `Pragma: no-cache` into PHP's own header() buffer the moment the session
 * opens. Magento's response keeps its headers in the separate Laminas
 * collection, so without help a public fragment would reach the wire with
 * both sets.
 *
 * This plugin calls session_cache_limiter('') before the session starts, so
 * PHP emits nothing. It is a first line only: when `session/cache_limiter` is
 * set in env.php, Magento\Framework\Session\Config carries it as an ini
 * option and SessionManager::start() applies it again (initIniOptions())
 * right before session_start(), after this plugin ran. The guarantee is the
 * send-time plugin
 * Magentofullstackdev\HyperionCore\Plugin\Framework\App\Response\PublicRouteCacheHeadersPlugin,
 * which clears the competing values of both buffers and writes the one
 * `Cache-Control` of a public fragment.
 *
 * The plugin is scoped to paths registered in PublicRouteRegistry so
 * session-specific routes (cart, customer, checkout) keep the strict
 * nocache semantics they require.
 *
 * @internal
 */
class PublicRouteCacheLimiterPlugin
{
    public function __construct(
        private readonly HttpRequest $request,
        private readonly PublicRouteRegistry $registry,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @param SessionManagerInterface $subject
     * @return array
     */
    public function beforeStart(SessionManagerInterface $subject): array
    {
        try {
            if (headers_sent()) {
                return [];
            }

            $path = (string) $this->request->getPathInfo();
            if (!$this->registry->matches($path)) {
                return [];
            }

            // Empty cache_limiter = emit no Pragma/Cache-Control/Expires
            // during session_start(). PHP warns when the limiter is changed
            // on an already active session (re-entrant dispatch, internal
            // sub-requests), and the headers are out anyway by then.
            if (session_status() !== PHP_SESSION_ACTIVE) {
                session_cache_limiter('');
            }
        } catch (\Throwable $e) {
            $this->logger->warning(
                'Hyperion PublicRouteCacheLimiterPlugin failed -- ' . $e->getMessage()
            );
        }

        return [];
    }
}
