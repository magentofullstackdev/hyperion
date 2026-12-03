<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\ViewModel;

use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\Product\Type\AbstractType;
use Magento\CatalogInventory\Api\StockRegistryInterface;
use Magento\CatalogInventory\Api\StockStateInterface;
use Magento\CatalogInventory\Model\Stock\Item;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Stdlib\DateTime\TimezoneInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCatalog\Model\Stock\SalableQuantity;
use Magentofullstackdev\HyperionCatalog\ViewModel\Stock;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * Quantities left (MSI's salable quantity first, the legacy stock item as
 * the fallback), the availability states and their sentences, and the
 * quantity input rules of whole-unit and decimal products.
 */
class StockTest extends TestCase
{
    /** The store's today in every fixture. */
    private const TODAY = '2030-01-15';

    private float $threshold = 0.0;
    private bool $displayStockStatus = true;
    private bool $showBackorderNotice = false;

    /** The legacy stock quantity (`StockStateInterface::getStockQty()`). */
    private float $stockQty = 0.0;

    /** MSI's salable quantity, null when MSI does not answer. */
    private ?float $salableQty = null;

    /** @var array{manage_stock: bool, backorders: int, min_qty: float}|null MSI's settings */
    private ?array $msiSettings = null;

    private float $minQty = 0.0;
    private bool $manageStock = true;
    private int $backorders = 0;
    private bool $qtyDecimal = false;
    private bool $enableQtyIncrements = false;
    private float $qtyIncrements = 0.0;
    private float $minSaleQty = 1.0;
    private float $maxSaleQty = 0.0;

    /** The date the last formatted day was given. */
    private ?\DateTimeInterface $formattedDate = null;

    /** The time zone the last formatted day was given. */
    private mixed $formattedZone = null;

    public function testLowStockOnlyWithinTheThresholdOnSimpleSaleableProducts(): void
    {
        $product = $this->product();
        $this->stockQty = 8.0;
        $this->assertFalse($this->viewModel()->isLowStockVisible($product), 'no threshold configured');
        $this->threshold = 10.0;
        $this->assertTrue($this->viewModel()->isLowStockVisible($product));
        $this->assertSame(8.0, $this->viewModel()->getStockQtyLeft($product));
        $this->stockQty = 11.0;
        $this->assertFalse($this->viewModel()->isLowStockVisible($product), 'above the threshold');
        $this->stockQty = 8.0;
        $this->assertFalse($this->viewModel()->isLowStockVisible($this->product(true)), 'composite type');
        $this->assertFalse($this->viewModel()->isLowStockVisible($this->product(false, false)), 'not saleable');
    }

    public function testStockStatusDisplayFollowsTheInventorySetting(): void
    {
        $this->assertTrue($this->viewModel()->isStockStatusDisplayed());
        $this->displayStockStatus = false;
        $this->assertFalse($this->viewModel()->isStockStatusDisplayed());
    }

    public function testUnderMsiTheReservationsOfOpenOrdersAreCounted(): void
    {
        // 3 on the source, an open order of 2: the legacy quantity still says 3.
        $this->stockQty = 3.0;
        $this->salableQty = 1.0;
        $this->threshold = 5.0;
        $viewModel = $this->viewModel();

        self::assertSame(1.0, $viewModel->getStockQtyLeft($this->product()));
        self::assertSame('Only 1 left', $viewModel->getAvailabilityText($viewModel->getAvailability($this->product())));
    }

    public function testUnderMsiTheSalableQuantityIsUsedWithoutSubtractingTheThresholdAgain(): void
    {
        // 5 on hand, reservations of 2, an out-of-stock threshold of 1: MSI answers 2.
        $this->stockQty = 5.0;
        $this->minQty = 1.0;
        $this->salableQty = 2.0;

        self::assertSame(2.0, $this->viewModel()->getStockQtyLeft($this->product()));
    }

    public function testUnderMsiANegativeSalableQuantityLeavesNothing(): void
    {
        $this->stockQty = 3.0;
        $this->salableQty = -7.0;

        self::assertSame(0.0, $this->viewModel()->getStockQtyLeft($this->product()));
    }

