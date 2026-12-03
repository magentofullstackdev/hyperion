<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model\Checkout;

use Magento\Quote\Api\Data\CartInterface;
use Magentofullstackdev\HyperionCheckout\Api\ShippingExtensionValueProviderInterface;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\QuoteDelivery;

/**
 * The stored note and safe place flag of the quote for the `delivery-note`
 * kit (`information`: `hyperion_courier_note`, `hyperion_leave_safe`), null
 * when the quote holds neither.
 */
class NoteValue implements ShippingExtensionValueProviderInterface
{
    /**
     * @param QuoteDelivery $quoteDelivery
     */
    public function __construct(private readonly QuoteDelivery $quoteDelivery)
    {
    }

    /**
     * @inheritDoc
     */
    public function getValue(CartInterface $quote): ?array
    {
        $row = $this->quoteDelivery->load((int) $quote->getId());
        if ($row === null || ($row['courier_note'] === null && $row['leave_safe'] === 0)) {
            return null;
        }
        return [
            'information' => [
                'hyperion_courier_note' => (string) $row['courier_note'],
                'hyperion_leave_safe' => $row['leave_safe'] === 1,
            ],
        ];
    }
}
