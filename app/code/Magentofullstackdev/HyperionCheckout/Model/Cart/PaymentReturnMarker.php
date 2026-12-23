<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Cart;

use Magento\Framework\Session\Storage;
use Magento\Quote\Api\Data\CartInterface;

/**
 * Remembers, in the checkout session, which remembered cart the answer of a
 * payment (a wallet, PayPal) filled in THIS session.
 *
 * On a cart Persistent Shopping Cart restored for a visitor who is not
 * signed in (`RememberedCart`), the payment data and the addresses can be the
 * customer's own, left by a payment the customer started on the same device.
 * The review, shipping method and place order actions of a payment take such
 * a cart only when this session's own payment answer put its data there:
 * `covers()` tells, for the cart the session holds now.
 *
 * One marker per payment kind (`BRAINTREE_WALLET` for the Braintree PayPal
 * and Google Pay buttons, `PAYPAL_EXPRESS` for core's PayPal Express), each
 * holding a quote id. The writers clear it BEFORE the payment's answer is
 * applied and write it only after the answer was applied without an error
 * (`Plugin\Braintree\WalletQuotePrivacy`, `Plugin\Paypal\ExpressReturnMarker`):
 * an answer that fails leaves no marker, also when an earlier answer of the
 * session had left one for the same quote.
 *
 * The storage is the checkout session's (`Magento\Checkout\Model\Session\Storage`,
 * `etc/di.xml`); it holds the session's data once the checkout session was
 * constructed, which every caller has done before (the actions and models
 * they intercept take the checkout session).
 */
class PaymentReturnMarker
{
    /** Session key of the Braintree PayPal and Google Pay buttons. */
    public const BRAINTREE_WALLET = 'hyperion_wallet_quote_id';

    /** Session key of core's PayPal Express (and its Payflow twin). */
    public const PAYPAL_EXPRESS = 'hyperion_paypal_express_quote_id';

    /**
     * @param Storage $checkoutStorage
     * @param RememberedCart $rememberedCart
     */
    public function __construct(
        private readonly Storage $checkoutStorage,
        private readonly RememberedCart $rememberedCart
    ) {
    }

    /**
     * Drops the marker of a payment: a new answer is about to be applied.
     *
     * @param string $payment one of the constants of this class
     * @return void
     */
    public function forget(string $payment): void
    {
        $this->checkoutStorage->unsetData($payment);
    }

    /**
     * Records that the payment's answer filled this cart, when it is a remembered one.
     *
     * @param string $payment one of the constants of this class
     * @param CartInterface $quote
     * @return void
     */
    public function remember(string $payment, CartInterface $quote): void
    {
        $quoteId = (int) $quote->getId();
        if ($quoteId > 0 && $this->rememberedCart->isRemembered($quote)) {
            $this->checkoutStorage->setData($payment, $quoteId);
        }
    }

    /**
     * Whether the payment's actions may work on this cart.
     *
     * Any cart that is not remembered, a remembered one only when this
     * session's answer filled it.
     *
     * @param string $payment one of the constants of this class
     * @param CartInterface $quote
     * @return bool
     */
    public function covers(string $payment, CartInterface $quote): bool
    {
        if (!$this->rememberedCart->isRemembered($quote)) {
            return true;
        }
        $marked = (int) $this->checkoutStorage->getData($payment);

        return $marked > 0 && $marked === (int) $quote->getId();
    }
}
