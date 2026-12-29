<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\ViewModel;

use Magento\Catalog\Helper\Image as ImageHelper;
use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\Product\Attribute\Source\Status;
use Magento\Catalog\Model\ResourceModel\Eav\Attribute as EavAttribute;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Json\EncoderInterface;
use Magento\Framework\Pricing\PriceCurrencyInterface;
use Magento\Framework\Pricing\Render as PriceRender;
use Magento\Framework\Registry;
use Magento\Swatches\Block\Product\Renderer\ConfigurableFactory as SwatchesRendererFactory;
use Magento\Swatches\Helper\Data as SwatchHelper;
use Magento\Swatches\Helper\Media as SwatchMedia;
use Magento\Swatches\Model\SwatchAttributesProvider;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Store\Model\ScopeInterface;
use Magentofullstackdev\HyperionCatalog\Model\Gallery\StageSources;
use Psr\Log\LoggerInterface;

/**
 * What the swatch templates need about a configurable product: the config of
 * `<hyperion-swatches>` (full on the product page, compact on the tiles and
 * in the quick add dialog), the rows of its server rendered skeleton, and
 * the color dots a tile prints instead of the component.
 *
 * @api
 */
class SwatchConfig implements ArgumentInterface, ResetAfterRequestInterface
{
    /** The image id of the tile image (`etc/view.xml` of the theme). */
    public const TILE_IMAGE_ID = 'category_page_grid';

    /**
     * The most color dots a tile prints.
     *
     * @internal A tuning value: it may change in a minor release.
     */
    public const TILE_COLOR_MAX = 5;

    /** Keys of `optionPrices[child]` the component reads; the compact config keeps only these. */
    private const COMPACT_PRICE_KEYS = ['finalPrice', 'oldPrice', 'basePrice', 'msrpPrice'];

    /** Keys of `attributes[id]` and of `attributes[id].options[n]` the component reads. */
    private const COMPACT_ATTRIBUTE_KEYS = ['id', 'code', 'label', 'position', 'options'];
    private const COMPACT_OPTION_KEYS = ['id', 'label', 'products'];

    /** Core's swatch types (`Magento\Swatches\Model\Swatch`): a color value and an image file. */
    private const SWATCH_TYPE_COLOR = '1';
    private const SWATCH_TYPE_IMAGE = '2';

    /** A swatch color value the dot may print inline: `#rgb` or `#rrggbb`. */
    private const HEX_COLOR = '/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/';

    /** Core's "Show Swatches in Product List". */
    private const XML_PATH_SHOW_SWATCHES_IN_LIST = 'catalog/frontend/show_swatches_in_product_list';

    private const WEEE_MODULE = 'Magento_Weee';
    private const WEEE_HELPER_CLASS = 'Magento\Weee\Helper\Data';
    /** Weee display types that print the FPT lines: "Including FPT and FPT description", "Excluding FPT, FPT description, final price". */
    private const WEEE_DISPLAY_WITH_DESCRIPTION = [1, 2];

    /** Availability states a variant carries a `stockNotices` entry for. */
    private const NOTICE_STATES = [Stock::STATE_LOW, Stock::STATE_BACKORDER, Stock::STATE_PREORDER];

    /**
     * The config array built per product and mode (the skeleton reads it after the attribute).
     *
     * @var array<string, array<string, mixed>>
     */
    private array $lastConfig = [];

    /**
     * @param SwatchesRendererFactory $swatchesBlockFactory
     * @param EncoderInterface $jsonEncoder
     * @param Registry $registry
     * @param SwatchAttributesProvider $swatchAttributesProvider
     * @param LoggerInterface $logger
     * @param ModuleManager $moduleManager
     * @param ObjectManagerInterface $objectManager
     * @param Stock $stock
     * @param ScopeConfigInterface $scopeConfig
     * @param ImageHelper $imageHelper
     * @param SwatchHelper $swatchHelper
     * @param SwatchMedia $swatchMedia
     * @param PriceCurrencyInterface $priceCurrency
     * @param StageSources $stageSources
     */
    public function __construct(
        private readonly SwatchesRendererFactory $swatchesBlockFactory,
        private readonly EncoderInterface $jsonEncoder,
        private readonly Registry $registry,
        private readonly SwatchAttributesProvider $swatchAttributesProvider,
        private readonly LoggerInterface $logger,
        private readonly ModuleManager $moduleManager,
        private readonly ObjectManagerInterface $objectManager,
        private readonly Stock $stock,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly ImageHelper $imageHelper,
        private readonly SwatchHelper $swatchHelper,
        private readonly SwatchMedia $swatchMedia,
        private readonly PriceCurrencyInterface $priceCurrency,
        private readonly StageSources $stageSources
    ) {
    }

