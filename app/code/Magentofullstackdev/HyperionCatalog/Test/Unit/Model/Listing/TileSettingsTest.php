<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\Model\Listing;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Store\Api\Data\StoreInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCatalog\Model\Listing\TileSettings;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The block cache key entry of the tile settings follows every setting the
 * tiles depend on, at the store view being rendered.
 */
class TileSettingsTest extends TestCase
{
    /**
     * @return array<string, array{string, mixed, mixed}>
     */
    public static function tileSettings(): array
    {
        return [
            'add to cart on tiles' => ['hyperion/catalog/add_to_cart_from_listing', '1', '0'],
            'quick add' => ['hyperion/catalog/quick_add', '1', '0'],
            'tile badges' => ['hyperion/catalog/tile_badges', 'new,sale', 'sale'],
            'reviews hidden on phones' => ['hyperion/catalog/tile_hide_rating_mobile', '1', '0'],
            'swatches in the listing' => ['catalog/frontend/show_swatches_in_product_list', '1', '0'],
            'swatches per product' => ['catalog/frontend/swatches_per_product', '16', '4'],
            'reviews enabled' => ['catalog/review/active', '1', '0'],
            'low stock threshold' => ['cataloginventory/options/stock_threshold_qty', '0', '5'],
            'wish list enabled' => ['wishlist/general/active', '1', '0'],
            'catalog mode' => ['hyperion_catalog_mode/general/enabled', '0', '1'],
            'catalog mode groups' => ['hyperion_catalog_mode/general/allowed_customer_groups', '1', '1,2'],
            'image markup' => ['hyperion_image/general/enabled', '1', '0'],
            'WebP markup' => ['hyperion_image/webp/enabled', '1', '0'],
            'AVIF markup' => ['hyperion_image/avif/enabled', '0', '1'],
            'a setting set against its default' => ['hyperion/catalog/quick_add', null, '1'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('tileSettings')]
    public function testEachTileSettingChangesTheEntryAndEqualValuesKeepIt(
        string $path,
        mixed $value,
        mixed $other
    ): void {
        $before = $this->entry([1 => [$path => $value]]);

        self::assertSame($before, $this->entry([1 => [$path => $value]]), 'equal values give the same entry');
        self::assertNotSame($before, $this->entry([1 => [$path => $other]]), 'another value gives another entry');
        self::assertMatchesRegularExpression('/^tiles=[0-9a-f]{16}$/', (string) $before);
    }

    public function testTheSettingsAreReadAtTheStoreViewBeingRendered(): void
    {
        $byStore = [1 => ['hyperion/catalog/quick_add' => '1'], 4 => ['hyperion/catalog/quick_add' => '0']];

        self::assertNotSame($this->entry($byStore, 1), $this->entry($byStore, 4));
        self::assertSame($this->entry([1 => ['hyperion/catalog/quick_add' => '1']], 1), $this->entry($byStore, 1));
    }

    public function testUnreadableSettingsAreLoggedAndGiveNoEntry(): void
    {
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willThrowException(new \RuntimeException('no store'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('no store'));

        $settings = new TileSettings($this->createStub(ScopeConfigInterface::class), $storeManager, $logger);

        self::assertNull($settings->getCacheKeyEntry());
    }

    /**
     * The entry rendered for store view $storeId, the settings given per store id.
     *
     * @param array<int, array<string, mixed>> $byStore
     */
    private function entry(array $byStore, int $storeId = 1): ?string
    {
        $store = $this->createStub(StoreInterface::class);
        $store->method('getId')->willReturn($storeId);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(
            static fn (string $path, string $scope = 'default', mixed $scopeCode = null): mixed
                => $byStore[(int) $scopeCode][$path] ?? null
        );

        return (new TileSettings($scopeConfig, $storeManager, $this->createStub(LoggerInterface::class)))
            ->getCacheKeyEntry();
    }
}
