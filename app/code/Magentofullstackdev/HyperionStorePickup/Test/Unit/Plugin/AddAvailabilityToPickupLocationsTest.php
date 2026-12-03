<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Test\Unit\Plugin;

use Magento\InventoryApi\Api\Data\StockInterface;
use Magento\InventoryInStorePickupApi\Api\Data\PickupLocationExtensionFactory;
use Magento\InventoryInStorePickupApi\Api\Data\PickupLocationInterface;
use Magento\InventoryInStorePickupApi\Api\Data\SearchRequest\ProductInfoInterface;
use Magento\InventoryInStorePickupApi\Api\Data\SearchRequestExtensionInterface;
use Magento\InventoryInStorePickupApi\Api\Data\SearchRequestInterface;
use Magento\InventoryInStorePickupApi\Api\Data\SearchResultInterface;
use Magento\InventoryInStorePickupApi\Api\GetPickupLocationsInterface;
use Magento\InventorySalesApi\Api\StockResolverInterface;
use Magentofullstackdev\HyperionStorePickup\Model\Availability\LocationAvailability;
use Magentofullstackdev\HyperionStorePickup\Model\Config;
use Magentofullstackdev\HyperionStorePickup\Model\Search\LocationExtension;
use Magentofullstackdev\HyperionStorePickup\Plugin\AddAvailabilityToPickupLocations;
use Magentofullstackdev\HyperionStorePickup\Test\Unit\Fixture\PickupLocationExtension;
use Magentofullstackdev\HyperionStorePickup\Test\Unit\Fixture\ProductInfoExtension;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionStorePickup\Plugin\AddAvailabilityToPickupLocations
 */
class AddAvailabilityToPickupLocationsTest extends TestCase
{
    /** @var array<string, PickupLocationExtension> extension attributes per location code */
    private array $extensions = [];

    public function testTheSettingOffAddsNothing(): void
    {
        $availability = $this->createMock(LocationAvailability::class);
        $availability->expects(self::never())->method('forSources');

        $this->plugin($availability, false)->afterExecute(
            $this->createStub(GetPickupLocationsInterface::class),
            $this->searchResult([$this->location('milano')]),
            $this->request([['MB01', 1.0]])
        );

        self::assertSame([], $this->attributesSet());
    }

    public function testASearchWithoutQuantitiesAddsNothing(): void
    {
        $availability = $this->createMock(LocationAvailability::class);
        $availability->expects(self::never())->method('forSources');

        $this->plugin($availability)->afterExecute(
            $this->createStub(GetPickupLocationsInterface::class),
            $this->searchResult([$this->location('milano')]),
            $this->request([['MB01', null], ['MB02', null]])
        );

        self::assertSame([], $this->attributesSet());
    }

    public function testTheVerdictOfEachLocationIsSet(): void
    {
        $availability = $this->createMock(LocationAvailability::class);
        $availability->expects(self::once())->method('forSources')
            ->with(['milano', 'roma'], ['MB01' => 3.0, 'MB02' => 1.0], 2)
            ->willReturn([
                'milano' => ['availability' => 'all', 'unavailable_skus' => []],
                'roma' => ['availability' => 'partial', 'unavailable_skus' => ['MB02']],
            ]);

        $this->plugin($availability)->afterExecute(
            $this->createStub(GetPickupLocationsInterface::class),
            $this->searchResult([$this->location('milano'), $this->location('roma')]),
            // The same SKU twice adds up; an entry without a quantity counts as 1.
            $this->request([['MB01', 2.0], ['mb01', 1.0], ['MB02', null]])
        );

        self::assertSame([
            'milano' => ['availability' => 'all', 'unavailable' => []],
            'roma' => ['availability' => 'partial', 'unavailable' => ['MB02']],
        ], $this->attributesSet());
    }