    private const MSRP_HELPER_CLASS = 'Magento\Msrp\Helper\Data';

    /** Core's "Swatches per Product" of the listings (Stores > Configuration > Catalog > Storefront). */
    private const XML_PATH_SWATCHES_PER_PRODUCT = 'catalog/frontend/swatches_per_product';

    /**
     * MAP state of the variants whose price must stay hidden: `{childId:
     * {gesture: bool, message: string}}`. `optionPrices[child].msrpPrice`
     * (core) carries the amount. Empty when Magento_Msrp is absent or no
     * variant hides its price.
     *
     * @param \Magento\Swatches\Block\Product\Renderer\Configurable $swatchBlock
     * @return array<int, array{gesture: bool, message: string}>
     */
    private function getMsrpConfig($swatchBlock): array
    {
        if (!$this->moduleManager->isEnabled('Magento_Msrp') || !class_exists(self::MSRP_HELPER_CLASS)) {
            return [];
        }
        $helper = $this->objectManager->get(self::MSRP_HELPER_CLASS);
        $msrp = [];
        foreach ($swatchBlock->getAllowProducts() as $child) {
            if (!$helper->canApplyMsrp($child) || !$helper->isMinimalPriceLessMsrp($child)) {
                continue;
            }
            $msrp[(int) $child->getId()] = [
                'gesture' => (bool) $helper->isShowPriceOnGesture($child),
                'message' => (string) $helper->getMsrpPriceMessage($child),
            ];
        }

        return $msrp;
    }

    /**
     * Forgets the configs built in this request.
     *
     * @return void
     */
    public function _resetState(): void
    {
        $this->lastConfig = [];
    }

    /**
     * The availability notice of each variant, `{childId: {state, text}}`,
     * for the children whose state (ViewModel\Stock::getAvailability(), the
     * same rule and stock source as a simple product) is `low`, `backorder`
     * or `preorder`; `text` is the sentence of
     * ViewModel\Stock::getAvailabilityText(), '' when that notice is off (a
     * backorder without the customer notice), so the state still reaches the
     * component. Children that are plainly in stock have no entry. Skipped
     * for the compact tile config: a tile has no stock line and the variants
     * of every tile would cost a stock read each.
     *
     * @param \Magento\Swatches\Block\Product\Renderer\Configurable $swatchBlock
     * @return array<int, array{state: string, text: string}>
     */
    private function getStockNotices($swatchBlock): array
    {
        $notices = [];
        foreach ($swatchBlock->getAllowProducts() as $child) {
            $availability = $this->stock->getAvailability($child);
            $state = $availability['state'];
            if (!in_array($state, self::NOTICE_STATES, true)) {
                continue;
            }
            $notices[(int) $child->getId()] = [
                'state' => $state,
                'text' => $this->stock->getAvailabilityText($availability),
            ];
        }

        return $notices;
    }

    /**
     * Fixed Product Tax lines per variant, `{childId: [{label, amount,
     * amountInclTax}]}` in the display currency, for the product page price
     * box when the store prints the FPT description there (display types
     * "Including FPT and FPT description" and "Excluding FPT, FPT description,
     * final price"). `Magento_Weee` is reached by name only; empty when it is
     * disabled, FPT is off, the display type prints no lines or no variant
     * carries FPT.
     *
     * @param \Magento\Swatches\Block\Product\Renderer\Configurable $swatchBlock
     * @return array<int, array<int, array{label: string, amount: float, amountInclTax: float}>>
     */
    private function getWeeeConfig($swatchBlock, Product $product): array
    {
        if (!$this->moduleManager->isEnabled(self::WEEE_MODULE) || !class_exists(self::WEEE_HELPER_CLASS)) {
            return [];
        }
        try {
            $helper = $this->objectManager->get(self::WEEE_HELPER_CLASS);
            $store = $product->getStore();
            if (!$helper->isEnabled($store)
                || !$helper->typeOfDisplay(self::WEEE_DISPLAY_WITH_DESCRIPTION, PriceRender::ZONE_ITEM_VIEW, $store)
            ) {
                return [];
            }
            $weee = [];
            foreach ($swatchBlock->getAllowProducts() as $child) {
                $lines = [];
                foreach ((array) $helper->getProductWeeeAttributesForDisplay($child) as $attribute) {
                    if (!$attribute instanceof \Magento\Framework\DataObject) {
                        continue;
                    }
                    $excl = (float) $attribute->getData('amount_excl_tax');
                    $incl = $excl + (float) $attribute->getData('tax_amount');
                    if ($excl <= 0 && $incl <= 0) {
                        continue;
                    }
                    $lines[] = [
                        'label' => (string) $attribute->getData('name'),
                        'amount' => (float) $this->priceCurrency->convert($excl, $store),
                        'amountInclTax' => (float) $this->priceCurrency->convert($incl, $store),
                    ];
                }
                if ($lines !== []) {
                    $weee[(int) $child->getId()] = $lines;
                }
            }

            return $weee;
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog SwatchConfig: FPT per variant failed -- ' . $e->getMessage());

            return [];
        }
    }

