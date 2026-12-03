<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Plugin;

use Magento\InventoryInStorePickupApi\Api\Data\PickupLocationInterface;
use Magento\InventoryInStorePickupApi\Api\Data\SearchRequest\ProductInfoInterface;
use Magento\InventoryInStorePickupApi\Api\Data\SearchRequestInterface;
use Magento\InventoryInStorePickupApi\Api\Data\SearchResultInterface;
use Magento\InventoryInStorePickupApi\Api\GetPickupLocationsInterface;
use Magento\InventorySalesApi\Api\StockResolverInterface;
use Magentofullstackdev\HyperionStorePickup\Model\Availability\LocationAvailability;
use Magentofullstackdev\HyperionStorePickup\Model\Config;
use Magentofullstackdev\HyperionStorePickup\Model\Search\LocationExtension;
use Psr\Log\LoggerInterface;

/**
 * Adds `hyperion_availability` (`all`, `partial`, `none`) and
 * `hyperion_unavailable_skus` to the locations of a search that sends the
 * cart's quantities (`productsInfo[].extensionAttributes.hyperionQty`).
 *
 * Core's `productsInfo` filter keeps the sources that have a source item for
 * every SKU, whatever its quantity; this plugin adds the stock meaning
 * (`Model\Availability\LocationAvailability`). It acts only while
 * `hyperion_checkout/store_pickup/show_availability` is on and at least one
 * entry carries a quantity (an entry without one counts as 1). The route is
 * anonymous, so the work is bounded: at most 50 `productsInfo` entries are
 * read and at most 50 locations receive the attributes. The plugin never
 * fails the search: an error is logged and the answer returned.
 */
class AddAvailabilityToPickupLocations
{
    public const MAX_PRODUCTS = 50;

    /**
     * @param Config $config
     * @param LocationAvailability $availability
     * @param StockResolverInterface $stockResolver
     * @param LocationExtension $locationExtension
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly Config $config,
        private readonly LocationAvailability $availability,
        private readonly StockResolverInterface $stockResolver,
        private readonly LocationExtension $locationExtension,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Sets the availability of each returned location.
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
            if (!$this->config->isAvailabilityShown()) {
                return $result;
            }
            $skuQty = $this->requestedQuantities($searchRequest);
            if ($skuQty === []) {
                return $result;
            }
            $locations = [];
            foreach (array_slice($result->getItems(), 0, LocationExtension::MAX_ITEMS) as $location) {
                if ($location instanceof PickupLocationInterface) {
                    $locations[] = $location;
                }
            }
            if ($locations === []) {
                return $result;
            }
            $stockId = (int) $this->stockResolver
                ->execute($searchRequest->getScopeType(), $searchRequest->getScopeCode())
                ->getStockId();
            $verdicts = $this->availability->forSources(
                array_map(static fn (PickupLocationInterface $l): string => $l->getPickupLocationCode(), $locations),
                $skuQty,
                $stockId
            );
            foreach ($locations as $location) {
                $verdict = $verdicts[$location->getPickupLocationCode()] ?? null;
                if ($verdict === null) {
                    continue;
                }
                $extension = $this->locationExtension->of($location);
                $extension->setHyperionAvailability($verdict['availability']);
                $extension->setHyperionUnavailableSkus($verdict['unavailable_skus']);
            }
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion store pickup: the availability of a pickup search was not added', [
                'exception' => $e,
            ]);
        }
        return $result;
    }

    /**
     * The requested quantity per SKU, empty when no entry carries a quantity.
     *
     * @param SearchRequestInterface $searchRequest
     * @return array<string, float>
     */
    private function requestedQuantities(SearchRequestInterface $searchRequest): array
    {
        $productsInfo = $searchRequest->getExtensionAttributes()?->getProductsInfo();
        if (!is_array($productsInfo) || $productsInfo === []) {
            return [];
        }
        $withQuantity = false;
        $quantities = [];
        $names = [];
        foreach (array_slice($productsInfo, 0, self::MAX_PRODUCTS) as $productInfo) {
            if (!$productInfo instanceof ProductInfoInterface) {
                continue;
            }
            $sku = trim($productInfo->getSku());
            if ($sku === '') {
                continue;
            }
            $qty = $productInfo->getExtensionAttributes()?->getHyperionQty();
            if (is_numeric($qty)) {
                $withQuantity = true;
            }
            $qty = is_numeric($qty) && (float) $qty > 0 ? (float) $qty : 1.0;
            $key = mb_strtolower($sku);
            $names[$key] ??= $sku;
            $quantities[$names[$key]] = ($quantities[$names[$key]] ?? 0.0) + $qty;
        }
        return $withQuantity ? $quantities : [];
    }
}
