<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\ViewModel;

use Magento\Catalog\Model\Product;
use Magento\Catalog\Pricing\Price\FinalPrice;
use Magento\Catalog\Pricing\Price\RegularPrice;
use Magento\ConfigurableProduct\Pricing\Price\ConfigurableRegularPrice;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\Pricing\Amount\AmountInterface;
use Magento\Framework\Pricing\PriceInfo\Base as PriceInfo;
use Magento\Framework\Stdlib\DateTime\TimezoneInterface;
use Magentofullstackdev\HyperionCatalog\ViewModel\Stock;
use Magentofullstackdev\HyperionCatalog\ViewModel\TileBadges;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * Tile badges: "New" inside the news date window of the store's day, "Sale"
 * with the rounded discount percent, "Only N left" for a low stock simple
 * product, the kinds the store enables, at most two.
 */
class TileBadgesTest extends TestCase
{
    private const TODAY = '2030-06-15';

    /** `hyperion/catalog/tile_badges`; null: never saved */
    private ?string $enabled = 'new,sale,low_stock';
    private bool $lowStock = false;

    /**
     * @return array<string, array{?string, ?string, bool}>
     */
    public static function newWindows(): array
    {
        return [
            'no dates' => [null, null, false],
            'started today, no end' => ['2030-06-15 00:00:00', null, true],
            'started earlier, ends today' => ['2030-06-01 00:00:00', '2030-06-15 00:00:00', true],
            'starts tomorrow' => ['2030-06-16 00:00:00', null, false],
            'ended yesterday' => ['2030-06-01 00:00:00', '2030-06-14 00:00:00', false],
            'only an end date ahead' => [null, '2030-07-01', true],
            'an empty start and an end ahead' => ['', '2030-07-01 00:00:00', true],
            'unreadable dates' => ['soon', 'later', false],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('newWindows')]
    public function testTheNewBadgeFollowsTheNewsDateWindow(?string $from, ?string $to, bool $expected): void
    {
        $product = $this->product('simple', 50.0, 50.0, ['news_from_date' => $from, 'news_to_date' => $to]);

        self::assertSame($expected, in_array('new', array_column($this->badges()->getBadges($product), 'type'), true));
    }

    /**
     * @return array<string, array{float, float, ?string}>
     */
    public static function discounts(): array
    {
        return [
            'no discount' => [50.0, 50.0, null],
            'a final price above the regular one' => [50.0, 55.0, null],
            'twenty percent' => [50.0, 40.0, '-20%'],
            'twelve and a half rounds up' => [40.0, 35.0, '-13%'],
            'a third rounds down' => [30.0, 20.0, '-33%'],
            'below half a percent' => [1000.0, 996.0, null],
            'no regular price' => [0.0, 10.0, null],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('discounts')]
    public function testTheSaleBadgeCarriesTheRoundedPercent(float $regular, float $final, ?string $label): void
    {
        $badges = $this->badges()->getBadges($this->product('simple', $regular, $final));

        self::assertSame($label === null ? [] : [['type' => 'sale', 'label' => $label]], $badges);
    }

    public function testAConfigurableComparesItsMinimalPrices(): void
    {
        $badges = $this->badges()->getBadges($this->product('configurable', 60.0, 45.0));

        self::assertSame([['type' => 'sale', 'label' => '-25%']], $badges);
    }

    public function testABundleShowsNoSaleBadge(): void
    {
        self::assertSame([], $this->badges()->getBadges($this->product('bundle', 60.0, 45.0)));
    }

    public function testALowStockSimpleProductSaysHowManyAreLeft(): void
    {
        $this->lowStock = true;

        self::assertSame(
            [['type' => 'low_stock', 'label' => 'Only 3 left']],
            $this->badges()->getBadges($this->product('simple', 50.0, 50.0))
        );
    }

    public function testAConfigurableNeverReadsTheStock(): void
    {
        $stock = $this->createMock(Stock::class);
        $stock->expects(self::never())->method('isLowStockVisible');

        self::assertSame([], $this->badges($stock)->getBadges($this->product('configurable', 50.0, 50.0)));
    }

    public function testAtMostTwoBadgesInTheOrderNewSaleLowStock(): void
    {
        $this->lowStock = true;
        $product = $this->product('simple', 50.0, 40.0, ['news_from_date' => '2030-06-01 00:00:00']);

        self::assertSame(
            [['type' => 'new', 'label' => 'New'], ['type' => 'sale', 'label' => '-20%']],
            $this->badges()->getBadges($product)
        );
    }

    public function testOnlyTheEnabledKindsAreShown(): void
    {
        $this->lowStock = true;
        $this->enabled = 'low_stock';
        $product = $this->product('simple', 50.0, 40.0, ['news_from_date' => '2030-06-01 00:00:00']);

        self::assertSame([['type' => 'low_stock', 'label' => 'Only 3 left']], $this->badges()->getBadges($product));
    }

    public function testANeverSavedSettingShowsNewAndSale(): void
    {
        $this->lowStock = true;
        $this->enabled = null;
        $product = $this->product('simple', 50.0, 50.0, ['news_from_date' => '2030-06-01 00:00:00']);

        self::assertSame([['type' => 'new', 'label' => 'New']], $this->badges()->getBadges($product));
    }

    public function testAnEmptySettingShowsNoBadge(): void
    {
        $this->enabled = '';
        $product = $this->product('simple', 50.0, 40.0, ['news_from_date' => '2030-06-01 00:00:00']);

        self::assertSame([], $this->badges()->getBadges($product));
    }

    public function testANewRequestReadsTheEnabledKindsAgain(): void
    {
        $product = $this->product('simple', 50.0, 40.0, ['news_from_date' => '2030-06-01 00:00:00']);
        $badges = $this->badges();
        $this->enabled = 'new';
        self::assertSame([['type' => 'new', 'label' => 'New']], $badges->getBadges($product));

        $this->enabled = 'sale';
        self::assertInstanceOf(ResetAfterRequestInterface::class, $badges);
        $badges->_resetState();

        self::assertSame([['type' => 'sale', 'label' => '-20%']], $badges->getBadges($product));
    }

    public function testAPriceThatFailsIsLoggedAndLeavesTheOtherBadges(): void
    {
        $product = $this->createStub(Product::class);
        $product->method('getTypeId')->willReturn('simple');
        $product->method('getData')->willReturnCallback(
            static fn (string $key = '', mixed $index = null): mixed => $key === 'news_from_date' ? '2030-06-01' : null
        );
        $product->method('getPriceInfo')->willThrowException(new \RuntimeException('price index missing'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('price index missing'));

        self::assertSame([['type' => 'new', 'label' => 'New']], $this->badges(null, $logger)->getBadges($product));
    }

    private function badges(?Stock $stock = null, ?LoggerInterface $logger = null): TileBadges
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(
            fn (string $path): ?string => $path === TileBadges::XML_PATH_TILE_BADGES ? $this->enabled : null
        );
        $timezone = $this->createStub(TimezoneInterface::class);
        $timezone->method('scopeDate')->willReturn(new \DateTime(self::TODAY . ' 10:30:00'));
        if ($stock === null) {
            $stock = $this->createStub(Stock::class);
            $stock->method('isLowStockVisible')->willReturnCallback(fn (): bool => $this->lowStock);
            $stock->method('getStockQtyLeft')->willReturn(3.0);
        }

        return new TileBadges($scopeConfig, $timezone, $stock, $logger ?? $this->createStub(LoggerInterface::class));
    }

    /**
     * @param array<string, mixed> $data
     */
    private function product(string $typeId, float $regular, float $final, array $data = []): Product
    {
        $regularAmount = $this->createStub(AmountInterface::class);
        $regularAmount->method('getValue')->willReturn($regular);
        $finalAmount = $this->createStub(AmountInterface::class);
        $finalAmount->method('getValue')->willReturn($final);
        if ($typeId === 'configurable') {
            $regularPrice = $this->createStub(ConfigurableRegularPrice::class);
            $regularPrice->method('getMinRegularAmount')->willReturn($regularAmount);
        } else {
            $regularPrice = $this->createStub(RegularPrice::class);
            $regularPrice->method('getAmount')->willReturn($regularAmount);
        }
        $finalPrice = $this->createStub(FinalPrice::class);
        $finalPrice->method('getAmount')->willReturn($finalAmount);
        $finalPrice->method('getMinimalPrice')->willReturn($finalAmount);
        $priceInfo = $this->createStub(PriceInfo::class);
        $priceInfo->method('getPrice')->willReturnMap([['final_price', $finalPrice], ['regular_price', $regularPrice]]);

        $product = $this->createStub(Product::class);
        $product->method('getTypeId')->willReturn($typeId);
        $product->method('getStoreId')->willReturn(1);
        $product->method('getPriceInfo')->willReturn($priceInfo);
        $product->method('getData')->willReturnCallback(
            static fn (string $key = '', mixed $index = null): mixed => $data[$key] ?? null
        );

        return $product;
    }
}