    public function testWithoutMsiTheLegacyQuantityMinusTheThresholdIsLeft(): void
    {
        $this->stockQty = 6.0;
        $this->minQty = 2.0;

        self::assertSame(4.0, $this->viewModel()->getStockQtyLeft($this->product()));
        $this->stockQty = 1.0;
        self::assertSame(0.0, $this->viewModel()->getStockQtyLeft($this->product()));
    }

    public function testReservationsThatUseUpTheStockShowNoLowStockNotice(): void
    {
        $this->threshold = 5.0;
        $this->stockQty = 3.0;
        $this->salableQty = 0.0;
        $viewModel = $this->viewModel();
        $product = $this->product();

        $availability = $viewModel->getAvailability($product);

        self::assertSame(['state' => 'in_stock', 'qty_left' => 0.0, 'date' => null, 'backorders' => 0], $availability);
        self::assertSame('', $viewModel->getAvailabilityText($availability));
        self::assertFalse($viewModel->isLowStockVisible($product));
    }

    /**
     * @return array<string, array{array<string, mixed>, array<string, mixed>, string}>
     */
    public static function availabilityStates(): array
    {
        return [
            'not saleable' => [['saleable' => false], ['stockQty' => 10.0], 'out_of_stock'],
            'a future available from date' => [
                ['date' => '2030-01-20 00:00:00'],
                ['stockQty' => 10.0, 'threshold' => 20.0],
                'preorder',
            ],
            'an available from date of today' => [['date' => '2030-01-15 00:00:00'], ['stockQty' => 100.0], 'in_stock'],
            'a past available from date' => [['date' => '2029-12-01'], ['stockQty' => 100.0], 'in_stock'],
            'backorders with nothing on hand' => [[], ['stockQty' => 0.0, 'backorders' => 1, 'threshold' => 5.0], 'backorder'],
            'backorders with reservations past the stock' => [[], ['salableQty' => -2.0, 'backorders' => 2], 'backorder'],
            'backorders with stock on hand' => [[], ['stockQty' => 50.0, 'backorders' => 2], 'in_stock'],
            'within the threshold' => [[], ['stockQty' => 2.0, 'threshold' => 5.0], 'low'],
            'above the threshold' => [[], ['stockQty' => 6.0, 'threshold' => 5.0], 'in_stock'],
            'no threshold and no backorders' => [[], ['stockQty' => 1.0], 'in_stock'],
            'stock not managed' => [[], ['stockQty' => 0.0, 'backorders' => 2, 'manageStock' => false], 'in_stock'],
            'a composite type with backorders' => [['composite' => true], ['stockQty' => 0.0, 'backorders' => 2], 'in_stock'],
            'a negative threshold with nothing on hand' => [
                [],
                ['salableQty' => 10.0, 'minQty' => -10.0, 'backorders' => 1, 'threshold' => 5.0],
                'backorder',
            ],
        ];
    }

