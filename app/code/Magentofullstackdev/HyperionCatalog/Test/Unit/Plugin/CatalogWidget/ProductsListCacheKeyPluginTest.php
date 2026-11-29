<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\Plugin\CatalogWidget;

use Magento\CatalogWidget\Block\Product\ProductsList;
use Magentofullstackdev\HyperionCatalog\Model\Listing\TileSettings;
use Magentofullstackdev\HyperionCatalog\Plugin\CatalogWidget\ProductsListCacheKeyPlugin;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The products list widget's block cache key gets the tile settings entry
 * after core's entries, and keeps core's key when the entry is missing.
 */
class ProductsListCacheKeyPluginTest extends TestCase
{
    private const CORE_KEY = ['CATALOG_PRODUCTS_LIST_WIDGET', 'USD', 1, 4, 0, '[]', 1, 8, 8, '^[]^', '[]', 'grid.phtml', ''];

    public function testTheTileSettingsEntryIsAppendedAfterCoreEntries(): void
    {
        $result = $this->plugin($this->settings('tiles=0123456789abcdef'))
            ->afterGetCacheKeyInfo($this->createStub(ProductsList::class), self::CORE_KEY);

        self::assertSame([...self::CORE_KEY, 'tiles=0123456789abcdef'], $result);
    }

    public function testDifferentTileSettingsGiveDifferentWidgetKeysAndEqualOnesTheSame(): void
    {
        $widget = $this->createStub(ProductsList::class);
        $first = $this->plugin($this->settings('tiles=aaaaaaaaaaaaaaaa'))->afterGetCacheKeyInfo($widget, self::CORE_KEY);

        self::assertSame(
            $first,
            $this->plugin($this->settings('tiles=aaaaaaaaaaaaaaaa'))->afterGetCacheKeyInfo($widget, self::CORE_KEY)
        );
        self::assertNotSame(
            $first,
            $this->plugin($this->settings('tiles=bbbbbbbbbbbbbbbb'))->afterGetCacheKeyInfo($widget, self::CORE_KEY)
        );
    }

    public function testWithoutAnEntryCoreKeyStaysAsItIs(): void
    {
        $result = $this->plugin($this->settings(null))
            ->afterGetCacheKeyInfo($this->createStub(ProductsList::class), self::CORE_KEY);

        self::assertSame(self::CORE_KEY, $result);
    }

    public function testAFailureIsLoggedAndLeavesCoreKey(): void
    {
        $settings = $this->createStub(TileSettings::class);
        $settings->method('getCacheKeyEntry')->willThrowException(new \RuntimeException('settings unavailable'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('settings unavailable'));

        $result = (new ProductsListCacheKeyPlugin($settings, $logger))
            ->afterGetCacheKeyInfo($this->createStub(ProductsList::class), self::CORE_KEY);

        self::assertSame(self::CORE_KEY, $result);
    }

    private function settings(?string $entry): TileSettings
    {
        $settings = $this->createStub(TileSettings::class);
        $settings->method('getCacheKeyEntry')->willReturn($entry);

        return $settings;
    }

    private function plugin(TileSettings $settings): ProductsListCacheKeyPlugin
    {
        return new ProductsListCacheKeyPlugin($settings, $this->createStub(LoggerInterface::class));
    }
}