    /**
     * Swatch + configurable config for <hyperion-swatches>.
     *
     * `$compact` is for product list tiles and the quick add dialog: each
     * variant keeps just the main image URL instead of the whole gallery in
     * three sizes, the attributes keep the first "Swatches per Product"
     * options, and only the keys the component reads stay (see
     * `compactOptionPrices()`, `compactAttributes()`, `compactSwatches()`).
     * `$allOptions` keeps every option of the compact config (the quick add
     * dialog, where a missing option could not be bought); the full config
     * always keeps them.
     *
     * The full config lists each distinct variant image list once in
     * `imageSets`, and `images` maps every child id to the index of its list
     * (see `imagesByReference()`); the compact config keeps `images` as
     * `{childId: [entry]}`.
     *
     * `current_product` is registered for core's swatch block when nothing
     * is registered yet, and unregistered again afterwards: a listing must
     * not leave its first configurable tile as the current product of the
     * rest of the request.
     *
     * @internal
     * @param Product $product
     * @param bool $compact
     * @param bool $allOptions
     * @return string
     */
    public function getSerializedConfig(Product $product, bool $compact = false, bool $allOptions = false): string
    {
        $registeredHere = false;
        try {
            if ($product->getTypeId() !== 'configurable') {
                return '{}';
            }

            if ($this->registry->registry('current_product') === null) {
                $this->registry->register('current_product', $product, true);
                $registeredHere = true;
            }

            $swatchBlock = $this->swatchesBlockFactory->create();
            $swatchBlock->setProduct($product);

            $jsonConfig = $swatchBlock->getJsonConfig();
            $jsonSwatch = $swatchBlock->getJsonSwatchConfig();

            $config = (array) json_decode($jsonConfig, true);
            $swatches = (array) json_decode($jsonSwatch, true);
            $defaultValues = $this->getDefaultValues($product, $config);
            $msrp = $this->getMsrpConfig($swatchBlock);
            $optionPrices = (array) ($config['optionPrices'] ?? []);

            $images = $compact
                ? ['images' => $this->mainImagesOnly((array) ($config['images'] ?? []), (string) $product->getName())]
                : $this->imagesByReference($this->withStageSources((array) ($config['images'] ?? []), $swatchBlock));
            $attributes = (array) ($config['attributes'] ?? []);

            $merged = [
                'productId' => (string) $product->getId(),
                'sku' => (string) $product->getSku(),
                'currencyFormat' => (string) ($config['currencyFormat'] ?? ''),
                // Core's number format of the store view and currency (pattern, decimal and group
                // symbols, precision): the component rewrites a server-rendered price and must print
                // it the way PHP did.
                'priceFormat' => is_array($config['priceFormat'] ?? null) ? $config['priceFormat'] : null,
                'attributes' => $compact
                    ? $this->compactAttributes($allOptions ? $attributes : $this->limitOptions($attributes))
                    : ($config['attributes'] ?? []),
                'optionPrices' => $compact ? $this->compactOptionPrices($optionPrices, $msrp) : $optionPrices,
            ] + $images + [
                'index' => $config['index'] ?? [],
                'swatches' => $compact ? $this->compactSwatches($swatches) : $swatches,
                // Labels the component prints itself (shadow DOM), translated here.
                'labels' => [
                    'regularPrice' => (string) __('Regular Price'),
                    'clickForPrice' => (string) __('Click for price'),
                ],
            ];
            if ($defaultValues !== []) {
                $merged['defaultValues'] = $defaultValues;
            }
            if ($msrp !== []) {
                $merged['msrp'] = $msrp;
            }
            $stockNotices = $compact ? [] : $this->getStockNotices($swatchBlock);
            if ($stockNotices !== []) {
                $merged['stockNotices'] = $stockNotices;
            }
            $weee = $compact ? [] : $this->getWeeeConfig($swatchBlock, $product);
            if ($weee !== []) {
                $merged['weee'] = $weee;
            }

            $this->lastConfig[$this->configKey($product, $compact, $allOptions)] = $merged;

            // The compact config only travels in an HTML attribute value
            // (escaped by getEncodedConfigAttribute()), where an unescaped
            // slash is safe: its many image URLs keep their plain form.
            return $compact
                ? (string) json_encode($merged, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)
                : (string) $this->jsonEncoder->encode($merged);
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog SwatchConfig: getSerializedConfig failed -- ' . $e->getMessage());
            return '{}';
        } finally {
            if ($registeredHere) {
                $this->registry->unregister('current_product');
            }
        }
    }

