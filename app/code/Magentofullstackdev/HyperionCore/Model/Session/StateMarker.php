<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Session;

use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\Stdlib\Cookie\CookieMetadataFactory;
use Magento\Framework\Stdlib\CookieManagerInterface;
use Psr\Log\LoggerInterface;

/**
 * The `hyperion_state` cookie: tells the browser that this visitor has session
 * state worth asking the header state fragment for.
 *
 * Edge cached pages render the guest header; the theme asks
 * `hyperion/header/state` only when a session marker cookie exists. Core's
 * markers (`private_content_version`, `persistent_shopping_cart`,
 * `mage-messages`) cover most flows, but `private_content_version` is only
 * written on POST requests while a full page cache is on, and it can be
 * deleted while the session lives. This cookie is set when a customer signs in
 * and when the visitor's first quote is assigned to the session, and removed
 * when the customer signs out, so the header of a signed-in customer never
 * depends on a core cookie's lifetime.
 *
 * Metadata as core's `private_content_version`: path `/`, the same lifetime,
 * `SameSite=Lax`, `Secure` on HTTPS, readable by scripts (not HttpOnly). The
 * value is always `1`: it never identifies the visitor. Pages served from the
 * cache renew no cookie, so a lifetime shorter than the session would hide the
 * customer's header; one that outlives the session only costs a header state
 * request that answers the guest state.
 *
 * Request scoped: the cookie is written at most once per request, and not at
 * all when the request already carries it.
 *
 * @internal
 */
class StateMarker implements ResetAfterRequestInterface
{
    public const COOKIE_NAME = 'hyperion_state';
    private const COOKIE_VALUE = '1';
    /** Ten years, the lifetime of core's `private_content_version`. */
    private const COOKIE_LIFETIME = 315360000;
    private const COOKIE_PATH = '/';

    /** @var bool|null True once set, false once deleted in this request, null when untouched. */
    private ?bool $written = null;

    public function __construct(
        private readonly CookieManagerInterface $cookieManager,
        private readonly CookieMetadataFactory $cookieMetadataFactory,
        private readonly HttpRequest $request,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Set the marker, unless the request carries it or it was set already.
     *
     * @return void
     */
    public function mark(): void
    {
        if ($this->written === true || ($this->written === null && $this->requestCarriesMarker())) {
            return;
        }
        try {
            $metadata = $this->cookieMetadataFactory->createPublicCookieMetadata();
            $metadata->setDuration(self::COOKIE_LIFETIME);
            $metadata->setPath(self::COOKIE_PATH);
            $metadata->setSecure($this->request->isSecure());
            $metadata->setHttpOnly(false);
            $metadata->setSameSite('Lax');
            $this->cookieManager->setPublicCookie(self::COOKIE_NAME, self::COOKIE_VALUE, $metadata);
            $this->written = true;
        } catch (\Throwable $e) {
            $this->logger->warning('Hyperion StateMarker: the session marker cookie was not set -- ' . $e->getMessage());
        }
    }

    /**
     * Remove the marker when the request carries it or it was set in this request.
     *
     * @return void
     */
    public function clear(): void
    {
        if ($this->written === false || ($this->written === null && !$this->requestCarriesMarker())) {
            return;
        }
        try {
            $this->cookieManager->deleteCookie(
                self::COOKIE_NAME,
                $this->cookieMetadataFactory->createCookieMetadata()->setPath(self::COOKIE_PATH)
            );
            $this->written = false;
        } catch (\Throwable $e) {
            $this->logger->warning('Hyperion StateMarker: the session marker cookie was not removed -- ' . $e->getMessage());
        }
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->written = null;
    }

    /**
     * @return bool
     */
    private function requestCarriesMarker(): bool
    {
        return $this->cookieManager->getCookie(self::COOKIE_NAME) !== null;
    }
}
