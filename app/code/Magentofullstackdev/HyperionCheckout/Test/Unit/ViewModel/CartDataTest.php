<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\ViewModel;

use Magento\Catalog\Helper\Image;
use Magento\Catalog\Helper\Product\Configuration as ProductConfiguration;
use Magento\Catalog\Helper\Product\Configuration\ConfigurationInterface;
use Magento\Catalog\Helper\Product\ConfigurationPool;
use Magento\Catalog\Model\Product\Configuration\Item\ItemResolverInterface;
use Magento\CatalogInventory\Api\Data\StockItemInterface;
use Magento\CatalogInventory\Api\StockRegistryInterface;
use Magento\Checkout\Model\Session;
use Magento\Customer\Api\Data\AddressInterface as CustomerAddressData;
use Magento\Customer\Api\Data\RegionInterface;
use Magento\Customer\Model\Address as CustomerAddress;
use Magento\Customer\Model\Customer;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\Message\MessageInterface;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\Pricing\PriceCurrencyInterface;
use Magento\Framework\Serialize\Serializer\Json;
use Magento\Framework\UrlInterface;
use Magento\Catalog\Model\Product;
use Magento\Quote\Api\Data\ShippingMethodInterface;
use Magento\Quote\Model\Cart\ShippingMethodConverter;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address as QuoteAddress;
use Magento\Quote\Model\Quote\Address\Rate;
use Magento\Quote\Model\Quote\Address\Total;
use Magento\Quote\Model\Quote\Item as QuoteItem;
use Magento\Quote\Model\Quote\Item\Option as QuoteItemOption;
use Magento\Quote\Model\Quote\Validator\MinimumOrderAmount\ValidationMessage;
use Magento\Tax\Helper\Data as TaxHelper;
use Magento\Tax\Model\Config as TaxConfig;
use Magentofullstackdev\HyperionCheckout\Model\Cart\CheckoutBlocker;
use Magentofullstackdev\HyperionCheckout\Model\Cart\EstimateDestination;
use Magentofullstackdev\HyperionCheckout\Model\Cart\EstimateRequest;
use Magentofullstackdev\HyperionCheckout\Model\Cart\ItemMessages;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart;
use Magentofullstackdev\HyperionCheckout\Model\Cart\TotalRow\Discount;
use Magentofullstackdev\HyperionCheckout\Model\Cart\TotalRow\Fpt;
use Magentofullstackdev\HyperionCheckout\Model\Cart\TotalRow\GrandTotal;
use Magentofullstackdev\HyperionCheckout\Model\Cart\TotalRow\RowBuilder;
use Magentofullstackdev\HyperionCheckout\Model\Cart\TotalRow\Shipping;
use Magentofullstackdev\HyperionCheckout\Model\Cart\TotalRow\Subtotal;
use Magentofullstackdev\HyperionCheckout\Model\Cart\TotalRow\Tax;
use Magentofullstackdev\HyperionCheckout\Model\Cart\TotalRowPool;
use Magentofullstackdev\HyperionCheckout\Model\WeeeBridge;
use Magentofullstackdev\HyperionCheckout\ViewModel\CartData;
use Magentofullstackdev\HyperionCore\Model\Purchase\Availability;
use PHPUnit\Framework\MockObject\Stub;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * A quote that cannot be loaded answers 0 items like an empty cart; the
 * `hasLoadFailure()` flag is what tells the templates apart. Amounts follow
 * the tax display settings and the quote currency; quantities follow the
 * stock item of the product.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\ViewModel\CartData
 */
class CartDataTest extends TestCase
{
    /** @var Session&Stub */
    private Session $checkoutSession;
    /** @var CustomerSession&Stub */
    private CustomerSession $customerSession;
    /** @var ScopeConfigInterface&Stub */
    private ScopeConfigInterface $scopeConfig;
    /** @var TaxConfig&Stub */
    private TaxConfig $taxConfig;
    /** @var TaxHelper&Stub */
    private TaxHelper $taxHelper;
    /** @var ShippingMethodConverter&Stub */
    private ShippingMethodConverter $shippingMethodConverter;
    /** @var StockRegistryInterface&Stub */
    private StockRegistryInterface $stockRegistry;
    /** @var Image&Stub */
    private Image $imageHelper;
    /** @var ConfigurationPool&Stub */
    private ConfigurationPool $configurationPool;
    /** @var ProductConfiguration&Stub */
    private ProductConfiguration $productConfiguration;
    /** @var ItemResolverInterface&Stub */
    private ItemResolverInterface $itemResolver;
    /** @var WeeeBridge&Stub */
    private WeeeBridge $weee;
    /** @var ValidationMessage&Stub */
    private ValidationMessage $minimumAmountMessage;
    private EstimateRequest $estimateRequest;
    private CartData $viewModel;

    protected function setUp(): void
    {
        $this->estimateRequest = new EstimateRequest();
        $this->checkoutSession = $this->createStub(Session::class);
        $this->customerSession = $this->createStub(CustomerSession::class);
        $this->scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $this->taxConfig = $this->createStub(TaxConfig::class);
        $this->taxHelper = $this->createStub(TaxHelper::class);
        $this->shippingMethodConverter = $this->createStub(ShippingMethodConverter::class);
        $this->stockRegistry = $this->createStub(StockRegistryInterface::class);
        $this->imageHelper = $this->createStub(Image::class);
        $this->configurationPool = $this->createStub(ConfigurationPool::class);
        $this->productConfiguration = $this->createStub(ProductConfiguration::class);
        $this->itemResolver = $this->createStub(ItemResolverInterface::class);
        $this->weee = $this->createStub(WeeeBridge::class);
        $this->minimumAmountMessage = $this->createStub(ValidationMessage::class);
        $this->viewModel = $this->viewModel($this->createStub(LoggerInterface::class));
    }

    /**
     * The view model over the real totals pool (with the six first-party
     * renderers the frontend configuration registers), checkout blocker and
     * estimate destination. The logger is the one dependency a test
     * verifies: a stub by default, a mock when the test hands one in.
     */
    private function viewModel(LoggerInterface $logger): CartData
    {
        $priceCurrency = $this->createStub(PriceCurrencyInterface::class);
        $priceCurrency->method('format')->willReturnCallback(
            static fn ($amount): string => number_format((float) $amount, 2)
        );
        $rowBuilder = new RowBuilder($priceCurrency);

        return new CartData(
            $this->checkoutSession,
            $priceCurrency,
            $this->createStub(UrlInterface::class),
            $this->imageHelper,
            $this->configurationPool,
            $logger,
            $this->taxConfig,
            $this->weee,
            $this->customerSession,
            $this->createStub(ModuleManager::class),
            $this->scopeConfig,
            $this->createStub(Availability::class),
            $this->shippingMethodConverter,
            $this->taxHelper,
            $this->stockRegistry,
            new TotalRowPool(
                $rowBuilder,
                $this->scopeConfig,
                $this->createStub(ObjectManagerInterface::class),
                $logger,
                [
                    'subtotal' => new Subtotal($rowBuilder, $this->taxConfig),
                    'weee_tax' => new Fpt($rowBuilder, $this->weee),
                    'discount' => new Discount($rowBuilder),
                    'shipping' => new Shipping($rowBuilder, $this->taxConfig),
                    'tax' => new Tax($rowBuilder, $this->taxConfig),
                    'grand_total' => new GrandTotal($rowBuilder, $this->taxConfig),
                ]
            ),
            new CheckoutBlocker($this->minimumAmountMessage),
            $this->estimateDestination(),
            $this->itemResolver,
            $this->productConfiguration,
            new ItemMessages(),
            $this->estimateRequest
        );
    }

    private function estimateDestination(): EstimateDestination
    {
        return new EstimateDestination(
            $this->customerSession,
            $this->checkoutSession,
            new RememberedCart($this->customerSession, $this->createStub(LoggerInterface::class))
        );
    }

    public function testLoadedQuoteLeavesTheFlagDown(): void
    {
        $quote = $this->createStub(Quote::class);
        $quote->method('getItemsQty')->willReturn(3.0);
        $quote->method('getAllVisibleItems')->willReturn([]);
        $this->checkoutSession->method('getQuote')->willReturn($quote);
        $this->scopeConfig->method('isSetFlag')->willReturn(true);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::never())->method('error');
        $viewModel = $this->viewModel($logger);

