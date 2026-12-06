<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\ViewModel;

use Magento\Catalog\Model\Product;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Pricing\PriceCurrencyInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Item as QuoteItem;
use Magento\Sales\Model\Order;
use Magento\Sales\Model\Order\Item as OrderItem;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magento\Store\Model\Website;
use Magentofullstackdev\HyperionCore\Model\Catalog\MapPriceGate;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ImageRenderer;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ProductSummary;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The Google tag view model: the direct tag and the container settings with their fallbacks,
 * and the GA4 event payloads.
 *
 * @covers \Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag
 */
class GoogleGtagTest extends TestCase
{
    /** @var array<string, mixed> */
    private array $config = [];

    /** @var array<string, bool> SKU => whether the page hides the price */
    private array $hiddenPrices = [];

    private GoogleGtag $viewModel;

    protected function setUp(): void
    {
        $this->viewModel = $this->gtag();
    }

    public function testDisabledUntilActiveWithAnId(): void
    {
        $this->assertFalse($this->viewModel->isEnabled());
        $this->config[GoogleGtag::XML_PATH_GA4_ACTIVE] = 1;
        $this->assertFalse($this->viewModel->isAnalyticsEnabled());
        $this->config[GoogleGtag::XML_PATH_GA4_MEASUREMENT_ID] = ' G-TEST12345 ';
        $this->assertTrue($this->viewModel->isAnalyticsEnabled());
        $this->assertSame('G-TEST12345', $this->viewModel->getMeasurementId());
        $this->assertFalse($this->viewModel->isAdsEnabled());
        $this->config[GoogleGtag::XML_PATH_ADS_ACTIVE] = 1;
        $this->config[GoogleGtag::XML_PATH_ADS_CONVERSION_ID] = 'AW-1';
        $this->assertTrue($this->viewModel->isAdsEnabled());
        $this->assertSame(2, $this->viewModel->getWebsiteId());
        $this->assertSame('EUR', $this->viewModel->getCurrencyCode());
    }

    public function testTheContainerModeNeedsTheSettingAndAValidId(): void
    {
        $this->config[GoogleGtag::XML_PATH_GTM_CONTAINER_ID] = 'GTM-AB12CD3';
        self::assertFalse($this->viewModel->isContainerEnabled(), 'setting off');
        self::assertSame('', $this->viewModel->getContainerId());

        $this->config[GoogleGtag::XML_PATH_GTM_ENABLED] = 1;
        $this->config[GoogleGtag::XML_PATH_GTM_CONTAINER_ID] = '';
        self::assertFalse($this->viewModel->isContainerEnabled(), 'no id');
        self::assertFalse($this->viewModel->isEnabled());

        $this->config[GoogleGtag::XML_PATH_GTM_CONTAINER_ID] = ' GTM-AB12CD3 ';
        self::assertTrue($this->viewModel->isContainerEnabled());
        self::assertSame('GTM-AB12CD3', $this->viewModel->getContainerId());
    }

    public function testTheContainerAloneTurnsTheGoogleTagOn(): void
    {
        $this->config[GoogleGtag::XML_PATH_GTM_ENABLED] = 1;
        $this->config[GoogleGtag::XML_PATH_GTM_CONTAINER_ID] = 'GTM-WXYZ';

        self::assertFalse($this->viewModel->isAnalyticsEnabled());
        self::assertFalse($this->viewModel->isAdsEnabled());
        self::assertTrue($this->viewModel->isEnabled());
    }

    public function testTheDirectTagAnswersDoNotChangeWhileTheContainerIsOn(): void
    {
        $this->config[GoogleGtag::XML_PATH_GA4_ACTIVE] = 1;
        $this->config[GoogleGtag::XML_PATH_GA4_MEASUREMENT_ID] = 'G-TEST12345';
        $this->config[GoogleGtag::XML_PATH_ADS_ACTIVE] = 1;
        $this->config[GoogleGtag::XML_PATH_ADS_CONVERSION_ID] = 'AW-1';
        $this->config[GoogleGtag::XML_PATH_ADS_CONVERSION_LABEL] = 'label';
        $this->config[GoogleGtag::XML_PATH_GTM_ENABLED] = 1;
        $this->config[GoogleGtag::XML_PATH_GTM_CONTAINER_ID] = 'GTM-WXYZ';

        self::assertTrue($this->viewModel->isContainerEnabled());
        self::assertSame('G-TEST12345', $this->viewModel->getMeasurementId());
        self::assertSame('AW-1', $this->viewModel->getAdsConversionId());
        self::assertSame('label', $this->viewModel->getAdsConversionLabel());
    }

