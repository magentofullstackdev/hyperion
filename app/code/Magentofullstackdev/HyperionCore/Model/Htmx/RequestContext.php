<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Htmx;

use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\Url\HostChecker;

/**
 * What the current request says about the page it was sent from.
 *
 * htmx marks its requests with `HX-Request: true` and carries the URL of the
 * document that issued them in `HX-Current-URL`. A fragment rendered for such
 * a request (the header state, the mini-cart) must not treat its own URL as
 * "the current page": core's Customer\Model\Url did exactly that for the
 * Sign in link of the account menu and sent the customer to
 * /hyperion/header/state after the login.
 *
 * It also records whether the answer of the current request is a private
 * fragment (`markFragmentResponse()`, called by CacheHeaders::applyPrivate()):
 * such an answer does not compute the `X-Magento-Vary` cookie from its own
 * context, see Plugin\Framework\App\Response\SendVaryGuardPlugin. A request
 * that changed a value the vary string depends on (`markVaryChanged()`, a
 * remembered toolbar value) sends the cookie core computes, marked or not.
 *
 * @since 0.9.0
 */
class RequestContext implements ResetAfterRequestInterface
{
    private const HEADER_REQUEST = 'HX-Request';
    private const HEADER_CURRENT_URL = 'HX-Current-URL';

    private bool $fragmentResponse = false;

    /** @var bool Whether markVaryChanged() was called during this request. */
    private bool $varyChanged = false;

    public function __construct(
        private readonly HttpRequest $request,
        private readonly HostChecker $hostChecker
    ) {
    }

    /**
     * @api
     */
    public function isHtmx(): bool
    {
        return strtolower($this->header(self::HEADER_REQUEST)) === 'true';
    }

    /**
     * The page the htmx request was issued from, only when it belongs to this
     * installation (the header is client supplied).
     *
     * @api
     */
    public function getCurrentUrl(): ?string
    {
        $url = $this->header(self::HEADER_CURRENT_URL);
        if ($url === '' || !preg_match('#^https?://#i', $url)) {
            return null;
        }
        return $this->hostChecker->isOwnOrigin($url) ? $url : null;
    }

    /**
     * Record that this request is answered with a private fragment (a header
     * fragment, an htmx action response): it must not rewrite the vary cookie,
     * whose value is the business of the page responses.
     *
     * @return void
     */
    public function markFragmentResponse(): void
    {
        $this->fragmentResponse = true;
    }

    /**
     * True once markFragmentResponse() was called during this request.
     *
     * @return bool
     */
    public function isFragmentResponse(): bool
    {
        return $this->fragmentResponse;
    }

    /**
     * Record that this request changed a value of the HTTP context the page
     * vary string depends on (a remembered toolbar value): the answer sends
     * the `X-Magento-Vary` cookie core computes, even when it is a private
     * fragment.
     *
     * @return void
     */
    public function markVaryChanged(): void
    {
        $this->varyChanged = true;
    }

    /**
     * True once markVaryChanged() was called during this request.
     *
     * @return bool
     */
    public function isVaryChanged(): bool
    {
        return $this->varyChanged;
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->fragmentResponse = false;
        $this->varyChanged = false;
    }

    private function header(string $name): string
    {
        $value = $this->request->getHeader($name);
        return is_string($value) ? trim($value) : '';
    }
}
