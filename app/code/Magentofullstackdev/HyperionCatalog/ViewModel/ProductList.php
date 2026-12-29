<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\ViewModel;

use Magento\Catalog\Helper\Image as ImageHelper;
use Magento\Catalog\Helper\Product\Compare as CompareHelper;
use Magento\Catalog\Model\Product;
use Magento\Catalog\Pricing\Price\FinalPrice;
use Magento\Checkout\Helper\Cart as CartHelper;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Data\Helper\PostHelper;
use Magento\Framework\Escaper;
use Magento\Framework\Pricing\Render as PriceRender;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Swatches\Model\SwatchAttributesProvider;
use Magentofullstackdev\HyperionCatalog\Controller\Product\Quickadd;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\Model\Purchase\Availability;
use Magento\Wishlist\Helper\Data as WishlistHelper;
use Psr\Log\LoggerInterface;

/**
 * @api
 */
class ProductList implements ArgumentInterface
{
    private const XML_PATH_ADD_TO_CART_FROM_LISTING = 'hyperion/catalog/add_to_cart_from_listing';
    private const XML_PATH_SHOW_SWATCHES_IN_LIST = 'catalog/frontend/show_swatches_in_product_list';
    private const XML_PATH_QUICK_ADD = 'hyperion/catalog/quick_add';
    private const XML_PATH_TILE_HIDE_RATING_MOBILE = 'hyperion/catalog/tile_hide_rating_mobile';
    private const XML_PATH_VIEWED_LIFETIME = 'catalog/recently_products/recently_viewed_lifetime';
    private const XML_PATH_COMPARED_LIFETIME = 'catalog/recently_products/recently_compared_lifetime';

    public function __construct(
        private readonly ImageHelper $imageHelper,
        private readonly PriceRender $priceRender,
        private readonly CartHelper $cartHelper,
        private readonly PostHelper $postHelper,
        private readonly UrlInterface $urlBuilder,
        private readonly Escaper $escaper,
        private readonly LoggerInterface $logger,
        private readonly SwatchConfig $swatchConfig,
        private readonly CompareHelper $compareHelper,
        private readonly WishlistHelper $wishlistHelper,
        private readonly SwatchAttributesProvider $swatchAttributesProvider,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly Availability $availability,
        private readonly DegradedResponse $degradedResponse
    ) {
    }

    /**
     * Whether product tiles (category, search, widgets) carry an Add to Cart
     * button: the "Add to Cart from Listing Page" setting and the purchase
     * restrictions (catalog mode) both have to allow it. The product page
     * only follows the restrictions.
     *
     * @return bool
     */
    public function canAddToCartFromListing(): bool
    {
        try {
            return $this->availability->canPurchase()
                && $this->scopeConfig->isSetFlag(self::XML_PATH_ADD_TO_CART_FROM_LISTING, ScopeInterface::SCOPE_STORE);
        } catch (\Throwable $e) {
            $this->logger->error(
                'HyperionCatalog ProductList: listing add-to-cart check failed -- ' . $e->getMessage()
            );
            return true;
        }
    }

    /**
     * Whether tiles use the quick add: color dots and a dialog for the
     * products that need a choice, instead of the option pickers on every
     * tile (`hyperion/catalog/quick_add`). Only while tiles may add to the
     * cart at all (canAddToCartFromListing()).
     */
    public function isQuickAddEnabled(): bool
    {
        try {
            return $this->scopeConfig->isSetFlag(self::XML_PATH_QUICK_ADD, ScopeInterface::SCOPE_STORE)
                && $this->canAddToCartFromListing();
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductList: quick add check failed -- ' . $e->getMessage());

            return false;
        }
    }

    /**
     * Whether the tile of $product opens the quick add dialog: the quick add
     * is on (isQuickAddEnabled()), the dialog serves the product's type
     * (Quickadd::SERVED_TYPES) and the product is salable. Other tiles keep
     * their own link or form.
     */
    public function isQuickAddServed(Product $product): bool
    {
        try {
            return $this->isQuickAddEnabled()
                && in_array((string) $product->getTypeId(), Quickadd::SERVED_TYPES, true)
                && $this->isSaleable($product);
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductList: quick add product check failed -- ' . $e->getMessage());

            return false;
        }
    }

    /**
     * Whether listing tiles hide their rating row below the tablet width
     * (`hyperion/catalog/tile_hide_rating_mobile`, store view scope). The
     * product page always shows its rating.
     */
    public function isTileRatingHiddenOnPhones(): bool
    {
        try {
            return $this->scopeConfig->isSetFlag(self::XML_PATH_TILE_HIDE_RATING_MOBILE, ScopeInterface::SCOPE_STORE);
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductList: tile rating setting failed -- ' . $e->getMessage());

            return true;
        }
    }