    /**
     * @param array<string, mixed> $productOptions
     * @param array<string, mixed> $stock
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('availabilityStates')]
    public function testTheAvailabilityState(array $productOptions, array $stock, string $expected): void
    {
        foreach ($stock as $property => $value) {
            $this->{$property} = $value;
        }
        $product = $this->product(
            (bool) ($productOptions['composite'] ?? false),
            (bool) ($productOptions['saleable'] ?? true),
            $productOptions['date'] ?? null
        );

        self::assertSame($expected, $this->viewModel()->getAvailability($product)['state']);
    }

    public function testAPreorderCarriesItsDay(): void
    {
        $availability = $this->viewModel()->getAvailability($this->product(false, true, '2030-02-01 00:00:00'));

        self::assertSame(['state' => 'preorder', 'qty_left' => 0.0, 'date' => '2030-02-01', 'backorders' => 0], $availability);
    }

    public function testALowStockStateCarriesWhatIsLeft(): void
    {
        $this->threshold = 5.0;
        $this->salableQty = 2.5;

        self::assertSame(
            ['state' => 'low', 'qty_left' => 2.5, 'date' => null, 'backorders' => 0],
            $this->viewModel()->getAvailability($this->product())
        );
    }

    public function testWithBackordersAndANegativeThresholdWhatIsLeftIsTheQuantityOnHand(): void
    {
        $this->threshold = 5.0;
        $this->minQty = -10.0;
        $this->backorders = 1;
        // MSI's salable quantity counts the ten units the threshold allows below zero.
        $this->salableQty = 13.0;
        $viewModel = $this->viewModel();
        $product = $this->product();

        self::assertSame(
            ['state' => 'low', 'qty_left' => 3.0, 'date' => null, 'backorders' => 1],
            $viewModel->getAvailability($product)
        );
        self::assertSame(3.0, $viewModel->getStockQtyLeft($product));
    }

    public function testMsiSettingsWinOverTheLegacyStockItem(): void
    {
        $this->backorders = 0;
        $this->msiSettings = ['manage_stock' => true, 'backorders' => 2, 'min_qty' => 0.0];
        $this->salableQty = 0.0;

        $availability = $this->viewModel()->getAvailability($this->product());

        self::assertSame(['state' => 'backorder', 'qty_left' => 0.0, 'date' => null, 'backorders' => 2], $availability);
    }

    public function testNoQuantityIsReadWhenNeitherAThresholdNorBackordersCanChangeTheState(): void
    {
        $salable = $this->createMock(SalableQuantity::class);
        $salable->method('getSettings')->willReturn(null);
        $salable->expects(self::never())->method('get');
        $state = $this->createMock(StockStateInterface::class);
        $state->expects(self::never())->method('getStockQty');

        $availability = $this->viewModel($salable, $state)->getAvailability($this->product());

        self::assertSame('in_stock', $availability['state']);
    }

    public function testACompositeProductReadsNoStock(): void
    {
        $this->threshold = 5.0;
        $this->backorders = 2;
        $salable = $this->createMock(SalableQuantity::class);
        $salable->expects(self::never())->method('get');
        $salable->expects(self::never())->method('getSettings');

        self::assertSame('in_stock', $this->viewModel($salable)->getAvailability($this->product(true))['state']);
    }

    public function testAFailureIsLoggedAndFallsBackToTheSaleableState(): void
    {
        $type = $this->createStub(AbstractType::class);
        $type->method('isComposite')->willThrowException(new \RuntimeException('type failed'));
        $product = $this->createStub(Product::class);
        $product->method('isSaleable')->willReturn(true);
        $product->method('getTypeInstance')->willReturn($type);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('type failed'));

        self::assertSame(
            ['state' => 'in_stock', 'qty_left' => 0.0, 'date' => null, 'backorders' => 0],
            $this->viewModel(null, null, $logger)->getAvailability($product)
        );
    }

    /**
     * @return array<string, array{array<string, mixed>, bool, string}>
     */
    public static function availabilityTexts(): array
    {
        return [
            'low' => [['state' => 'low', 'qty_left' => 3.0, 'date' => null, 'backorders' => 0], false, 'Only 3 left'],
            'low with a decimal quantity' => [['state' => 'low', 'qty_left' => 2.5, 'date' => null], false, 'Only 2.5 left'],
            'low with nothing left' => [['state' => 'low', 'qty_left' => 0.0, 'date' => null], false, ''],
            'backorder with the customer notice' => [
                ['state' => 'backorder', 'qty_left' => 0.0, 'date' => null, 'backorders' => 2],
                false,
                'Available on backorder',
            ],
            'backorder without the customer notice, setting off' => [
                ['state' => 'backorder', 'qty_left' => 0.0, 'date' => null, 'backorders' => 1],
                false,
                '',
            ],
            'backorder without the customer notice, setting on' => [
                ['state' => 'backorder', 'qty_left' => 0.0, 'date' => null, 'backorders' => 1],
                true,
                'Available on backorder',
            ],
            'backorder without a mode follows the setting' => [
                ['state' => 'backorder', 'qty_left' => 0.0, 'date' => null],
                false,
                '',
            ],
            'preorder' => [
                ['state' => 'preorder', 'qty_left' => 0.0, 'date' => '2030-01-20'],
                false,
                'Preorder: available from January 20, 2030',
            ],
            'preorder without a day' => [['state' => 'preorder', 'qty_left' => 0.0, 'date' => null], false, ''],
            'in stock' => [['state' => 'in_stock', 'qty_left' => 40.0, 'date' => null], true, ''],
            'out of stock' => [['state' => 'out_of_stock', 'qty_left' => 0.0, 'date' => null], true, ''],
            'an empty array' => [[], true, ''],
        ];
    }

