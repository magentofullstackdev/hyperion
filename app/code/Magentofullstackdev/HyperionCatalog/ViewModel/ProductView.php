<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\ViewModel;

use Magento\Catalog\Helper\Output as OutputHelper;
use Magento\Cms\Api\GetBlockByIdentifierInterface;
use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\View\Asset\PlaceholderFactory;
use Magento\Catalog\Pricing\Price\FinalPrice;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Data\Helper\PostHelper;
use Magento\Framework\Escaper;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\Pricing\Render as PriceRender;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCatalog\Model\Gallery\StageSources;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ImageRenderer;
use Psr\Log\LoggerInterface;

/**
 * @api
 */
class ProductView implements ArgumentInterface
{
    /**
     * Image roles the PDP gallery consumes. Each role is defined in
     * `etc/view.xml` with explicit width/height -- Magento writes
     * cache-resized files at those dimensions, which is what the PDP
     * should serve so a 5 MB original upload doesn't tank LCP.
     *
     *   small  -> tile thumbnails under the main stage (~=150 px)
     *   medium -> main-stage display image (~=700 px)
     *   large  -> fullscreen lightbox / hover-zoom backdrop (~=800 px+)
     */
    private const IMAGE_ROLE_THUMB  = 'product_page_image_small';
    private const IMAGE_ROLE_MEDIUM = 'product_page_image_medium';
    private const IMAGE_ROLE_LARGE  = 'product_page_image_large';

    /**
     * Widths of the stage candidates (Model\Gallery\StageSources::WIDTHS).
     *
     * @internal The value follows the layout of the product page.
     */
    public const GALLERY_WIDTHS = StageSources::WIDTHS;

    /**
     * `sizes` of the stage candidates: the width of the media column per
     * breakpoint. The page container (`columns`, Tailwind's `container` with
     * `px-4`) is capped at the breakpoint width minus 2rem; from lg the
     * product grid splits it in two columns with a 3rem gap, so the column is
     * (breakpoint - 32 - 48) / 2: 472 px from 1024, 600 from 1280, 728 from
     * 1536. Below lg the stage spans the container: 736 from 768, 608 from
     * 640, the viewport minus 2rem below. The `<img>`, its `<source>`
     * elements and the head preload print this same value.
     *
     * @internal The value follows the layout of the product page.
     */
    public const GALLERY_SIZES = '(min-width: 1536px) 728px, (min-width: 1280px) 600px, (min-width: 1024px) 472px, '
        . '(min-width: 768px) 736px, (min-width: 640px) 608px, calc(100vw - 2rem)';

    /**
     * Store view setting naming the CMS block of the size guide.
     */
    public const XML_PATH_SIZE_GUIDE_BLOCK = 'hyperion/catalog/size_guide_block';

    /**
     * Gallery payloads already built in this request, keyed by product id
     * (the head preload and the product block read the same entries).
     *
     * @var array<int, array<int, array<string, mixed>>>
     */
    private array $galleryCache = [];

    /**
     * The size guide CMS block of the current store: false when there is
     * none, null until it was looked up.
     *
     * @var \Magento\Cms\Api\Data\BlockInterface|false|null
     */
    private $sizeGuideBlock = null;

    public function __construct(
        private readonly PriceRender $priceRender,
        private readonly Escaper $escaper,
        private readonly UrlInterface $urlBuilder,
        private readonly PostHelper $postHelper,
        private readonly LoggerInterface $logger,
        private readonly ImageRenderer $imageRenderer,
        private readonly OutputHelper $outputHelper,
        private readonly DegradedResponse $degradedResponse,
        private readonly PlaceholderFactory $placeholderFactory,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly StoreManagerInterface $storeManager,
        private readonly GetBlockByIdentifierInterface $getBlockByIdentifier,
        private readonly StageSources $stageSources
    ) {
    }

    /**
     * @param Product $product
     * @return string
     */
    public function getPriceHtml(Product $product): string
    {
        try {
            return (string) $this->priceRender->render(
                FinalPrice::PRICE_CODE,
                $product,
                [
                    'display_minimal_price' => true,
                    'zone' => PriceRender::ZONE_ITEM_VIEW,
                ]
            );
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductView: getPriceHtml failed -- ' . $e->getMessage());
            $this->degradedResponse->mark();
            return '<span class="price">--</span>';
        }
    }

