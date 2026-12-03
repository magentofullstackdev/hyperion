<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Model\Config\Source;

use Magento\Framework\Data\OptionSourceInterface;

/**
 * Whose name the shipping address of a pickup order carries
 * (`hyperion_checkout/store_pickup/name_on_address`).
 */
class NameOnAddress implements OptionSourceInterface
{
    /** The shopper who collects the order: name and telephone of the shopper. */
    public const COLLECTOR = 'collector';

    /** The store: first name = the location name, last name = "Store", as the default Magento checkout does. */
    public const STORE = 'store';

    /**
     * @inheritdoc
     *
     * @return array<int, array{value: string, label: \Magento\Framework\Phrase}>
     */
    public function toOptionArray(): array
    {
        return [
            ['value' => self::COLLECTOR, 'label' => __('The person who collects the order')],
            ['value' => self::STORE, 'label' => __('The store')],
        ];
    }
}
