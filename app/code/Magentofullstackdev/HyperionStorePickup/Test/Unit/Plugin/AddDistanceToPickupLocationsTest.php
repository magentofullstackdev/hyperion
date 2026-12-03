<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Test\Unit\Plugin;

use Magento\InventoryInStorePickup\Model\SearchRequest\Area\GetDistanceToSources;
use Magento\InventoryInStorePickupApi\Api\Data\PickupLocationExtensionFactory;
use Magento\InventoryInStorePickupApi\Api\Data\PickupLocationInterface;
use Magento\InventoryInStorePickupApi\Api\Data\SearchRequest\AreaInterface;
use Magento\InventoryInStorePickupApi\Api\Data\SearchRequestInterface;
use Magento\InventoryInStorePickupApi\Api\Data\SearchResultInterface;
use Magento\InventoryInStorePickupApi\Api\GetPickupLocationsInterface;
use Magentofullstackdev\HyperionStorePickup\Model\Search\LocationExtension;
use Magentofullstackdev\HyperionStorePickup\Plugin\AddDistanceToPickupLocations;
use Magentofullstackdev\HyperionStorePickup\Test\Unit\Fixture\PickupLocationExtension;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionStorePickup\Plugin\AddDistanceToPickupLocations
 * @covers \Magentofullstackdev\HyperionStorePickup\Model\Search\LocationExtension
 */
class AddDistanceToPickupLocationsTest extends TestCase
{
    /** @var array<string, PickupLocationExtension> extension attributes per location code */
    private array $extensions = [];

    public function testASearchWithoutAnAreaGetsNoDistance(): void
    {
        $getDistance = $this->createMock(GetDistanceToSources::class);
        $getDistance->expects(self::never())->method('execute');
        $request = $this->createStub(SearchRequestInterface::class);
        $request->method('getArea')->willReturn(null);
        $result = $this->searchResult([$this->location('milano')]);

        self::assertSame($result, $this->plugin($getDistance)->afterExecute(
            $this->createStub(GetPickupLocationsInterface::class),
            $result,
            $request
        ));
        self::assertSame([], $this->distances());
    }

    public function testAnAreaSearchSetsTheDistanceRoundedToOneDecimal(): void
    {
        $getDistance = $this->createMock(GetDistanceToSources::class);
        $getDistance->expects(self::once())->method('execute')->willReturn(['milano' => 3.456, 'roma' => 477.04]);
        $result = $this->searchResult([$this->location('milano'), $this->location('roma')]);

        $this->plugin($getDistance)->afterExecute(
            $this->createStub(GetPickupLocationsInterface::class),
            $result,
            $this->areaRequest()
        );

        self::assertSame(['milano' => 3.5, 'roma' => 477.0], $this->distances());
    }

    public function testALocationMissingFromTheMapGetsNoDistance(): void
    {
        $getDistance = $this->createMock(GetDistanceToSources::class);
        $getDistance->expects(self::once())->method('execute')->willReturn(['milano' => 1.0]);
        $result = $this->searchResult([$this->location('milano'), $this->location('torino')]);

        $this->plugin($getDistance)->afterExecute(
            $this->createStub(GetPickupLocationsInterface::class),
            $result,
            $this->areaRequest()
        );

        self::assertSame(['milano' => 1.0], $this->distances());
    }

    public function testOnlyTheFirstFiftyLocationsAreEnriched(): void
    {
        $locations = [];
        $map = [];
        for ($i = 1; $i <= 51; $i++) {
            $locations[] = $this->location('s' . $i);
            $map['s' . $i] = (float) $i;
        }
        $getDistance = $this->createMock(GetDistanceToSources::class);
        $getDistance->expects(self::once())->method('execute')->willReturn($map);

        $this->plugin($getDistance)->afterExecute(
            $this->createStub(GetPickupLocationsInterface::class),
            $this->searchResult($locations),
            $this->areaRequest()
        );

        self::assertCount(50, $this->distances());
        self::assertArrayNotHasKey('s51', $this->distances());
    }

    public function testAFailureIsLoggedAndTheAnswerReturned(): void
    {
        $getDistance = $this->createMock(GetDistanceToSources::class);
        $getDistance->expects(self::once())->method('execute')->willThrowException(new \RuntimeException('geocoder'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $result = $this->searchResult([$this->location('milano')]);

        self::assertSame($result, $this->plugin($getDistance, $logger)->afterExecute(
            $this->createStub(GetPickupLocationsInterface::class),
            $result,
            $this->areaRequest()
        ));
    }

    private function plugin(GetDistanceToSources $getDistance, ?LoggerInterface $logger = null): AddDistanceToPickupLocations
    {
        return new AddDistanceToPickupLocations(
            $getDistance,
            new LocationExtension($this->createStub(PickupLocationExtensionFactory::class)),
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }

    private function areaRequest(): SearchRequestInterface
    {
        $request = $this->createStub(SearchRequestInterface::class);
        $request->method('getArea')->willReturn($this->createStub(AreaInterface::class));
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
     * @return array<string, float> the distance set per location code
     */
    private function distances(): array
    {
        $distances = [];
        foreach ($this->extensions as $code => $extension) {
            if ($extension->getHyperionDistanceKm() !== null) {
                $distances[$code] = $extension->getHyperionDistanceKm();
            }
        }
        return $distances;
    }
}
