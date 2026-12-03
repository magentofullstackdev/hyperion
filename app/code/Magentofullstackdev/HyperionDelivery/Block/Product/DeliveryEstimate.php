<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Block\Product;

use Magento\Framework\DataObject\IdentityInterface;
use Magento\Framework\View\Element\Template;

/**
 * The block of the product page delivery estimate. A plain template block
 * whose only addition is its cache tag: the page cache collects tags from
 * the `IdentityInterface` blocks of the layout, so every product page
 * carries `hyperion_delivery_estimate` and a save of the delivery settings
 * purges them (`Observer\FlushEstimateCache`). The tag is present while
 * the estimate is off too, so switching it on reaches the cached pages.
 */
class DeliveryEstimate extends Template implements IdentityInterface
{
    public const CACHE_TAG = 'hyperion_delivery_estimate';

    /**
     * @inheritDoc
     */
    public function getIdentities()
    {
        return [self::CACHE_TAG];
    }
}