    public function testAnInvalidStoredContainerIdTurnsTheContainerOffAndIsLoggedOncePerRequest(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::exactly(2))->method('warning')
            ->with(self::stringContains(GoogleGtag::XML_PATH_GTM_CONTAINER_ID));
        $gtag = $this->gtag($logger);
        $this->config[GoogleGtag::XML_PATH_GTM_ENABLED] = 1;
        $this->config[GoogleGtag::XML_PATH_GTM_CONTAINER_ID] = 'gtm-ab12" onload="x';

        self::assertFalse($gtag->isContainerEnabled());
        self::assertSame('', $gtag->getContainerId());
        self::assertFalse($gtag->isEnabled());

        $gtag->_resetState();
        self::assertSame('', $gtag->getContainerId());
    }

    public function testTheScriptOriginFallsBackToTheDefault(): void
    {
        self::assertSame('https://www.googletagmanager.com', $this->viewModel->getScriptOrigin(), 'not set');
        $this->config[GoogleGtag::XML_PATH_GTM_SCRIPT_ORIGIN] = '';
        self::assertSame('https://www.googletagmanager.com', $this->viewModel->getScriptOrigin(), 'empty');
        $this->config[GoogleGtag::XML_PATH_GTM_SCRIPT_ORIGIN] = ' https://GTM.Example.com/ ';
        self::assertSame('https://gtm.example.com', $this->viewModel->getScriptOrigin());
    }

    public function testAnInvalidStoredScriptOriginReadsAsTheDefaultAndIsLoggedOnce(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')
            ->with(self::stringContains(GoogleGtag::XML_PATH_GTM_SCRIPT_ORIGIN));
        $gtag = $this->gtag($logger);
        $this->config[GoogleGtag::XML_PATH_GTM_SCRIPT_ORIGIN] = 'http://gtm.example.com/path';

        self::assertSame('https://www.googletagmanager.com', $gtag->getScriptOrigin());
        self::assertSame('https://www.googletagmanager.com', $gtag->getScriptOrigin());
    }

    public function testAnUnknownLoadPolicyOrConsentModeReadsAsTheDefault(): void
    {
        self::assertSame('interaction', $this->viewModel->getLoadPolicy());
        self::assertSame('basic', $this->viewModel->getConsentMode());

        $this->config[GoogleGtag::XML_PATH_GTM_LOAD_POLICY] = 'eager';
        $this->config[GoogleGtag::XML_PATH_GTM_CONSENT_MODE] = 'full';
        self::assertSame('interaction', $this->viewModel->getLoadPolicy());
        self::assertSame('basic', $this->viewModel->getConsentMode());

        foreach (['interaction', 'idle', 'immediate'] as $policy) {
            $this->config[GoogleGtag::XML_PATH_GTM_LOAD_POLICY] = $policy;
            self::assertSame($policy, $this->viewModel->getLoadPolicy());
        }
        foreach (['off', 'basic', 'advanced'] as $mode) {
            $this->config[GoogleGtag::XML_PATH_GTM_CONSENT_MODE] = $mode;
            self::assertSame($mode, $this->viewModel->getConsentMode());
        }
    }

    public function testTheNoscriptFrameNeedsTheSettingTheContainerAndNoCookieRestriction(): void
    {
        $this->config[GoogleGtag::XML_PATH_GTM_NOSCRIPT_IFRAME] = 1;
        self::assertFalse($this->viewModel->isNoscriptIframeEnabled(), 'container off');

        $this->config[GoogleGtag::XML_PATH_GTM_ENABLED] = 1;
        $this->config[GoogleGtag::XML_PATH_GTM_CONTAINER_ID] = 'GTM-WXYZ';
        self::assertTrue($this->viewModel->isNoscriptIframeEnabled());

        $this->config[GoogleGtag::XML_PATH_COOKIE_RESTRICTION] = 1;
        self::assertFalse($this->viewModel->isNoscriptIframeEnabled(), 'cookie restriction on');

        $this->config[GoogleGtag::XML_PATH_COOKIE_RESTRICTION] = 0;
        $this->config[GoogleGtag::XML_PATH_GTM_NOSCRIPT_IFRAME] = 0;
        self::assertFalse($this->viewModel->isNoscriptIframeEnabled(), 'setting off');
    }

    public function testPurchasePayloadMatchesCoreOrderTracking(): void
    {
        $item = $this->createStub(OrderItem::class);
        $item->method('getSku')->willReturn('24-MB01');
        $item->method('getName')->willReturn('Joust Duffle Bag');
        $item->method('getPrice')->willReturn(34.0);
        $item->method('getQtyOrdered')->willReturn(2.0);
        $order = $this->createStub(Order::class);
        $order->method('getAllVisibleItems')->willReturn([$item]);
        $order->method('getIncrementId')->willReturn('000000123');
        $order->method('getGrandTotal')->willReturn(76.805);
        $order->method('getTaxAmount')->willReturn(3.8);
        $order->method('getShippingAmount')->willReturn(5.0);
        $order->method('getOrderCurrencyCode')->willReturn('USD');
        $order->method('getCouponCode')->willReturn('SAVE');

        $this->assertSame(
            [
                'transaction_id' => '000000123',
                'value' => 76.81,
                'tax' => 3.8,
                'shipping' => 5.0,
                'currency' => 'USD',
                'items' => [['item_id' => '24-MB01', 'item_name' => 'Joust Duffle Bag', 'price' => 34.0, 'quantity' => 2]],
                'coupon' => 'SAVE',
            ],
            $this->viewModel->purchase($order)
        );
    }

    public function testAddToCartAndBeginCheckoutUseQuoteItems(): void
    {
        $item = $this->quoteItem();

        $add = $this->viewModel->addToCart($item, 2);
        $this->assertSame('EUR', $add['currency']);
        $this->assertSame(104.0, $add['value']);
        $this->assertSame(2.0, $add['items'][0]['quantity']);

        $begin = $this->viewModel->beginCheckout($this->quote([$item], null));
        $this->assertSame(161.0, $begin['value']);
        $this->assertSame(3.0, $begin['items'][0]['quantity']);
        $this->assertArrayNotHasKey('coupon', $begin);
        $this->assertEquals($begin, json_decode($this->viewModel->toJson($begin), true));
    }

    public function testViewCartDescribesTheQuoteWithoutACoupon(): void
    {
        $quote = $this->quote([$this->quoteItem()], null);

        self::assertSame(
            [
                'currency' => 'EUR',
                'value' => 161.0,
                'items' => [['item_id' => 'WH01-S-Red', 'item_name' => 'Hoodie', 'price' => 52.0, 'quantity' => 3.0]],
            ],
            $this->viewModel->viewCart($quote)
        );
        self::assertSame($this->viewModel->beginCheckout($quote), $this->viewModel->viewCart($quote));
    }

    public function testViewCartCarriesTheCouponOfTheQuote(): void
    {
        $payload = $this->viewModel->viewCart($this->quote([$this->quoteItem()], 'H20'));

        self::assertSame('H20', $payload['coupon']);
        self::assertSame(161.0, $payload['value']);
    }

    public function testRemoveFromCartHasTheShapeOfAddToCart(): void
    {
        $item = $this->quoteItem();

        self::assertSame(
            [
                'currency' => 'EUR',
                'value' => 52.0,
                'items' => [['item_id' => 'WH01-S-Red', 'item_name' => 'Hoodie', 'price' => 52.0, 'quantity' => 1.0]],
            ],
            $this->viewModel->removeFromCart($item, 1)
        );
        self::assertSame($this->viewModel->addToCart($item, 1), $this->viewModel->removeFromCart($item, 1));
    }

    public function testAnAddOfSeveralLinesReportsEachLineWithItsQuantityAndTheSummedValue(): void
    {
        $strapA = $this->quoteLine('24-WG085', 'Sprite Yoga Strap 6 foot', 14.0);
        $strapB = $this->quoteLine('24-WG086', 'Sprite Yoga Strap 8 foot', 17.0);

        self::assertSame(
            [
                'currency' => 'EUR',
                'value' => 45.0,
                'items' => [
                    [
                        'item_id' => '24-WG085',
                        'item_name' => 'Sprite Yoga Strap 6 foot',
                        'price' => 14.0,
                        'quantity' => 2.0,
                    ],
                    [
                        'item_id' => '24-WG086',
                        'item_name' => 'Sprite Yoga Strap 8 foot',
                        'price' => 17.0,
                        'quantity' => 1.0,
                    ],
                ],
            ],
            $this->viewModel->addToCartLines([['item' => $strapA, 'qty' => 2.0], ['item' => $strapB, 'qty' => 1.0]])
        );
    }

    public function testTheValueOfSeveralLinesIsRoundedOnceToTwoDecimals(): void
    {
        $payload = $this->viewModel->addToCartLines([
            ['item' => $this->quoteLine('A', 'A', 10.33), 'qty' => 3.0],
            ['item' => $this->quoteLine('B', 'B', 1.11), 'qty' => 1.0],
        ]);

        self::assertSame(32.1, $payload['value']);
    }

    public function testOneLineGivesExactlyThePayloadOfASingleAdd(): void
    {
        $item = $this->quoteItem();

        $payload = $this->viewModel->addToCartLines([['item' => $item, 'qty' => 2.0]]);

        self::assertSame(
            [
                'currency' => 'EUR',
                'value' => 104.0,
                'items' => [['item_id' => 'WH01-S-Red', 'item_name' => 'Hoodie', 'price' => 52.0, 'quantity' => 2.0]],
            ],
            $payload
        );
        self::assertSame($this->viewModel->addToCart($item, 2.0), $payload);
        self::assertSame(
            $this->viewModel->toJson($this->viewModel->addToCart($item, 2.0)),
            $this->viewModel->toJson($payload)
        );
    }

    public function testCartLinesKeepTheirPricesAndTheValueWithoutAskingTheAdvertisedPriceRule(): void
    {
        $mapPriceGate = $this->createMock(MapPriceGate::class);
        $mapPriceGate->expects(self::never())->method('isPriceHidden');
        $summary = $this->createStub(ProductSummary::class);
        $gtag = new GoogleGtag(
            $this->createStub(ScopeConfigInterface::class),
            $this->storeManager(),
            $summary,
            $this->createStub(LoggerInterface::class),
            $mapPriceGate
        );

        $payload = $gtag->addToCartLines([
            ['item' => $this->quoteLine('MAP01', 'Advertised Jacket', 80.0), 'qty' => 1.0],
            ['item' => $this->quoteLine('MJ01', 'Beaumont Summit Kit', 49.0), 'qty' => 1.0],
        ]);

        self::assertSame(129.0, $payload['value']);
        self::assertSame([80.0, 49.0], array_column($payload['items'], 'price'));
    }

    public function testAddToWishlistDescribesOneProduct(): void
    {
        self::assertSame(
            [
                'currency' => 'EUR',
                'value' => 49.0,
                'items' => [['item_id' => 'MJ01', 'item_name' => 'Beaumont Summit Kit', 'price' => 49.0, 'quantity' => 1.0]],
            ],
            $this->viewModel->addToWishlist($this->product('MJ01', 'Beaumont Summit Kit'))
        );
    }

    public function testSearchCarriesTheTerm(): void
    {
        self::assertSame(['search_term' => 'red hoodie'], $this->viewModel->search(' red hoodie '));
    }

    public function testAProductWhosePageHidesItsPriceIsDescribedWithoutPriceOrValue(): void
    {
        $this->hiddenPrices['MAP01'] = true;
        $hidden = $this->product('MAP01', 'Advertised Jacket');
        $shown = $this->product('MJ01', 'Beaumont Summit Kit');

        foreach (['view_item' => $this->viewModel->viewItem($hidden), 'add_to_wishlist' => $this->viewModel->addToWishlist($hidden)] as $event => $payload) {
            self::assertArrayNotHasKey('value', $payload, $event);
            self::assertArrayNotHasKey('price', $payload['items'][0], $event);
            self::assertSame('MAP01', $payload['items'][0]['item_id'], $event);
            self::assertSame('EUR', $payload['currency'], $event);
        }

        $list = $this->viewModel->viewItemList([$hidden, $shown], 'category-12', 'Jackets');
        self::assertArrayNotHasKey('price', $list['items'][0]);
        self::assertSame(0, $list['items'][0]['index']);
        self::assertSame(49.0, $list['items'][1]['price']);

        $view = $this->viewModel->viewItem($shown);
        self::assertSame(49.0, $view['value']);
        self::assertSame(49.0, $view['items'][0]['price']);
        $wish = $this->viewModel->addToWishlist($shown);
        self::assertSame(49.0, $wish['value']);
        self::assertSame(49.0, $wish['items'][0]['price']);
    }

    public function testAnInvalidUtf8ByteIsReplacedInTheJsonAndNothingIsLogged(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::never())->method(self::anything());
        $gtag = $this->gtag(null, $this->realSummary($logger));

        $json = $gtag->toJson(['search_term' => "caf\xC3"]);

        self::assertNotSame('', $json);
        self::assertSame("caf\u{FFFD}", json_decode($json, true)['search_term']);
    }

    public function testAnUnencodablePayloadGivesAnEmptyStringAndOneWarning(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::logicalNot(self::stringContains('secret')));
        $gtag = $this->gtag(null, $this->realSummary($logger));

        self::assertSame('', $gtag->toJson(['value' => NAN, 'item_name' => 'secret']));
    }

    private function gtag(?LoggerInterface $logger = null, ?ProductSummary $summary = null): GoogleGtag
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturnCallback(fn (string $path) => !empty($this->config[$path]));
        $scopeConfig->method('getValue')->willReturnCallback(fn (string $path) => $this->config[$path] ?? null);
        if ($summary === null) {
            $summary = $this->createStub(ProductSummary::class);
            $summary->method('toJson')->willReturnCallback(static fn (array $data) => (string) json_encode($data));
            $summary->method('getFinalPrice')->willReturn(49.0);
        }
        $mapPriceGate = $this->createStub(MapPriceGate::class);
        $mapPriceGate->method('isPriceHidden')->willReturnCallback(
            fn (Product $product) => $this->hiddenPrices[(string) $product->getSku()] ?? false
        );

        return new GoogleGtag(
            $scopeConfig,
            $this->storeManager(),
            $summary,
            $logger ?? $this->createStub(LoggerInterface::class),
            $mapPriceGate
        );
    }

    private function storeManager(): StoreManagerInterface
    {
        $store = $this->createStub(Store::class);
        $store->method('getCurrentCurrencyCode')->willReturn('EUR');
        $store->method('getCode')->willReturn('default');
        $website = $this->createStub(Website::class);
        $website->method('getId')->willReturn(2);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $storeManager->method('getWebsite')->willReturn($website);

        return $storeManager;
    }

    private function realSummary(LoggerInterface $logger): ProductSummary
    {
        return new ProductSummary(
            $this->createStub(ImageRenderer::class),
            $this->createStub(PriceCurrencyInterface::class),
            $this->storeManager(),
            $logger,
            $this->createStub(MapPriceGate::class)
        );
    }

    private function product(string $sku, string $name): Product
    {
        $product = $this->createStub(Product::class);
        $product->method('getSku')->willReturn($sku);
        $product->method('getName')->willReturn($name);

        return $product;
    }

    private function quoteItem(): QuoteItem
    {
        $item = $this->createStub(QuoteItem::class);
        $item->method('getSku')->willReturn('WH01-S-Red');
        $item->method('getName')->willReturn('Hoodie');
        $item->method('getPrice')->willReturn(52.0);
        $item->method('getQty')->willReturn(3.0);

        return $item;
    }

    private function quoteLine(string $sku, string $name, float $price): QuoteItem
    {
        $item = $this->createStub(QuoteItem::class);
        $item->method('getSku')->willReturn($sku);
        $item->method('getName')->willReturn($name);
        $item->method('getPrice')->willReturn($price);

        return $item;
    }

    /**
     * @param array<int, QuoteItem> $items
     */
    private function quote(array $items, ?string $coupon): Quote
    {
        $quote = $this->createStub(Quote::class);
        $quote->method('getAllVisibleItems')->willReturn($items);
        // Magic DataObject getters (quote_currency_code, grand_total, coupon_code) go through __call.
        $quote->method('__call')->willReturnCallback(static fn (string $name) => match ($name) {
            'getQuoteCurrencyCode' => 'EUR',
            'getGrandTotal' => 161.0,
            'getCouponCode' => $coupon,
            default => null,
        });

        return $quote;
    }
}
