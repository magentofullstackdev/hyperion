<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Cart;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\Controller\Result\Redirect;
use Magento\Framework\Controller\Result\RedirectFactory;
use Magento\Framework\Message\ManagerInterface;
use Psr\Log\LoggerInterface;

/**
 * The one rule of the payment review pages on a remembered cart: they show
 * nothing a customer left in an earlier payment, only what the visitor's own
 * payment brought in this session (`PaymentReturnMarker`).
 *
 * Used by the guards of the review, shipping method and place order actions
 * (`Plugin\Braintree\WalletReviewGuard`, `Plugin\Paypal\ExpressReviewGuard`):
 * `allows()` decides inside its own try block and fails closed (a cart whose
 * customer cannot be read is withheld, logged), `refuse()` is the answer of a
 * refused request: the cart page with core's "We can't initialize Express
 * Checkout review." message. A signed-in customer and a guest with a cart of
 * their own are always allowed.
 */
class ReviewAccess
{
    /**
     * @param CheckoutSession $checkoutSession
     * @param PaymentReturnMarker $marker
     * @param RedirectFactory $redirectFactory
     * @param ManagerInterface $messageManager
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly CheckoutSession $checkoutSession,
        private readonly PaymentReturnMarker $marker,
        private readonly RedirectFactory $redirectFactory,
        private readonly ManagerInterface $messageManager,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Whether the action may run on the session's cart.
     *
     * @param string $payment a constant of `PaymentReturnMarker`
     * @param callable|null $isPaymentAnswer `(): bool`, true when the request itself is the
     *        payment's answer the action applies first (the Braintree review action only)
     * @return bool
     */
    public function allows(string $payment, ?callable $isPaymentAnswer = null): bool
    {
        try {
            if ($this->marker->covers($payment, $this->checkoutSession->getQuote())) {
                return true;
            }
            return $isPaymentAnswer !== null && $isPaymentAnswer() === true;
        } catch (\Throwable $e) {
            $this->logger->error(
                'Hyperion checkout: a payment review could not tell whose cart it is, the cart is withheld',
                ['exception' => $e, 'payment' => $payment]
            );
            return false;
        }
    }

    /**
     * The answer to a refused request.
     *
     * @return Redirect
     */
    public function refuse(): Redirect
    {
        $this->messageManager->addErrorMessage((string) __('We can\'t initialize Express Checkout review.'));

        return $this->redirectFactory->create()->setPath('checkout/cart', ['_secure' => true]);
    }
}
