<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Test\Unit\Model\Availability;

use Magento\Framework\Api\SearchCriteriaBuilder;
use Magento\Framework\Api\SearchCriteriaInterface;
use Magento\InventoryApi\Api\Data\SourceItemInterface;
use Magento\InventoryApi\Api\Data\SourceItemSearchResultsInterface;
use Magento\InventoryApi\Api\SourceItemRepositoryInterface;
use Magento\InventoryConfigurationApi\Api\Data\StockItemConfigurationInterface;
use Magento\InventoryConfigurationApi\Api\GetStockItemConfigurationInterface;
use Magentofullstackdev\HyperionStorePickup\Model\Availability\LocationAvailability;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionStorePickup\Model\Availability\LocationAvailability
 */
class LocationAvailabilityTest extends TestCase
{
    public function testAQuantityCoveredByAnInStockItemIsAvailable(): void
    {
        $availability = $this->availability([$this->item('milano', 'MB01', 5.0, 1)]);

        self::assertSame(
            ['milano' => ['availability' => 'all', 'unavailable_skus' => []]],
            $availability->forSources(['milano'], ['MB01' => 2.0], 1)
        );
    }

    public function testAShortQuantityIsUnavailableWithoutBackorders(): void
    {
        $availability = $this->availability(
            [$this->item('milano', 'MB01', 1.0, 1), $this->item('milano', 'MB02', 9.0, 1)],
            ['MB01' => $this->configuration(true, StockItemConfigurationInterface::BACKORDERS_NO)]
        );

        self::assertSame(
            ['milano' => ['availability' => 'partial', 'unavailable_skus' => ['MB01']]],
            $availability->forSources(['milano'], ['MB01' => 2.0, 'MB02' => 1.0], 1)
        );
    }

    public function testAnOutOfStockItemIsUnavailable(): void
    {
        $availability = $this->availability(
            [$this->item('milano', 'MB01', 10.0, 0)],
            ['MB01' => $this->configuration(true, StockItemConfigurationInterface::BACKORDERS_NO)]
        );

        self::assertSame(
            ['milano' => ['availability' => 'none', 'unavailable_skus' => ['MB01']]],
            $availability->forSources(['milano'], ['MB01' => 1.0], 1)
        );
    }

    public function testBackordersMakeAShortItemAvailable(): void
    {
        $availability = $this->availability(
            [$this->item('milano', 'MB01', 0.0, 1)],
            ['MB01' => $this->configuration(true, StockItemConfigurationInterface::BACKORDERS_YES_NONOTIFY)]
        );

        self::assertSame('all', $availability->forSources(['milano'], ['MB01' => 3.0], 1)['milano']['availability']);
    }

    public function testAnItemWhoseStockIsNotManagedIsAvailable(): void
    {
        $availability = $this->availability(
            [$this->item('milano', 'MB01', 0.0, 0)],
            ['MB01' => $this->configuration(false, StockItemConfigurationInterface::BACKORDERS_NO)]
        );

        self::assertSame('all', $availability->forSources(['milano'], ['MB01' => 1.0], 1)['milano']['availability']);
    }

    public function testASourceWithoutTheSourceItemDoesNotCarryTheSku(): void
    {
        $availability = $this->availability(
            [$this->item('milano', 'MB01', 5.0, 1)],
            ['MB01' => $this->configuration(true, StockItemConfigurationInterface::BACKORDERS_YES_NOTIFY)]
        );

        self::assertSame(
            [
                'milano' => ['availability' => 'all', 'unavailable_skus' => []],
                'roma' => ['availability' => 'none', 'unavailable_skus' => ['MB01']],
            ],
            $availability->forSources(['milano', 'roma'], ['MB01' => 1.0], 1)
        );
    }

    public function testSkusMatchWithoutCase(): void
    {
        $availability = $this->availability([$this->item('milano', 'mb01', 5.0, 1)]);

        self::assertSame('all', $availability->forSources(['milano'], ['MB01' => 1.0], 1)['milano']['availability']);
    }

    public function testEverySourceAndSkuAreReadInOneQuery(): void
    {
        $results = $this->createStub(SourceItemSearchResultsInterface::class);
        $results->method('getItems')->willReturn([]);
        $repository = $this->createMock(SourceItemRepositoryInterface::class);
        $repository->expects(self::once())->method('getList')->willReturn($results);
        $builder = $this->createMock(SearchCriteriaBuilder::class);
        $builder->expects(self::exactly(2))->method('addFilter')->willReturnCallback(
            function (string $field, array $values, string $condition) use ($builder) {
                self::assertSame('in', $condition);
                self::assertSame(
                    $field === 'source_code' ? ['milano', 'roma'] : ['MB01', 'MB02'],
                    $values
                );
                return $builder;
            }
        );
        $builder->expects(self::once())->method('create')->willReturn($this->createStub(SearchCriteriaInterface::class));

        $availability = new LocationAvailability(
            $repository,
            $builder,
            $this->createStub(GetStockItemConfigurationInterface::class),
            $this->createStub(LoggerInterface::class)
        );

        $verdicts = $availability->forSources(['milano', 'roma'], ['MB01' => 1.0, 'MB02' => 1.0], 1);
        self::assertSame(['milano', 'roma'], array_keys($verdicts));
    }

    public function testNothingIsReadWithoutSourcesOrSkus(): void
    {
        $repository = $this->createMock(SourceItemRepositoryInterface::class);
        $repository->expects(self::never())->method('getList');
        $availability = new LocationAvailability(
            $repository,
            $this->createStub(SearchCriteriaBuilder::class),
            $this->createStub(GetStockItemConfigurationInterface::class),
            $this->createStub(LoggerInterface::class)
        );

        self::assertSame([], $availability->forSources([], ['MB01' => 1.0], 1));
        self::assertSame([], $availability->forSources(['milano'], [], 1));
    }

    /**
     * @param SourceItemInterface[] $items
     * @param array<string, StockItemConfigurationInterface> $configurations
     */
    private function availability(array $items, array $configurations = []): LocationAvailability
    {
        $results = $this->createStub(SourceItemSearchResultsInterface::class);
        $results->method('getItems')->willReturn($items);
        $repository = $this->createStub(SourceItemRepositoryInterface::class);
        $repository->method('getList')->willReturn($results);
        $builder = $this->createStub(SearchCriteriaBuilder::class);
        $builder->method('create')->willReturn($this->createStub(SearchCriteriaInterface::class));
        $getConfiguration = $this->createStub(GetStockItemConfigurationInterface::class);
        $getConfiguration->method('execute')->willReturnCallback(
            static function (string $sku) use ($configurations): StockItemConfigurationInterface {
                if (!isset($configurations[$sku])) {
                    throw new \RuntimeException('not assigned');
                }
                return $configurations[$sku];
            }
        );
        return new LocationAvailability(
            $repository,
            $builder,
            $getConfiguration,
            $this->createStub(LoggerInterface::class)
        );
    }

    private function item(string $source, string $sku, float $quantity, int $status): SourceItemInterface
    {
        $item = $this->createStub(SourceItemInterface::class);
        $item->method('getSourceCode')->willReturn($source);
        $item->method('getSku')->willReturn($sku);
        $item->method('getQuantity')->willReturn($quantity);
        $item->method('getStatus')->willReturn($status);
        return $item;
    }

    private function configuration(bool $manageStock, int $backorders): StockItemConfigurationInterface
    {
        $configuration = $this->createStub(StockItemConfigurationInterface::class);
        $configuration->method('isManageStock')->willReturn($manageStock);
        $configuration->method('getBackorders')->willReturn($backorders);
        return $configuration;
    }
}
