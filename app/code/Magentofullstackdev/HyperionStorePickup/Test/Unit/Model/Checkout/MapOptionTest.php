<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Test\Unit\Model\Checkout;

use Magentofullstackdev\HyperionCheckout\Model\Shipping\MapAdapterPool;
use Magentofullstackdev\HyperionStorePickup\Model\Checkout\MapOption;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionStorePickup\Model\Checkout\MapOption
 */
class MapOptionTest extends TestCase
{
    public function testNoAdapterIsTheNoneMapWithoutAskingThePool(): void
    {
        $pool = $this->createMock(MapAdapterPool::class);
        $pool->expects(self::never())->method('resolve');

        $map = (new MapOption($pool, $this->createStub(LoggerInterface::class)))->resolve('none');

        self::assertSame('{"adapter":"none","moduleUrl":null,"options":{}}', json_encode($map));
    }

    public function testARegisteredAdapterKeepsItsUrlAndOptions(): void
    {
        $pool = $this->createMock(MapAdapterPool::class);
        $pool->expects(self::once())->method('resolve')->with('vendor_leaflet')->willReturn([
            'adapter' => 'vendor_leaflet',
            'moduleUrl' => 'https://shop.example/static/adapter.js',
            'options' => ['tiles' => 'https://tiles.example/{z}/{x}/{y}.png'],
        ]);

        $map = (new MapOption($pool, $this->createStub(LoggerInterface::class)))->resolve('vendor_leaflet');

        self::assertSame(
            '{"adapter":"vendor_leaflet","moduleUrl":"https:\/\/shop.example\/static\/adapter.js",'
            . '"options":{"tiles":"https:\/\/tiles.example\/{z}\/{x}\/{y}.png"}}',
            json_encode($map)
        );
    }

    public function testAnAdapterWithoutAModuleUrlIsTheNoneMap(): void
    {
        $pool = $this->createMock(MapAdapterPool::class);
        $pool->expects(self::once())->method('resolve')
            ->willReturn(['adapter' => 'none', 'moduleUrl' => null, 'options' => []]);

        $map = (new MapOption($pool, $this->createStub(LoggerInterface::class)))->resolve('unknown');

        self::assertSame('none', $map['adapter']);
        self::assertNull($map['moduleUrl']);
    }

    public function testAPoolFailureIsLoggedAndIsTheNoneMap(): void
    {
        $pool = $this->createMock(MapAdapterPool::class);
        $pool->expects(self::once())->method('resolve')->willThrowException(new \RuntimeException('asset'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        $map = (new MapOption($pool, $logger))->resolve('vendor_leaflet');

        self::assertSame('none', $map['adapter']);
    }
}
