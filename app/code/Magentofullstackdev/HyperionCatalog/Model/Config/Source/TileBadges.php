<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Model\Config\Source;

use Magento\Framework\Data\OptionSourceInterface;
use Magentofullstackdev\HyperionCatalog\ViewModel\TileBadges as Badges;

/**
 * Badge kinds a product tile may show (`hyperion/catalog/tile_badges`, stored
 * as a comma separated list of the values).
 */
class TileBadges implements OptionSourceInterface
{
    /**
     * @return array<int, array{value: string, label: \Magento\Framework\Phrase}>
     */
    public function toOptionArray(): array
    {
        return [
            ['value' => Badges::TYPE_NEW, 'label' => __('New')],
            ['value' => Badges::TYPE_SALE, 'label' => __('On sale')],
            ['value' => Badges::TYPE_LOW_STOCK, 'label' => __('Low stock')],
        ];
    }
}
