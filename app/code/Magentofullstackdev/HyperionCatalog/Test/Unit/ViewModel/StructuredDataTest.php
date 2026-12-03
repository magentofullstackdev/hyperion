<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\ViewModel;

use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\Product\Url as ProductUrl;
use Magento\Catalog\Pricing\Price\FinalPrice;
use Magento\Catalog\Pricing\Price\SpecialPrice;
use Magento\ConfigurableProduct\Model\Product\Type\Configurable;
use Magento\Eav\Model\Config as EavConfig;
use Magento\Eav\Model\Entity\Attribute\AbstractAttribute;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\DataObject;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\Pricing\Amount\AmountInterface;
use Magento\Framework\Pricing\PriceCurrencyInterface;
use Magento\Framework\Pricing\PriceInfo\Base as PriceInfo;
use Magento\Framework\Registry;
use Magento\Framework\Stdlib\DateTime\TimezoneInterface;
use Magento\Framework\UrlInterface;
use Magento\Review\Model\ResourceModel\Review\Collection as ReviewCollection;
use Magento\Review\Model\ResourceModel\Review\CollectionFactory as ReviewCollectionFactory;
use Magento\Review\Model\ReviewSummary;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCatalog\ViewModel\ProductView;
use Magentofullstackdev\HyperionCatalog\ViewModel\Stock;
use Magentofullstackdev\HyperionCatalog\ViewModel\StructuredData;
use Magentofullstackdev\HyperionCore\Model\Catalog\MapPriceGate;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ImageRenderer;
use Magentofullstackdev\HyperionCore\ViewModel\JsonLd;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCatalog\ViewModel\StructuredData
 */
class StructuredDataTest extends TestCase
{
    private const URL = 'https://shop.test/joust-duffle-bag.html';

    /** The store's today in every fixture. */
    private const TODAY = '2030-01-15';

    public function testASimpleProductIsOneProductWithAnOffer(): void
    {
        $document = $this->viewModel()->buildProduct($this->product());

        self::assertSame('https://schema.org', $document['@context']);
        self::assertSame('Product', $document['@type']);
        self::assertSame('Joust Duffle Bag', $document['name']);
        self::assertSame('24-MB01', $document['sku']);
        self::assertSame(self::URL, $document['url']);
        self::assertSame(
            ['https://shop.test/media/cache/1200/m/b/mb01.jpg', 'https://shop.test/media/cache/large/m/b/mb01.jpg'],
            $document['image']
        );
        self::assertSame('The sporty Joust Duffle Bag can not be beat.', $document['description']);
        self::assertSame(
            [
                '@type' => 'Offer',
                'price' => '34.00',
                'priceCurrency' => 'EUR',
                'availability' => 'https://schema.org/InStock',
                'url' => self::URL,
                'itemCondition' => 'https://schema.org/NewCondition',
            ],
            $document['offers']
        );
    }

    public function testOptionalFieldsAreOmittedWhenNothingConfiguresThem(): void
    {
        $document = $this->viewModel()->buildProduct($this->product());

        foreach (['brand', 'gtin', 'aggregateRating', 'review'] as $key) {
            self::assertArrayNotHasKey($key, $document);
        }
        foreach (['priceValidUntil', 'shippingDetails', 'hasMerchantReturnPolicy'] as $key) {
            self::assertArrayNotHasKey($key, $document['offers']);
        }
    }

    public function testAnOutOfStockProductIsOfferedOutOfStock(): void
    {
        $document = $this->viewModel()->buildProduct($this->product(['available' => false]));

        self::assertSame('https://schema.org/OutOfStock', $document['offers']['availability']);
    }

