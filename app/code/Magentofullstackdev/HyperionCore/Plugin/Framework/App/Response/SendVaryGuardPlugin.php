<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Framework\App\Response;

use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\Session\Config\ConfigInterface as SessionConfig;
use Magento\Framework\Stdlib\Cookie\CookieMetadata;
use Magento\Framework\Stdlib\Cookie\CookieMetadataFactory;
use Magento\Framework\Stdlib\CookieManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;
use Psr\Log\LoggerInterface;

/**
 * Private fragment answers never rewrite the `X-Magento-Vary` cookie with a
 * value of their own.
 *
 * Core's page cache sends the vary cookie on every response, computed from the
 * HTTP context the current action filled in, and renews its lifetime each
 * time. A fragment controller (the header state, the mini-cart, an htmx action
 * response) implements ActionInterface only: the context plugins core hooks on
 * `AbstractAction::dispatch()` do not run for it (Hyperion's StoreContextPlugin
 * and CatalogContextPlugin set their values), and a context value an extension
 * sets there would be missing, so its vary string can differ from the page's.
 * For a request marked through RequestContext::markFragmentResponse()
 * (CacheHeaders::applyPrivate() does it):
 *
 *   - the computed vary string is empty: core's sendVary() runs and deletes the
 *     cookie the request carried (a session that lost its context, an expired
 *     one);
 *   - it equals the vary cookie the request carried: that value is sent again
 *     with core's cookie metadata, so its lifetime follows the session while
 *     the visitor only uses htmx actions;
 *   - it is not empty and differs from the request's cookie, or the request
 *     carried none: nothing is sent (a stale cookie is not kept alive, and
 *     the next page answer writes the right one).
 *
 * A request that changed a value the vary string depends on
 * (RequestContext::markVaryChanged()) always runs core's sendVary(): its
 * context is complete and the cookie must follow the change. A login, a logout
 * or a currency switch ends in a redirect or a reload, whose page response
 * sets the cookie. Every marked answer is private, so the cookie it carries is
 * never stored at the edge.
 *
 * @internal
 */
class SendVaryGuardPlugin
{
    /** Longest vary cookie value sent back (core's sha256 is 64 characters). */
    private const MAX_VARY_LENGTH = 128;

    public function __construct(
        private readonly RequestContext $requestContext,
        private readonly HttpContext $httpContext,
        private readonly CookieManagerInterface $cookieManager,
        private readonly CookieMetadataFactory $cookieMetadataFactory,
        private readonly SessionConfig $sessionConfig,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @param HttpResponse $subject
     * @param callable $proceed
     * @return void
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function aroundSendVary(HttpResponse $subject, callable $proceed): void
    {
        if (!$this->requestContext->isFragmentResponse() || $this->requestContext->isVaryChanged()) {
            $proceed();
            return;
        }
        $vary = (string) $this->httpContext->getVaryString();
        if ($vary === '') {
            $proceed();
            return;
        }
        if ($this->requestVary() === $vary) {
            $this->renew($vary);
        }
    }

    /**
     * The vary cookie of the request, '' when it carries none or a value that
     * is not a vary hash (hex, at most MAX_VARY_LENGTH characters: core writes
     * a sha256, 64).
     *
     * @return string
     */
    private function requestVary(): string
    {
        $value = $this->cookieManager->getCookie(HttpResponse::COOKIE_VARY_STRING);

        return is_string($value) && $value !== '' && strlen($value) <= self::MAX_VARY_LENGTH && ctype_xdigit($value)
            ? $value
            : '';
    }

    /**
     * Send $value again with the metadata of HttpResponse::sendVary().
     *
     * @param string $value
     * @return void
     */
    private function renew(string $value): void
    {
        try {
            $metadata = $this->cookieMetadataFactory->createSensitiveCookieMetadata([
                CookieMetadata::KEY_DURATION => $this->sessionConfig->getCookieLifetime(),
                CookieMetadata::KEY_SAME_SITE => 'Lax',
            ])->setPath('/');
            $this->cookieManager->setSensitiveCookie(HttpResponse::COOKIE_VARY_STRING, $value, $metadata);
        } catch (\Throwable $e) {
            $this->logger->warning(
                'Hyperion SendVaryGuardPlugin: the vary cookie was not renewed -- ' . $e->getMessage()
            );
        }
    }
}