    /**
     * The color dots of a tile: the options of the product's FIRST visual
     * swatch attribute (color or image swatches; text swatches such as sizes
     * are left to the product page and the quick add dialog) that an enabled
     * variant carries, in the attribute's option order, at most $limit of
     * them (capped at TILE_COLOR_MAX and at "Swatches per Product" when it is
     * set). Empty for a product that is not configurable, has no visual
     * swatch attribute, or when "Show Swatches in Product List" is off.
     *
     * Each entry: the attribute id and option id (the deep link
     * `#<attributeId>=<optionId>` of the product URL), the store label, the
     * swatch value (`#rrggbb` validated, or the URL of the image swatch
     * thumbnail) and its type, the main image of a variant with that option
     * at the tile image id ('' when the variant has none), and the number of
     * options the tile does not print (the "+N" link; the same on every entry).
     * An option without a printable swatch value counts as not printed.
     *
     * @return array<int, array{attributeId: int, optionId: int, label: string, swatch: string, swatchType: 'color'|'image', image: string, hidden: int}>
     */
    public function getTileColors(Product $product, int $limit = self::TILE_COLOR_MAX): array
    {
        try {
            $limit = $this->getTileColorLimit($limit);
            if ($limit <= 0
                || $product->getTypeId() !== 'configurable'
                || !$this->scopeConfig->isSetFlag(self::XML_PATH_SHOW_SWATCHES_IN_LIST, ScopeInterface::SCOPE_STORE)
            ) {
                return [];
            }
            $attribute = $this->getFirstVisualSwatchAttribute($product);
            if ($attribute === null) {
                return [];
            }
            $variants = $this->getVariantsByOption($product, (string) $attribute->getAttributeCode());
            if ($variants === []) {
                return [];
            }
            $attribute->setData('store_id', (int) $product->getStoreId());
            $labels = [];
            // The empty option a source may lead with has no id and is skipped like any unused option.
            foreach ((array) $attribute->getSource()->getAllOptions() as $option) {
                $optionId = (int) ($option['value'] ?? 0);
                if ($optionId > 0 && isset($variants[$optionId])) {
                    $labels[$optionId] = (string) ($option['label'] ?? '');
                }
            }
            if ($labels === []) {
                return [];
            }
            $swatches = (array) $this->swatchHelper->getSwatchesByOptionsId(array_keys($labels));
            $dots = [];
            foreach ($labels as $optionId => $label) {
                if (count($dots) >= $limit) {
                    break;
                }
                $swatch = $this->getTileSwatch((array) ($swatches[$optionId] ?? []));
                if ($swatch === null) {
                    continue;
                }
                $dots[] = [
                    'attributeId' => (int) $attribute->getAttributeId(),
                    'optionId' => $optionId,
                    'label' => $label,
                    'swatch' => $swatch['value'],
                    'swatchType' => $swatch['type'],
                    'image' => $this->getVariantImageUrl($variants[$optionId]),
                    'hidden' => 0,
                ];
            }
            $hidden = count($labels) - count($dots);
            foreach ($dots as $index => $dot) {
                $dots[$index]['hidden'] = $hidden;
            }

            return $dots;
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog SwatchConfig: getTileColors failed -- ' . $e->getMessage());

            return [];
        }
    }

    /**
     * The dot limit: $limit, at most TILE_COLOR_MAX and at most "Swatches per Product" when set.
     */
    private function getTileColorLimit(int $limit): int
    {
        $limit = min($limit, self::TILE_COLOR_MAX);
        $perProduct = (int) $this->scopeConfig->getValue(self::XML_PATH_SWATCHES_PER_PRODUCT, ScopeInterface::SCOPE_STORE);

        return $perProduct > 0 ? min($limit, $perProduct) : $limit;
    }

