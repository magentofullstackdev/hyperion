<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Cart;

use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\DataObject;
use Magento\Quote\Api\Data\CartInterface;
use Psr\Log\LoggerInterface;

/**
 * Whether a cart is remembered: it belongs to a customer while the session
 * is not signed in, the cart Persistent Shopping Cart restores for a visitor
 * its cookie remembers. What such a cart stores (addresses, the shipping
 * method, the values of the shipping extensions, the estimator's
 * destination) belongs to the customer, not to whoever holds the cookie.
 *
 * The predicate of that state shared by the guest quote and initial state
 * configuration of the checkout (`Model\Checkout\GuestQuoteConfigProvider`,
 * `Model\Checkout\InitialStateConfigProvider`), the shipping extension
 * values (`Model\Shipping\ExtensionPool`) and the cart estimator
 * (`Model\Cart\EstimateDestination`). It fails closed: a cart or a session
 * that cannot be read counts as remembered.
 *
 * Two neighbors ask another question on purpose.
 * `Plugin\Checkout\PersistentCartPrivacy` decides from the persistent
 * session of `Magento_Persistent` (the state in which core prints a
 * remembered customer's quote into the checkout configuration) and reads
 * no quote: while the shopper is not signed in and that session is active
 * it strips core's keys whoever owns the quote, which costs a guest
 * nothing because the checkout reads none of them, and it strips them too
 * when that session cannot be read. `EstimateDestination::isSignedInCart()`
 * is the opposite case, a customer's cart in a signed-in session, which
 * lets the cart estimator compare a destination with the address book.
 */
class RememberedCart
{
    /**
     * @param CustomerSession $customerSession
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly CustomerSession $customerSession,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Whether the cart belongs to a customer while the session is not signed in.
     *
     * @param CartInterface $quote
     * @return bool
     */
    public function isRemembered(CartInterface $quote): bool
    {
        try {
            return $this->customerId($quote) > 0 && !$this->customerSession->isLoggedIn();
        } catch (\Throwable $e) {
            $this->logger->error(
                'Hyperion checkout: the owner of the cart could not be read, its stored data is withheld',
                ['exception' => $e]
            );
            return true;
        }
    }

    /**
     * The customer id of the cart, 0 for a guest's.
     *
     * The quote model is read from its data, which loads nothing.
     *
     * @param CartInterface $quote
     * @return int
     */
    private function customerId(CartInterface $quote): int
    {
        if ($quote instanceof DataObject) {
            return (int) $quote->getData('customer_id');
        }
        return (int) $quote->getCustomer()->getId();
    }
}
