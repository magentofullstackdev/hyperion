<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Cart;

use Magento\Checkout\Helper\Data as CheckoutHelper;
use Magento\Customer\Api\Data\CustomerInterface;
use Magento\Customer\Api\Data\GroupInterface;
use Magento\Framework\Exception\LocalizedException;
use Magento\Quote\Model\Quote;

/**
 * Gives the order of a remembered cart to the buyer, as a guest.
 *
 * The review pages of PayPal Express and of the Braintree wallets prepare a
 * guest order only when the quote names no other checkout method, and core
 * answers "login_in" for every quote with a customer: on a cart Persistent
 * Shopping Cart restored for a visitor who is not signed in, the order, its
 * confirmation email and the buyer's address went to the remembered
 * customer. Here such a quote loses the customer first, as in core's own
 * guest checkout (`Magento\Persistent\Model\QuoteManager::convertCustomerCartToGuest()`),
 * and the payment module then takes its guest path. Nothing is saved at this
 * point: a payment that is declined leaves the customer's cart as it was.
 */
class RememberedOrder
{
    /** What a quote keeps of its customer besides the name and the email. */
    private const CUSTOMER_FIELDS = [
        'customer_id',
        'customer_prefix',
        'customer_middlename',
        'customer_suffix',
        'customer_dob',
        'customer_taxvat',
        'customer_gender',
    ];

    /**
     * @param RememberedCart $rememberedCart
     * @param CheckoutHelper $checkoutHelper
     */
    public function __construct(
        private readonly RememberedCart $rememberedCart,
        private readonly CheckoutHelper $checkoutHelper
    ) {
    }

    /**
     * Takes the customer off a remembered cart; every other cart stays as it is.
     *
     * @param Quote $quote
     * @return void
     * @throws LocalizedException when the store takes no order without an account
     */
    public function handOver(Quote $quote): void
    {
        if (!$this->rememberedCart->isRemembered($quote)) {
            return;
        }
        if (!$this->checkoutHelper->isAllowedGuestCheckout($quote)) {
            throw new LocalizedException(__('Please sign in or create an account to continue.'));
        }
        $billing = $quote->getBillingAddress();
        $quote->addData(array_fill_keys(self::CUSTOMER_FIELDS, null));
        $quote->addData([
            'customer_email' => $billing->getData('email'),
            'customer_firstname' => $billing->getData('firstname'),
            'customer_lastname' => $billing->getData('lastname'),
            'customer_group_id' => GroupInterface::NOT_LOGGED_IN_ID,
            'checkout_method' => null,
            'is_persistent' => 0,
        ]);
        // Core writes the id of the customer the quote already loaded into the order.
        $customer = $quote->getCustomer();
        if ($customer instanceof CustomerInterface) {
            // @phpstan-ignore argument.type (documented as int, core clears it with null too)
            $customer->setId(null);
        }
        foreach ($quote->getAllAddresses() as $address) {
            $address->addData(['customer_id' => null, 'customer_address_id' => null, 'save_in_address_book' => 0]);
        }
    }
}