    private function getFirstVisualSwatchAttribute(Product $product): ?EavAttribute
    {
        // The provider documents configurable attribute links but returns the product attributes themselves.
        /** @var array<int|string, mixed> $attributes */
        $attributes = (array) $this->swatchAttributesProvider->provide($product);
        foreach ($attributes as $attribute) {
            if ($attribute instanceof EavAttribute && $this->swatchHelper->isVisualSwatch($attribute)) {
                return $attribute;
            }
        }

        return null;
    }

    /**
     * One enabled variant per option of $attributeCode, `{optionId: child}`,
     * preferring a variant that has an image. The children are the ones core
     * loads for the configurable (stock filtered as the store shows them).
     *
     * @return array<int, Product>
     */
    private function getVariantsByOption(Product $product, string $attributeCode): array
    {
        $type = $product->getTypeInstance();
        if ($attributeCode === '' || !method_exists($type, 'getUsedProducts')) {
            return [];
        }
        $variants = [];
        foreach ((array) $type->getUsedProducts($product) as $child) {
            if (!$child instanceof Product || (int) $child->getStatus() !== Status::STATUS_ENABLED) {
                continue;
            }
            $optionId = (int) $child->getData($attributeCode);
            if ($optionId <= 0) {
                continue;
            }
            if (!isset($variants[$optionId])
                || ($this->getVariantImageFile($variants[$optionId]) === '' && $this->getVariantImageFile($child) !== '')
            ) {
                $variants[$optionId] = $child;
            }
        }

        return $variants;
    }

    /**
     * The printable value of a swatch row of core's swatch table, null when it has none.
     *
     * @param array<string, mixed> $swatch
     * @return array{type: 'color'|'image', value: string}|null
     */
    private function getTileSwatch(array $swatch): ?array
    {
        $type = (string) ($swatch['type'] ?? '');
        $value = trim((string) ($swatch['value'] ?? ''));
        if ($type === self::SWATCH_TYPE_COLOR && preg_match(self::HEX_COLOR, $value) === 1) {
            return ['type' => 'color', 'value' => $value];
        }
        if ($type === self::SWATCH_TYPE_IMAGE && $value !== '') {
            $url = (string) $this->swatchMedia->getSwatchAttributeImage('swatch_thumb', $value);

            return $url === '' ? null : ['type' => 'image', 'value' => $url];
        }

        return null;
    }

    private function getVariantImageFile(Product $child): string
    {
        foreach (['small_image', 'image'] as $code) {
            $file = (string) $child->getData($code);
            if ($file !== '' && $file !== 'no_selection') {
                return $file;
            }
        }

        return '';
    }

    private function getVariantImageUrl(Product $child): string
    {
        $file = $this->getVariantImageFile($child);
        if ($file === '') {
            return '';
        }
        try {
            return (string) $this->imageHelper->init($child, self::TILE_IMAGE_ID)->setImageFile($file)->getUrl();
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog SwatchConfig: variant image failed -- ' . $e->getMessage());

            return '';
        }
    }

    /**
     * `optionPrices` of the compact config: per variant only the prices the
     * component reads, each as `{amount}`. `oldPrice` stays only when it is
     * above the final price (the component prints no strike through
     * otherwise), `basePrice` only when it differs from the final price (the
     * component falls back to the final price), `msrpPrice` only for the
     * variants whose price stays hidden (`msrp`). Tier prices are left to
     * the product page.
     *
     * @param array<int|string, mixed> $optionPrices
     * @param array<int, mixed> $msrp
     * @return array<int|string, array<string, array{amount: float}>>
     */
    private function compactOptionPrices(array $optionPrices, array $msrp): array
    {
        $result = [];
        foreach ($optionPrices as $childId => $prices) {
            if (!is_array($prices)) {
                continue;
            }
            $amounts = [];
            foreach (self::COMPACT_PRICE_KEYS as $key) {
                $amount = $prices[$key]['amount'] ?? null;
                if (is_numeric($amount)) {
                    $amounts[$key] = (float) $amount;
                }
            }
            $final = $amounts['finalPrice'] ?? null;
            if ($final !== null && isset($amounts['oldPrice']) && $amounts['oldPrice'] <= $final) {
                unset($amounts['oldPrice']);
            }
            if ($final !== null && isset($amounts['basePrice']) && abs($amounts['basePrice'] - $final) < 0.00001) {
                unset($amounts['basePrice']);
            }
            if (!isset($msrp[(int) $childId])) {
                unset($amounts['msrpPrice']);
            }
            $result[$childId] = array_map(static fn (float $amount): array => ['amount' => $amount], $amounts);
        }

        return $result;
    }