    public function testRequestsAndAnswersAreBoundedToFiftyEntries(): void
    {
        $products = [];
        $locations = [];
        for ($i = 1; $i <= 51; $i++) {
            $products[] = ['SKU' . $i, 1.0];
            $locations[] = $this->location('s' . $i);
        }
        $availability = $this->createMock(LocationAvailability::class);
        $availability->expects(self::once())->method('forSources')->willReturnCallback(
            static function (array $codes, array $skuQty): array {
                self::assertCount(50, $codes);
                self::assertNotContains('s51', $codes);
                self::assertCount(50, $skuQty);
                self::assertArrayNotHasKey('SKU51', $skuQty);
                return [];
            }
        );

        $this->plugin($availability)->afterExecute(
            $this->createStub(GetPickupLocationsInterface::class),
            $this->searchResult($locations),
            $this->request($products)
        );
    }

    public function testAFailureIsLoggedAndTheAnswerReturned(): void
    {
        $availability = $this->createMock(LocationAvailability::class);
        $availability->expects(self::once())->method('forSources')->willThrowException(new \RuntimeException('db'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $result = $this->searchResult([$this->location('milano')]);

        self::assertSame($result, $this->plugin($availability, true, $logger)->afterExecute(
            $this->createStub(GetPickupLocationsInterface::class),
            $result,
            $this->request([['MB01', 1.0]])
        ));
        self::assertSame([], $this->attributesSet());
    }

    private function plugin(
        LocationAvailability $availability,
        bool $shown = true,
        ?LoggerInterface $logger = null
    ): AddAvailabilityToPickupLocations {
        $config = $this->createStub(Config::class);
        $config->method('isAvailabilityShown')->willReturn($shown);
        $stock = $this->createStub(StockInterface::class);
        $stock->method('getStockId')->willReturn(2);
        $stockResolver = $this->createStub(StockResolverInterface::class);
        $stockResolver->method('execute')->willReturn($stock);
        return new AddAvailabilityToPickupLocations(
            $config,
            $availability,
            $stockResolver,
            new LocationExtension($this->createStub(PickupLocationExtensionFactory::class)),
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }

    /**
     * @param array<int, array{0: string, 1: float|null}> $products
     */
    private function request(array $products): SearchRequestInterface
    {
        $infos = [];
        foreach ($products as [$sku, $qty]) {
            $extension = new ProductInfoExtension($qty);
            $info = $this->createStub(ProductInfoInterface::class);
            $info->method('getSku')->willReturn($sku);
            $info->method('getExtensionAttributes')->willReturn($extension);
            $infos[] = $info;
        }
        $requestExtension = $this->createStub(SearchRequestExtensionInterface::class);
        $requestExtension->method('getProductsInfo')->willReturn($infos);
        $request = $this->createStub(SearchRequestInterface::class);
        $request->method('getExtensionAttributes')->willReturn($requestExtension);
        $request->method('getScopeType')->willReturn('website');
        $request->method('getScopeCode')->willReturn('base');
        return $request;
    }

    /**
     * @param PickupLocationInterface[] $items
     */
    private function searchResult(array $items): SearchResultInterface
    {
        $result = $this->createStub(SearchResultInterface::class);
        $result->method('getItems')->willReturn($items);
        return $result;
    }

    private function location(string $code): PickupLocationInterface
    {
        $this->extensions[$code] = new PickupLocationExtension();
        $location = $this->createStub(PickupLocationInterface::class);
        $location->method('getPickupLocationCode')->willReturn($code);
        $location->method('getExtensionAttributes')->willReturn($this->extensions[$code]);
        return $location;
    }

    /**
     * @return array<string, array{availability: string|null, unavailable: string[]|null}> what was set per location
     */
    private function attributesSet(): array
    {
        $set = [];
        foreach ($this->extensions as $code => $extension) {
            if ($extension->getHyperionAvailability() !== null || $extension->getHyperionUnavailableSkus() !== null) {
                $set[$code] = [
                    'availability' => $extension->getHyperionAvailability(),
                    'unavailable' => $extension->getHyperionUnavailableSkus(),
                ];
            }
        }
        return $set;
    }
}