    /**
     * @param array<string, mixed> $availability
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('availabilityTexts')]
    public function testTheAvailabilitySentence(array $availability, bool $showBackorderNotice, string $expected): void
    {
        $this->showBackorderNotice = $showBackorderNotice;

        self::assertSame($expected, $this->viewModel()->getAvailabilityText($availability));
    }

    public function testThePreorderDayIsFormattedInUtcSoNoTimeZoneMovesIt(): void
    {
        $this->viewModel()->getAvailabilityText(['state' => 'preorder', 'qty_left' => 0.0, 'date' => '2030-01-20']);

        self::assertSame('2030-01-20 00:00:00 UTC', $this->formattedDate?->format('Y-m-d H:i:s e'));
        self::assertSame('UTC', $this->formattedZone);
    }

    /**
     * @return array<string, array{array<string, mixed>, array{min: float, max: float, step: float, value: float, decimal: bool}, float}>
     */
    public static function quantityRules(): array
    {
        return [
            'whole units with increments and sale limits' => [
                ['enableQtyIncrements' => true, 'qtyIncrements' => 2.0, 'minSaleQty' => 3.0, 'maxSaleQty' => 10.0],
                ['min' => 4.0, 'max' => 10.0, 'step' => 2.0, 'value' => 4.0, 'decimal' => false],
                2.0,
            ],
            'whole units with an increment of one' => [
                ['enableQtyIncrements' => true, 'qtyIncrements' => 1.0, 'minSaleQty' => 1.0],
                ['min' => 1.0, 'max' => 0.0, 'step' => 0.0, 'value' => 1.0, 'decimal' => false],
                0.0,
            ],
            'whole units keep a minimum of one' => [
                ['minSaleQty' => 0.5],
                ['min' => 1.0, 'max' => 0.0, 'step' => 0.0, 'value' => 1.0, 'decimal' => false],
                0.0,
            ],
            'decimal without increments or minimum' => [
                ['qtyDecimal' => true, 'minSaleQty' => 0.0],
                ['min' => 0.0001, 'max' => 0.0, 'step' => 0.0, 'value' => 1.0, 'decimal' => true],
                0.0,
            ],
            'decimal with a minimum below one' => [
                ['qtyDecimal' => true, 'minSaleQty' => 0.5],
                ['min' => 0.5, 'max' => 0.0, 'step' => 0.0, 'value' => 0.5, 'decimal' => true],
                0.0,
            ],
            'decimal with a fractional increment' => [
                ['qtyDecimal' => true, 'enableQtyIncrements' => true, 'qtyIncrements' => 0.25, 'minSaleQty' => 0.3],
                ['min' => 0.5, 'max' => 0.0, 'step' => 0.25, 'value' => 0.5, 'decimal' => true],
                0.25,
            ],
            'decimal with an increment that is not exact in binary' => [
                ['qtyDecimal' => true, 'enableQtyIncrements' => true, 'qtyIncrements' => 0.1, 'minSaleQty' => 0.3],
                ['min' => 0.3, 'max' => 0.0, 'step' => 0.1, 'value' => 0.3, 'decimal' => true],
                0.1,
            ],
            'decimal with increments switched off' => [
                ['qtyDecimal' => true, 'enableQtyIncrements' => false, 'qtyIncrements' => 0.25, 'minSaleQty' => 1.0],
                ['min' => 1.0, 'max' => 0.0, 'step' => 0.0, 'value' => 1.0, 'decimal' => true],
                0.0,
            ],
        ];
    }

