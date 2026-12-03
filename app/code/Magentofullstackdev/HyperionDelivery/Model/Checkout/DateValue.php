<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model\Checkout;

use Magento\Quote\Api\Data\CartInterface;
use Magentofullstackdev\HyperionCheckout\Api\ShippingExtensionValueProviderInterface;
use Magentofullstackdev\HyperionDelivery\Model\Config;
use Magentofullstackdev\HyperionDelivery\Model\DateFormatter;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\QuoteDelivery;

/**
 * The stored date and slot of the quote for the `delivery-date` kit:
 * `information` (`hyperion_delivery_date`, `hyperion_delivery_slot`) and a
 * `summary` line, null when the quote holds no date. The kit itself drops
 * a restored date its method no longer offers.
 */
class DateValue implements ShippingExtensionValueProviderInterface
{
    /**
     * @param QuoteDelivery $quoteDelivery
     * @param DateFormatter $dateFormatter
     * @param Config $config
     */
    public function __construct(
        private readonly QuoteDelivery $quoteDelivery,
        private readonly DateFormatter $dateFormatter,
        private readonly Config $config
    ) {
    }

    /**
     * @inheritDoc
     */
    public function getValue(CartInterface $quote): ?array
    {
        $row = $this->quoteDelivery->load((int) $quote->getId());
        $date = $row['delivery_date'] ?? null;
        if ($row === null || $date === null) {
            return null;
        }
        $line = $this->dateFormatter->format($date, $this->config->getLocale((int) $quote->getStoreId()));
        if ($row['slot_label'] !== null) {
            $line .= ', ' . $row['slot_label'];
        }
        return [
            'information' => [
                'hyperion_delivery_date' => $date,
                'hyperion_delivery_slot' => (string) $row['slot_code'],
            ],
            'summary' => [
                'label' => (string) __('Delivery date'),
                'lines' => [$line],
            ],
        ];
    }
}
