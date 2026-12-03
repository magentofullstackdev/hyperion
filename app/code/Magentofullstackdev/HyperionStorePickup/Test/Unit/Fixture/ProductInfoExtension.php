<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Test\Unit\Fixture;

use Magento\InventoryInStorePickupApi\Api\Data\SearchRequest\ProductInfoExtensionInterface;

/**
 * Product info extension attributes of a pickup search request, with the
 * accessors etc/extension_attributes.xml adds to the generated interface
 * (same signatures as the generated ones, so the class loads before and
 * after the code generation).
 */
class ProductInfoExtension implements ProductInfoExtensionInterface
{
    /**
     * @param float|null $qty
     */
    public function __construct(
        private $qty = null
    ) {
    }

    /**
     * @return float|null
     */
    public function getHyperionQty()
    {
        return $this->qty;
    }

    /**
     * @param float $hyperionQty
     * @return $this
     */
    public function setHyperionQty($hyperionQty)
    {
        $this->qty = $hyperionQty;
        return $this;
    }
}
