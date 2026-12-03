<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Model\Search;

use Magento\InventoryInStorePickupApi\Api\Data\PickupLocationExtensionFactory;
use Magento\InventoryInStorePickupApi\Api\Data\PickupLocationExtensionInterface;
use Magento\InventoryInStorePickupApi\Api\Data\PickupLocationInterface;

/**
 * The extension attributes object of a pickup location, created and attached
 * when the location has none yet (core's locations start without one).
 */
class LocationExtension
{
    /** Locations of one answer that receive the Hyperion extension attributes; the rest are left untouched. */
    public const MAX_ITEMS = 50;

    /**
     * @param PickupLocationExtensionFactory $extensionFactory
     */
    public function __construct(
        private readonly PickupLocationExtensionFactory $extensionFactory
    ) {
    }

    /**
     * The extension attributes of the location, attached to it.
     *
     * @param PickupLocationInterface $location
     * @return PickupLocationExtensionInterface
     */
    public function of(PickupLocationInterface $location): PickupLocationExtensionInterface
    {
        $extension = $location->getExtensionAttributes();
        if ($extension === null) {
            $extension = $this->extensionFactory->create();
            $location->setExtensionAttributes($extension);
        }
        return $extension;
    }
}
