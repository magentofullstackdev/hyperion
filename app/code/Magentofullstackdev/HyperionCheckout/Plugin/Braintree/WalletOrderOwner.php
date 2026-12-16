<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Plugin\Braintree;

use Magento\Framework\Exception\LocalizedException;
use Magento\Quote\Model\Quote;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedOrder;

/**
 * The order of the Braintree PayPal and Google Pay review pages belongs to
 * the buyer when the cart is a remembered customer's (`RememberedOrder`).
 *
 * Declared in `etc/frontend/di.xml`, by name, on
 * `PayPal\Braintree\Model\Paypal\Helper\OrderPlace`, which both place order
 * actions call: the module is optional. A refusal is the action's own error
 * message on the cart page.
 */
class WalletOrderOwner
{
    /**
     * @param RememberedOrder $rememberedOrder
     */
    public function __construct(private readonly RememberedOrder $rememberedOrder)
    {
    }

    /**
     * @param object $subject
     * @param mixed $quote
     * @return null
     * @throws LocalizedException
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function beforeExecute(object $subject, mixed $quote)
    {
        if ($quote instanceof Quote) {
            $this->rememberedOrder->handOver($quote);
        }

        return null;
    }
}
