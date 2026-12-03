<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Test\Unit\Fixture;

use Magento\InventoryInStorePickupApi\Api\Data\PickupLocationExtensionInterface;

/**
 * Pickup location extension attributes that keep what is set, with the
 * accessors etc/extension_attributes.xml adds to the generated interface
 * (same signatures as the generated ones, so the class loads before and
 * after the code generation).
 */
class PickupLocationExtension implements PickupLocationExtensionInterface
{
    /** @var float|null */
    private $distanceKm;

    /** @var string|null */
    private $availability;

    /** @var string[]|null */
    private $unavailableSkus;

    /**
     * @return float|null
     */
    public function getHyperionDistanceKm()
    {
        return $this->distanceKm;
    }

    /**
     * @param float $hyperionDistanceKm
     * @return $this
     */
    public function setHyperionDistanceKm($hyperionDistanceKm)
    {
        $this->distanceKm = $hyperionDistanceKm;
        return $this;
    }

    /**
     * @return string|null
     */
    public function getHyperionAvailability()
    {
        return $this->availability;
    }

    /**
     * @param string $hyperionAvailability
     * @return $this
     */
    public function setHyperionAvailability($hyperionAvailability)
    {
        $this->availability = $hyperionAvailability;
        return $this;
    }

    /**
     * @return string[]|null
     */
    public function getHyperionUnavailableSkus()
    {
        return $this->unavailableSkus;
    }

    /**
     * @param string[] $hyperionUnavailableSkus
     * @return $this
     */
    public function setHyperionUnavailableSkus($hyperionUnavailableSkus)
    {
        $this->unavailableSkus = $hyperionUnavailableSkus;
        return $this;
    }
}
