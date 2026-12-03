<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Model\Availability;

use Magento\Framework\Api\SearchCriteriaBuilder;
use Magento\InventoryApi\Api\Data\SourceItemInterface;
use Magento\InventoryApi\Api\SourceItemRepositoryInterface;
use Magento\InventoryConfigurationApi\Api\Data\StockItemConfigurationInterface;
use Magento\InventoryConfigurationApi\Api\GetStockItemConfigurationInterface;
use Psr\Log\LoggerInterface;

/**
 * Whether pickup locations (MSI sources) can hand over the requested
 * quantities of a cart.
 *
 * A SKU is available at a source when the source has a source item for it
 * and either that item is in stock with a quantity that covers the request,
 * or the stock item configuration of the sales channel's stock allows
 * backorders (or does not manage stock). A source without a source item for
 * the SKU does not carry it: unavailable there, backorders or not.
 *
 * The source items of every location and SKU of one search are read in ONE
 * query. Reservations are kept per stock, not per source, so the quantity is
 * the source's own quantity: the answer tells what a store holds, not a
 * promise the order will be fulfilled from it.
 */
class LocationAvailability
{
    /** Every requested SKU is available. */
    public const ALL = 'all';

    /** Some of the requested SKUs are available. */
    public const PARTIAL = 'partial';

    /** None of the requested SKUs is available. */
    public const NONE = 'none';

    /**
     * @param SourceItemRepositoryInterface $sourceItemRepository
     * @param SearchCriteriaBuilder $searchCriteriaBuilder
     * @param GetStockItemConfigurationInterface $getStockItemConfiguration
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly SourceItemRepositoryInterface $sourceItemRepository,
        private readonly SearchCriteriaBuilder $searchCriteriaBuilder,
        private readonly GetStockItemConfigurationInterface $getStockItemConfiguration,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The verdict per source code.
     *
     * @param string[] $sourceCodes
     * @param array<string, float> $skuQty requested quantity per SKU
     * @param int $stockId the stock of the sales channel the search was made for
     * @return array<string, array{availability: string, unavailable_skus: string[]}>
     */
    public function forSources(array $sourceCodes, array $skuQty, int $stockId): array
    {
        $sourceCodes = array_values(array_unique(array_filter(
            array_map('strval', $sourceCodes),
            static fn (string $code): bool => $code !== ''
        )));
        if ($sourceCodes === [] || $skuQty === []) {
            return [];
        }

        $items = $this->sourceItems($sourceCodes, array_map('strval', array_keys($skuQty)));
        $backorders = [];
        $result = [];
        foreach ($sourceCodes as $sourceCode) {
            $unavailable = [];
            foreach ($skuQty as $sku => $qty) {
                $sku = (string) $sku;
                $item = $items[$sourceCode][self::key($sku)] ?? null;
                if ($item === null) {
                    $unavailable[] = $sku;
                    continue;
                }
                if ($item->getStatus() === SourceItemInterface::STATUS_IN_STOCK
                    && (float) $item->getQuantity() >= (float) $qty
                ) {
                    continue;
                }
                $backorders[$sku] ??= $this->allowsBackorders($sku, $stockId);
                if (!$backorders[$sku]) {
                    $unavailable[] = $sku;
                }
            }
            $result[$sourceCode] = [
                'availability' => $this->verdict(count($unavailable), count($skuQty)),
                'unavailable_skus' => $unavailable,
            ];
        }
        return $result;
    }

    /**
     * The source items of the sources and SKUs, by source code and lower case SKU.
     *
     * @param string[] $sourceCodes
     * @param string[] $skus
     * @return array<string, array<string, SourceItemInterface>>
     */
    private function sourceItems(array $sourceCodes, array $skus): array
    {
        $this->searchCriteriaBuilder->addFilter(SourceItemInterface::SOURCE_CODE, $sourceCodes, 'in');
        $this->searchCriteriaBuilder->addFilter(SourceItemInterface::SKU, $skus, 'in');
        $criteria = $this->searchCriteriaBuilder->create();

        $items = [];
        foreach ($this->sourceItemRepository->getList($criteria)->getItems() as $item) {
            $items[(string) $item->getSourceCode()][self::key((string) $item->getSku())] = $item;
        }
        return $items;
    }

    /**
     * Whether the stock item configuration lets the SKU be sold without quantity.
     *
     * @param string $sku
     * @param int $stockId
     * @return bool
     */
    private function allowsBackorders(string $sku, int $stockId): bool
    {
        try {
            $configuration = $this->getStockItemConfiguration->execute($sku, $stockId);
        } catch (\Throwable $e) {
            $this->logger->debug('Hyperion store pickup: no stock item configuration, backorders not assumed', [
                'sku' => $sku,
                'stock_id' => $stockId,
                'exception' => $e,
            ]);
            return false;
        }
        return !$configuration->isManageStock()
            || $configuration->getBackorders() !== StockItemConfigurationInterface::BACKORDERS_NO;
    }

    /**
     * @param int $unavailable
     * @param int $requested
     * @return string
     */
    private function verdict(int $unavailable, int $requested): string
    {
        if ($unavailable === 0) {
            return self::ALL;
        }
        return $unavailable >= $requested ? self::NONE : self::PARTIAL;
    }

    /**
     * SKUs compare without case, like the catalog and the inventory tables.
     *
     * @param string $sku
     * @return string
     */
    private static function key(string $sku): string
    {
        return mb_strtolower($sku);
    }
}