        self::assertSame(3, $viewModel->getItemCount());
        self::assertTrue($viewModel->hasItems());
        self::assertSame([], $viewModel->getItems());
        self::assertFalse($viewModel->hasLoadFailure());
    }

    /**
     * The messages core attaches to a line (the stock validator on a refused
     * quantity) travel with the item so the cart page and the
     * mini-cart print them under the line.
     */
    public function testItemsCarryTheMessagesOfTheirQuoteLine(): void
    {
        $product = $this->createStub(Product::class);
        $product->method('getTypeId')->willReturn('simple');
        $product->method('getProductUrl')->willReturn('https://shop.test/bag.html');
        $refused = $this->createStub(QuoteItem::class);
        $refused->method('getId')->willReturn(7);
        $refused->method('getProduct')->willReturn($product);
        $refused->method('getData')->willReturnMap([['has_error', null, true], ['product_id', null, 3]]);
        $refused->method('getMessage')->willReturnCallback(
            static fn (bool $string = true) => $string
                ? "The requested qty is not available\n "
                : ['The requested qty is not available', ' ']
        );
        $fine = $this->createStub(QuoteItem::class);
        $fine->method('getId')->willReturn(9);
        $fine->method('getProduct')->willReturn($product);
        $fine->method('getData')->willReturnMap([['has_error', null, null], ['product_id', null, 4]]);
        $fine->method('getMessage')->willReturnCallback(static fn (bool $string = true) => $string ? '' : []);
        $quote = $this->createStub(Quote::class);
        $quote->method('getAllVisibleItems')->willReturn([$refused, $fine]);
        $this->checkoutSession->method('getQuote')->willReturn($quote);

        $items = $this->viewModel->getItems();

        self::assertCount(2, $items);
        self::assertSame(7, $items[0]['id']);
        self::assertSame(
            [['text' => 'The requested qty is not available', 'type' => 'error']],
            $items[0]['messages'],
            'the flagged line carries its message, blank entries dropped'
        );
        self::assertSame([], $items[1]['messages']);
        self::assertFalse($this->viewModel->hasLoadFailure());
    }

    public function testEmptyQuoteIsNotAFailure(): void
    {
        $quote = $this->createStub(Quote::class);
        $quote->method('getItemsQty')->willReturn(0.0);
        $this->checkoutSession->method('getQuote')->willReturn($quote);
        $this->scopeConfig->method('isSetFlag')->willReturn(true);

        self::assertSame(0, $this->viewModel->getItemCount());
        self::assertFalse($this->viewModel->hasItems());
        self::assertFalse($this->viewModel->hasLoadFailure());
    }

    public function testThrowingSessionSetsTheFlagAndAnswersZeroItems(): void
    {
        $this->checkoutSession->method('getQuote')->willThrowException(new \RuntimeException('quote gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::atLeastOnce())
            ->method('error')
            ->with(self::stringContains('quote gone'));
        $viewModel = $this->viewModel($logger);

        self::assertFalse($viewModel->hasLoadFailure(), 'nothing read yet');
        self::assertSame(0, $viewModel->getItemCount());
        self::assertFalse($viewModel->hasItems());
        self::assertTrue($viewModel->hasLoadFailure());
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('quoteReaders')]
    public function testEveryQuoteReaderRaisesTheFlag(string $method, mixed $fallback): void
    {
        $this->checkoutSession->method('getQuote')->willThrowException(new \RuntimeException('quote gone'));

        self::assertSame($fallback, $this->viewModel->{$method}());
        self::assertTrue($this->viewModel->hasLoadFailure(), $method);
    }

    /**
     * @return array<string, array{string, mixed}>
     */
    public static function quoteReaders(): array
    {
        return [
            'items' => ['getItems', []],
            'subtotal' => ['getSubtotal', 0.0],
            'formatted subtotal' => ['getFormattedSubtotal', ''],
            'grand total' => ['getGrandTotal', 0.0],
            'formatted grand total' => ['getFormattedGrandTotal', ''],
            'discount' => ['getDiscountAmount', 0.0],
            'coupon' => ['getAppliedCoupon', ''],
            'shipping' => ['getShippingAmount', 0.0],
            'tax' => ['getTaxAmount', 0.0],
            'totals rows' => ['getTotalsRows', []],
            'shipping rates' => ['getShippingRates', []],
            'selected shipping method' => ['getSelectedShippingMethod', ''],
            'fpt lines' => ['getFptLines', []],
            'estimate address' => ['getEstimateAddress', ['country_id' => '', 'region_id' => '', 'region' => '', 'postcode' => '']],
            'virtual' => ['isVirtual', true],
        ];
    }

    /**
     * The header count follows the cart link setting like core: the sum of
     * the quantities (a decimal sum is not truncated) or the number of lines.
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('cartCounts')]
    public function testTheCartCountFollowsTheCartLinkSetting(
        bool $useQty,
        float $itemsQty,
        int $itemsCount,
        float|int $expected,
        string $display
    ): void {
        $quote = $this->createStub(Quote::class);
        $quote->method('getItemsQty')->willReturn($itemsQty);
        $quote->method('getItemsCount')->willReturn($itemsCount);
        $this->checkoutSession->method('getQuote')->willReturn($quote);
        $this->scopeConfig->method('isSetFlag')->willReturn($useQty);

        self::assertSame($expected, $this->viewModel->getItemCount());
        self::assertSame($display, $this->viewModel->getItemCountDisplay());
        self::assertSame($expected > 0, $this->viewModel->hasItems());
    }

    /**
     * @return array<string, array{bool, float, int, float|int, string}>
     */
    public static function cartCounts(): array
    {
        return [
            'sum of whole quantities' => [true, 3.0, 2, 3, '3'],
            'sum with a decimal quantity' => [true, 2.5, 2, 2.5, '2.5'],
            'half a unit is not an empty cart' => [true, 0.5, 1, 0.5, '0.5'],
            'sum rounded to two decimals' => [true, 1.999, 1, 2, '2'],
            'number of lines' => [false, 7.5, 2, 2, '2'],
            'empty cart' => [true, 0.0, 0, 0, ''],
        ];
    }

    /**
     * A quote line with the amounts the tax collector stores on it: 34.00 a
     * unit, 36.81 with 8.25 % tax, quantity 2 unless told otherwise.
     *
     * @param array<string, mixed> $magic answers of the item's magic getters
     */
    private function line(int $id, float $qty = 2.0, array $magic = []): QuoteItem&Stub
    {
        $magic += ['getRowTotal' => 68.0, 'getPriceInclTax' => 36.81, 'getRowTotalInclTax' => 73.61];
        $product = $this->createStub(Product::class);
        $product->method('getTypeId')->willReturn('simple');
        $item = $this->createStub(QuoteItem::class);
        $item->method('getId')->willReturn($id);
        $item->method('getProduct')->willReturn($product);
        $item->method('getQty')->willReturn($qty);
        $item->method('getCalculationPrice')->willReturn(34.0);
        $item->method('getData')->willReturnMap([['has_error', null, null], ['product_id', null, $id + 100]]);
        $item->method('getMessage')->willReturn([]);
        $item->method('__call')->willReturnCallback(static fn (string $method) => $magic[$method] ?? null);

        return $item;
    }

    /**
     * @param QuoteItem[] $items
     */
    private function quoteWithItems(array $items): void
    {
        $quote = $this->createStub(Quote::class);
        $quote->method('getAllVisibleItems')->willReturn($items);
        $quote->method('getStore')->willReturn($this->createStub(\Magento\Store\Model\Store::class));
        $this->checkoutSession->method('getQuote')->willReturn($quote);
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('cartPriceDisplays')]
    public function testItemPricesFollowTheCartPriceTaxDisplay(
        bool $including,
        bool $both,
        string $price,
        ?string $priceExcl,
        string $rowTotal,
        ?string $rowTotalExcl
    ): void {
        $this->taxConfig->method('displayCartPricesInclTax')->willReturn($including);
        $this->taxConfig->method('displayCartPricesBoth')->willReturn($both);
        $this->quoteWithItems([$this->line(7)]);

        $item = $this->viewModel->getItems()[0];

        self::assertSame($price, $item['price_display']);
        self::assertSame($priceExcl, $item['price_display_excl']);
        self::assertSame($rowTotal, $item['row_total_display']);
        self::assertSame($rowTotalExcl, $item['row_total_display_excl']);
        self::assertSame(68.0, $item['row_total'], 'the float keeps its excluding-tax meaning');
        self::assertSame(73.61, $item['row_total_incl']);
        self::assertFalse($this->viewModel->hasLoadFailure());
    }

    /**
     * @return array<string, array{bool, bool, string, string|null, string, string|null}>
     */
    public static function cartPriceDisplays(): array
    {
        return [
            'excluding tax' => [false, false, '34.00', null, '68.00', null],
            'including tax' => [true, false, '36.81', null, '73.61', null],
            'both' => [false, true, '36.81', '34.00', '73.61', '68.00'],
        ];
    }

    private function stockItem(bool $decimal, float|false $increments, float $minSale, float $maxSale): StockItemInterface&Stub
    {
        $stockItem = $this->createStub(StockItemInterface::class);
        $stockItem->method('getIsQtyDecimal')->willReturn($decimal);
        $stockItem->method('getQtyIncrements')->willReturn($increments);
        $stockItem->method('getMinSaleQty')->willReturn($minSale);
        $stockItem->method('getMaxSaleQty')->willReturn($maxSale);

        return $stockItem;
    }

    /**
     * @param array{bool, float|false, float, float} $stock decimal, increments, minimum and maximum sale quantity
     * @param array{is_qty_decimal: bool, qty_step: float|int|string, qty_min: float|int, qty_max: float|int|null} $expected
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('quantityRules')]
    public function testQuantityRulesComeFromTheStockItem(array $stock, float $qty, array $expected): void
    {
        $this->stockRegistry->method('getStockItem')->willReturn($this->stockItem(...$stock));
        $this->quoteWithItems([$this->line(7, $qty)]);

        $item = $this->viewModel->getItems()[0];

        self::assertSame($qty, $item['qty'], 'the quantity is never truncated');
        self::assertSame(
            $expected,
            array_intersect_key($item, $expected)
        );
    }

    /**
     * @return array<string, array{array{bool, float|false, float, float}, float, array<string, mixed>}>
     */
    public static function quantityRules(): array
    {
        return [
            'whole-unit product' => [
                [false, false, 1.0, 10000.0],
                2.0,
                ['is_qty_decimal' => false, 'qty_step' => 1, 'qty_min' => 1, 'qty_max' => 10000],
            ],
            'decimal product' => [
                [true, false, 1.0, 10000.0],
                1.5,
                ['is_qty_decimal' => true, 'qty_step' => 'any', 'qty_min' => 1, 'qty_max' => 10000],
            ],
            'decimal product sold from half a unit' => [
                [true, false, 0.5, 0.0],
                1.5,
                ['is_qty_decimal' => true, 'qty_step' => 'any', 'qty_min' => 0.5, 'qty_max' => null],
            ],
            'decimal product without a minimum' => [
                [true, false, 0.0, 0.0],
                0.25,
                ['is_qty_decimal' => true, 'qty_step' => 'any', 'qty_min' => 0.0001, 'qty_max' => null],
            ],
            'product sold in increments of five' => [
                [false, 5.0, 1.0, 10000.0],
                10.0,
                ['is_qty_decimal' => false, 'qty_step' => 5, 'qty_min' => 5, 'qty_max' => 10000],
            ],
            'decimal increments' => [
                [true, 0.25, 1.0, 0.0],
                1.25,
                ['is_qty_decimal' => true, 'qty_step' => 0.25, 'qty_min' => 1, 'qty_max' => null],
            ],
        ];
    }

    public function testAnUnreadableStockItemLeavesWholeUnitRulesAndNoLoadFailure(): void
    {
        $this->stockRegistry->method('getStockItem')->willThrowException(new \RuntimeException('no stock item'));
        $this->quoteWithItems([$this->line(7)]);

        $item = $this->viewModel->getItems()[0];

        self::assertSame([false, 1, 1, null], [$item['is_qty_decimal'], $item['qty_step'], $item['qty_min'], $item['qty_max']]);
        self::assertFalse($this->viewModel->hasLoadFailure());
    }

    /**
     * @param array<string, mixed> $data code, carrier_title, method_title, method, price, error_message
     */
    private function rate(array $data): Rate&Stub
    {
        $rate = $this->createStub(Rate::class);
        $rate->method('__call')->willReturnCallback(
            static fn (string $method) => $data[strtolower((string) preg_replace('/(?<!^)[A-Z]/', '_$0', substr($method, 3)))] ?? null
        );

        return $rate;
    }

    /**
     * A quote in `$currency` whose shipping address carries the rates. The
     * converter double does what core's does: base price times the rate of
     * the quote currency, with 8.25 % tax for the including amount, and
     * `available` false for a rate that carries an error message.
     *
     * @param Rate[] $rates
     */
    private function quoteWithRates(array $rates, string $currency = 'EUR', float $currencyRate = 1.0): void
    {
        $address = $this->createStub(QuoteAddress::class);
        $address->method('getCountryId')->willReturn('US');
        $address->method('getPostcode')->willReturn('48201');
        $address->method('getGroupedAllShippingRates')->willReturn(['carrier' => $rates]);
        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturn(5);
        $quote->method('getShippingAddress')->willReturn($address);
        $quote->method('__call')->willReturnCallback(
            static fn (string $method) => $method === 'getQuoteCurrencyCode' ? $currency : null
        );
        $this->checkoutSession->method('getQuote')->willReturn($quote);
        $this->shippingMethodConverter->method('modelToDataObject')->willReturnCallback(
            function (Rate $rate, string $code) use ($currency, $currencyRate): ShippingMethodInterface {
                self::assertSame($currency, $code, 'the converter gets the quote currency');
                $error = (string) $rate->getErrorMessage();
                $excl = round((float) $rate->getPrice() * $currencyRate, 2);
                $method = $this->createStub(ShippingMethodInterface::class);
                $method->method('getAvailable')->willReturn($error === '');
                $method->method('getErrorMessage')->willReturn($error === '' ? false : $error);
                $method->method('getPriceExclTax')->willReturn($excl);
                $method->method('getPriceInclTax')->willReturn(round($excl * 1.0825, 2));

                return $method;
            }
        );
    }

    private function flatRate(): Rate&Stub
    {
        return $this->rate([
            'code' => 'flatrate_flatrate',
            'carrier_title' => 'Flat Rate',
            'method_title' => 'Fixed',
            'method' => 'flatrate',
            'price' => 5.0,
        ]);
    }

    public function testARateIsConvertedToTheQuoteCurrencyBeforeItIsFormatted(): void
    {
        $this->quoteWithRates([$this->flatRate()], 'USD', 1.09);

        $rates = $this->viewModel->getShippingRates();

        self::assertCount(1, $rates);
        self::assertSame('flatrate_flatrate', $rates[0]['code']);
        self::assertSame('Flat Rate - Fixed', $rates[0]['title']);
        self::assertSame(5.45, $rates[0]['price'], '5.00 in the base currency at 1.09');
        self::assertSame('5.45', $rates[0]['formatted_price']);
        self::assertNull($rates[0]['formatted_price_excl']);
        self::assertTrue($rates[0]['available']);
        self::assertSame('', $rates[0]['error_message']);
        self::assertFalse($this->viewModel->hasLoadFailure());
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('shippingTaxDisplays')]
    public function testRatesFollowTheShippingTaxDisplay(bool $including, bool $both, string $price, ?string $priceExcl): void
    {
        $this->taxHelper->method('displayShippingPriceIncludingTax')->willReturn($including);
        $this->taxHelper->method('displayShippingBothPrices')->willReturn($both);
        $this->quoteWithRates([$this->flatRate()]);

        $rate = $this->viewModel->getShippingRates()[0];

        self::assertSame($price, $rate['formatted_price']);
        self::assertSame($priceExcl, $rate['formatted_price_excl']);
    }

    /**
     * @return array<string, array{bool, bool, string, string|null}>
     */
    public static function shippingTaxDisplays(): array
    {
        return [
            'excluding tax' => [false, false, '5.00', null],
            'including tax' => [true, false, '5.41', null],
            'both' => [false, true, '5.41', '5.00'],
        ];
    }

    public function testAnErrorRateStaysInTheListAsUnavailableWithItsMessageAndNoPrice(): void
    {
        $error = $this->rate([
            'code' => 'freeshipping_error',
            'carrier_title' => 'Free Shipping',
            'price' => 0.0,
            'error_message' => 'This shipping method is not available.',
        ]);
        $this->quoteWithRates([$this->flatRate(), $error]);

        $rates = $this->viewModel->getShippingRates();

        self::assertCount(2, $rates);
        self::assertTrue($rates[0]['available']);
        self::assertSame(
            [
                'code' => 'freeshipping_error',
                'carrier_title' => 'Free Shipping',
                'method_title' => '',
                'title' => 'Free Shipping',
                'price' => 0.0,
                'price_excl' => 0.0,
                'price_incl' => 0.0,
                'formatted_price' => '',
                'formatted_price_excl' => null,
                'available' => false,
                'error_message' => 'This shipping method is not available.',
            ],
            $rates[1]
        );
    }

    /**
     * A quote address with a country only (the default country core copies in)
     * is no destination: the quote shipping address of the fixture carries
     * `US` and nothing else.
     */
    private function quoteWithoutDestination(bool $virtual = false): QuoteAddress&Stub
    {
        $address = $this->createStub(QuoteAddress::class);
        $address->method('getCountryId')->willReturn('US');
        $address->method('getRegionId')->willReturn(null);
        $address->method('getRegion')->willReturn(null);
        $address->method('getPostcode')->willReturn(null);
        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturn(5);
        $quote->method('isVirtual')->willReturn($virtual);
        $quote->method('getShippingAddress')->willReturn($address);
        $this->checkoutSession->method('getQuote')->willReturn($quote);
        return $address;
    }

    private function customerWithDefaultShipping(?array $address): void
    {
        $this->customerSession->method('isLoggedIn')->willReturn(true);
        $customer = $this->createStub(Customer::class);
        if ($address === null) {
            $customer->method('getDefaultShippingAddress')->willReturn(false);
        } else {
            $region = $this->createStub(RegionInterface::class);
            $region->method('getRegionId')->willReturn($address['region_id']);
            $region->method('getRegion')->willReturn($address['region']);
            $data = $this->createStub(CustomerAddressData::class);
            $data->method('getCountryId')->willReturn($address['country_id']);
            $data->method('getRegion')->willReturn($region);
            $data->method('getPostcode')->willReturn($address['postcode']);
            $model = $this->createStub(CustomerAddress::class);
            $model->method('getDataModel')->willReturn($data);
            $customer->method('getDefaultShippingAddress')->willReturn($model);
        }
        $this->customerSession->method('getCustomer')->willReturn($customer);
    }

    public function testEstimateAddressFallsBackToTheCustomerDefaultShippingAddress(): void
    {
        $this->quoteWithoutDestination();
        $this->customerWithDefaultShipping(['country_id' => 'US', 'region_id' => 33, 'region' => 'Michigan', 'postcode' => '49628']);

        self::assertSame(
            ['country_id' => 'US', 'region_id' => '33', 'region' => 'Michigan', 'postcode' => '49628'],
            $this->viewModel->getEstimateAddress()
        );
        self::assertFalse($this->viewModel->hasLoadFailure());
    }

    public function testEstimateAddressKeepsTheDestinationOfTheQuote(): void
    {
        $address = $this->createStub(QuoteAddress::class);
        $address->method('getCountryId')->willReturn('DE');
        $address->method('getRegionId')->willReturn(0);
        $address->method('getRegion')->willReturn(null);
        $address->method('getPostcode')->willReturn('10115');
        $quote = $this->createStub(Quote::class);
        $quote->method('getShippingAddress')->willReturn($address);
        $this->checkoutSession->method('getQuote')->willReturn($quote);
        $this->customerWithDefaultShipping(['country_id' => 'US', 'region_id' => 33, 'region' => 'Michigan', 'postcode' => '49628']);

        self::assertSame(
            ['country_id' => 'DE', 'region_id' => '', 'region' => '', 'postcode' => '10115'],
            $this->viewModel->getEstimateAddress()
        );
    }

    public function testAGuestStartsFromTheDefaultCountry(): void
    {
        $address = $this->createStub(QuoteAddress::class);
        $address->method('getCountryId')->willReturn(null);
        $address->method('getRegionId')->willReturn(null);
        $address->method('getRegion')->willReturn(null);
        $address->method('getPostcode')->willReturn(null);
        $quote = $this->createStub(Quote::class);
        $quote->method('getShippingAddress')->willReturn($address);
        $this->checkoutSession->method('getQuote')->willReturn($quote);
        $this->customerSession->method('isLoggedIn')->willReturn(false);
        $this->scopeConfig->method('getValue')->willReturn('IT');

        self::assertSame(
            ['country_id' => 'IT', 'region_id' => '', 'region' => '', 'postcode' => ''],
            $this->viewModel->getEstimateAddress()
        );
    }

    public function testACustomerWithoutADefaultAddressStartsFromTheQuoteCountry(): void
    {
        $this->quoteWithoutDestination();
        $this->customerWithDefaultShipping(null);

        self::assertSame(
            ['country_id' => 'US', 'region_id' => '', 'region' => '', 'postcode' => ''],
            $this->viewModel->getEstimateAddress()
        );
    }

    /**
     * A cart whose shipping address carries a destination, an applied method
     * and its rates, owned by customer `$customerId` (null for a guest's
     * cart), seen by a session that is signed in or not.
     */
    private function cartWithDestination(?int $customerId, bool $signedIn): Quote&Stub
    {
        $address = $this->createStub(QuoteAddress::class);
        $address->method('getCountryId')->willReturn('US');
        $address->method('getRegionId')->willReturn(33);
        $address->method('getRegion')->willReturn('Michigan');
        $address->method('getPostcode')->willReturn('49628-7978');
        $address->method('getShippingMethod')->willReturn('flatrate_flatrate');
        $address->method('getGroupedAllShippingRates')->willReturn(['flatrate' => [$this->flatRate()]]);
        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturn(2999);
        $quote->method('isVirtual')->willReturn(false);
        $quote->method('getData')->willReturnMap([['customer_id', null, $customerId]]);
        $quote->method('getShippingAddress')->willReturn($address);
        $this->checkoutSession->method('getQuote')->willReturn($quote);
        $this->customerSession->method('isLoggedIn')->willReturn($signedIn);
        $this->scopeConfig->method('getValue')->willReturn('IT');

        return $quote;
    }

    /**
     * @return array<string, array{int|null, bool}>
     */
    public static function cartsThatShowTheirDestination(): array
    {
        return [
            'a signed-in customer' => [1, true],
            'a guest' => [null, false],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('cartsThatShowTheirDestination')]
    public function testTheEstimatorShowsTheDestinationOfTheShoppersOwnCart(?int $customerId, bool $signedIn): void
    {
        $this->cartWithDestination($customerId, $signedIn);

        self::assertSame(
            ['country_id' => 'US', 'region_id' => '33', 'region' => 'Michigan', 'postcode' => '49628-7978'],
            $this->viewModel->getEstimateAddress()
        );
        self::assertSame('flatrate_flatrate', $this->viewModel->getSelectedShippingMethod());
        self::assertTrue($this->viewModel->hasEstimate());
    }

    /**
     * A customer's cart restored for a visitor who is not signed in: the
     * estimator starts like a guest's, without the customer's destination,
     * method or rates.
     */
    public function testACustomersCartOfASessionNotSignedInStartsFromTheStoreDefault(): void
    {
        $this->cartWithDestination(1, false);

        self::assertSame(
            ['country_id' => 'IT', 'region_id' => '', 'region' => '', 'postcode' => ''],
            $this->viewModel->getEstimateAddress()
        );
        self::assertSame('', $this->viewModel->getSelectedShippingMethod());
        self::assertSame([], $this->viewModel->getShippingRates());
        self::assertFalse($this->viewModel->hasEstimate());
        self::assertFalse($this->viewModel->canPrefillShippingRates());
        self::assertFalse($this->viewModel->hasLoadFailure());
    }

    public function testACustomersCartOfASessionNotSignedInShowsTheDestinationTheSessionEntered(): void
    {
        $stored = [];
        $this->checkoutSession->method('__call')->willReturnCallback(
            static function (string $method, array $args) use (&$stored) {
                if ($method === 'setData') {
                    $stored[$args[0]] = $args[1];
                }
                return null;
            }
        );
        $this->checkoutSession->method('getData')->willReturnCallback(
            static function ($key = '') use (&$stored) {
                return $stored[$key] ?? null;
            }
        );
        $quote = $this->cartWithDestination(1, false);

        $estimateDestination = $this->estimateDestination();
        $estimateDestination->rememberEntered($quote, $estimateDestination->takeEntered($quote));

        self::assertNotSame([], $stored, 'the estimate request recorded the destination');
        self::assertSame(
            ['country_id' => 'US', 'region_id' => '33', 'region' => 'Michigan', 'postcode' => '49628-7978'],
            $this->viewModel->getEstimateAddress()
        );
        self::assertSame('flatrate_flatrate', $this->viewModel->getSelectedShippingMethod());
        self::assertTrue($this->viewModel->hasEstimate());
    }

    /**
     * Collecting carrier rates is the expensive part of the cart: the getter
     * the page renders from reads what the address holds and nothing else.
     */
    public function testShippingRatesAreNeverCollectedAtRender(): void
    {
        $address = $this->createMock(QuoteAddress::class);
        $address->method('getCountryId')->willReturn('US');
        $address->method('getRegionId')->willReturn(null);
        $address->method('getRegion')->willReturn(null);
        $address->method('getPostcode')->willReturn(null);
        $address->method('getGroupedAllShippingRates')->willReturn([]);
        $address->expects(self::never())->method('collectShippingRates');
        $address->expects(self::never())->method('setPostcode');
        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturn(5);
        $quote->method('isVirtual')->willReturn(false);
        $quote->method('getShippingAddress')->willReturn($address);
        $this->checkoutSession->method('getQuote')->willReturn($quote);
        $this->customerWithDefaultShipping(['country_id' => 'US', 'region_id' => 33, 'region' => 'Michigan', 'postcode' => '49628']);

        self::assertSame([], $this->viewModel->getShippingRates());
        self::assertFalse($this->viewModel->hasEstimate());
        self::assertTrue($this->viewModel->canPrefillShippingRates(), 'the panel asks for them when it is opened');
        self::assertFalse($this->viewModel->hasLoadFailure());
    }

    public function testNoPrefillForAGuestOrAVirtualQuoteOrAQuoteWithADestination(): void
    {
        $address = $this->quoteWithoutDestination(true);
        $address->method('getGroupedAllShippingRates')->willReturn([]);
        $this->customerWithDefaultShipping(['country_id' => 'US', 'region_id' => 33, 'region' => 'Michigan', 'postcode' => '49628']);

        self::assertFalse($this->viewModel->canPrefillShippingRates(), 'virtual quote');
        self::assertTrue($this->viewModel->isVirtual());

        $withDestination = $this->createStub(QuoteAddress::class);
        $withDestination->method('getCountryId')->willReturn('DE');
        $withDestination->method('getPostcode')->willReturn('10115');
        $withDestination->method('getGroupedAllShippingRates')->willReturn([]);
        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturn(6);
        $quote->method('isVirtual')->willReturn(false);
        $quote->method('getShippingAddress')->willReturn($withDestination);
        $this->checkoutSession = $this->createStub(Session::class);
        $this->checkoutSession->method('getQuote')->willReturn($quote);

        self::assertFalse(
            $this->viewModel($this->createStub(LoggerInterface::class))->canPrefillShippingRates(),
            'the quote has a destination of its own'
        );

        $guestAddress = $this->createStub(QuoteAddress::class);
        $guestAddress->method('getCountryId')->willReturn('US');
        $guestAddress->method('getGroupedAllShippingRates')->willReturn([]);
        $guestQuote = $this->createStub(Quote::class);
        $guestQuote->method('getId')->willReturn(7);
        $guestQuote->method('isVirtual')->willReturn(false);
        $guestQuote->method('getShippingAddress')->willReturn($guestAddress);
        $this->checkoutSession = $this->createStub(Session::class);
        $this->checkoutSession->method('getQuote')->willReturn($guestQuote);
        $this->customerSession = $this->createStub(CustomerSession::class);
        $this->customerSession->method('isLoggedIn')->willReturn(false);

        self::assertFalse($this->viewModel($this->createStub(LoggerInterface::class))->canPrefillShippingRates(), 'guest');
    }

    /**
     * An address double that answers its magic getters from `$amounts` and
     * returns the given totals in collection order.
     *
     * @param array<string, mixed> $amounts magic getter name => value
     * @param array<int, array{0: string, 1: string, 2: mixed}> $totals code, title, value
     */
    private function totalsAddress(array $amounts, array $totals): QuoteAddress&Stub
    {
        $collected = [];
        foreach ($totals as [$code, $title, $value]) {
            $collected[$code] = new Total(
                ['code' => $code, 'title' => $title, 'value' => $value],
                $this->createStub(Json::class)
            );
        }
        $address = $this->createStub(QuoteAddress::class);
        $address->method('getTotals')->willReturn($collected);
        $address->method('getGroupedAllShippingRates')->willReturn([]);
        $address->method('getShippingMethod')->willReturn($amounts['getShippingMethod'] ?? null);
        $address->method('__call')->willReturnCallback(static fn (string $method) => $amounts[$method] ?? null);

        return $address;
    }

    /**
     * @param array<string, mixed> $magic magic getter name => value of the quote
     */
    private function quoteWithTotals(
        QuoteAddress $shipping,
        QuoteAddress $billing,
        bool $virtual = false,
        array $magic = []
    ): void {
        $quote = $this->createStub(Quote::class);
        $quote->method('isVirtual')->willReturn($virtual);
        $quote->method('getShippingAddress')->willReturn($shipping);
        $quote->method('getBillingAddress')->willReturn($billing);
        $quote->method('getStore')->willReturn($this->createStub(\Magento\Store\Model\Store::class));
        $quote->method('__call')->willReturnCallback(static fn (string $method) => $magic[$method] ?? null);
        $this->checkoutSession->method('getQuote')->willReturn($quote);
        $this->scopeConfig->method('getValue')->willReturn(
            ['subtotal' => '10', 'discount' => '20', 'shipping' => '30', 'weee_tax' => '35', 'tax' => '40', 'grand_total' => '100']
        );
    }

    /**
     * The summary lists what the quote collected: the first-party rows with
     * their display rules, a total nobody knows as a plain row in the
     * position its collection gives it, nothing for a total without a value.
     */
    public function testTotalsRowsComeFromTheCollectedTotalsOfTheQuote(): void
    {
        $shipping = $this->totalsAddress(
            [
                'getSubtotal' => 59.0,
                'getDiscountAmount' => -5.9,
                'getDiscountDescription' => '10% off bags',
                'getShippingMethod' => 'flatrate_flatrate',
                'getShippingAmount' => 5.0,
                'getTaxAmount' => 4.38,
            ],
            [
                ['subtotal', 'Subtotal', '59.0000'],
                ['discount', 'Discount (10% off bags)', '-5.9000'],
                ['shipping', 'Shipping & Handling (Flat Rate - Fixed)', '5.0000'],
                ['hyperion_test_fee', 'Handling Fee', '2.5000'],
                ['store_credit', 'Store Credit', '-3.0000'],
                ['gift_wrap', 'Gift Wrap', null],
                ['insurance', 'Insurance', '0.0000'],
                ['tax_subtotal', 'Tax Subtotal', '1.0000'],
                ['tax', 'Tax', '4.3800'],
                ['grand_total', 'Grand Total', '61.9800'],
            ]
        );
        $this->quoteWithTotals($shipping, $this->totalsAddress([], []), false, [
            'getGrandTotal' => 61.98,
            'getCouponCode' => 'BAGS10',
        ]);

        $rows = $this->viewModel->getTotalsRows();

        self::assertSame(
            [
                ['code' => 'subtotal', 'label' => 'Subtotal', 'note' => '', 'value' => '59.00', 'kind' => 'regular'],
                ['code' => 'discount', 'label' => 'Discount', 'note' => '10% off bags', 'value' => '-5.90', 'kind' => 'discount'],
                ['code' => 'shipping', 'label' => 'Shipping', 'note' => '', 'value' => '5.00', 'kind' => 'regular'],
                ['code' => 'hyperion_test_fee', 'label' => 'Handling Fee', 'note' => '', 'value' => '2.50', 'kind' => 'regular'],
                ['code' => 'store_credit', 'label' => 'Store Credit', 'note' => '', 'value' => '-3.00', 'kind' => 'discount'],
                ['code' => 'tax', 'label' => 'Tax', 'note' => '', 'value' => '4.38', 'kind' => 'regular'],
                ['code' => 'grand_total', 'label' => 'Order Total', 'note' => '', 'value' => '61.98', 'kind' => 'grand'],
            ],
            $rows
        );
        self::assertFalse($this->viewModel->hasLoadFailure());
    }

    public function testTheDiscountNoteFallsBackToTheCouponCode(): void
    {
        $shipping = $this->totalsAddress(
            ['getSubtotal' => 7.0, 'getDiscountAmount' => -4.9],
            [['subtotal', 'Subtotal', '7.0000'], ['discount', 'Discount', '-4.9000'], ['grand_total', 'Grand Total', '2.1000']]
        );
        $this->quoteWithTotals($shipping, $this->totalsAddress([], []), false, [
            'getGrandTotal' => 2.1,
            'getCouponCode' => 'H20',
        ]);

        $rows = $this->viewModel->getTotalsRows();

        self::assertSame('H20', $rows[1]['note']);
        self::assertSame(['subtotal', 'discount', 'grand_total'], array_column($rows, 'code'), 'no shipping row without a method');
    }

    public function testTheFptRowFollowsTheTotalsSortOrder(): void
    {
        $this->weee->method('getTotal')->willReturn(5.0);
        $this->weee->method('isIncludedInSubtotal')->willReturn(false);
        $shipping = $this->totalsAddress(
            ['getSubtotal' => 59.0, 'getShippingMethod' => 'flatrate_flatrate', 'getShippingAmount' => 5.0, 'getTaxAmount' => 4.87],
            [
                ['subtotal', 'Subtotal', '59.0000'],
                ['shipping', 'Shipping & Handling', '5.0000'],
                ['tax', 'Tax', '4.8700'],
                ['weee_tax', 'FPT', 5.0],
                ['grand_total', 'Grand Total', '73.8700'],
            ]
        );
        $this->quoteWithTotals($shipping, $this->totalsAddress([], []), false, ['getGrandTotal' => 73.87]);

        $rows = $this->viewModel->getTotalsRows();

        self::assertSame(['subtotal', 'shipping', 'weee_tax', 'tax', 'grand_total'], array_column($rows, 'code'));
        self::assertSame('5.00', $rows[2]['value']);
    }

    /**
     * A virtual quote keeps its amounts on the billing address: the rows and
     * the single amount getters read them there.
     */
    public function testAVirtualQuoteReadsItsBillingAddress(): void
    {
        $billing = $this->totalsAddress(
            ['getSubtotal' => 9.99, 'getTaxAmount' => 0.82, 'getDiscountAmount' => -1.0, 'getShippingAmount' => 0.0],
            [
                ['subtotal', 'Subtotal', '9.9900'],
                ['shipping', '', null],
                ['tax', 'Tax', '0.8200'],
                ['grand_total', 'Grand Total', '10.8100'],
            ]
        );
        $shipping = $this->totalsAddress(['getTaxAmount' => 99.0, 'getShippingAmount' => 99.0, 'getDiscountAmount' => -99.0], []);
        $this->quoteWithTotals($shipping, $billing, true, ['getGrandTotal' => 10.81]);

        self::assertSame(0.82, $this->viewModel->getTaxAmount());
        self::assertSame(0.0, $this->viewModel->getShippingAmount());
        self::assertSame(-1.0, $this->viewModel->getDiscountAmount());
        self::assertSame(
            [
                ['code' => 'subtotal', 'label' => 'Subtotal', 'note' => '', 'value' => '9.99', 'kind' => 'regular'],
                ['code' => 'tax', 'label' => 'Tax', 'note' => '', 'value' => '0.82', 'kind' => 'regular'],
                ['code' => 'grand_total', 'label' => 'Order Total', 'note' => '', 'value' => '10.81', 'kind' => 'grand'],
            ],
            $this->viewModel->getTotalsRows()
        );
        self::assertTrue($this->viewModel->isVirtual());
    }

    /**
     * A quote that ships, without a shipping method, whose shipping address
     * stores `$rates` and collected subtotal, shipping (0), tax and grand
     * total. `$showRow` is `hyperion/cart/show_shipping_estimate_row`.
     *
     * @param Rate[] $rates
     */
    private function cartWithoutMethod(array $rates, bool $showRow = true, bool $virtual = false): void
    {
        $collected = [];
        foreach ([
            ['subtotal', 'Subtotal', '59.0000'],
            ['shipping', 'Shipping & Handling', '0.0000'],
            ['tax', 'Tax', '0.0000'],
            ['grand_total', 'Grand Total', '59.0000'],
        ] as [$code, $title, $value]) {
            $collected[$code] = new Total(['code' => $code, 'title' => $title, 'value' => $value], $this->createStub(Json::class));
        }
        $address = $this->createStub(QuoteAddress::class);
        $address->method('getTotals')->willReturn($collected);
        $address->method('getCountryId')->willReturn('US');
        $address->method('getPostcode')->willReturn('90001');
        $address->method('getShippingMethod')->willReturn(null);
        $address->method('getGroupedAllShippingRates')->willReturn($rates === [] ? [] : ['carrier' => $rates]);
        $address->method('__call')->willReturnCallback(
            static fn (string $method) => ['getSubtotal' => 59.0, 'getTaxAmount' => 0.0][$method] ?? null
        );
        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturn(5);
        $quote->method('getStoreId')->willReturn(1);
        $quote->method('isVirtual')->willReturn($virtual);
        $quote->method('getShippingAddress')->willReturn($address);
        $quote->method('getBillingAddress')->willReturn($address);
        $quote->method('getStore')->willReturn($this->createStub(\Magento\Store\Model\Store::class));
        $quote->method('__call')->willReturnCallback(
            static fn (string $method) => ['getGrandTotal' => 59.0, 'getQuoteCurrencyCode' => 'EUR'][$method] ?? null
        );
        $this->checkoutSession->method('getQuote')->willReturn($quote);
        $this->scopeConfig->method('getValue')->willReturn(
            ['subtotal' => '10', 'shipping' => '30', 'tax' => '40', 'grand_total' => '100']
        );
        $this->scopeConfig->method('isSetFlag')->willReturnCallback(
            static fn (string $path) => $path === CartData::CONFIG_SHOW_SHIPPING_ESTIMATE_ROW && $showRow
        );
        $this->shippingMethodConverter->method('modelToDataObject')->willReturnCallback(
            function (Rate $rate): ShippingMethodInterface {
                $error = (string) $rate->getErrorMessage();
                $excl = (float) $rate->getPrice();
                $method = $this->createStub(ShippingMethodInterface::class);
                $method->method('getAvailable')->willReturn($error === '');
                $method->method('getErrorMessage')->willReturn($error === '' ? false : $error);
                $method->method('getPriceExclTax')->willReturn($excl);
                $method->method('getPriceInclTax')->willReturn(round($excl * 1.2, 2));
                return $method;
            }
        );
    }

    private function tableRate(): Rate&Stub
    {
        return $this->rate([
            'code' => 'tablerate_bestway',
            'carrier' => 'tablerate',
            'carrier_title' => 'Best Way',
            'method_title' => 'Table Rate',
            'method' => 'bestway',
            'price' => 3.0,
        ]);
    }

    private function pickupRate(): Rate&Stub
    {
        return $this->rate([
            'code' => 'instore_pickup',
            'carrier' => 'instore',
            'carrier_title' => 'In-Store Pickup Delivery',
            'method_title' => 'Pick in Store',
            'method' => 'pickup',
            'price' => 0.0,
        ]);
    }

    public function testWithoutAMethodTheCartTotalsShowTheCheapestEstimatedRateOutsideTheTotal(): void
    {
        $error = $this->rate(['code' => 'ups_error', 'carrier_title' => 'UPS', 'error_message' => 'No rates.']);
        $this->cartWithoutMethod([$this->flatRate(), $this->tableRate(), $error, $this->pickupRate()]);

        $rows = $this->viewModel->getCartTotalsRows();

        self::assertSame(['subtotal', 'shipping_estimate', 'grand_total'], array_column($rows, 'code'));
        self::assertSame(
            [
                'code' => 'shipping_estimate',
                'label' => 'Shipping from 3.00 (Best Way - Table Rate)',
                'note' => '',
                'value' => '',
                'kind' => 'detail',
            ],
            $rows[1]
        );
        self::assertSame('Order Total (shipping not included)', $rows[2]['label']);
        self::assertSame('59.00', $rows[2]['value'], 'the estimate is not added to the total');
        self::assertSame(['subtotal', 'grand_total'], array_column($this->viewModel->getTotalsRows(), 'code'));
    }

    public function testTheEstimatedRateFollowsTheCartShippingDisplaySetting(): void
    {
        $this->taxConfig->method('displayCartShippingInclTax')->willReturn(true);
        $this->cartWithoutMethod([$this->flatRate(), $this->tableRate()]);

        self::assertSame('Shipping from 3.60 (Best Way - Table Rate)', $this->viewModel->getCartTotalsRows()[1]['label']);
    }

    public function testWithoutAUsableRateTheCartTotalsSayShippingIsCalculatedAtCheckout(): void
    {
        $this->cartWithoutMethod([$this->pickupRate()]);

        $rows = $this->viewModel->getCartTotalsRows();

        self::assertSame(['subtotal', 'shipping_note', 'grand_total'], array_column($rows, 'code'));
        self::assertSame(
            [
                'code' => 'shipping_note',
                'label' => 'Shipping and taxes calculated at checkout',
                'note' => '',
                'value' => '',
                'kind' => 'note',
            ],
            $rows[1]
        );
        self::assertSame('Order Total', $rows[2]['label']);
    }

    public function testWithTheEstimateRowSwitchedOffTheNoteIsShownInstead(): void
    {
        $this->cartWithoutMethod([$this->flatRate()], false);

        self::assertSame(
            ['subtotal', 'shipping_note', 'grand_total'],
            array_column($this->viewModel->getCartTotalsRows(), 'code')
        );
    }

    public function testAVirtualCartGetsNoShippingSummary(): void
    {
        $this->cartWithoutMethod([$this->flatRate()], true, true);

        self::assertSame(
            array_column($this->viewModel->getTotalsRows(), 'code'),
            array_column($this->viewModel->getCartTotalsRows(), 'code')
        );
    }

    public function testACartWithAnAppliedMethodKeepsItsShippingRowOnly(): void
    {
        $shipping = $this->totalsAddress(
            ['getSubtotal' => 59.0, 'getShippingMethod' => 'flatrate_flatrate', 'getShippingAmount' => 5.0],
            [['subtotal', 'Subtotal', '59.0000'], ['shipping', 'Shipping', '5.0000'], ['grand_total', 'Grand Total', '64.0000']]
        );
        $this->quoteWithTotals($shipping, $this->totalsAddress([], []), false, ['getGrandTotal' => 64.0]);

        self::assertSame($this->viewModel->getTotalsRows(), $this->viewModel->getCartTotalsRows());
    }

    public function testTheInStorePickupRateIsNeverAnEstimatorRow(): void
    {
        $this->quoteWithRates([$this->flatRate(), $this->pickupRate()]);

        self::assertSame(['flatrate_flatrate'], array_column($this->viewModel->getShippingRates(), 'code'));
    }

    public function testTheEstimateOutcomeIsNoneWhileTheQuoteHoldsNoDestination(): void
    {
        $address = $this->createStub(QuoteAddress::class);
        $address->method('getCountryId')->willReturn('US');
        $address->method('getGroupedAllShippingRates')->willReturn([]);
        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturn(5);
        $quote->method('getShippingAddress')->willReturn($address);
        $this->checkoutSession->method('getQuote')->willReturn($quote);

        self::assertSame(CartData::ESTIMATE_OUTCOME_NONE, $this->viewModel->getEstimateOutcome());
    }

    public function testTheEstimateOutcomeIsRatesForStoredRatesOfACountryWithoutPostcode(): void
    {
        $address = $this->createStub(QuoteAddress::class);
        $address->method('getCountryId')->willReturn('HK');
        $address->method('getGroupedAllShippingRates')->willReturn(['flatrate' => [$this->flatRate()]]);
        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturn(5);
        $quote->method('getShippingAddress')->willReturn($address);
        $this->checkoutSession->method('getQuote')->willReturn($quote);
        $this->shippingMethodConverter->method('modelToDataObject')->willReturnCallback(
            function (): ShippingMethodInterface {
                $method = $this->createStub(ShippingMethodInterface::class);
                $method->method('getAvailable')->willReturn(true);
                return $method;
            }
        );

        self::assertSame(CartData::ESTIMATE_OUTCOME_RATES, $this->viewModel->getEstimateOutcome());
    }

    public function testTheEstimateOutcomeIsNoneForACustomersCartTheSessionDidNotEstimate(): void
    {
        $this->cartWithDestination(1, false);

        self::assertSame(CartData::ESTIMATE_OUTCOME_NONE, $this->viewModel->getEstimateOutcome());
    }

    /**
     * @return array<string, array{list<string>, string}>
     */
    public static function storedEstimates(): array
    {
        return [
            'a usable rate' => [['flatrate'], CartData::ESTIMATE_OUTCOME_RATES],
            'no rate at all' => [[], CartData::ESTIMATE_OUTCOME_EMPTY],
            'only a rate the carrier refused' => [['error'], CartData::ESTIMATE_OUTCOME_EMPTY],
        ];
    }

    /**
     * The page rendered again after an estimate (a reload, a quantity
     * change) shows the destination and the rates the quote stored, and
     * reports the outcome the estimate answer reported for them.
     *
     * @param list<string> $kinds
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('storedEstimates')]
    public function testTheEstimateOutcomeOfAStoredDestinationReadsTheSameAfterAReload(
        array $kinds,
        string $expected
    ): void {
        $rates = array_map(
            fn (string $kind): Rate => $kind === 'error'
                ? $this->rate(['code' => 'ups_error', 'carrier_title' => 'UPS', 'error_message' => 'No rates.'])
                : $this->flatRate(),
            $kinds
        );
        $this->quoteWithRates($rates);

        $reloaded = $this->viewModel->getEstimateOutcome();
        $this->estimateRequest->markSubmitted();

        self::assertSame($expected, $this->viewModel->getEstimateOutcome(), 'the estimate answer');
        self::assertSame($expected, $reloaded, 'the page rendered again');
    }

    public function testTheEstimateOutcomeIsRatesWhenASubmittedDestinationHasAUsableRate(): void
    {
        $this->quoteWithRates([$this->flatRate()]);
        $this->estimateRequest->markSubmitted();
        $this->estimateRequest->markPreview();

        self::assertSame(CartData::ESTIMATE_OUTCOME_RATES, $this->viewModel->getEstimateOutcome());
        self::assertTrue($this->viewModel->isEstimatePreview());
    }

    public function testTheEstimateOutcomeIsEmptyWithOnlyErrorAndPickupRates(): void
    {
        $this->quoteWithRates([
            $this->rate(['code' => 'ups_error', 'carrier_title' => 'UPS', 'error_message' => 'No rates.']),
            $this->pickupRate(),
        ]);
        $this->estimateRequest->markSubmitted();

        self::assertSame(CartData::ESTIMATE_OUTCOME_EMPTY, $this->viewModel->getEstimateOutcome());
        self::assertFalse($this->viewModel->isEstimatePreview());
    }

    public function testTheEstimateKeyIsTheStoreCode(): void
    {
        $store = $this->createStub(\Magento\Store\Model\Store::class);
        $store->method('getCode')->willReturn('fr_store');
        $quote = $this->createStub(Quote::class);
        $quote->method('getStore')->willReturn($store);
        $this->checkoutSession->method('getQuote')->willReturn($quote);

        self::assertSame('fr_store', $this->viewModel->getEstimateKey());
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('cartsThatShowTheirDestination')]
    public function testTheShoppersOwnCartGetsTheEstimateKey(?int $customerId, bool $signedIn): void
    {
        $quote = $this->cartWithDestination($customerId, $signedIn);
        $quote->method('getStore')->willReturn($this->storeWithCode('fr_store'));

        self::assertSame('fr_store', $this->viewModel->getEstimateKey());
    }

    /**
     * A customer's cart restored for a visitor who is not signed in: no key,
     * so the estimator script neither fills in nor stores a destination of
     * this browser until the session entered one itself.
     */
    public function testACustomersCartOfASessionNotSignedInGetsNoEstimateKey(): void
    {
        $quote = $this->cartWithDestination(1, false);
        $quote->method('getStore')->willReturn($this->storeWithCode('fr_store'));

        self::assertSame('', $this->viewModel->getEstimateKey());
    }

    public function testACustomersCartOfASessionNotSignedInGetsTheKeyOnceTheSessionEnteredTheDestination(): void
    {
        $stored = [];
        $this->checkoutSession->method('__call')->willReturnCallback(
            static function (string $method, array $args) use (&$stored) {
                if ($method === 'setData') {
                    $stored[$args[0]] = $args[1];
                }
                return null;
            }
        );
        $this->checkoutSession->method('getData')->willReturnCallback(
            static function ($key = '') use (&$stored) {
                return $stored[$key] ?? null;
            }
        );
        $quote = $this->cartWithDestination(1, false);
        $quote->method('getStore')->willReturn($this->storeWithCode('fr_store'));
        $estimateDestination = $this->estimateDestination();
        $estimateDestination->rememberEntered($quote, $estimateDestination->takeEntered($quote));

        self::assertSame('fr_store', $this->viewModel->getEstimateKey());
    }

    private function storeWithCode(string $code): \Magento\Store\Model\Store
    {
        $store = $this->createStub(\Magento\Store\Model\Store::class);
        $store->method('getCode')->willReturn($code);
        return $store;
    }

    /**
     * @return array<string, array{bool, string|null, string|null}>
     */
    public static function shippingPolicies(): array
    {
        return [
            'enabled with a text' => [true, "Ships in 2 days.\nFree returns.", "Ships in 2 days.\nFree returns."],
            'enabled with a blank text' => [true, "  \n ", null],
            'disabled' => [false, 'Ships in 2 days.', null],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('shippingPolicies')]
    public function testTheShippingPolicyIsGivenOnlyWhenEnabledAndWritten(bool $enabled, ?string $text, ?string $expected): void
    {
        $this->scopeConfig->method('isSetFlag')->willReturnCallback(
            static fn (string $path) => $path === 'shipping/shipping_policy/enable_shipping_policy' && $enabled
        );
        $this->scopeConfig->method('getValue')->willReturnCallback(
            static fn (string $path) => $path === 'shipping/shipping_policy/shipping_policy_content' ? $text : null
        );

        self::assertSame($expected, $this->viewModel->getShippingPolicy());
    }

    public function testTheShippingTeaserNamesTheAppliedMethodAndItsAmount(): void
    {
        $quote = $this->cartWithDestination(null, false);
        /** @var \Magento\Quote\Model\Quote\Address&\PHPUnit\Framework\MockObject\Stub $address */
        $address = $quote->getShippingAddress();
        $address->method('__call')->willReturnCallback(static fn (string $method) => [
            'getShippingDescription' => 'Flat Rate - Fixed',
            'getShippingAmount' => 5.0,
            'getShippingInclTax' => 6.0,
        ][$method] ?? null);

        self::assertSame(
            ['kind' => 'method', 'amount' => '5.00', 'description' => 'Flat Rate - Fixed'],
            $this->viewModel->getShippingTeaser()
        );
    }

    public function testTheShippingTeaserIsNoneWithoutAnAppliedMethod(): void
    {
        $this->cartWithoutMethod([$this->flatRate()]);

        self::assertSame(['kind' => 'none', 'amount' => '', 'description' => ''], $this->viewModel->getShippingTeaser());
    }

    public function testTheShippingTeaserIsNoneForACustomersCartOfASessionNotSignedIn(): void
    {
        $this->cartWithDestination(1, false);

        self::assertSame('none', $this->viewModel->getShippingTeaser()['kind']);
    }

    /**
     * @param array<int, string> $errors texts of the error messages of the quote
     */
    private function quoteForBlocker(bool $hasItems, bool $hasError, bool $aboveMinimum, array $errors = []): void
    {
        $messages = [];
        foreach ($errors as $text) {
            $message = $this->createStub(MessageInterface::class);
            $message->method('getText')->willReturn($text);
            $messages[] = $message;
        }
        $quote = $this->createStub(Quote::class);
        $quote->method('hasItems')->willReturn($hasItems);
        $quote->method('getData')->willReturnMap([['has_error', null, $hasError]]);
        $quote->method('validateMinimumAmount')->willReturn($aboveMinimum);
        $quote->method('getErrors')->willReturn($messages);
        $this->checkoutSession->method('getQuote')->willReturn($quote);
        $this->minimumAmountMessage->method('getMessage')->willReturn(__('Minimum order amount is %1', '€50.00'));
    }

    public function testACartBelowTheMinimumOrderAmountIsBlockedWithCoresMessage(): void
    {
        $this->quoteForBlocker(true, false, false);

        self::assertSame(
            ['reason' => 'minimum_amount', 'messages' => ['Minimum order amount is €50.00']],
            $this->viewModel->getCheckoutBlocker()
        );
    }

    public function testAQuoteErrorBlocksWithItsTextsOnce(): void
    {
        $this->quoteForBlocker(true, true, true, [
            'Some of the products are out of stock.',
            ' Some of the products are out of stock. ',
            'The requested qty is not available',
            '',
        ]);

        self::assertSame(
            [
                'reason' => 'quote_error',
                'messages' => ['Some of the products are out of stock.', 'The requested qty is not available'],
            ],
            $this->viewModel->getCheckoutBlocker()
        );
    }

    public function testAQuoteErrorWithoutATextStillExplainsItselfAndListsTheMinimumToo(): void
    {
        $this->quoteForBlocker(true, true, false);

        self::assertSame(
            [
                'reason' => 'quote_error',
                'messages' => [
                    'Some items in your cart need attention before you can check out.',
                    'Minimum order amount is €50.00',
                ],
            ],
            $this->viewModel->getCheckoutBlocker()
        );
    }

    public function testAnOrderableOrEmptyCartHasNoBlocker(): void
    {
        $this->quoteForBlocker(true, false, true);
        self::assertNull($this->viewModel->getCheckoutBlocker());

        $this->checkoutSession = $this->createStub(Session::class);
        $empty = $this->createStub(Quote::class);
        $empty->method('hasItems')->willReturn(false);
        $empty->method('validateMinimumAmount')->willReturn(false);
        $this->checkoutSession->method('getQuote')->willReturn($empty);

        self::assertNull($this->viewModel($this->createStub(LoggerInterface::class))->getCheckoutBlocker());
    }

    /**
     * @param array<int, array<string, mixed>> $options what the configuration helper of the product type returns
     */
    private function lineWithOptions(array $options): QuoteItem&Stub
    {
        $helper = $this->createStub(ConfigurationInterface::class);
        $helper->method('getOptions')->willReturn($options);
        $this->configurationPool->method('getByProductType')->willReturn($helper);

        return $this->line(7);
    }

    /**
     * Two options may share a title (two custom options named alike): both
     * are listed, in core's order.
     */
    public function testOptionsAreAListThatKeepsDuplicateLabels(): void
    {
        $this->quoteWithItems([$this->lineWithOptions([
            ['label' => 'Engraving', 'value' => 'Front'],
            ['label' => 'Engraving', 'value' => 'Back'],
            ['label' => '', 'value' => 'dropped'],
            ['label' => 'Note', 'value' => 'a &lt; b &amp; c'],
            ['label' => 'Selections', 'value' => ['1 x Strap <span class="price">€5.00</span>', '2 x Ball']],
        ])]);

        self::assertSame(
            [
                ['label' => 'Engraving', 'value' => 'Front'],
                ['label' => 'Engraving', 'value' => 'Back'],
                ['label' => 'Note', 'value' => 'a < b & c'],
                ['label' => 'Selections', 'value' => '1 x Strap €5.00, 2 x Ball'],
            ],
            $this->viewModel->getItems()[0]['options']
        );
    }

    /**
     * An uploaded file is a customized view: the catalog helper formats it
     * as core's link to the file, of which the text remains.
     */
    public function testAFileOptionShowsTheFormattedValueAsText(): void
    {
        $option = [
            'label' => 'Artwork',
            'value' => 'raw',
            'option_id' => 4,
            'option_type' => 'file',
            'custom_view' => true,
        ];
        $this->productConfiguration->method('getFormattedOptionValue')->willReturnCallback(
            static fn (array $given): array => $given['option_type'] === 'file'
                ? ['value' => '<a href="https://shop.test/sales/download/1" target="_blank">logo.png</a> 100 x 80 px.']
                : ['value' => 'unexpected']
        );
        $this->quoteWithItems([$this->lineWithOptions([$option])]);

        self::assertSame(
            [['label' => 'Artwork', 'value' => 'logo.png 100 x 80 px.']],
            $this->viewModel->getItems()[0]['options']
        );
    }

    /**
     * @param array<string, mixed> $answers isVisibleInSiteVisibility, getProductUrl
     */
    private function product(array $answers): Product&Stub
    {
        $product = $this->createStub(Product::class);
        $product->method('getTypeId')->willReturn('simple');
        $product->method('isVisibleInSiteVisibility')->willReturn($answers['isVisibleInSiteVisibility'] ?? false);
        $product->method('getProductUrl')->willReturn($answers['getProductUrl'] ?? '');

        return $product;
    }

    private function lineOf(Product $product, ?Product $parent = null, ?string $redirectUrl = null): QuoteItem&Stub
    {
        $item = $this->createStub(QuoteItem::class);
        $item->method('getId')->willReturn(7);
        $item->method('getProduct')->willReturn($product);
        $item->method('getData')->willReturnMap([
            ['has_error', null, null],
            ['product_id', null, 33],
            ['redirect_url', null, $redirectUrl],
        ]);
        $item->method('getMessage')->willReturn([]);
        if ($parent !== null) {
            $option = $this->createStub(QuoteItemOption::class);
            $option->method('getProduct')->willReturn($parent);
            $item->method('getOptionByCode')->willReturnMap([['product_type', $option], ['simple_product', null]]);
        }

        return $item;
    }

    /**
     * The child of a grouped product is not visible on its own: the line
     * links to the grouped product its `product_type` option names.
     */
    public function testAGroupedChildLinksToItsParent(): void
    {
        $child = $this->product(['isVisibleInSiteVisibility' => false, 'getProductUrl' => 'https://shop.test/catalog/product/view/id/33']);
        $parent = $this->product(['isVisibleInSiteVisibility' => true, 'getProductUrl' => 'https://shop.test/set-of-straps.html']);
        $this->quoteWithItems([$this->lineOf($child, $parent)]);

        self::assertSame('https://shop.test/set-of-straps.html', $this->viewModel->getItems()[0]['product_url']);
    }

    public function testALineWhoseProductIsNotVisibleInTheSiteHasNoLink(): void
    {
        $hidden = $this->product(['isVisibleInSiteVisibility' => false, 'getProductUrl' => 'https://shop.test/catalog/product/view/id/33']);
        $this->quoteWithItems([$this->lineOf($hidden)]);

        $items = $this->viewModel->getItems();

        self::assertSame('', $items[0]['product_url']);
        self::assertFalse($this->viewModel->hasLoadFailure());
    }

    public function testAVisibleProductAndARedirectUrlLink(): void
    {
        $visible = $this->product(['isVisibleInSiteVisibility' => true, 'getProductUrl' => 'https://shop.test/bag.html']);
        $hidden = $this->product(['isVisibleInSiteVisibility' => false]);
        $this->quoteWithItems([$this->lineOf($visible), $this->lineOf($hidden, null, 'https://shop.test/gift-card')]);

        $items = $this->viewModel->getItems();

        self::assertSame('https://shop.test/bag.html', $items[0]['product_url']);
        self::assertSame('https://shop.test/gift-card', $items[1]['product_url']);
    }

    /**
     * The thumbnail is the one core shows for the line: the product the
     * item resolver picks (the chosen variant or the parent, by the cart
     * thumbnail settings).
     */
    public function testTheThumbnailComesFromTheProductTheItemResolverPicks(): void
    {
        $parent = $this->product(['isVisibleInSiteVisibility' => true]);
        $variant = $this->product([]);
        $item = $this->lineOf($parent);
        $this->itemResolver->method('getFinalProduct')->willReturn($variant);
        $configured = $this->createStub(Image::class);
        $configured->method('getUrl')->willReturn('https://shop.test/media/variant.jpg');
        $this->imageHelper->method('init')->willReturnCallback(
            static fn ($product) => $product === $variant ? $configured : throw new \LogicException('wrong product')
        );
        $this->quoteWithItems([$item]);

        self::assertSame('https://shop.test/media/variant.jpg', $this->viewModel->getItems()[0]['image_url']);
    }
}
