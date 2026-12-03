<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Model\Config\Source;

use Magento\Framework\Data\OptionSourceInterface;

/**
 * The unit the pickup search prints distances in
 * (`hyperion_checkout/store_pickup/distance_unit`).
 */
class DistanceUnit implements OptionSourceInterface
{
    /** Miles for the en_US and en_GB locales, kilometers otherwise. */
    public const AUTO = 'auto';

    public const KILOMETERS = 'km';

    public const MILES = 'mi';

    /**
     * @inheritdoc
     *
     * @return array<int, array{value: string, label: \Magento\Framework\Phrase}>
     */
    public function toOptionArray(): array
    {
        return [
            ['value' => self::AUTO, 'label' => __('Automatic (from the store locale)')],
            ['value' => self::KILOMETERS, 'label' => __('Kilometers')],
            ['value' => self::MILES, 'label' => __('Miles')],
        ];
    }
}
