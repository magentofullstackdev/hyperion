<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\ViewModel;

use Magento\Catalog\Helper\Image as ImageHelper;
use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\ResourceModel\Eav\Attribute as EavAttribute;
use Magento\ConfigurableProduct\Model\Product\Type\Configurable as ConfigurableType;
use Magento\Eav\Model\Entity\Attribute\Source\AbstractSource;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\DataObject;
use Magento\Framework\Json\EncoderInterface;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\Pricing\PriceCurrencyInterface;
use Magento\Framework\Registry;
use Magento\Framework\View\ConfigInterface as ViewConfig;
use Magento\Framework\Config\View as ViewXml;
use Magento\Swatches\Block\Product\Renderer\Configurable as SwatchesBlock;
use Magento\Swatches\Block\Product\Renderer\ConfigurableFactory as SwatchesBlockFactory;
use Magento\Swatches\Helper\Data as SwatchHelper;
use Magento\Swatches\Helper\Media as SwatchMedia;
use Magento\Swatches\Model\SwatchAttributesProvider;
use Magentofullstackdev\HyperionCatalog\Model\Gallery\StageSources;
use Magentofullstackdev\HyperionCatalog\ViewModel\Stock;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ImageRenderer;
use Magentofullstackdev\HyperionImage\ViewModel\ImageConfig;
use Magentofullstackdev\HyperionCatalog\ViewModel\SwatchConfig;
use PHPUnit\Framework\MockObject\Stub;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The swatch config carries the availability notice of each variant (low
 * stock, backorder, preorder), the buy request's options as defaultValues, the
 * FPT lines per variant on the product page, the stage candidates of every
 * variant image on the product page and only what the component reads in
 * the compact form; the tiles get their color dots from the first
 * visual swatch attribute.
 */
class SwatchConfigTest extends TestCase
{
    /** @var array<int, array{string, string}> availability state and sentence per child id; a missing child is in stock */
    private array $availability = [];
    /** @var Product[] */
    private array $children = [];
    private const PRICE_FORMAT = [
        'pattern' => '%s €',
        'precision' => 2,
        'requiredPrecision' => 2,
        'decimalSymbol' => ',',
        'groupSymbol' => '.',
        'groupLength' => 3,
        'integerRequired' => false,
    ];

    private array $superAttribute = [];

    /** @var array<int|string, array<string, mixed>> core's attributes of the configurable */
    private array $attributes = ['93' => ['id' => '93', 'options' => []]];

    /** Bytes of the encoded compact config of the three colors by five sizes fixture. */
    private const COMPACT_CEILING = 7168;

    /** `catalog/frontend/swatches_per_product` (core's default is 16) */
    private string $swatchesPerProduct = '16';

    /** `catalog/frontend/show_swatches_in_product_list` */
    private bool $showSwatchesInList = true;

    /** @var array<string, mixed> extra keys of core's JSON config */
    private array $jsonConfig = [];

    /** @var array<int|string, mixed> core's swatch JSON config */
    private array $swatchJson = [];

    /** @var array<string, bool> enabled optional modules */
    private array $modules = [];

    private ?Registry $registry = null;

    /** What the object manager answers for an optional module's helper (Weee, Msrp). */
    private ?object $optionalHelper = null;

    /** @var array<int, array<string, mixed>> option id => swatch row of core's swatch table */
    private array $swatchRows = [];

    /** @var array<int, string> option id => label, in the attribute's option order */
    private array $colorOptions = [];

    /** @var Product[] children of the configurable for the tile colors */
    private array $usedProducts = [];

    private bool $visualAttribute = true;

    private ?\Throwable $blockFailure = null;

    /** @var string[] image id and file of every stage candidate the image helper was asked for */
    private array $stageRequests = [];

    private const MEDIA = 'https://shop.test/media/catalog/product/cache/abc';

    /**
     * The tiles show the first "Swatches per Product" options of every attribute, and the
     * skeleton rows that reserve the tile's height list the same options.
     */
    public function testTheTileKeepsTheConfiguredNumberOfOptionsPerAttribute(): void
    {
        $this->swatchesPerProduct = '2';
        $this->attributes = [
            '93' => ['id' => '93', 'label' => 'Color', 'position' => 0, 'options' => $this->options(4)],
            '144' => ['id' => '144', 'label' => 'Size', 'position' => 1, 'options' => $this->options(1)],
        ];
        $viewModel = $this->viewModel($this->stockStub());

        $config = $this->decode($viewModel->getSerializedConfig($this->configurable(), true));
        $rows = $viewModel->getSkeletonRows($this->configurable(), true);

        self::assertSame(['1', '2'], array_column($config['attributes']['93']['options'], 'id'));
        self::assertSame(['1'], array_column($config['attributes']['144']['options'], 'id'));
        self::assertSame(['Option 1', 'Option 2'], array_column($rows[0]['options'], 'text'));
        self::assertCount(1, $rows[1]['options']);
    }

    public function testTheProductPageKeepsEveryOption(): void
    {
        $this->swatchesPerProduct = '2';
        $this->attributes = ['93' => ['id' => '93', 'label' => 'Color', 'options' => $this->options(4)]];
        $viewModel = $this->viewModel($this->stockStub());

        $config = $this->decode($viewModel->getSerializedConfig($this->configurable()));

        self::assertCount(4, $config['attributes']['93']['options']);
        self::assertCount(4, $viewModel->getSkeletonRows($this->configurable())[0]['options']);
    }