    /**
     * @return array<string, array{string, bool, string}>
     */
    public static function availabilityStates(): array
    {
        return [
            'backorder' => ['backorder', true, 'https://schema.org/BackOrder'],
            'preorder' => ['preorder', true, 'https://schema.org/PreOrder'],
            'low stock' => ['low', true, 'https://schema.org/InStock'],
            'not available whatever the state' => ['preorder', false, 'https://schema.org/OutOfStock'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('availabilityStates')]
    public function testTheOfferAvailabilityFollowsTheStockState(string $state, bool $available, string $expected): void
    {
        $document = $this->viewModel(['states' => ['24-MB01' => $state]])
            ->buildProduct($this->product(['available' => $available]));

        self::assertSame($expected, $document['offers']['availability']);
    }

    public function testBrandAndGtinComeFromTheConfiguredAttributes(): void
    {
        $product = $this->product([
            'data' => ['manufacturer' => '12', 'ean' => '4006381 333931'],
            'sourced' => ['manufacturer' => 'Joust'],
        ]);
        $viewModel = $this->viewModel([
            'config' => ['hyperion/seo/brand_attribute' => 'manufacturer', 'hyperion/seo/gtin_attribute' => 'ean'],
        ]);

        $document = $viewModel->buildProduct($product);

        self::assertSame(['@type' => 'Brand', 'name' => 'Joust'], $document['brand']);
        self::assertSame('4006381333931', $document['gtin']);
    }

    /**
     * @return array<string, array{array<string, mixed>, float, float|false, string}>
     */
    public static function specialPriceWindowProvider(): array
    {
        return [
            'a running sale ends on its to date' => [
                ['special_from_date' => '2030-01-01 00:00:00', 'special_to_date' => '2030-01-31 00:00:00'],
                29.0,
                29.0,
                '2030-01-31',
            ],
            'a sale without a start date that ends today' => [
                ['special_to_date' => '2030-01-15 00:00:00'],
                29.0,
                29.0,
                '2030-01-15',
            ],
            'an ended sale gives no date' => [
                ['special_from_date' => '2029-12-01 00:00:00', 'special_to_date' => '2030-01-10 00:00:00'],
                34.0,
                false,
                '',
            ],
            'a sale that has not started gives no date' => [
                ['special_from_date' => '2030-01-20 00:00:00', 'special_to_date' => '2030-01-31 00:00:00'],
                34.0,
                false,
                '',
            ],
            'an open-ended sale gives no date' => [
                ['special_from_date' => '2030-01-01 00:00:00'],
                29.0,
                29.0,
                '',
            ],
            'a lower price than the special price gives no date' => [
                ['special_from_date' => '2030-01-01 00:00:00', 'special_to_date' => '2030-01-31 00:00:00'],
                25.0,
                29.0,
                '',
            ],
        ];
    }

    /**
     * @param array<string, string> $dates special_from_date and special_to_date
     * @param float $finalPrice
     * @param float|false $specialValue what core's special price model computes
     * @param string $expected
     */
    #[DataProvider('specialPriceWindowProvider')]
    public function testTheOfferIsBoundedOnlyWhileTheSpecialPriceApplies(
        array $dates,
        float $finalPrice,
        float|false $specialValue,
        string $expected
    ): void {
        $product = $this->product([
            'data' => ['special_price' => '29'] + $dates,
            'price' => $finalPrice,
            'special' => $specialValue,
        ]);

        $offer = $this->viewModel()->buildProduct($product)['offers'];

        if ($expected === '') {
            self::assertArrayNotHasKey('priceValidUntil', $offer);
        } else {
            self::assertSame($expected, $offer['priceValidUntil']);
        }
    }

    public function testAProductWhosePageHidesItsPriceHasNoOffer(): void
    {
        $document = $this->viewModel(['mapHidden' => ['24-MB01']])->buildProduct($this->product());

        self::assertSame('Product', $document['@type']);
        self::assertSame('Joust Duffle Bag', $document['name']);
        self::assertArrayNotHasKey('offers', $document);
    }

    public function testAVariantWhosePageHidesItsPriceHasNoOffer(): void
    {
        $visible = $this->product(['sku' => 'MH01-S-Red', 'price' => 52.0]);
        $hidden = $this->product(['sku' => 'MH01-M-Red', 'price' => 48.0]);
        $parent = $this->product([
            'sku' => 'MH01',
            'type' => $this->configurableType(['color'], [$visible, $hidden]),
            'typeId' => 'configurable',
        ]);

        $document = $this->viewModel(['mapHidden' => ['MH01-M-Red']])->buildProduct($parent);

        self::assertCount(2, $document['hasVariant']);
        self::assertSame('52.00', $document['hasVariant'][0]['offers']['price']);
        self::assertSame('MH01-M-Red', $document['hasVariant'][1]['sku']);
        self::assertArrayNotHasKey('offers', $document['hasVariant'][1]);
    }

    public function testEachVariantOfferCarriesTheStateOfItsVariant(): void
    {
        $backorder = $this->product(['sku' => 'MH01-S-Red']);
        $inStock = $this->product(['sku' => 'MH01-M-Red']);
        $parent = $this->product([
            'sku' => 'MH01',
            'type' => $this->configurableType(['color'], [$backorder, $inStock]),
            'typeId' => 'configurable',
        ]);

        $document = $this->viewModel(['states' => ['MH01-S-Red' => 'backorder']])->buildProduct($parent);

        self::assertSame('https://schema.org/BackOrder', $document['hasVariant'][0]['offers']['availability']);
        self::assertSame('https://schema.org/InStock', $document['hasVariant'][1]['offers']['availability']);
    }

    public function testTheAggregateOfferOfALargeGroupTakesTheStateOfTheParent(): void
    {
        $children = [];
        for ($i = 0; $i <= StructuredData::VARIANT_LIMIT; $i++) {
            $children[] = $this->product(['sku' => 'V' . $i, 'price' => 10.0 + $i]);
        }
        $parent = $this->product(['sku' => 'MH01', 'type' => $this->configurableType(['color'], $children), 'typeId' => 'configurable']);

        $document = $this->viewModel(['states' => ['MH01' => 'preorder']])->buildProduct($parent);

        self::assertSame('https://schema.org/PreOrder', $document['offers']['availability']);
    }

    public function testTheAggregateOfferOfALargeGroupLeavesHiddenPricesOut(): void
    {
        $children = [];
        for ($i = 0; $i <= StructuredData::VARIANT_LIMIT; $i++) {
            $children[] = $this->product(['sku' => 'V' . $i, 'price' => 10.0 + $i]);
        }
        $parent = $this->product(['type' => $this->configurableType(['color'], $children), 'typeId' => 'configurable']);

        $document = $this->viewModel(['mapHidden' => ['V0']])->buildProduct($parent);

        self::assertSame('11.00', $document['offers']['lowPrice']);
        self::assertSame('60.00', $document['offers']['highPrice']);
        self::assertSame(50, $document['offers']['offerCount']);
    }

    public function testShippingAndReturnsAppearOnlyWithTheirSettings(): void
    {
        $viewModel = $this->viewModel([
            'config' => [
                'hyperion/seo/return_days' => '30',
                'hyperion/seo/return_fees' => 'free',
                'hyperion/seo/shipping_rate' => '4.5',
                'hyperion/seo/shipping_country' => 'de, at',
            ],
        ]);

        $offer = $viewModel->buildProduct($this->product())['offers'];

        self::assertSame(
            [
                '@type' => 'OfferShippingDetails',
                'shippingRate' => ['@type' => 'MonetaryAmount', 'value' => '4.50', 'currency' => 'EUR'],
                'shippingDestination' => ['@type' => 'DefinedRegion', 'addressCountry' => ['DE', 'AT']],
            ],
            $offer['shippingDetails']
        );
        self::assertSame(
            [
                '@type' => 'MerchantReturnPolicy',
                'applicableCountry' => ['DE', 'AT'],
                'returnPolicyCategory' => 'https://schema.org/MerchantReturnFiniteReturnWindow',
                'merchantReturnDays' => 30,
                'returnFees' => 'https://schema.org/FreeReturn',
            ],
            $offer['hasMerchantReturnPolicy']
        );
    }

    public function testAConfigurableProductIsAGroupOfItsSaleableVariants(): void
    {
        $red = $this->product(['sku' => 'MH01-S-Red', 'name' => 'Hoodie S Red', 'price' => 52.0,
            'data' => ['color' => '58', 'size' => '167', 'image' => '/m/h/red.jpg'],
            'sourced' => ['color' => 'Red', 'size' => 'S']]);
        $disabled = $this->product(['sku' => 'MH01-M-Red', 'status' => 2]);
        $soldOut = $this->product(['sku' => 'MH01-L-Red', 'salable' => false]);
        $parent = $this->product([
            'sku' => 'MH01',
            'type' => $this->configurableType(['color', 'size', 'material'], [$red, $disabled, $soldOut]),
            'typeId' => 'configurable',
        ]);

        $document = $this->viewModel()->buildProduct($parent);

        self::assertSame('ProductGroup', $document['@type']);
        self::assertSame('MH01', $document['productGroupID']);
        self::assertSame(['https://schema.org/color', 'https://schema.org/size'], $document['variesBy']);
        self::assertArrayNotHasKey('offers', $document);
        self::assertCount(1, $document['hasVariant']);
        $variant = $document['hasVariant'][0];
        self::assertSame('MH01-S-Red', $variant['sku']);
        self::assertSame('Hoodie S Red', $variant['name']);
        self::assertSame('Red', $variant['color']);
        self::assertSame('S', $variant['size']);
        self::assertSame('https://shop.test/media/cache/product_page_image_large/m/h/red.jpg', $variant['image']);
        self::assertSame('52.00', $variant['offers']['price']);
        self::assertSame(self::URL, $variant['offers']['url']);
    }

    public function testAGroupAboveTheVariantCapCarriesOneAggregateOffer(): void
    {
        $children = [];
        for ($i = 0; $i <= StructuredData::VARIANT_LIMIT; $i++) {
            $children[] = $this->product(['sku' => 'V' . $i, 'price' => 10.0 + $i]);
        }
        $parent = $this->product(['type' => $this->configurableType(['color'], $children), 'typeId' => 'configurable']);

        $document = $this->viewModel()->buildProduct($parent);

        self::assertArrayNotHasKey('hasVariant', $document);
        self::assertSame('AggregateOffer', $document['offers']['@type']);
        self::assertSame('10.00', $document['offers']['lowPrice']);
        self::assertSame('60.00', $document['offers']['highPrice']);
        self::assertSame(51, $document['offers']['offerCount']);
    }

    public function testABundleIsOfferedFromItsLowestToItsHighestPrice(): void
    {
        $document = $this->viewModel()->buildProduct(
            $this->product(['typeId' => 'bundle', 'minimal' => 61.0, 'maximal' => 102.5])
        );

        self::assertSame('Product', $document['@type']);
        self::assertSame('AggregateOffer', $document['offers']['@type']);
        self::assertSame('61.00', $document['offers']['lowPrice']);
        self::assertSame('102.50', $document['offers']['highPrice']);
        self::assertSame('EUR', $document['offers']['priceCurrency']);
    }

    public function testTheRatingIsOnAFiveScaleWithOneRatingPerReview(): void
    {
        $review = new DataObject([
            'nickname' => 'Roni',
            'created_at' => '2025-03-04 10:11:12',
            'detail' => '<p>Roomy &amp; sturdy.</p>',
            'title' => 'Great bag',
            'rating_votes' => [new DataObject(['percent' => 80]), new DataObject(['percent' => 100])],
        ]);
        $product = $this->product(['data' => ['reviews_count' => 3, 'rating_summary' => 90]]);

        $document = $this->viewModel(['reviews' => [$review]])->buildProduct($product);

        self::assertSame(
            ['@type' => 'AggregateRating', 'ratingValue' => 4.5, 'bestRating' => 5, 'worstRating' => 1, 'reviewCount' => 3],
            $document['aggregateRating']
        );
        self::assertSame(
            [[
                '@type' => 'Review',
                'author' => ['@type' => 'Person', 'name' => 'Roni'],
                'datePublished' => '2025-03-04',
                'reviewBody' => 'Roomy & sturdy.',
                'name' => 'Great bag',
                'reviewRating' => ['@type' => 'Rating', 'ratingValue' => 4.5, 'bestRating' => 5, 'worstRating' => 1],
            ]],
            $document['review']
        );
    }

    public function testNothingIsPrintedWhenMageOsSeoOwnsTheStructuredData(): void
    {
        $viewModel = $this->viewModel(['current' => $this->product(), 'seoModule' => true]);

        self::assertTrue($viewModel->isOwnedExternally());
        self::assertSame('', $viewModel->getProductJson());
    }

    public function testThePrintedDocumentCannotCloseItsScriptElement(): void
    {
        $name = 'Bag </script><script>alert(1)</script> <!-- & "quotes" \'apostrophe\'';
        $viewModel = $this->viewModel(['current' => $this->product(['name' => $name])]);

        $json = $viewModel->getProductJson();

        self::assertStringNotContainsString('</script', $json);
        self::assertStringNotContainsString('<!--', $json);
        self::assertStringNotContainsString('<', $json);
        // The escaped form of the closing tag, built here so the file holds the sequence only once.
        self::assertStringContainsString(substr((string) json_encode('</script>', JSON_HEX_TAG | JSON_UNESCAPED_SLASHES), 1, -1), $json);
        self::assertStringContainsString('https://shop.test/joust-duffle-bag.html', $json);
        self::assertSame($name, json_decode($json, true)['name']);
    }

    public function testNoProductMeansNoDocument(): void
    {
        $viewModel = $this->viewModel();

        self::assertSame('', $viewModel->getProductJson());
    }

    public function testAFailureIsLoggedAndPrintsNothing(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('price index down'));
        $viewModel = $this->viewModel(['current' => $this->product(['priceFailure' => true]), 'logger' => $logger]);

        self::assertSame('', $viewModel->getProductJson());
    }

    /**
     * @param string[] $codes Super attribute codes
     * @param Product[] $children
     */
    private function configurableType(array $codes, array $children): Configurable
    {
        $type = $this->createStub(Configurable::class);
        $type->method('getConfigurableAttributes')->willReturn(array_map(
            static fn (string $code): DataObject => new DataObject([
                'product_attribute' => new DataObject(['attribute_code' => $code]),
            ]),
            $codes
        ));
        $type->method('getUsedProducts')->willReturn($children);

        return $type;
    }

    /**
     * @param array<string, mixed> $o name, sku, price, minimal, maximal, data, sourced, type, typeId,
     *                                available, salable, status, priceFailure, special
     */
    private function product(array $o = []): Product
    {
        $data = ($o['data'] ?? []) + [
            'description' => '<style>#html-body [data-pb-style=X]{color:red}</style>'
                . '<div data-content-type="text"><p>The sporty Joust Duffle Bag {{widget type="x"}}can not be beat.</p></div>',
        ];
        $sourced = $o['sourced'] ?? [];

        $amount = $this->createStub(AmountInterface::class);
        $amount->method('getValue')->willReturn($o['price'] ?? 34.0);
        $minimal = $this->createStub(AmountInterface::class);
        $minimal->method('getValue')->willReturn($o['minimal'] ?? ($o['price'] ?? 34.0));
        $maximal = $this->createStub(AmountInterface::class);
        $maximal->method('getValue')->willReturn($o['maximal'] ?? ($o['price'] ?? 34.0));
        $finalPrice = $this->createStub(FinalPrice::class);
        if (!empty($o['priceFailure'])) {
            $finalPrice->method('getAmount')->willThrowException(new \RuntimeException('price index down'));
        } else {
            $finalPrice->method('getAmount')->willReturn($amount);
        }
        $finalPrice->method('getMinimalPrice')->willReturn($minimal);
        $finalPrice->method('getMaximalPrice')->willReturn($maximal);
        $finalPrice->method('getValue')->willReturn($o['price'] ?? 34.0);
        $specialPrice = $this->createStub(SpecialPrice::class);
        $specialPrice->method('getValue')->willReturn($o['special'] ?? false);
        $priceInfo = $this->createStub(PriceInfo::class);
        $priceInfo->method('getPrice')->willReturnCallback(
            static fn (string $code) => $code === SpecialPrice::PRICE_CODE ? $specialPrice : $finalPrice
        );

        $urlModel = $this->createStub(ProductUrl::class);
        $urlModel->method('getUrl')->willReturn(self::URL);

        $product = $this->createStub(Product::class);
        $product->method('getId')->willReturn(14);
        $product->method('getName')->willReturn($o['name'] ?? 'Joust Duffle Bag');
        $product->method('getSku')->willReturn($o['sku'] ?? '24-MB01');
        $product->method('getTypeId')->willReturn($o['typeId'] ?? 'simple');
        $product->method('getTypeInstance')->willReturn(
            $o['type'] ?? $this->createStub(\Magento\Catalog\Model\Product\Type\Simple::class)
        );
        $product->method('getPriceInfo')->willReturn($priceInfo);
        $product->method('getUrlModel')->willReturn($urlModel);
        $product->method('isAvailable')->willReturn($o['available'] ?? true);
        $product->method('isSalable')->willReturn($o['salable'] ?? true);
        $product->method('getStatus')->willReturn($o['status'] ?? 1);
        $product->method('getData')->willReturnCallback(
            static fn ($key = '') => $data[$key] ?? null
        );
        $product->method('getAttributeText')->willReturnCallback(
            static fn (string $code) => $sourced[$code] ?? false
        );

        return $product;
    }

    /**
     * @param array<string, mixed> $o current, config, seoModule, reviews, logger, mapHidden (SKUs),
     *     states (availability state per SKU)
     */
    private function viewModel(array $o = []): StructuredData
    {
        $current = $o['current'] ?? null;
        $registry = $this->createStub(Registry::class);
        $registry->method('registry')->willReturnCallback(
            static fn (string $key) => $key === 'current_product' ? $current : null
        );

        $productView = $this->createStub(ProductView::class);
        $productView->method('getGalleryImages')->willReturn([[
            'full' => 'https://shop.test/media/cache/large/m/b/mb01.jpg',
            'sources' => [
                ['w' => 400, 'url' => 'https://shop.test/media/cache/400/m/b/mb01.jpg', 'webp' => '', 'avif' => ''],
                ['w' => 1200, 'url' => 'https://shop.test/media/cache/1200/m/b/mb01.jpg', 'webp' => '', 'avif' => ''],
            ],
        ]]);

        $imageRenderer = $this->createStub(ImageRenderer::class);
        $imageRenderer->method('getUrl')->willReturnCallback(
            static fn (Product $product, string $imageId): string
                => 'https://shop.test/media/cache/' . $imageId . (string) $product->getData('image')
        );

        $store = $this->createStub(Store::class);
        $store->method('getId')->willReturn(1);
        $store->method('getCurrentCurrencyCode')->willReturn('EUR');
        $store->method('getBaseUrl')->willReturn('https://shop.test/');
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);

        $values = ($o['config'] ?? []) + ['general/country/default' => 'DE'];
        $flags = [
            'mageos_seo_general/structured_data/enabled' => !empty($o['seoModule']),
            'catalog/review/active' => isset($o['reviews']),
        ];
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(static fn (string $path) => $values[$path] ?? null);
        $scopeConfig->method('isSetFlag')->willReturnCallback(static fn (string $path): bool => $flags[$path] ?? false);

        $modules = ['MageOS_Seo' => !empty($o['seoModule']), 'Magento_Review' => true];
        $moduleManager = $this->createStub(ModuleManager::class);
        $moduleManager->method('isEnabled')->willReturnCallback(static fn (string $name): bool => $modules[$name] ?? false);

        // Select attributes of the fixtures: the brand and the variant axes.
        $sourced = ['manufacturer', 'color', 'size'];
        $eavConfig = $this->createStub(EavConfig::class);
        $eavConfig->method('getAttribute')->willReturnCallback(function (string $entity, string $code) use ($sourced) {
            $attribute = $this->createStub(AbstractAttribute::class);
            $attribute->method('getId')->willReturn(99);
            $attribute->method('usesSource')->willReturn(in_array($code, $sourced, true));

            return $attribute;
        });

        $priceCurrency = $this->createStub(PriceCurrencyInterface::class);
        $priceCurrency->method('convertAndRound')->willReturnArgument(0);

        $collection = $this->createStub(ReviewCollection::class);
        foreach (['addStoreFilter', 'addStatusFilter', 'addEntityFilter', 'setDateOrder', 'setPageSize', 'setCurPage', 'load', 'addRateVotes'] as $method) {
            $collection->method($method)->willReturnSelf();
        }
        $collection->method('getIterator')->willReturn(new \ArrayIterator($o['reviews'] ?? []));
        $collectionFactory = $this->createStub(ReviewCollectionFactory::class);
        $collectionFactory->method('create')->willReturn($collection);

        $localeDate = $this->createStub(TimezoneInterface::class);
        $localeDate->method('scopeDate')->willReturn(new \DateTime(self::TODAY . ' 10:00:00'));
        $mapHidden = $o['mapHidden'] ?? [];
        $mapPriceGate = $this->createStub(MapPriceGate::class);
        $mapPriceGate->method('isPriceHidden')->willReturnCallback(
            static fn (Product $product): bool => in_array($product->getSku(), $mapHidden, true)
        );

        $states = $o['states'] ?? [];
        $stock = $this->createStub(Stock::class);
        $stock->method('getAvailability')->willReturnCallback(
            static fn (Product $product): array => [
                'state' => $states[$product->getSku()] ?? 'in_stock',
                'qty_left' => 0.0,
                'date' => null,
                'backorders' => 0,
            ]
        );

        return new StructuredData(
            $registry,
            $productView,
            $imageRenderer,
            $storeManager,
            $scopeConfig,
            $moduleManager,
            $priceCurrency,
            $this->createStub(ReviewSummary::class),
            $collectionFactory,
            $o['logger'] ?? $this->createStub(LoggerInterface::class),
            $eavConfig,
            new JsonLd(
                $moduleManager,
                $scopeConfig,
                $this->createStub(UrlInterface::class),
                $this->createStub(LoggerInterface::class)
            ),
            $localeDate,
            $mapPriceGate,
            $stock
        );
    }
}
