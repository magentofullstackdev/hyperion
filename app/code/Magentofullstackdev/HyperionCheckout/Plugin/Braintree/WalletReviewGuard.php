<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Plugin\Braintree;

use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\RequestInterface;
use Magentofullstackdev\HyperionCheckout\Model\Cart\PaymentReturnMarker;
use Magentofullstackdev\HyperionCheckout\Model\Cart\ReviewAccess;

/**
 * Sends a visitor who is not signed in back to the cart when the review
 * pages of the Braintree PayPal and Google Pay buttons would show a
 * remembered customer's data.
 *
 * The review, shipping method and place order actions of the gateway module
 * accept a quote that already holds a payment nonce. On a cart Persistent
 * Shopping Cart restored, that nonce and the addresses next to it can be the
 * customer's own, left by a payment the customer started elsewhere: opening
 * braintree/paypal/review would print them, and placing the order would use
 * them, for whoever holds the cookie. Such a cart passes only when this
 * session's wallet filled it (`PaymentReturnMarker::BRAINTREE_WALLET`, written
 * by `WalletQuotePrivacy`), or, for the `review` action alone, when the
 * request is the wallet's answer itself: only that action hands the posted
 * `result` to the quote updater, which withholds the customer's fields first.
 * The shipping method and place order actions never read it, so a posted
 * `result` opens nothing there. Anything else is refused (`ReviewAccess`).
 *
 * Declared in `etc/frontend/di.xml`, by name, on the six actions of
 * `PayPal\Braintree\Controller\Paypal` and `...\GooglePay` (`Review`,
 * `SaveShippingMethod`, `PlaceOrder`). The decision fails closed; the action
 * runs once, outside it.
 */
class WalletReviewGuard
{
    /** The one action of each controller that applies the wallet's answer. */
    private const ANSWER_ACTION = 'review';

    /**
     * @param RequestInterface $request
     * @param ReviewAccess $reviewAccess
     */
    public function __construct(
        private readonly RequestInterface $request,
        private readonly ReviewAccess $reviewAccess
    ) {
    }

    /**
     * Runs the action, or answers the cart page when it would show another payment's data.
     *
     * @param object $subject
     * @param callable $proceed
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function aroundExecute(object $subject, callable $proceed)
    {
        $allowed = $this->reviewAccess->allows(
            PaymentReturnMarker::BRAINTREE_WALLET,
            fn (): bool => $this->isWalletAnswer()
        );

        return $allowed ? $proceed() : $this->reviewAccess->refuse();
    }

    /**
     * Whether the request is a review that carries the wallet's answer the
     * quote updater takes (a nonce and the buyer's details, and for Google Pay
     * the network token flag).
     *
     * @return bool
     */
    private function isWalletAnswer(): bool
    {
        if (!$this->request instanceof HttpRequest
            || strtolower((string) $this->request->getActionName()) !== self::ANSWER_ACTION
        ) {
            return false;
        }
        // The body only, as the action reads it: a `result` of the query string is never the wallet's answer.
        $raw = $this->request->getPostValue('result');
        if (!is_string($raw) || $raw === '') {
            return false;
        }
        try {
            $result = json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
        } catch (\JsonException $e) {
            return false;
        }
        if (!is_array($result) || empty($result['nonce']) || empty($result['details'])) {
            return false;
        }
        $isGooglePay = strtolower((string) $this->request->getControllerName()) === 'googlepay';

        return !$isGooglePay || is_bool($result['isNetworkTokenized'] ?? null);
    }
}