    public function testTheQuickAddConfigKeepsEveryOptionNextToTheLimitedTileConfig(): void
    {
        $this->swatchesPerProduct = '2';
        $this->attributes = ['93' => ['id' => '93', 'label' => 'Color', 'options' => $this->options(4)]];
        $viewModel = $this->viewModel($this->stockStub());

        $tile = $this->decode(html_entity_decode($viewModel->getEncodedConfigAttribute($this->configurable(), true)));
        $dialog = $this->decode(html_entity_decode($viewModel->getEncodedConfigAttribute($this->configurable(), true, true)));

        self::assertSame(['1', '2'], array_column($tile['attributes']['93']['options'], 'id'));
        self::assertSame(['1', '2', '3', '4'], array_column($dialog['attributes']['93']['options'], 'id'));
        self::assertSame(
            ['id', 'label', 'products'],
            array_keys($dialog['attributes']['93']['options'][3]),
            'still the compact keys'
        );
        self::assertCount(2, $viewModel->getSkeletonRows($this->configurable(), true)[0]['options']);
        self::assertCount(4, $viewModel->getSkeletonRows($this->configurable(), true, true)[0]['options']);
    }

    public function testTheSkeletonOfTheQuickAddBuildsItsOwnConfigWhenNoneWasPrinted(): void
    {
        $this->swatchesPerProduct = '2';
        $this->attributes = ['93' => ['id' => '93', 'label' => 'Color', 'options' => $this->options(4)]];
        $viewModel = $this->viewModel($this->stockStub());
        $viewModel->getSerializedConfig($this->configurable(), true);

        $rows = $viewModel->getSkeletonRows($this->configurable(), true, true);

        self::assertSame(['Option 1', 'Option 2', 'Option 3', 'Option 4'], array_column($rows[0]['options'], 'text'));
        self::assertFalse($rows[0]['messageLine']);
    }

    /**
     * @return array<string, array{string, int}>
     */
    public static function limitsThatCutNothing(): array
    {
        return [
            'core default above the option count' => ['16', 4],
            'zero' => ['0', 4],
            'empty value' => ['', 4],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('limitsThatCutNothing')]
    public function testALimitAboveTheOptionCountOrNoLimitKeepsTheTileUnchanged(string $limit, int $expected): void
    {
        $this->swatchesPerProduct = $limit;
        $this->attributes = ['93' => ['id' => '93', 'label' => 'Color', 'options' => $this->options(4)]];

        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable(), true));

