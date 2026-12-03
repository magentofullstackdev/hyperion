<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Plugin;

use Magento\InventoryInStorePickup\Model\SearchRequest\Area\GetDistanceToSources;
use Magento\InventoryInStorePickupApi\Api\Data\SearchRequestInterface;
use Magento\InventoryInStorePickupApi\Api\Data\SearchResultInterface;
use Magento\InventoryInStorePickupApi\Api\GetPickupLocationsInterface;
use Magentofullstackdev\HyperionStorePickup\Model\Search\LocationExtension;
use Psr\Log\LoggerInterface;

/**
 * Adds `hyperion_distance_km` (kilometers, one decimal) to every location of
 * an area search, so the storefront can print the distance core sorted by.
 *
 * The distances come from core's `GetDistanceToSources`, which already ran
 * for the search and keeps its answer per radius and term on its shared
 * instance: no second geocoding call. A search without an area gets nothing;
 * a location missing from the map (outside the radius) gets nothing. The
 * plugin never fails the search: an error is logged and the answer returned
 * as it was.
 */
class AddDistanceToPickupLocations
{
    /**
     * @param GetDistanceToSources $getDistanceToSources
     * @param LocationExtension $locationExtension
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly GetDistanceToSources $getDistanceToSources,
        private readonly LocationExtension $locationExtension,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Sets the distance of each returned location.
     *
     * @param GetPickupLocationsInterface $subject
     * @param SearchResultInterface $result
     * @param SearchRequestInterface $searchRequest
     * @return SearchResultInterface
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterExecute(
        GetPickupLocationsInterface $subject,
        SearchResultInterface $result,
        SearchRequestInterface $searchRequest
    ): SearchResultInterface {
        try {
            $area = $searchRequest->getArea();
            if ($area === null) {
                return $result;
            }
            $distances = $this->getDistanceToSources->execute($area);
            if ($distances === []) {
                return $result;
            }
            foreach (array_slice($result->getItems(), 0, LocationExtension::MAX_ITEMS) as $location) {
                $code = $location->getPickupLocationCode();
                if (!isset($distances[$code])) {
                    continue;
                }
                $this->locationExtension->of($location)->setHyperionDistanceKm(round((float) $distances[$code], 1));
            }
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion store pickup: the distances of a pickup search were not added', [
                'exception' => $e,
            ]);
        }
        return $result;
    }
}