    /**
     * `attributes` of the compact config with only the keys the component reads.
     *
     * @param array<int|string, mixed> $attributes
     * @return array<int|string, mixed>
     */
    private function compactAttributes(array $attributes): array
    {
        foreach ($attributes as $key => $attribute) {
            if (!is_array($attribute)) {
                continue;
            }
            $attribute = array_intersect_key($attribute, array_flip(self::COMPACT_ATTRIBUTE_KEYS));
            if (is_array($attribute['options'] ?? null)) {
                $attribute['options'] = array_map(
                    static fn ($option) => is_array($option)
                        ? array_intersect_key($option, array_flip(self::COMPACT_OPTION_KEYS))
                        : $option,
                    $attribute['options']
                );
            }
            $attributes[$key] = $attribute;
        }

        return $attributes;
    }

    /**
     * `swatches` of the compact config: per attribute and option only
     * `{type, value}`, the attribute level settings of core dropped, and no
     * entry for a text swatch whose value is the option label (the component
     * and the skeleton print the label then).
     *
     * @param array<int|string, mixed> $swatches
     * @return array<int|string, array<int|string, array{type: mixed, value: mixed}>>
     */
    private function compactSwatches(array $swatches): array
    {
        $result = [];
        foreach ($swatches as $attributeId => $options) {
            if (!is_array($options)) {
                continue;
            }
            foreach ($options as $optionId => $swatch) {
                // A text swatch that repeats the option label prints the label anyway.
                if (is_array($swatch)
                    && !((string) ($swatch['type'] ?? '') === '0' && (string) ($swatch['value'] ?? '') === (string) ($swatch['label'] ?? ''))
                ) {
                    $result[$attributeId][$optionId] = [
                        'type' => $swatch['type'] ?? null,
                        'value' => $swatch['value'] ?? null,
                    ];
                }
            }
        }

        return $result;
    }

    /**
     * Options preselected by a buy request, `{attributeId: optionId}`.
     *
     * A product initialized with a buy request (wish list item edit) carries
     * its options as preconfigured values; core's configurable block adds
     * them to its JSON config as `defaultValues`, the buy request itself is
     * the fallback. <hyperion-swatches> applies them on first render.
     *
     * @param Product $product
     * @param array<string, mixed> $config
     * @return array<string, string>
     */
    private function getDefaultValues(Product $product, array $config): array
    {
        $values = (array) ($config['defaultValues'] ?? []);
        if ($values === []) {
            $values = (array) $product->getPreconfiguredValues()->getData('super_attribute');
        }

        $result = [];
        foreach ($values as $attributeId => $optionId) {
            if ($optionId !== null && $optionId !== '' && !is_array($optionId)) {
                $result[(string) $attributeId] = (string) $optionId;
            }
        }

        return $result;
    }

    /**
     * The first `catalog/frontend/swatches_per_product` options of every attribute, for the
     * tiles (core's listing renderer shows the same number). The skeleton rows are built from
     * this config, so the reserved height of the tile follows the cut. Zero or an empty value
     * keeps every option, as in core.
     *
     * @param array<int|string, mixed> $attributes
     * @return array<int|string, mixed>
     */
    private function limitOptions(array $attributes): array
    {
        $limit = (int) $this->scopeConfig->getValue(self::XML_PATH_SWATCHES_PER_PRODUCT, ScopeInterface::SCOPE_STORE);
        if ($limit <= 0) {
            return $attributes;
        }
        foreach ($attributes as $key => $attribute) {
            if (is_array($attribute) && is_array($attribute['options'] ?? null)) {
                $attributes[$key]['options'] = array_slice($attribute['options'], 0, $limit);
            }
        }

        return $attributes;
    }

