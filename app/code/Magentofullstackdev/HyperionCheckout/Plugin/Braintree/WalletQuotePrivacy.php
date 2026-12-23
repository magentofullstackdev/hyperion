<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Plugin\Braintree;

use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magentofullstackdev\HyperionCheckout\Model\Cart\PaymentReturnMarker;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart;
use Magentofullstackdev\HyperionCheckout\Plugin\Paypal\RememberedCartPrivacy;

/**
 * Keeps a remembered customer's identity and address off the review page of
 * the Braintree PayPal and Google Pay buttons.
 *
 * The gateway module's quote updaters write the name, email and address the
 * wallet returned over the quote's addresses and leave every other field as
 * it was: on a cart Persistent Shopping Cart restored for a visitor who is
 * not signed in, the customer's company, telephone, middle name and the like
 * stayed next to the buyer's address on the review page and in the order.
 * For such a cart every address loses those fields first
 * (`RememberedCartPrivacy::PERSONAL_FIELDS`), so the page shows only what
 * the wallet returned.
 *
 * The session marker that lets the review pages show the cart
 * (`PaymentReturnMarker::BRAINTREE_WALLET`, read by `WalletReviewGuard`) is
 * cleared before the updater runs and written only after it returned: an
 * updater that throws (a wallet answer it cannot read) has saved nothing, the
 * stored quote still holds the customer's data, and no marker, not even one
 * an earlier answer of the session left, covers it.
 *
 * Declared in `etc/frontend/di.xml`, by name, on
 * `PayPal\Braintree\Model\Paypal\Helper\QuoteUpdater` and
 * `PayPal\Braintree\Model\GooglePay\Helper\QuoteUpdater` (both `execute()`,
 * the quote last): the module is optional. A signed-in customer and a guest
 * keep the module's flow. A failure is not caught: the review controller
 * answers it as a payment that could not be reviewed.
 */
class WalletQuotePrivacy
{
    /**
     * @param PaymentReturnMarker $marker
     * @param RememberedCart $rememberedCart
     */
    public function __construct(
        private readonly PaymentReturnMarker $marker,
        private readonly RememberedCart $rememberedCart
    ) {
    }

    /**
     * Withholds the customer's fields, runs the updater, then marks the cart.
     *
     * @param object $subject
     * @param callable $proceed
     * @param mixed $arguments the nonce, the wallet's data, the quote last
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function aroundExecute(object $subject, callable $proceed, mixed ...$arguments)
    {
        $this->marker->forget(PaymentReturnMarker::BRAINTREE_WALLET);
        $quote = end($arguments);
        if ($quote instanceof Quote && $this->rememberedCart->isRemembered($quote)) {
            foreach ($quote->getAllAddresses() as $address) {
                if ($address instanceof Address) {
                    $address->addData(array_fill_keys(RememberedCartPrivacy::PERSONAL_FIELDS, null));
                }
            }
        }
        $result = $proceed(...$arguments);
        if ($quote instanceof Quote) {
            $this->marker->remember(PaymentReturnMarker::BRAINTREE_WALLET, $quote);
        }

        return $result;
    }
}