    /**
     * The image a tile shows on hover: the product's second enabled gallery
     * image (by position, the tile's own image excluded) at $imageId, null
     * when there is none. It reads only the gallery the product already
     * carries (`media_gallery`, present when the collection loaded it):
     * a product without it costs no query and gets no hover image.
     */
    public function getHoverImageUrl(Product $product, string $imageId = 'category_page_grid'): ?string
    {
        try {
            $gallery = $product->getData('media_gallery');
            $images = is_array($gallery) && is_array($gallery['images'] ?? null) ? $gallery['images'] : [];
            if ($images === []) {
                return null;
            }
            $main = (string) $product->getData('small_image');
            $candidates = [];
            foreach ($images as $image) {
                $file = is_array($image) ? (string) ($image['file'] ?? '') : '';
                if ($file === ''
                    || $file === $main
                    || !empty($image['disabled'])
                    || ($image['media_type'] ?? 'image') !== 'image'
                ) {
                    continue;
                }
                $candidates[] = ['file' => $file, 'position' => (int) ($image['position'] ?? 0)];
            }
            if ($candidates === [] || $main === '' || $main === 'no_selection') {
                return null;
            }
            usort($candidates, static fn (array $a, array $b): int => $a['position'] <=> $b['position']);
            $url = (string) $this->imageHelper->init($product, $imageId)->setImageFile($candidates[0]['file'])->getUrl();

            return $url === '' ? null : $url;
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductList: hover image failed -- ' . $e->getMessage());

            return null;
        }
    }

    /**
     * Lifetime in seconds of a recently viewed ($kind `viewed`) or recently
     * compared ($kind `compared`) record of the client side history: core's
     * `catalog/recently_products/recently_viewed_lifetime` /
     * `recently_compared_lifetime`, the setting core's own widgets honor
     * (`Magento\Catalog\Model\Widget\RecentlyViewedStorageConfiguration`).
     * It is a default scope setting, read as core reads it. 0 when it is not
     * a positive number: the widget then applies its own default.
     */
    public function getHistoryLifetime(string $kind): int
    {
        $path = $kind === 'compared' ? self::XML_PATH_COMPARED_LIFETIME : self::XML_PATH_VIEWED_LIFETIME;
        try {
            return max(0, (int) $this->scopeConfig->getValue($path));
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductList: history lifetime failed -- ' . $e->getMessage());

            return 0;
        }
    }

    /**
     * @param Product $product
     * @param string $imageId
     * @return string
     */
    public function getProductImageUrl(Product $product, string $imageId = 'category_page_grid'): string
    {
        try {
            return (string) $this->imageHelper->init($product, $imageId)->getUrl();
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductList: image URL failed -- ' . $e->getMessage());
            return '';
        }
    }

    /**
     * @param Product $product
     * @return string
     */
    public function getProductName(Product $product): string
    {
        try {
            return $this->escaper->escapeHtml((string) $product->getName());
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductList: product name failed -- ' . $e->getMessage());
            return '';
        }
    }

    /**
     * @param Product $product
     * @return string
     */
    public function getProductUrl(Product $product): string
    {
        try {
            return (string) $product->getProductUrl();
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductList: product URL failed -- ' . $e->getMessage());
            return '#';
        }
    }

    /**
     * @param Product $product
     * @return string
     */
    public function getPriceHtml(Product $product): string
    {
        try {
            return $this->priceRender->render(
                FinalPrice::PRICE_CODE,
                $product,
                [
                    'display_minimal_price' => true,
                    'use_link_for_as_low_as' => true,
                    'zone' => PriceRender::ZONE_ITEM_LIST,
                ]
            );
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductList: price render failed -- ' . $e->getMessage());
            $this->degradedResponse->mark();
            return '<span class="price">--</span>';
        }
    }

    /**
     * @param Product $product
     * @return string
     */
    public function getAddToCartUrl(Product $product): string
    {
        try {
            return (string) $this->cartHelper->getAddUrl($product);
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductList: add-to-cart URL failed -- ' . $e->getMessage());
            return '';
        }
    }

    /**
     * @internal
     * @param Product $product
     * @return string
     */
    public function getAddToCartPostData(Product $product): string
    {
        try {
            return (string) $this->postHelper->getPostData(
                $this->getAddToCartUrl($product),
                ['product' => $product->getId()]
            );
        } catch (\Throwable $e) {
            $this->logger->error(
                'HyperionCatalog ProductList: add-to-cart POST data failed -- ' . $e->getMessage()
            );
            return '';
        }
    }

