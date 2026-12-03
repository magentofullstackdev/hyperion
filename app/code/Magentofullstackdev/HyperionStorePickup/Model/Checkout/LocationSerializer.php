<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Model\Checkout;

use Magento\Framework\Reflection\DataObjectProcessor;
use Magento\InventoryInStorePickupApi\Api\Data\PickupLocationInterface;

/**
 * A pickup location as the checkout receives it: the same keys as an item
 * of the REST search answer (`pickup_location_code`, `name`, `street`,
 * `latitude`, `extension_attributes`...), and the plain text lines of its
 * summary.
 */
class LocationSerializer
{
    /**
     * @param DataObjectProcessor $dataObjectProcessor
     */
    public function __construct(
        private readonly DataObjectProcessor $dataObjectProcessor
    ) {
    }

    /**
     * The location record, keyed like the REST item.
     *
     * @param PickupLocationInterface $location
     * @return array<string, mixed>
     */
    public function toArray(PickupLocationInterface $location): array
    {
        return $this->dataObjectProcessor->buildOutputDataArray($location, PickupLocationInterface::class);
    }

    /**
     * Name, street and "postcode city", the empty ones left out.
     *
     * @param PickupLocationInterface $location
     * @return string[]
     */
    public function summaryLines(PickupLocationInterface $location): array
    {
        $street = implode(', ', array_filter(
            array_map('trim', preg_split('/\R/', (string) $location->getStreet()) ?: []),
            static fn (string $line): bool => $line !== ''
        ));
        $lines = [
            trim((string) $location->getName()),
            $street,
            trim((string) $location->getPostcode() . ' ' . (string) $location->getCity()),
        ];
        return array_values(array_filter($lines, static fn (string $line): bool => $line !== ''));
    }
}
