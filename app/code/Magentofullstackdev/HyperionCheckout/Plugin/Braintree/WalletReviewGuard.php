<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Plugin\Braintree;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Controller\Result\RedirectFactory;
use Magento\Framework\Message\ManagerInterface;
use Magento\Framework\Session\Storage;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart;
use Psr\Log\LoggerInterface;

/**
 * Sends a visitor who is not signed in back to the cart when the review
 * pages of the Braintree PayPal and Google Pay buttons would show a
 * remembered customer's data.
 *
 * The review, shipping method and place order actions of the gateway module
 * accept a quote that already holds a payment nonce. On a cart Persistent
 * Shopping Cart restored, that nonce and the addresses next to it can be the
 * customer's own, left by a payment the customer started elsewhere: opening
 * braintree/paypal/review would print them for whoever holds the cookie.
 * Such a cart passes only when this session's wallet filled it
 * (`WalletQuotePrivacy::SESSION_KEY`), or when the request is the wallet's
 * answer itself (a `result` the action hands to the quote updater, which
 * withholds the customer's fields first). Anything else is redirected to the
 * cart with core's "We can't initialize Express Checkout review." message.
 *
 * Declared in `etc/frontend/di.xml`, by name, on the six actions of
 * `PayPal\Braintree\Controller\Paypal` and `...\GooglePay` (`Review`,
 * `SaveShippingMethod`, `PlaceOrder`). The decision runs in its own try
 * block and fails closed (a cart whose customer cannot be read is withheld);
 * the action runs once, outside it.
 */
class WalletReviewGuard
{
    /**
     * @param RequestInterface $request
     * @param CheckoutSession $checkoutSession
     * @param Storage $checkoutStorage the checkout session's storage
     * @param RememberedCart $rememberedCart
     * @param RedirectFactory $redirectFactory
     * @param ManagerInterface $messageManager
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly RequestInterface $request,
        private readonly CheckoutSession $checkoutSession,
        private readonly Storage $checkoutStorage,
        private readonly RememberedCart $rememberedCart,
        private readonly RedirectFactory $redirectFactory,
        private readonly ManagerInterface $messageManager,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @param object $subject
     * @param callable $proceed
     * @return mixed
     */
    public function aroundExecute(object $subject, callable $proceed)
    {
        try {
            $refused = $this->refuses();
        } catch (\Throwable $e) {
            $this->logger->error(
                'Hyperion checkout: the Braintree review could not tell whose cart it is, the cart is withheld',
                ['exception' => $e]
            );
            $refused = true;
        }
        if (!$refused) {
            return $proceed();
        }
        $this->messageManager->addErrorMessage(__('We can\'t initialize Express Checkout review.'));

        return $this->redirectFactory->create()->setPath('checkout/cart', ['_secure' => true]);
    }

    /**
     * Whether the request would show a remembered customer's data.
     *
     * @return bool
     */
    private function refuses(): bool
    {
        $quote = $this->checkoutSession->getQuote();
        if (!$this->rememberedCart->isRemembered($quote)) {
            return false;
        }
        $filled = (int) $this->checkoutStorage->getData(WalletQuotePrivacy::SESSION_KEY);
        if ($filled > 0 && $filled === (int) $quote->getId()) {
            return false;
        }
        return !$this->isWalletAnswer();
    }

    /**
     * Whether the request carries the wallet's answer the quote updater takes
     * (a nonce and the buyer's details, and for Google Pay the network token flag).
     *
     * @return bool
     */
    private function isWalletAnswer(): bool
    {
        if (!$this->request instanceof HttpRequest) {
            return false;
        }
        // The body only, as the actions read it: a `result` of the query string is never the wallet's answer.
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