    /**
     * The variant images of the product page config, each row completed with
     * the stage keys of the product's own gallery (`sources`, `fullW`,
     * `fullH`, built by Model\Gallery\StageSources), so the slides of a
     * picked variant offer the same responsive candidates as the product's.
     *
     * Core's rows (`thumb`, `img`, `full`, `caption`, ...) name no file: the
     * file of a row is found in the variant's media gallery, whose entries
     * core's configurable helper has just marked with the URL it printed as
     * `img` (`medium_image_url`); an entry without that mark is matched by
     * its place in the gallery when both lists have the same length. A row
     * whose file cannot be found keeps core's keys only (the gallery then
     * uses `img` and `full`). Variants sharing a file (one picture per color)
     * resolve it once.
     *
     * @param array<int|string, mixed> $images core's `images` of the json config
     * @param \Magento\Swatches\Block\Product\Renderer\Configurable $swatchBlock
     * @return array<int|string, mixed>
     */
    private function withStageSources(array $images, $swatchBlock): array
    {
        if ($images === []) {
            return $images;
        }
        try {
            $resolved = [];
            foreach ($swatchBlock->getAllowProducts() as $child) {
                $childId = (int) $child->getId();
                $rows = $images[$childId] ?? null;
                if (!is_array($rows) || $rows === []) {
                    continue;
                }
                $files = $this->getVariantGalleryFiles($child);
                $index = 0;
                foreach ($rows as $key => $row) {
                    $position = $index++;
                    if (!is_array($row)) {
                        continue;
                    }
                    $img = (string) ($row['img'] ?? '');
                    $file = $files['byUrl'][$img]
                        ?? (count($files['byIndex']) === count($rows) ? ($files['byIndex'][$position] ?? '') : '');
                    if ($file === '') {
                        continue;
                    }
                    $full = (string) ($row['full'] ?? '');
                    $resolved[$file . "\n" . $full] ??= $this->stageSources->describe(
                        $child,
                        $file,
                        $full,
                        array_filter(
                            [StageSources::FALLBACK_MEDIUM => $img, StageSources::FALLBACK_LARGE => $full],
                            static fn (string $url): bool => $url !== ''
                        )
                    );
                    $images[$childId][$key] = $row + $resolved[$file . "\n" . $full];
                }
            }
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog SwatchConfig: variant image sources failed -- ' . $e->getMessage());
        }

        return $images;
    }