    /**
     * @param array<string, mixed> $item
     * @param array{min: float, max: float, step: float, value: float, decimal: bool} $expected
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('quantityRules')]
    public function testTheQuantityInputRules(array $item, array $expected, float $increment): void
    {
        foreach ($item as $property => $value) {
            $this->{$property} = $value;
        }
        $viewModel = $this->viewModel();

        self::assertSame($expected, $viewModel->getQtyInputAttributes($this->product()));
        self::assertSame($increment, $viewModel->getQtyIncrements($this->product()));
    }

    private function viewModel(
        ?SalableQuantity $salableQuantity = null,
        ?StockStateInterface $state = null,
        ?LoggerInterface $logger = null
    ): Stock {
        $item = $this->createStub(Item::class);
        $item->method('getMinQty')->willReturnCallback(fn (): float => $this->minQty);
        $item->method('getManageStock')->willReturnCallback(fn (): bool => $this->manageStock);
        $item->method('getBackorders')->willReturnCallback(fn (): int => $this->backorders);
        $item->method('getIsQtyDecimal')->willReturnCallback(fn (): bool => $this->qtyDecimal);
        $item->method('getEnableQtyIncrements')->willReturnCallback(fn (): bool => $this->enableQtyIncrements);
        $item->method('getQtyIncrements')->willReturnCallback(fn (): float => $this->qtyIncrements);
        $item->method('getMinSaleQty')->willReturnCallback(fn (): float => $this->minSaleQty);
        $item->method('getMaxSaleQty')->willReturnCallback(fn (): float => $this->maxSaleQty);
        $registry = $this->createStub(StockRegistryInterface::class);
        $registry->method('getStockItem')->willReturn($item);
        if ($state === null) {
            $state = $this->createStub(StockStateInterface::class);
            $state->method('getStockQty')->willReturnCallback(fn (): float => $this->stockQty);
        }
        if ($salableQuantity === null) {
            $salableQuantity = $this->createStub(SalableQuantity::class);
            $salableQuantity->method('get')->willReturnCallback(fn (): ?float => $this->salableQty);
            $salableQuantity->method('getSettings')->willReturnCallback(fn (): ?array => $this->msiSettings);
        }
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(
            fn (string $path) => $path === Stock::XML_PATH_STOCK_THRESHOLD_QTY ? $this->threshold : null
        );
        $scopeConfig->method('isSetFlag')->willReturnCallback(
            fn (string $path): bool => match ($path) {
                Stock::XML_PATH_DISPLAY_STOCK_STATUS => $this->displayStockStatus,
                Stock::XML_PATH_SHOW_BACKORDER_NOTICE => $this->showBackorderNotice,
                default => false,
            }
        );
        $store = $this->createStub(Store::class);
        $store->method('getWebsiteId')->willReturn(1);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $timezone = $this->createStub(TimezoneInterface::class);
        $timezone->method('scopeDate')->willReturn(new \DateTime(self::TODAY . ' 00:00:00'));
        $timezone->method('formatDateTime')->willReturnCallback(
            function (\DateTimeInterface $date, $dateType = null, $timeType = null, $locale = null, $zone = null): string {
                $this->formattedDate = $date;
                $this->formattedZone = $zone;

                return $date->format('F j, Y');
            }
        );

        return new Stock(
            $registry,
            $state,
            $scopeConfig,
            $storeManager,
            $logger ?? $this->createStub(LoggerInterface::class),
            $salableQuantity,
            $timezone
        );
    }

    private function product(bool $composite = false, bool $saleable = true, ?string $availableFrom = null): Product
    {
        $type = $this->createStub(AbstractType::class);
        $type->method('isComposite')->willReturn($composite);
        $product = $this->createStub(Product::class);
        $product->method('getId')->willReturn(7);
        $product->method('getSku')->willReturn('24-UG06');
        $product->method('getTypeInstance')->willReturn($type);
        $product->method('isSaleable')->willReturn($saleable);
        $product->method('getData')->willReturnCallback(
            static fn (string $key = '', mixed $index = null): mixed
                => $key === Stock::AVAILABLE_FROM_ATTRIBUTE ? $availableFrom : null
        );

        return $product;
    }
}
