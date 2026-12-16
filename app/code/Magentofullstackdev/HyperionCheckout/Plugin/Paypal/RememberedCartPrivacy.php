<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Plugin\Paypal;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\Exception\LocalizedException;
use Magento\Quote\Model\Quote\Address;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedOrder;

/**
 * Keeps a remembered customer's identity and address out of a PayPal Express
 * payment that a visitor who is not signed in starts.
 *
 * A cart that Persistent Shopping Cart restored belongs to the customer and
 * carries the customer's address. Core's checkout model
 * (`Magento\Paypal\Model\Express\Checkout`) assigns the customer of the
 * session to the payment, also when that session is only remembered, and
 * sends the shipping address of the cart to PayPal, which shows it in its
 * window to whoever uses the device.
 *
 * For such a cart:
 *
 * - the customer is not assigned, so the payment is a guest's;
 * - before the payment starts, the addresses lose what identifies the
 *   customer. From a button of the cart page or the mini-cart every address
 *   does: the visitor has typed none, and PayPal's answer brings the buyer's
 *   own. From the payment step of the checkout only an address that comes from
 *   the customer's address book does: there the visitor has typed one.
 *   The country, region and postcode stay, so the totals the visitor saw do
 *   not change; without a street core sends no address;
 * - the order belongs to the buyer, as a guest (`RememberedOrder`).
 *
 * A signed-in customer and a guest with a cart of their own keep core's flow.
 * Magento_Paypal is optional, so no type of it is named here. A failure is
 * not caught: the controller answers it as a payment that could not start,
 * which is right when the address cannot be withheld.
 */
class RememberedCartPrivacy
{
    /** The fields of a quote address that say who the customer is and where. */
    public const PERSONAL_FIELDS = [
        'customer_address_id',
        'email',
        'prefix',
        'firstname',
        'middlename',
        'lastname',
        'suffix',
        'company',
        'street',
        'city',
        'telephone',
        'fax',
        'vat_id',
    ];

    /**
     * @param CustomerSession $customerSession
     * @param CheckoutSession $checkoutSession
     * @param RememberedCart $rememberedCart
     * @param RememberedOrder $rememberedOrder
     */
    public function __construct(
        private readonly CustomerSession $customerSession,
        private readonly CheckoutSession $checkoutSession,
        private readonly RememberedCart $rememberedCart,
        private readonly RememberedOrder $rememberedOrder
    ) {
    }

    /**
     * Assigns the customer to the payment only while the session is signed in.
     *
     * @param object $subject
     * @param callable $proceed
     * @param mixed ...$arguments customer, billing address, shipping address
     * @return mixed
     */
    public function aroundSetCustomerWithAddressChange($subject, callable $proceed, ...$arguments)
    {
        return $this->customerSession->isLoggedIn() ? $proceed(...$arguments) : $subject;
    }

    /**
     * Withholds the customer's addresses of a remembered cart.
     *
     * @param object $subject
     * @param string $returnUrl
     * @param string $cancelUrl
     * @param mixed $button set when the payment starts outside the checkout page
     * @return null
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function beforeStart($subject, $returnUrl, $cancelUrl, $button = null)
    {
        $quote = $this->checkoutSession->getQuote();
        if (!$this->rememberedCart->isRemembered($quote)) {
            return null;
        }
        foreach ($quote->getAllAddresses() as $address) {
            if ($address instanceof Address
                && (!empty($button) || (int) $address->getData('customer_address_id') > 0)
            ) {
                $address->addData(array_fill_keys(self::PERSONAL_FIELDS, null));
            }
        }

        return null;
    }

    /**
     * Makes the order of a remembered cart the buyer's, as a guest.
     *
     * @param object $subject
     * @return null
     * @throws LocalizedException when the store takes no order without an account
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function beforePlace($subject)
    {
        $this->rememberedOrder->handOver($this->checkoutSession->getQuote());

        return null;
    }
}