    /**
     * Build the PDP gallery payload. Each entry carries three role
     * URLs (thumb / img / full) resolved through the image helper, plus
     * their WebP and AVIF companion URLs whenever the companion file
     * actually exists on disk.
     *
     * The helper, not `Product\Image\UrlBuilder`: the builder only
     * computes the cache URL, so a size that was never generated (fresh
     * install, media import, changed `view.xml` sizes) depends on the web
     * server routing the miss to `get.php`. The helper writes the missing
     * file during this render, like every other product image of the
     * theme, and its `saveFile()` path schedules the companions too.
     *
     * Why ship the companion URLs in the gallery JSON?
     *
     * The static `<picture>` we emit in `view.phtml` covers the LCP
     * fallback image only. The moment `<hyperion-gallery>` upgrades,
     * the Lit component takes over the main stage and renders its
     * own `<img>` tags inside Shadow DOM -- those wouldn't get the
     * WebP source unless we hand the companion URLs through. Same
     * goes for the PhotoSwipe lightbox, which loads images via
     * JavaScript and never sees the page's `<picture>` markup.
     *
     * Companions are gated on `file_exists()` (memoized inside
     * ImageConfig) because browsers don't fall through `<picture>`
     * to the `<img>` baseline on a 404 -- emitting a `<source>` to
     * a missing file produces a broken image rather than a JPG
     * fallback. Empty string => JS treats the format as unavailable
     * and renders only the `<img>` baseline for that slide.
     *
     * Every entry also carries `sources`: the stage candidates of
     * GALLERY_WIDTHS (`w` = the width descriptor, `url` and its companions,
     * empty string for a companion that is not on disk), and `fullW` /
     * `fullH`: the pixel size of the `full` file, null when it is missing
     * (Model\Gallery\StageSources, which builds the same keys for the
     * variant images of the swatch configuration).
     *
     * Disabled gallery entries are filtered out. A product without a single
     * usable image gets one entry built on the catalog placeholder image
     * (`catalog/placeholder/image_placeholder` or the theme's default), so the
     * page never prints `<img src="">` and the gallery shows the placeholder
     * instead of an empty stage.
     *
     * The payload is built once per product and request: the head preload
     * (Model\GalleryPreload) and the product block read the same entries.
     *
     * @return array<int, array{
     *     thumb: string,
     *     img: string,
     *     full: string,
     *     thumbWebp: string,
     *     imgWebp: string,
     *     fullWebp: string,
     *     thumbAvif: string,
     *     imgAvif: string,
     *     fullAvif: string,
     *     sources: array<int, array{w: int, url: string, webp: string, avif: string}>,
     *     fullW: int|null,
     *     fullH: int|null,
     *     label: string,
     *     position: int,
     *     isMain: bool,
     *     type: string,
     *     videoUrl: string,
     *     videoTitle: string
     * }>
     */
    public function getGalleryImages(Product $product): array
    {
        $cacheKey = (int) $product->getId();
        if ($cacheKey > 0 && isset($this->galleryCache[$cacheKey])) {
            return $this->galleryCache[$cacheKey];
        }
        try {
            $result = [];
            $mainFile = (string) $product->getImage();
            foreach ($product->getMediaGalleryImages() as $image) {
                if ((int) $image->getData('disabled') === 1) {
                    continue;
                }
                $file = (string) $image->getData('file');
                if ($file === '') {
                    continue;
                }
                // Magento_ProductVideo entries: the file is the preview frame, the video plays in the stage.
                $isVideo = (string) $image->getData('media_type') === 'external-video'
                    && (string) $image->getData('video_url') !== '';

                $thumbUrl = $this->imageRenderer->getUrl($product, self::IMAGE_ROLE_THUMB, $file);
                $imgUrl = $this->imageRenderer->getUrl($product, self::IMAGE_ROLE_MEDIUM, $file);
                $fullUrl = $this->imageRenderer->getUrl($product, self::IMAGE_ROLE_LARGE, $file);
                $stage = $this->stageSources->describe(
                    $product,
                    $file,
                    $fullUrl,
                    [self::IMAGE_ROLE_MEDIUM => $imgUrl, self::IMAGE_ROLE_LARGE => $fullUrl]
                );

                $result[] = [
                    'thumb' => $thumbUrl,
                    'img' => $imgUrl,
                    'full' => $fullUrl,
                    'thumbWebp' => $this->webpOf($thumbUrl),
                    'imgWebp' => $this->webpOf($imgUrl),
                    'fullWebp' => $this->webpOf($fullUrl),
                    'thumbAvif' => $this->avifOf($thumbUrl),
                    'imgAvif' => $this->avifOf($imgUrl),
                    'fullAvif' => $this->avifOf($fullUrl),
                    'sources' => $stage['sources'],
                    'fullW' => $stage['fullW'],
                    'fullH' => $stage['fullH'],
                    'label' => (string) $image->getData('label'),
                    'position' => (int) $image->getData('position'),
                    'isMain' => $file === $mainFile,
                    'type' => $isVideo ? 'video' : 'image',
                    'videoUrl' => $isVideo ? (string) $image->getData('video_url') : '',
                    'videoTitle' => $isVideo ? (string) $image->getData('video_title') : '',
                ];
            }

            $result = $result === [] ? [$this->placeholderEntry()] : $result;
            if ($cacheKey > 0) {
                $this->galleryCache[$cacheKey] = $result;
            }

            return $result;
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductView: getGalleryImages failed -- ' . $e->getMessage());
            return [];
        }
    }

