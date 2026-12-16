<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Plugin\Braintree;

use Magento\Framework\Session\Storage;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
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
 * the wallet returned, and the checkout session records that the quote now
 * holds the buyer's data (`SESSION_KEY`, read by `WalletReviewGuard`). The
 * session is written through its storage (`Magento\Checkout\Model\Session\Storage`,
 * the shared instance of the checkout session, started by the review action
 * that calls the updater).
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
    /** Checkout session key: the id of the remembered quote a wallet filled in this session. */
    public const SESSION_KEY = 'hyperion_wallet_quote_id';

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
     * @param object $subject
     * @param mixed ...$arguments the nonce, the wallet's data, the quote last
     * @return null
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function beforeExecute(object $subject, mixed ...$arguments)
    {
        $quote = end($arguments);
        if (!$quote instanceof Quote || !$this->rememberedCart->isRemembered($quote)) {
            return null;
        }
        foreach ($quote->getAllAddresses() as $address) {
            if ($address instanceof Address) {
                $address->addData(array_fill_keys(RememberedCartPrivacy::PERSONAL_FIELDS, null));
            }
        }
        $this->checkoutStorage->setData(self::SESSION_KEY, (int) $quote->getId());

        return null;
    }
}