    /**
     * The variant images of the full config by reference: `imageSets` holds
     * every distinct image list once (a list of rows) and `images` maps each
     * child id to the index of its list. Children share a list only when
     * their lists are identical (the same rows in the same order, `sources`
     * and every other key included), so a child resolves to exactly the rows
     * core and withStageSources() built for it. Configurables usually carry
     * one picture set per color, repeated for every size of that color.
     *
     * @param array<int|string, mixed> $images `{childId: rows}`
     * @return array{imageSets: array<int, array<int|string, mixed>>, images: array<int|string, int>}
     */
    private function imagesByReference(array $images): array
    {
        $sets = [];
        $indexByList = [];
        $references = [];
        foreach ($images as $childId => $rows) {
            if (!is_array($rows)) {
                continue;
            }
            // A list that cannot be encoded (invalid UTF-8) shares with nothing.
            $list = json_encode($rows, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
            $list = $list === false ? "\0" . $childId : $list;
            if (!isset($indexByList[$list])) {
                $indexByList[$list] = count($sets);
                $sets[] = $rows;
            }
            $references[$childId] = $indexByList[$list];
        }

        return ['imageSets' => $sets, 'images' => $references];
    }

    /**
     * The files of a variant's enabled gallery entries, by the medium URL
     * core's configurable helper set on each entry and by position.
     *
     * @param Product $child
     * @return array{byUrl: array<string, string>, byIndex: array<int, string>}
     */
    private function getVariantGalleryFiles(Product $child): array
    {
        $byUrl = [];
        $byIndex = [];
        $gallery = $child->getMediaGalleryImages();
        if (!is_iterable($gallery)) {
            return ['byUrl' => $byUrl, 'byIndex' => $byIndex];
        }
        foreach ($gallery as $image) {
            if (!$image instanceof \Magento\Framework\DataObject) {
                continue;
            }
            $file = (string) $image->getData('file');
            $byIndex[] = $file;
            $url = (string) $image->getData('medium_image_url');
            if ($url !== '' && $file !== '') {
                $byUrl[$url] = $file;
            }
        }

        return ['byUrl' => $byUrl, 'byIndex' => $byIndex];
    }

    /**
     * Keep one `{img}` entry per variant: its main image (the first one when
     * none is flagged), with the caption only when it says more than the
     * product name the tile image already carries as its text.
     *
     * @param array<int|string, mixed> $images
     * @return array<int|string, array<int, array{img: string, caption?: string}>>
     */
    private function mainImagesOnly(array $images, string $productName): array
    {
        $result = [];
        foreach ($images as $variantId => $gallery) {
            $main = null;
            foreach ((array) $gallery as $image) {
                if (!is_array($image)) {
                    continue;
                }
                if (!empty($image['isMain'])) {
                    $main = $image;
                    break;
                }
                $main ??= $image;
            }
            if ($main === null) {
                continue;
            }
            $entry = ['img' => (string) ($main['img'] ?? $main['full'] ?? $main['thumb'] ?? '')];
            $caption = trim((string) ($main['caption'] ?? ''));
            if ($caption !== '' && $caption !== $productName) {
                $entry['caption'] = $caption;
            }
            $result[$variantId] = [$entry];
        }

        return $result;
    }

    /**
     * @param Product $product
     * @return bool
     */
    public function isConfigurableWithSwatches(Product $product): bool
    {
        try {
            if ($product->getTypeId() !== 'configurable') {
                return false;
            }

            $swatchAttributes = $this->swatchAttributesProvider->provide($product);
            return count($swatchAttributes) > 0;
        } catch (\Throwable $e) {
            $this->logger->error(
                'HyperionCatalog SwatchConfig: isConfigurableWithSwatches failed -- ' . $e->getMessage()
            );
            return false;
        }
    }

    /**
     * The swatch rows of a product as the component will render them, for the
     * server side skeleton that holds the tile's final height before the
     * component's chunk arrives (no layout shift): one row per attribute, every
     * option with the text the component prints (textual swatch value or
     * label) and whether it is a visual chip. `messageLine` is true on the
     * product page (not compact): the component reserves a validation
     * message line (1.25rem) under each group there, so the skeleton
     * reserves it too. `$compact` and `$allOptions` as in getSerializedConfig().
     *
     * @return array<int, array{label: string, options: array<int, array{text: string, visual: bool}>, messageLine: bool}>
     */
    public function getSkeletonRows(Product $product, bool $compact = false, bool $allOptions = false): array
    {
        try {
            $key = $this->configKey($product, $compact, $allOptions);
            if (!isset($this->lastConfig[$key])) {
                $this->getSerializedConfig($product, $compact, $allOptions);
            }
            $config = $this->lastConfig[$key] ?? [];
            $attributes = (array) ($config['attributes'] ?? []);
            $swatches = (array) ($config['swatches'] ?? []);
            $rows = [];
            uasort($attributes, static fn ($a, $b) => (int) ($a['position'] ?? 0) <=> (int) ($b['position'] ?? 0));
            foreach ($attributes as $attribute) {
                $attributeId = (string) ($attribute['id'] ?? '');
                $options = [];
                foreach ((array) ($attribute['options'] ?? []) as $option) {
                    $optionId = (string) ($option['id'] ?? '');
                    $meta = (array) ($swatches[$attributeId][$optionId] ?? []);
                    $type = (string) ($meta['type'] ?? '');
                    $value = (string) ($meta['value'] ?? '');
                    $visual = in_array($type, ['1', '2'], true) && $value !== '';
                    $options[] = [
                        'text' => $visual ? '' : ($type === '0' && $value !== '' ? $value : (string) ($option['label'] ?? '')),
                        'visual' => $visual,
                    ];
                }
                if ($options !== []) {
                    $rows[] = [
                        'label' => (string) ($attribute['label'] ?? ''),
                        'options' => $options,
                        'messageLine' => !$compact,
                    ];
                }
            }

            return $rows;
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog SwatchConfig: getSkeletonRows failed -- ' . $e->getMessage());

            return [];
        }
    }

    private function configKey(Product $product, bool $compact, bool $allOptions): string
    {
        if (!$compact) {
            return (int) $product->getId() . ':full';
        }

        return (int) $product->getId() . ($allOptions ? ':compact-all' : ':compact');
    }

    /**
     * The serialized config, escaped for use as an HTML attribute value.
     *
     * @param Product $product
     * @param bool $compact see getSerializedConfig()
     * @param bool $allOptions see getSerializedConfig()
     * @return string
     */
    public function getEncodedConfigAttribute(Product $product, bool $compact = false, bool $allOptions = false): string
    {
        try {
            return htmlspecialchars(
                $this->getSerializedConfig($product, $compact, $allOptions),
                ENT_QUOTES | ENT_SUBSTITUTE,
                'UTF-8'
            );
        } catch (\Throwable $e) {
            $this->logger->error(
                'HyperionCatalog SwatchConfig: getEncodedConfigAttribute failed -- ' . $e->getMessage()
            );
            return '{}';
        }
    }
}