    /**
     * Aspect ratio of the gallery stage, reduced (`[4, 5]` for 400 x 500):
     * the box of the first stage candidate in `etc/view.xml`. A child theme
     * changes the ratio by changing the four `hyperion_gallery_*` entries.
     * `[1, 1]` when no candidate has a box.
     *
     * @return array{0: int, 1: int}
     */
    public function getGalleryRatio(): array
    {
        try {
            return $this->stageSources->getRatio();
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductView: getGalleryRatio failed -- ' . $e->getMessage());
        }

        return [1, 1];
    }

    /**
     * The `sizes` value of the stage candidates (see GALLERY_SIZES).
     *
     * @return string
     */
    public function getGallerySizes(): string
    {
        return self::GALLERY_SIZES;
    }

    /**
     * Whether the size guide CMS block named by `hyperion/catalog/size_guide_block`
     * exists for the current store view and is enabled. The answer is store
     * configuration and content only (no visitor data), so it is cached with
     * the product block; Block\Product\View adds the block's cache tags.
     *
     * @return bool
     */
    public function hasSizeGuide(): bool
    {
        return $this->getSizeGuideBlock() !== null;
    }

    /**
     * Cache tags of the size guide block (`cms_b_<id>`, `cms_b_<identifier>`):
     * saving or disabling the block purges the product pages that show its
     * button. While the configured block does not exist (or is disabled) the
     * tag of its identifier alone, so creating or enabling it purges them too.
     *
     * @internal
     * @return string[]
     */
    public function getSizeGuideIdentities(): array
    {
        $block = $this->getSizeGuideBlock();
        if ($block === null) {
            $identifier = $this->getSizeGuideIdentifier();

            return $identifier === '' ? [] : ['cms_b_' . $identifier];
        }
        if ($block instanceof \Magento\Framework\DataObject\IdentityInterface) {
            return array_values(array_filter($block->getIdentities(), 'is_string'));
        }

        return ['cms_b_' . (int) $block->getId()];
    }

    /**
     * @return \Magento\Cms\Api\Data\BlockInterface|null
     */
    private function getSizeGuideBlock(): ?\Magento\Cms\Api\Data\BlockInterface
    {
        if ($this->sizeGuideBlock === null) {
            $this->sizeGuideBlock = false;
            try {
                $identifier = $this->getSizeGuideIdentifier();
                if ($identifier !== '') {
                    $block = $this->getBlockByIdentifier->execute(
                        $identifier,
                        (int) $this->storeManager->getStore()->getId()
                    );
                    if ($block->isActive()) {
                        $this->sizeGuideBlock = $block;
                    }
                }
            } catch (NoSuchEntityException $e) {
                // No block with that identifier for this store: no size guide (the usual case).
                $this->logger->debug('HyperionCatalog ProductView: no size guide block -- ' . $e->getMessage());
                $this->sizeGuideBlock = false;
            } catch (\Throwable $e) {
                $this->logger->error('HyperionCatalog ProductView: size guide lookup failed -- ' . $e->getMessage());
                $this->sizeGuideBlock = false;
            }
        }

        return $this->sizeGuideBlock === false ? null : $this->sizeGuideBlock;
    }