    /**
     * @param Product $product
     * @return bool
     */
    public function isSaleable(Product $product): bool
    {
        try {
            return (bool) $product->isSaleable();
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductList: isSaleable failed -- ' . $e->getMessage());
            return false;
        }
    }

    /**
     * Returns true for configurable products that expose swatch attributes, while
     * "Show Swatches in Product List" (`catalog/frontend/show_swatches_in_product_list`)
     * is on: the tiles follow core's listing setting, the product page does not ask here.
     *
     * @param Product $product
     * @return bool
     */
    public function isConfigurableWithSwatches(Product $product): bool
    {
        try {
            if (!$this->scopeConfig->isSetFlag(self::XML_PATH_SHOW_SWATCHES_IN_LIST, ScopeInterface::SCOPE_STORE)) {
                return false;
            }

            return $this->swatchConfig->isConfigurableWithSwatches($product);
        } catch (\Throwable $e) {
            $this->logger->error(
                'HyperionCatalog ProductList: swatch check failed -- ' . $e->getMessage()
            );
            return false;
        }
    }

    /**
     * Server side skeleton rows of the tile's swatches (SwatchConfig::getSkeletonRows, compact).
     *
     * @return array<int, array{label: string, options: array<int, array{text: string, visual: bool}>, messageLine: bool}>
     */
    public function getSwatchSkeletonRows(Product $product): array
    {
        return $this->swatchConfig->getSkeletonRows($product, true);
    }

    /**
     * Pre-escaped swatch config JSON for the `<hyperion-swatches config="...">` attribute.
     *
     * @param Product $product
     * @return string
     */
    public function getSwatchConfigAttribute(Product $product): string
    {
        try {
            return $this->swatchConfig->getEncodedConfigAttribute($product, true);
        } catch (\Throwable $e) {
            $this->logger->error(
                'HyperionCatalog ProductList: swatch config failed -- ' . $e->getMessage()
            );
            return '{}';
        }
    }

    /**
     * Super-attribute ids so the Add-to-Cart form can pre-declare the hidden
     * inputs the swatches component will fill in as the shopper picks options.
     *
     * @param Product $product
     * @return int[]
     */
    public function getSuperAttributeIds(Product $product): array
    {
        try {
            if ($product->getTypeId() !== 'configurable') {
                return [];
            }
            return array_map(
                static fn ($a) => (int) $a->getAttributeId(),
                $this->swatchAttributesProvider->provide($product)
            );
        } catch (\Throwable $e) {
            $this->logger->error(
                'HyperionCatalog ProductList: super attribute ids failed -- ' . $e->getMessage()
            );
            return [];
        }
    }

    /**
     * Native Magento wishlist-add endpoint. Magentofullstackdev\HyperionCore\Plugin\Wishlist
     * returns an HTMX notification fragment when HX-Request is present and
     * falls back to the standard 302 redirect otherwise.
     *
     * @return string
     */
    public function getAddToWishlistUrl(): string
    {
        try {
            return (string) $this->urlBuilder->getUrl('wishlist/index/add');
        } catch (\Throwable $e) {
            $this->logger->error(
                'HyperionCatalog ProductList: wishlist URL failed -- ' . $e->getMessage()
            );
            return '/wishlist/index/add';
        }
    }

    /**
     * Native Magento compare-add endpoint. Magentofullstackdev\HyperionCore\Plugin\Catalog
     * Compare\AddPlugin returns an HTMX fragment when HX-Request is present.
     *
     * @return string
     */
    public function getAddToCompareUrl(): string
    {
        try {
            return (string) $this->compareHelper->getAddUrl();
        } catch (\Throwable $e) {
            $this->logger->error(
                'HyperionCatalog ProductList: compare URL failed -- ' . $e->getMessage()
            );
            return '/catalog/product_compare/add';
        }
    }

    /**
     * Returns true when the wishlist feature is globally enabled for the
     * current store. Mirrors Magento_Wishlist\Helper\Data::isAllow().
     *
     * @return bool
     */
    public function isWishlistEnabled(): bool
    {
        try {
            return (bool) $this->wishlistHelper->isAllow();
        } catch (\Throwable $e) {
            $this->logger->error(
                'HyperionCatalog ProductList: wishlist enable check failed -- ' . $e->getMessage()
            );
            return false;
        }
    }

    /**
     * Whether tiles and widgets offer Add to Compare. Core has no setting
     * that turns product compare off, so it is always offered; the method
     * stays as the one place a child theme or plugin can switch it off.
     *
     * @return bool
     */
    public function isCompareEnabled(): bool
    {
        return true;
    }
}