        self::assertSame($this->options(4), $config['attributes']['93']['options']);
        self::assertCount($expected, $config['attributes']['93']['options']);
    }

    public function testStockNoticesAreRecordsOfTheVariantsThatHaveANotice(): void
    {
        $this->children = [$this->child(11), $this->child(12), $this->child(13), $this->child(14), $this->child(15)];
        $this->availability = [
            11 => ['low', 'Only 3 left'],
            13 => ['backorder', ''],
            14 => ['preorder', 'Preorder: available from January 20, 2030'],
            15 => ['out_of_stock', ''],
        ];

        $json = $this->viewModel($this->stockStub())->getSerializedConfig($this->configurable());
        $config = $this->decode($json);

        self::assertSame([
            11 => ['state' => 'low', 'text' => 'Only 3 left'],
            13 => ['state' => 'backorder', 'text' => ''],
            14 => ['state' => 'preorder', 'text' => 'Preorder: available from January 20, 2030'],
        ], $config['stockNotices']);
        self::assertStringContainsString('"stockNotices":{"11":{"state":"low","text":"Only 3 left"}', $json, 'an object keyed by child id');
    }

    public function testTheConfigCarriesTheTranslatedComponentLabels(): void
    {
        $this->children = [$this->child(11)];

        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable()));

        self::assertSame(['regularPrice' => 'Regular Price', 'clickForPrice' => 'Click for price'], $config['labels']);
    }

    /**
     * The component rewrites a server-rendered price: it needs core's number
     * format of the store view, on the product page and on the tiles.
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('configModes')]
    public function testThePriceFormatOfTheStoreViewIsForwarded(bool $compact): void
    {
        $this->children = [$this->child(11)];

        $config = $this->decode(
            $this->viewModel($this->stockStub())->getSerializedConfig($this->configurable(), $compact)
        );

        self::assertSame(self::PRICE_FORMAT, $config['priceFormat']);
        self::assertSame('%s €', $config['currencyFormat']);
    }

    /**
     * @return array<string, array{bool}>
     */
    public static function configModes(): array
    {
        return ['product page' => [false], 'tile' => [true]];
    }

    public function testVariantsThatArePlainlyInStockEmitNothing(): void
    {
        $this->children = [$this->child(11), $this->child(12)];

        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable()));

        self::assertArrayNotHasKey('stockNotices', $config);
    }

    public function testEveryVariantIsAskedOnceForItsAvailability(): void
    {
        $this->children = [$this->child(11), $this->child(12), $this->child(13)];
        $stock = $this->createMock(Stock::class);
        $stock->expects(self::exactly(3))->method('getAvailability')->willReturn(
            ['state' => 'backorder', 'qty_left' => 0.0, 'date' => null, 'backorders' => 2]
        );
        $stock->expects(self::exactly(3))->method('getAvailabilityText')->willReturn('Available on backorder');

        $config = $this->decode($this->viewModel($stock)->getSerializedConfig($this->configurable()));

        self::assertSame(['state' => 'backorder', 'text' => 'Available on backorder'], $config['stockNotices'][12]);
    }

    public function testCompactTileConfigCarriesNoStockNotices(): void
    {
        $this->children = [$this->child(11)];
        $this->availability = [11 => ['low', 'Only 1 left']];
        $stock = $this->createMock(Stock::class);
        $stock->expects(self::never())->method('getAvailability');

        $config = $this->decode($this->viewModel($stock)->getSerializedConfig($this->configurable(), true));

        self::assertArrayNotHasKey('stockNotices', $config);
        self::assertSame('HYP-TEE', $config['sku']);
    }

    public function testTheBuyRequestOfAnEditedItemBecomesDefaultValues(): void
    {
        $this->superAttribute = [93 => '49', 144 => '167', 150 => ''];

        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable()));

        self::assertSame(['93' => '49', '144' => '167'], $config['defaultValues']);
    }

    public function testNoBuyRequestMeansNoDefaultValues(): void
    {
        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable()));

        self::assertArrayNotHasKey('defaultValues', $config);
    }

    public function testTheProductPageSkeletonReservesTheValidationLineAndTheTileDoesNot(): void
    {
        $this->attributes = ['93' => ['id' => '93', 'label' => 'Color', 'options' => $this->options(2)]];
        $viewModel = $this->viewModel($this->stockStub());

        self::assertTrue($viewModel->getSkeletonRows($this->configurable())[0]['messageLine']);
        self::assertFalse($viewModel->getSkeletonRows($this->configurable(), true)[0]['messageLine']);
    }

    public function testTheCurrentProductIsUnregisteredWhenTheConfigRegisteredIt(): void
    {
        $registry = $this->createMock(Registry::class);
        $registry->method('registry')->willReturn(null);
        $registry->expects(self::once())->method('register')->with('current_product', self::isInstanceOf(Product::class), true);
        $registry->expects(self::once())->method('unregister')->with('current_product');
        $this->registry = $registry;

        $this->viewModel($this->stockStub())->getSerializedConfig($this->configurable(), true);
    }

    public function testACurrentProductRegisteredBeforeIsLeftInPlace(): void
    {
        $registry = $this->createMock(Registry::class);
        $registry->method('registry')->willReturn($this->createStub(Product::class));
        $registry->expects(self::never())->method('register');
        $registry->expects(self::never())->method('unregister');
        $this->registry = $registry;

        $this->viewModel($this->stockStub())->getSerializedConfig($this->configurable());
    }

    public function testTheCurrentProductIsUnregisteredEvenWhenTheSwatchBlockFails(): void
    {
        $registry = $this->createMock(Registry::class);
        $registry->method('registry')->willReturn(null);
        $registry->expects(self::once())->method('register');
        $registry->expects(self::once())->method('unregister')->with('current_product');
        $this->registry = $registry;
        $this->blockFailure = new \RuntimeException('swatch block failed');

        self::assertSame('{}', $this->viewModel($this->stockStub())->getSerializedConfig($this->configurable(), true));
    }

    /**
     * The compact config keeps only what the component reads: the four price
     * kinds as `{amount}` (old and base price only when they say something,
     * the MAP amount only for a MAP variant), attribute and option keys of
     * the swatch rows, `{type, value}` per swatch option.
     */
    public function testTheCompactConfigKeepsOnlyTheKeysTheComponentReads(): void
    {
        $this->attributes = ['93' => [
            'id' => '93',
            'code' => 'color',
            'label' => 'Color',
            'position' => '0',
            'chooseText' => 'Choose an Option...',
            'options' => [['id' => '49', 'label' => 'Black', 'products' => ['11'], 'extra' => 'x']],
        ]];
        $this->jsonConfig = ['optionPrices' => [
            '11' => [
                'baseOldPrice' => ['amount' => 50],
                'oldPrice' => ['amount' => 50],
                'basePrice' => ['amount' => 40],
                'finalPrice' => ['amount' => 45],
                'tierPrices' => [['qty' => 2, 'price' => 40]],
                'msrpPrice' => ['amount' => 60],
            ],
            '12' => [
                'oldPrice' => ['amount' => 45],
                'basePrice' => ['amount' => 45],
                'finalPrice' => ['amount' => 45],
                'tierPrices' => [],
                'msrpPrice' => ['amount' => null],
            ],
        ]];
        $this->swatchJson = ['93' => [
            '49' => ['type' => '1', 'value' => '#000000', 'label' => 'Black', 'thumb' => ''],
            'additional_data' => '{"swatch_input_type":"visual"}',
        ]];

        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable(), true));

        self::assertSame(
            ['productId', 'sku', 'currencyFormat', 'priceFormat', 'attributes', 'optionPrices', 'images', 'index', 'swatches', 'labels'],
            array_keys($config)
        );
        self::assertSame(
            ['oldPrice' => ['amount' => 50], 'basePrice' => ['amount' => 40], 'finalPrice' => ['amount' => 45]],
            $this->sortedKeys($config['optionPrices']['11'], ['oldPrice', 'basePrice', 'finalPrice'])
        );
        self::assertSame(['finalPrice'], array_keys($config['optionPrices']['12']));
        self::assertSame(['id', 'code', 'label', 'position', 'options'], array_keys($config['attributes']['93']));
        self::assertSame([['id' => '49', 'label' => 'Black', 'products' => ['11']]], $config['attributes']['93']['options']);
        self::assertSame(['93' => ['49' => ['type' => '1', 'value' => '#000000']]], $config['swatches']);
    }

    public function testTheProductPageConfigKeepsCorePricesAsTheyAre(): void
    {
        $prices = ['11' => ['finalPrice' => ['amount' => 45], 'tierPrices' => [['qty' => 2, 'price' => 40]]]];
        $this->jsonConfig = ['optionPrices' => $prices];

        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable()));

        self::assertSame($prices, $config['optionPrices']);
    }

    public function testTheMapAmountStaysForAMapVariant(): void
    {
        $this->modules = ['Magento_Msrp' => true];
        $this->children = [$this->child(11)];
        $helper = $this->createStub(\Magento\Msrp\Helper\Data::class);
        $helper->method('canApplyMsrp')->willReturn(true);
        $helper->method('isMinimalPriceLessMsrp')->willReturn(true);
        $helper->method('getMsrpPriceMessage')->willReturn('See price before order confirmation.');
        $this->optionalHelper = $helper;
        $this->jsonConfig = ['optionPrices' => ['11' => ['finalPrice' => ['amount' => 45], 'msrpPrice' => ['amount' => 60]]]];

        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable(), true));

        self::assertSame(['amount' => 60], $config['optionPrices']['11']['msrpPrice']);
        self::assertArrayHasKey('11', $config['msrp']);
    }

    /**
     * A configurable of three colors and five sizes (fifteen variants with
     * tier prices and long image URLs) stays under the ceiling once encoded
     * for the attribute. What remains is what the component reads per
     * variant: the option product lists, the index, one image and the price.
     */
    public function testTheCompactConfigOfAThreeByFiveConfigurableStaysUnderTheCeiling(): void
    {
        $colors = ['49' => 'Black', '52' => 'Gray', '56' => 'Orange'];
        $sizes = ['166' => 'XS', '167' => 'S', '168' => 'M', '169' => 'L', '170' => 'XL'];
        $optionPrices = [];
        $images = [];
        $index = [];
        $colorProducts = [];
        $sizeProducts = [];
        $id = 1300;
        foreach ($colors as $colorId => $color) {
            foreach ($sizes as $sizeId => $size) {
                $id++;
                $index[(string) $id] = ['93' => (string) $colorId, '144' => (string) $sizeId];
                $colorProducts[$colorId][] = (string) $id;
                $sizeProducts[$sizeId][] = (string) $id;
                $optionPrices[(string) $id] = [
                    'baseOldPrice' => ['amount' => 52],
                    'oldPrice' => ['amount' => 52],
                    'basePrice' => ['amount' => 52],
                    'finalPrice' => ['amount' => 52],
                    'tierPrices' => [['qty' => 5, 'price' => 48, 'percentage' => 8, 'basePrice' => 48]],
                    'msrpPrice' => ['amount' => null],
                ];
                $file = 'https://shop.test/media/catalog/product/cache/0f831c1845fc143d00d6d1ebc49f446a/m/h/mh01-'
                    . strtolower($color) . '_main_1.jpg';
                $images[(string) $id] = [
                    ['thumb' => $file, 'img' => $file, 'full' => $file, 'caption' => 'Chaz Kangeroo Hoodie', 'position' => '1', 'isMain' => true, 'type' => 'image', 'videoUrl' => null],
                    ['thumb' => $file, 'img' => $file, 'full' => $file, 'caption' => 'Chaz Kangeroo Hoodie', 'position' => '2', 'isMain' => false, 'type' => 'image', 'videoUrl' => null],
                ];
            }
        }
        $this->attributes = [
            '93' => ['id' => '93', 'code' => 'color', 'label' => 'Color', 'position' => '1', 'options' => array_map(
                static fn ($colorId) => ['id' => (string) $colorId, 'label' => $colors[$colorId], 'products' => $colorProducts[$colorId]],
                array_keys($colors)
            )],
            '144' => ['id' => '144', 'code' => 'size', 'label' => 'Size', 'position' => '0', 'options' => array_map(
                static fn ($sizeId) => ['id' => (string) $sizeId, 'label' => $sizes[$sizeId], 'products' => $sizeProducts[$sizeId]],
                array_keys($sizes)
            )],
        ];
        $this->jsonConfig = ['optionPrices' => $optionPrices, 'images' => $images, 'index' => $index];
        $swatches = [];
        foreach (array_keys($colors) as $i => $colorId) {
            $swatches['93'][(string) $colorId] = ['type' => '1', 'value' => sprintf('#%06x', 0x202020 * ($i + 1)), 'label' => $colors[$colorId]];
        }
        foreach ($sizes as $sizeId => $size) {
            $swatches['144'][(string) $sizeId] = ['type' => '0', 'value' => $size, 'label' => $size];
        }
        $this->swatchJson = $swatches;
        $viewModel = $this->viewModel($this->stockStub());

        $encoded = $viewModel->getEncodedConfigAttribute($this->configurable(), true);
        $full = $viewModel->getEncodedConfigAttribute($this->configurable());

        self::assertLessThanOrEqual(self::COMPACT_CEILING, strlen($encoded), 'compact config is ' . strlen($encoded) . ' bytes');
        self::assertLessThan(strlen($full), strlen($encoded));
        $fullConfig = $this->decode(html_entity_decode($full));
        self::assertCount(3, $fullConfig['imageSets'], 'one image list per color on the product page');
        self::assertCount(15, $fullConfig['images']);
        self::assertStringNotContainsString('tierPrices', $encoded);
        self::assertStringNotContainsString('\\/', $encoded, 'image URLs keep their plain slashes');
    }

    public function testTheProductPageCarriesTheFixedProductTaxOfEachVariant(): void
    {
        $this->modules = ['Magento_Weee' => true];
        $this->children = [$this->child(11), $this->child(12), $this->child(13)];
        $lines = [
            11 => [new DataObject(['name' => 'Recycling fee', 'amount_excl_tax' => 2.0, 'tax_amount' => 0.5])],
            12 => [
                new DataObject(['name' => 'Recycling fee', 'amount_excl_tax' => 3.0, 'tax_amount' => 0.0]),
                new DataObject(['name' => 'Battery fee', 'amount_excl_tax' => 1.25, 'tax_amount' => 0.25]),
            ],
            13 => [new DataObject(['name' => 'Zero', 'amount_excl_tax' => 0.0, 'tax_amount' => 0.0])],
        ];
        $this->optionalHelper = $this->weeeHelper(true, $lines);

        $viewModel = $this->viewModel($this->stockStub());
        $config = $this->decode($viewModel->getSerializedConfig($this->configurable()));
        $compact = $this->decode($viewModel->getSerializedConfig($this->configurable(), true));

        // The stub currency converts at a rate of 2: the amounts are in the display currency.
        self::assertSame([
            11 => [['label' => 'Recycling fee', 'amount' => 4, 'amountInclTax' => 5]],
            12 => [
                ['label' => 'Recycling fee', 'amount' => 6, 'amountInclTax' => 6],
                ['label' => 'Battery fee', 'amount' => 2.5, 'amountInclTax' => 3],
            ],
        ], $config['weee']);
        self::assertArrayNotHasKey('weee', $compact);
    }

    public function testNoFixedProductTaxWhenTheDisplayTypePrintsNoLines(): void
    {
        $this->modules = ['Magento_Weee' => true];
        $this->children = [$this->child(11)];
        $this->optionalHelper = $this->weeeHelper(false, [11 => [new DataObject(['name' => 'Fee', 'amount_excl_tax' => 2.0])]]);

        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable()));

        self::assertArrayNotHasKey('weee', $config);
    }

    public function testNoFixedProductTaxWithoutTheWeeeModule(): void
    {
        $this->children = [$this->child(11)];
        $this->optionalHelper = $this->weeeHelper(true, [11 => [new DataObject(['name' => 'Fee', 'amount_excl_tax' => 2.0])]]);

        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable()));

        self::assertArrayNotHasKey('weee', $config);
    }

    public function testATileShowsAtMostFiveColorsAndCountsTheOthers(): void
    {
        $this->sevenColors();

        $dots = $this->viewModel($this->stockStub())->getTileColors($this->configurable());

        self::assertSame(['Black', 'Blue', 'Green', 'Gray', 'Orange'], array_column($dots, 'label'));
        self::assertSame([49, 50, 51, 52, 53], array_column($dots, 'optionId'));
        self::assertSame([2, 2, 2, 2, 2], array_column($dots, 'hidden'));
        self::assertSame(
            ['attributeId' => 93, 'optionId' => 49, 'label' => 'Black', 'swatch' => '#101010', 'swatchType' => 'color',
                'image' => 'https://shop.test/media/catalog/product/cache/tile/m/h/variant-0.jpg', 'hidden' => 2],
            $dots[0]
        );
    }

    /**
     * @return array<string, array{int, string, int, int}>
     */
    public static function tileColorLimits(): array
    {
        return [
            'a smaller limit' => [3, '16', 3, 4],
            'a limit above the cap' => [9, '16', 5, 2],
            'swatches per product below the limit' => [5, '2', 2, 5],
            'no swatches per product' => [5, '0', 5, 2],
            'a limit of zero' => [0, '16', 0, 0],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('tileColorLimits')]
    public function testTheTileColorLimitFollowsTheCapAndSwatchesPerProduct(
        int $limit,
        string $perProduct,
        int $shown,
        int $hidden
    ): void {
        $this->sevenColors();
        $this->swatchesPerProduct = $perProduct;

        $dots = $this->viewModel($this->stockStub())->getTileColors($this->configurable(), $limit);

        self::assertCount($shown, $dots);
        if ($shown > 0) {
            self::assertSame($hidden, $dots[0]['hidden']);
        }
    }

    public function testOnlyOptionsOfEnabledVariantsArePrintedAndAnInvalidColorCountsAsHidden(): void
    {
        $this->colorOptions = [49 => 'Black', 50 => 'Blue', 51 => 'Green', 52 => 'Gray', 53 => 'Image'];
        $this->swatchRows = [
            49 => ['type' => '1', 'value' => '#000'],
            50 => ['type' => '1', 'value' => 'red; background:url(x)'],
            51 => ['type' => '1', 'value' => '#00ff00'],
            52 => ['type' => '1', 'value' => '#808080'],
            53 => ['type' => '2', 'value' => '/b/l/blue.png'],
        ];
        $this->usedProducts = [
            $this->variant(201, 49),
            $this->variant(202, 50, 1, '/b/blue.jpg'),
            $this->variant(203, 51, 2, '/g/green.jpg'),
            $this->variant(204, 52, 1, '/g/gray.jpg'),
            $this->variant(205, 53, 1, '/i/image.jpg'),
        ];

        $dots = $this->viewModel($this->stockStub())->getTileColors($this->configurable());

        self::assertSame(['Black', 'Gray', 'Image'], array_column($dots, 'label'));
        self::assertSame(['#000', '#808080', 'https://shop.test/media/attribute/swatch/swatch_thumb/b/l/blue.png'], array_column($dots, 'swatch'));
        self::assertSame(['color', 'color', 'image'], array_column($dots, 'swatchType'));
        self::assertSame('', $dots[0]['image'], 'a variant without an image gives no image');
        self::assertSame(1, $dots[0]['hidden'], 'the option without a printable color is not printed');
    }

    public function testAVariantWithAnImageIsPreferredForItsColor(): void
    {
        $this->colorOptions = [49 => 'Black'];
        $this->swatchRows = [49 => ['type' => '1', 'value' => '#000000']];
        $this->usedProducts = [$this->variant(201, 49), $this->variant(202, 49, 1, '/b/black.jpg')];

        $dots = $this->viewModel($this->stockStub())->getTileColors($this->configurable());

        self::assertSame('https://shop.test/media/catalog/product/cache/tile/b/black.jpg', $dots[0]['image']);
    }

    public function testNoColorsWhenTheListingHidesSwatchesOrTheAttributeIsNotVisual(): void
    {
        $this->sevenColors();
        $this->showSwatchesInList = false;
        self::assertSame([], $this->viewModel($this->stockStub())->getTileColors($this->configurable()));

        $this->showSwatchesInList = true;
        $this->visualAttribute = false;
        self::assertSame([], $this->viewModel($this->stockStub())->getTileColors($this->configurable()));
    }

    public function testASimpleProductHasNoColors(): void
    {
        $product = $this->createStub(Product::class);
        $product->method('getTypeId')->willReturn('simple');

        self::assertSame([], $this->viewModel($this->stockStub())->getTileColors($product));
    }

    public function testEveryVariantImageOfTheProductPageCarriesTheStageCandidatesOfItsFile(): void
    {
        $this->variantGalleries();
        $viewModel = $this->viewModel($this->stockStub());

        $images = $this->variantImages($this->decode($viewModel->getSerializedConfig($this->configurable())));
        $row = $images['301'][1];

        self::assertSame(
            [
                'w' => 400,
                'url' => self::MEDIA . '/hyperion_gallery_400/m/h/black_back.jpg',
                'webp' => self::MEDIA . '/hyperion_gallery_400/m/h/black_back.jpg.webp',
                'avif' => '',
            ],
            $row['sources'][0]
        );
        self::assertSame([400, 600, 800, 1200], array_column($row['sources'], 'w'));
        self::assertSame(self::MEDIA . '/hyperion_gallery_1200/m/h/black_back.jpg.webp', $row['sources'][3]['webp']);
        self::assertSame([1200, 1500], [$row['fullW'], $row['fullH']]);
        self::assertSame(self::MEDIA . '/medium/m/h/black_back.jpg', $row['img'], 'the keys of core stay as they are');
        self::assertSame('Back', $row['caption']);
        self::assertSame('/m/h/black_main.jpg', substr($images['302'][0]['sources'][0]['url'], -19));
    }

    public function testVariantsSharingAFileResolveItsCandidatesOnce(): void
    {
        $this->variantGalleries();

        $images = $this->variantImages($this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable())));

        self::assertSame($images['301'][0]['sources'], $images['302'][0]['sources']);
        self::assertCount(8, $this->stageRequests, 'two files, four candidates each');
    }

    public function testTheTileConfigCarriesNoStageCandidates(): void
    {
        $this->variantGalleries();

        $images = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable(), true))['images'];

        self::assertSame(['img' => self::MEDIA . '/medium/m/h/black_main.jpg'], $images['301'][0]);
        self::assertSame([], $this->stageRequests);
    }

    public function testAGalleryEntryWithoutTheCoreUrlIsMatchedByItsPlace(): void
    {
        $this->variantGalleries(false);

        $images = $this->variantImages($this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable())));

        self::assertStringEndsWith('/hyperion_gallery_800/m/h/black_back.jpg', $images['301'][1]['sources'][2]['url']);
    }

    public function testARowWhoseFileIsNotFoundKeepsTheKeysOfCoreOnly(): void
    {
        $this->variantGalleries(false);
        $this->children[0] = $this->galleryChild(301, ['/m/h/black_main.jpg'], false);

        $images = $this->variantImages($this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable())));

        self::assertArrayNotHasKey('sources', $images['301'][0]);
        self::assertArrayNotHasKey('fullW', $images['301'][1]);
        self::assertArrayHasKey('sources', $images['302'][0]);
    }

    public function testVariantsWithTheSameImageListShareOneSetOfTheProductPageConfig(): void
    {
        $this->variantGalleries();

        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable()));

        self::assertCount(1, $config['imageSets']);
        self::assertSame(['301' => 0, '302' => 0], $config['images']);
        self::assertSame([400, 600, 800, 1200], array_column($config['imageSets'][0][0]['sources'], 'w'));
    }

    public function testListsThatDifferInTheirSourcesAreNotShared(): void
    {
        $this->variantGalleries(false);
        // Same rows of core, but the first child's gallery cannot name the files: no stage candidates.
        $this->children[0] = $this->galleryChild(301, ['/m/h/black_main.jpg'], false);

        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable()));

        self::assertCount(2, $config['imageSets']);
        self::assertSame(['301' => 0, '302' => 1], $config['images']);
    }

    public function testTheSameFilesInAnotherOrderAreAnotherSet(): void
    {
        $this->variantGalleries();
        $reversed = array_reverse($this->jsonConfig['images']['302']);
        $this->jsonConfig['images']['303'] = $reversed;
        $this->jsonConfig['images']['304'] = $this->jsonConfig['images']['301'];
        $files = ['/m/h/black_main.jpg', '/m/h/black_back.jpg'];
        $this->children[] = $this->galleryChild(303, array_reverse($files), true);
        $this->children[] = $this->galleryChild(304, $files, true);

        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable()));

        self::assertCount(2, $config['imageSets']);
        self::assertSame(['301' => 0, '302' => 0, '303' => 1, '304' => 0], $config['images']);
        self::assertSame(self::MEDIA . '/medium/m/h/black_back.jpg', $config['imageSets'][1][0]['img']);
        self::assertCount(8, $this->stageRequests, 'two files, four candidates each, whatever the order');
    }

    public function testTheTileConfigKeepsItsImagesPerChild(): void
    {
        $this->variantGalleries();

        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable(), true, true));

        self::assertArrayNotHasKey('imageSets', $config);
        self::assertSame(['301', '302'], array_map('strval', array_keys($config['images'])));
        self::assertSame(['img' => self::MEDIA . '/medium/m/h/black_main.jpg'], $config['images']['302'][0]);
    }

    public function testAProductPageWithoutVariantImagesHasEmptySets(): void
    {
        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable()));

        self::assertSame([], $config['imageSets']);
        self::assertSame([], $config['images']);
    }

    public function testTheProductPageConfigIsSmallerThanOneListPerChild(): void
    {
        $this->variantGalleries();
        $files = ['/m/h/black_main.jpg', '/m/h/black_back.jpg'];
        for ($id = 303; $id <= 315; $id++) {
            $this->jsonConfig['images'][(string) $id] = $this->jsonConfig['images']['301'];
            $this->children[] = $this->galleryChild($id, $files, true);
        }

        $config = $this->decode($this->viewModel($this->stockStub())->getSerializedConfig($this->configurable()));
        $oneListPerChild = (string) json_encode($this->variantImages($config));

        self::assertCount(1, $config['imageSets']);
        self::assertCount(15, $config['images']);
        self::assertLessThan(
            strlen($oneListPerChild) / 10,
            strlen((string) json_encode(['imageSets' => $config['imageSets'], 'images' => $config['images']]))
        );
    }

    /**
     * Two variants of the same color (sharing their two files) with core's image rows.
     */
    private function variantGalleries(bool $coreUrls = true): void
    {
        $files = ['/m/h/black_main.jpg', '/m/h/black_back.jpg'];
        $this->children = [$this->galleryChild(301, $files, $coreUrls), $this->galleryChild(302, $files, $coreUrls)];
        $rows = [];
        foreach ($files as $i => $file) {
            $rows[] = [
                'thumb' => self::MEDIA . '/small' . $file,
                'img' => self::MEDIA . '/medium' . $file,
                'full' => self::MEDIA . '/large' . $file,
                'caption' => $i === 0 ? 'Chaz Kangeroo Hoodie' : 'Back',
                'position' => (string) ($i + 1),
                'isMain' => $i === 0,
                'type' => 'image',
                'videoUrl' => null,
            ];
        }
        $this->jsonConfig = ['images' => ['301' => $rows, '302' => $rows]];
    }

    /**
     * A variant whose media gallery holds $files; with $coreUrls each entry
     * carries the medium URL core's configurable helper sets on it.
     *
     * @param string[] $files
     */
    private function galleryChild(int $id, array $files, bool $coreUrls): Product
    {
        $entries = [];
        foreach ($files as $file) {
            $entries[] = new DataObject(
                ['file' => $file] + ($coreUrls ? ['medium_image_url' => self::MEDIA . '/medium' . $file] : [])
            );
        }
        $child = $this->createStub(Product::class);
        $child->method('getId')->willReturn($id);
        $child->method('getMediaGalleryImages')->willReturn(new \ArrayIterator($entries));

        return $child;
    }

    private function stageSources(): StageSources
    {
        $renderer = $this->createStub(ImageRenderer::class);
        $renderer->method('getUrl')->willReturnCallback(
            function (Product $product, string $imageId, string $file): string {
                $this->stageRequests[] = $imageId . $file;

                return self::MEDIA . '/' . $imageId . $file;
            }
        );
        $imageConfig = $this->createStub(ImageConfig::class);
        $imageConfig->method('hasWebpCompanion')->willReturn(true);
        $imageConfig->method('hasAvifCompanion')->willReturn(false);
        $imageConfig->method('getWebpUrl')->willReturnCallback(static fn (string $url): string => $url . '.webp');
        // Every WebP companion exists, no AVIF one (the all or nothing rule of getCompanionUrls()).
        $imageConfig->method('getCompanionUrls')->willReturnCallback(
            static fn (array $urls, string $format): array => $format === 'webp'
                ? array_map(static fn (string $url): string => $url . '.webp', $urls)
                : []
        );
        $imageConfig->method('getIntrinsicSize')->willReturnCallback(
            static fn (string $url): ?array => str_contains($url, '/large/') ? [1200, 1500] : null
        );
        $viewXml = $this->createStub(ViewXml::class);
        $viewXml->method('getMediaAttributes')->willReturnCallback(
            static function (string $module, string $type, string $id): array {
                $width = (int) substr($id, strlen('hyperion_gallery_'));

                return str_starts_with($id, 'hyperion_gallery_') ? ['width' => $width, 'height' => $width * 5 / 4] : [];
            }
        );
        $viewConfig = $this->createStub(ViewConfig::class);
        $viewConfig->method('getViewConfig')->willReturn($viewXml);

        return new StageSources($renderer, $imageConfig, $viewConfig, $this->createStub(LoggerInterface::class));
    }

    private function viewModel(Stock $stock): SwatchConfig
    {
        $block = $this->createStub(SwatchesBlock::class);
        $block->method('getJsonConfig')->willReturnCallback(function (): string {
            if ($this->blockFailure !== null) {
                throw $this->blockFailure;
            }

            return (string) json_encode($this->jsonConfig + [
                'attributes' => $this->attributes,
                'optionPrices' => [],
                'images' => [],
                'index' => [],
                'currencyFormat' => '%s €',
                'priceFormat' => self::PRICE_FORMAT,
            ]);
        });
        $block->method('getJsonSwatchConfig')->willReturnCallback(
            fn (): string => $this->swatchJson === [] ? '{}' : (string) json_encode($this->swatchJson)
        );
        $block->method('getAllowProducts')->willReturnCallback(fn (): array => $this->children);
        $factory = $this->createStub(SwatchesBlockFactory::class);
        $factory->method('create')->willReturn($block);
        $encoder = $this->createStub(EncoderInterface::class);
        $encoder->method('encode')->willReturnCallback(static fn ($data): string => (string) json_encode($data));
        $modules = $this->createStub(ModuleManager::class);
        $modules->method('isEnabled')->willReturnCallback(fn (string $name): bool => $this->modules[$name] ?? false);
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(
            fn (string $path): ?string => $path === 'catalog/frontend/swatches_per_product' ? $this->swatchesPerProduct : null
        );
        $scopeConfig->method('isSetFlag')->willReturnCallback(
            fn (string $path): bool => $path === 'catalog/frontend/show_swatches_in_product_list' && $this->showSwatchesInList
        );
        $objectManager = $this->createStub(ObjectManagerInterface::class);
        $objectManager->method('get')->willReturnCallback(fn (): ?object => $this->optionalHelper);
        $priceCurrency = $this->createStub(PriceCurrencyInterface::class);
        $priceCurrency->method('convert')->willReturnCallback(static fn ($amount): float => (float) $amount * 2);

        $source = $this->createStub(AbstractSource::class);
        $source->method('getAllOptions')->willReturnCallback(function (): array {
            $options = [];
            foreach ($this->colorOptions as $value => $label) {
                $options[] = ['value' => (string) $value, 'label' => $label];
            }

            return $options;
        });
        $attribute = $this->createStub(EavAttribute::class);
        $attribute->method('getAttributeCode')->willReturn('color');
        $attribute->method('getAttributeId')->willReturn('93');
        $attribute->method('getSource')->willReturn($source);
        $provider = $this->createStub(SwatchAttributesProvider::class);
        $provider->method('provide')->willReturn([93 => $attribute]);
        $swatchHelper = $this->createStub(SwatchHelper::class);
        $swatchHelper->method('isVisualSwatch')->willReturnCallback(fn (): bool => $this->visualAttribute);
        $swatchHelper->method('getSwatchesByOptionsId')->willReturnCallback(
            fn (array $ids): array => array_intersect_key($this->swatchRows, array_flip($ids))
        );
        $media = $this->createStub(SwatchMedia::class);
        $media->method('getSwatchAttributeImage')->willReturnCallback(
            static fn (string $type, string $file): string => 'https://shop.test/media/attribute/swatch/' . $type . $file
        );
        $imageHelper = $this->createStub(ImageHelper::class);
        $imageFile = '';
        $imageHelper->method('init')->willReturnSelf();
        $imageHelper->method('setImageFile')->willReturnCallback(function (string $file) use ($imageHelper, &$imageFile) {
            $imageFile = $file;

            return $imageHelper;
        });
        $imageHelper->method('getUrl')->willReturnCallback(static function () use (&$imageFile): string {
            return 'https://shop.test/media/catalog/product/cache/tile' . $imageFile;
        });

        return new SwatchConfig(
            $factory,
            $encoder,
            $this->registry ?? $this->createStub(Registry::class),
            $provider,
            $this->createStub(LoggerInterface::class),
            $modules,
            $objectManager,
            $stock,
            $scopeConfig,
            $imageHelper,
            $swatchHelper,
            $media,
            $priceCurrency,
            $this->stageSources()
        );
    }

    /**
     * @return Stock&Stub
     */
    private function stockStub(): Stock
    {
        $stock = $this->createStub(Stock::class);
        $stock->method('getAvailability')->willReturnCallback(
            fn (Product $product): array => [
                'state' => $this->availability[(int) $product->getId()][0] ?? 'in_stock',
                'qty_left' => 0.0,
                'date' => null,
                'backorders' => 0,
                'child' => (int) $product->getId(),
            ]
        );
        $stock->method('getAvailabilityText')->willReturnCallback(
            fn (array $availability): string => $this->availability[$availability['child']][1] ?? ''
        );

        return $stock;
    }

    private function configurable(): Product
    {
        $product = $this->createStub(Product::class);
        $product->method('getTypeId')->willReturn('configurable');
        $product->method('getId')->willReturn(1);
        $product->method('getSku')->willReturn('HYP-TEE');
        $product->method('getName')->willReturn('Chaz Kangeroo Hoodie');
        $product->method('getPreconfiguredValues')->willReturn(
            new DataObject($this->superAttribute === [] ? [] : ['super_attribute' => $this->superAttribute])
        );
        $type = $this->createStub(ConfigurableType::class);
        $type->method('getUsedProducts')->willReturnCallback(fn (): array => $this->usedProducts);
        $product->method('getTypeInstance')->willReturn($type);

        return $product;
    }

    /**
     * A child of the configurable with its color option, status and image.
     */
    private function variant(int $id, int $color, int $status = 1, string $image = ''): Product
    {
        $data = ['color' => (string) $color, 'small_image' => $image === '' ? 'no_selection' : $image];
        $child = $this->createStub(Product::class);
        $child->method('getId')->willReturn($id);
        $child->method('getStatus')->willReturn($status);
        $child->method('getData')->willReturnCallback(
            static fn (string $key = '', mixed $index = null): mixed => $data[$key] ?? null
        );

        return $child;
    }

    /**
     * Seven color options with a hex swatch each and one enabled child per color.
     */
    private function sevenColors(): void
    {
        $this->colorOptions = [];
        $this->usedProducts = [];
        $this->swatchRows = [];
        foreach (['Black', 'Blue', 'Green', 'Gray', 'Orange', 'Purple', 'Red'] as $i => $label) {
            $optionId = 49 + $i;
            $this->colorOptions[$optionId] = $label;
            $this->swatchRows[$optionId] = ['type' => '1', 'value' => sprintf('#%06x', 0x101010 * ($i + 1))];
            $this->usedProducts[] = $this->variant(200 + $i, $optionId, 1, '/m/h/variant-' . $i . '.jpg');
        }
    }

    /**
     * Text options of core's configurable config, ids from 1.
     *
     * @return array<int, array{id: string, label: string, products: string[]}>
     */
    private function options(int $count): array
    {
        $options = [];
        for ($i = 1; $i <= $count; $i++) {
            $options[] = ['id' => (string) $i, 'label' => 'Option ' . $i, 'products' => [(string) (100 + $i)]];
        }

        return $options;
    }

    private function child(int $id): Product
    {
        $child = $this->createStub(Product::class);
        $child->method('getId')->willReturn($id);

        return $child;
    }

    /**
     * A stand-in for Magento_Weee's helper with the display decision and the FPT lines per child id.
     *
     * @param array<int, DataObject[]> $lines
     */
    private function weeeHelper(bool $printsLines, array $lines): object
    {
        return new class ($printsLines, $lines) {
            /**
             * @param array<int, DataObject[]> $lines
             */
            public function __construct(private readonly bool $printsLines, private readonly array $lines)
            {
            }

            public function isEnabled(mixed $store = null): bool
            {
                return true;
            }

            public function typeOfDisplay(mixed $compareTo = null, mixed $zone = null, mixed $store = null): bool
            {
                return $this->printsLines && $compareTo === [1, 2] && $zone === 'item_view';
            }

            /**
             * @return DataObject[]
             */
            public function getProductWeeeAttributesForDisplay(Product $product): array
            {
                return $this->lines[(int) $product->getId()] ?? [];
            }
        };
    }

    /**
     * @param array<string, mixed> $values
     * @param string[] $order
     * @return array<string, mixed>
     */
    private function sortedKeys(array $values, array $order): array
    {
        $sorted = [];
        foreach ($order as $key) {
            if (array_key_exists($key, $values)) {
                $sorted[$key] = $values[$key];
            }
        }

        return count($sorted) === count($values) ? $sorted : $values;
    }

    /**
     * The image rows of every child of a product page config, `{childId: rows}`,
     * resolved through `images` (child id to index) and `imageSets`.
     *
     * @param array<string, mixed> $config
     * @return array<int|string, array<int, array<string, mixed>>>
     */
    private function variantImages(array $config): array
    {
        $images = [];
        foreach ((array) ($config['images'] ?? []) as $childId => $index) {
            self::assertIsInt($index);
            $images[$childId] = $config['imageSets'][$index];
        }

        return $images;
    }

    /**
     * @return array<string, mixed>
     */
    private function decode(string $json): array
    {
        return (array) json_decode($json, true);
    }
}