    /**
     * @return string
     */
    private function getSizeGuideIdentifier(): string
    {
        return trim((string) $this->scopeConfig->getValue(self::XML_PATH_SIZE_GUIDE_BLOCK, ScopeInterface::SCOPE_STORE));
    }

    /**
     * @param string $url
     * @return string
     */
    private function webpOf(string $url): string
    {
        return $this->stageSources->webpOf($url);
    }

    /**
     * @param string $url
     * @return string
     */
    private function avifOf(string $url): string
    {
        return $this->stageSources->avifOf($url);
    }

    /**
     * The gallery entry of a product without images: the `image` placeholder
     * for every role, no companions and no stage candidates (the placeholder
     * is a theme or media asset, never a cache resize with a WebP / AVIF
     * sibling), no pixel size.
     *
     * @return array<string, mixed>
     */
    private function placeholderEntry(): array
    {
        $url = (string) $this->placeholderFactory->create(['type' => 'image'])->getUrl();

        return [
            'thumb' => $url,
            'img' => $url,
            'full' => $url,
            'thumbWebp' => '',
            'imgWebp' => '',
            'fullWebp' => '',
            'thumbAvif' => '',
            'imgAvif' => '',
            'fullAvif' => '',
            'sources' => [],
            'fullW' => null,
            'fullH' => null,
            'label' => '',
            'position' => 0,
            'isMain' => true,
            'type' => 'image',
            'videoUrl' => '',
            'videoTitle' => '',
        ];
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
            $this->logger->error('HyperionCatalog ProductView: getProductName failed -- ' . $e->getMessage());
            return '';
        }
    }

    /**
     * @param Product $product
     * @return string
     */
    public function getSku(Product $product): string
    {
        try {
            return $this->escaper->escapeHtml((string) $product->getSku());
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductView: getSku failed -- ' . $e->getMessage());
            return '';
        }
    }

    /**
     * @param Product $product
     * @return string
     */
    public function getShortDescription(Product $product): string
    {
        try {
            return $this->renderAttribute($product, 'short_description');
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductView: getShortDescription failed -- ' . $e->getMessage());
            return '';
        }
    }

    /**
     * @param Product $product
     * @return string
     */
    public function getDescription(Product $product): string
    {
        try {
            return $this->renderAttribute($product, 'description');
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductView: getDescription failed -- ' . $e->getMessage());
            return '';
        }
    }

    /**
     * HTML attributes go through the catalog output helper, as in core's
     * attribute templates: it runs the template filter (media / widget
     * directives) and the PageBuilder filter that turns stored inline styles
     * into `data-pb-style` rules. The raw attribute value renders neither.
     *
     * @param Product $product
     * @param string $attributeCode
     * @return string
     */
    private function renderAttribute(Product $product, string $attributeCode): string
    {
        return $this->renderAttributeValue($product, (string) $product->getData($attributeCode), $attributeCode);
    }

    /**
     * Same processing for a value the caller already holds (attribute lists).
     *
     * @param Product $product
     * @param string $value
     * @param string $attributeCode
     * @return string
     */
    public function renderAttributeValue(Product $product, string $value, string $attributeCode): string
    {
        if ($value === '') {
            return '';
        }

        return (string) $this->outputHelper->productAttribute($product, $value, $attributeCode);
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
                $this->urlBuilder->getUrl('checkout/cart/add'),
                ['product' => (int) $product->getId()]
            );
        } catch (\Throwable $e) {
            $this->logger->error(
                'HyperionCatalog ProductView: getAddToCartPostData failed -- ' . $e->getMessage()
            );
            return '';
        }
    }

    /**
     * @return string
     */
    public function getFormKey(): string
    {
        return '';
    }

    /**
     * @param Product $product
     * @return bool
     */
    public function isConfigurable(Product $product): bool
    {
        try {
            return $product->getTypeId() === 'configurable';
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductView: isConfigurable failed -- ' . $e->getMessage());
            return false;
        }
    }
}
