<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Test\Unit\Plugin;

use Magentofullstackdev\HyperionCheckout\Model\Shipping\MapAdapterPool;
use Magentofullstackdev\HyperionSampleExtension\Model\Config;
use Magentofullstackdev\HyperionSampleExtension\Plugin\MapAdapterPoolPlugin;
use PHPUnit\Framework\TestCase;

class MapAdapterPoolPluginTest extends TestCase
{
    private const SAMPLE = [
        'adapter' => 'hyperion_sample_map',
        'moduleUrl' => 'https://shop.test/static/js/hyperion/pickup-map.js',
        'options' => ['title' => 'Sample map'],
    ];

    private const NONE = ['adapter' => 'none', 'moduleUrl' => null, 'options' => []];

    public function testKeepsTheSampleAdapterWhileTheSwitchIsOn(): void
    {
        $plugin = $this->plugin(true);
        $pool = $this->createStub(MapAdapterPool::class);

        self::assertSame(self::SAMPLE, $plugin->afterResolve($pool, self::SAMPLE));
    }

    public function testResolvesTheSampleAdapterToNoMapWhileTheSwitchIsOff(): void
    {
        $plugin = $this->plugin(false);
        $pool = $this->createStub(MapAdapterPool::class);

        self::assertSame(self::NONE, $plugin->afterResolve($pool, self::SAMPLE));
    }

    public function testLeavesOtherAdaptersAlone(): void
    {
        $plugin = $this->plugin(false);
        $pool = $this->createStub(MapAdapterPool::class);
        $other = ['adapter' => 'vendor_leaflet', 'moduleUrl' => 'https://shop.test/leaflet.js', 'options' => []];

        self::assertSame($other, $plugin->afterResolve($pool, $other));
        self::assertSame(self::NONE, $plugin->afterResolve($pool, self::NONE));
    }

    /**
     * @param bool $enabled the map switch
     * @return MapAdapterPoolPlugin
     */
    private function plugin(bool $enabled): MapAdapterPoolPlugin
    {
        $config = $this->createStub(Config::class);
        $config->method('isLockerKitMapEnabled')->willReturn($enabled);

        return new MapAdapterPoolPlugin($config);
    }
}
