<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Model\Checkout;

use Magento\Framework\Exception\NoSuchEntityException;
use Magento\InventoryInStorePickupApi\Api\Data\PickupLocationInterface;
use Magento\InventoryInStorePickupApi\Model\GetPickupLocationInterface;
use Magento\InventorySalesApi\Api\Data\SalesChannelInterface;
use Psr\Log\LoggerInterface;

/**
 * The pickup location a quote or an order names, read for the website it
 * was placed on. A location that no longer exists (a deleted source, a source
 * that stopped being a pickup location or left the website's stock) is null,
 * not an error.
 */
class SelectedLocation
{
    /**
     * @param GetPickupLocationInterface $getPickupLocation
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly GetPickupLocationInterface $getPickupLocation,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The location, null when it is gone.
     *
     * @param string $code
     * @param string $websiteCode
     * @return PickupLocationInterface|null
     */
    public function get(string $code, string $websiteCode): ?PickupLocationInterface
    {
        if ($code === '' || $websiteCode === '') {
            return null;
        }
        try {
            return $this->getPickupLocation->execute($code, SalesChannelInterface::TYPE_WEBSITE, $websiteCode);
        } catch (NoSuchEntityException $e) {
            $this->logger->debug('Hyperion store pickup: the selected pickup location is gone', [
                'pickup_location_code' => $code,
                'website' => $websiteCode,
            ]);
            return null;
        }
    }
}
