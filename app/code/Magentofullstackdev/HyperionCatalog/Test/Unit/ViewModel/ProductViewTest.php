<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\ViewModel;

use Magento\Catalog\Helper\Output as OutputHelper;
use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\View\Asset\Placeholder;
use Magento\Catalog\Model\View\Asset\PlaceholderFactory;
use Magento\Cms\Api\GetBlockByIdentifierInterface;
use Magento\Cms\Model\Block as CmsBlock;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Config\View as ViewXml;
use Magento\Framework\Data\Helper\PostHelper;
use Magento\Framework\DataObject;
use Magento\Framework\Escaper;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\Pricing\Render as PriceRender;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\ConfigInterface as ViewConfig;
use Magento\Store\Api\Data\StoreInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCatalog\Model\Gallery\StageSources;
use Magentofullstackdev\HyperionCatalog\ViewModel\ProductView;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ImageRenderer;
use Magentofullstackdev\HyperionImage\ViewModel\ImageConfig;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The gallery payload (roles, stage candidates, pixel size of the full file),
 * the stage ratio and the size guide lookup of the product page.
 *
 * @covers \Magentofullstackdev\HyperionCatalog\ViewModel\ProductView
 */
class ProductViewTest extends TestCase
{
    private const PLACEHOLDER = 'https://shop.test/static/frontend/Vendor/theme/en_US/Magento_Catalog/images/product/placeholder/image.jpg';

    /**
     * Image boxes of a theme that declares the stage candidates.
     */
    private const VIEW_XML = [
        'product_page_image_small' => ['width' => 300, 'height' => 300],
        'product_page_image_medium' => ['width' => 800, 'height' => 1280],
        'product_page_image_large' => ['width' => 1200, 'height' => 1800],
        'hyperion_gallery_400' => ['width' => 400, 'height' => 500],
        'hyperion_gallery_600' => ['width' => 600, 'height' => 750],
        'hyperion_gallery_800' => ['width' => 800, 'height' => 1000],
        'hyperion_gallery_1200' => ['width' => 1200, 'height' => 1500],
    ];

    /**
     * Image boxes of a theme without the stage candidates.
     */
    private const LEGACY_VIEW_XML = [
        'product_page_image_small' => ['width' => 300, 'height' => 300],
        'product_page_image_medium' => ['width' => 800, 'height' => 1280],
        'product_page_image_large' => ['width' => 1200, 'height' => 1800],
    ];

    public function testAProductWithoutImagesGetsOnePlaceholderEntry(): void
    {
        $factory = $this->createMock(PlaceholderFactory::class);
        $factory->expects(self::once())->method('create')->with(['type' => 'image'])->willReturn($this->placeholder());

        $images = $this->viewModel(['factory' => $factory])->getGalleryImages($this->product([]));

        self::assertCount(1, $images);
        self::assertSame(self::PLACEHOLDER, $images[0]['img']);
        self::assertSame(self::PLACEHOLDER, $images[0]['thumb']);
        self::assertSame(self::PLACEHOLDER, $images[0]['full']);
        self::assertSame('', $images[0]['imgWebp']);
        self::assertSame('', $images[0]['fullAvif']);
        self::assertSame([], $images[0]['sources']);
        self::assertNull($images[0]['fullW']);
        self::assertNull($images[0]['fullH']);
        self::assertTrue($images[0]['isMain']);
        self::assertSame('image', $images[0]['type']);
    }

    public function testDisabledEntriesOnlyFallBackToThePlaceholderToo(): void
    {
        $factory = $this->createMock(PlaceholderFactory::class);
        $factory->expects(self::once())->method('create')->willReturn($this->placeholder());

        $images = $this->viewModel(['factory' => $factory])->getGalleryImages(
            $this->product([new DataObject(['file' => '/d/disabled.jpg', 'disabled' => 1])])
        );

        self::assertCount(1, $images);
        self::assertSame(self::PLACEHOLDER, $images[0]['img']);
    }

    public function testAProductWithImagesNeverAsksForThePlaceholder(): void
    {
        $factory = $this->createMock(PlaceholderFactory::class);
        $factory->expects(self::never())->method('create');

        $images = $this->viewModel(['factory' => $factory])->getGalleryImages(
            $this->product([new DataObject(['file' => '/a/front.jpg', 'label' => 'Front', 'position' => 1])])
        );

        self::assertCount(1, $images);
        self::assertSame('https://shop.test/media/cache/product_page_image_medium/a/front.jpg', $images[0]['img']);
        self::assertSame('Front', $images[0]['label']);
        self::assertTrue($images[0]['isMain']);
    }

    public function testEveryRoleAndStageCandidateIsResolvedThroughTheImageHelperWithTheGalleryFile(): void
    {
        $calls = [];
        $renderer = $this->createStub(ImageRenderer::class);
        $renderer->method('getUrl')->willReturnCallback(
            static function (Product $product, string $imageId, string $file) use (&$calls): string {
                $calls[] = [$imageId, $file];

                return 'https://shop.test/media/cache/' . $imageId . $file;
            }
        );
        $product = $this->product([new DataObject(['file' => '/a/front.jpg', 'position' => 1])]);

        $images = $this->viewModel(['renderer' => $renderer])->getGalleryImages($product);

        self::assertSame(
            [
                ['product_page_image_small', '/a/front.jpg'],
                ['product_page_image_medium', '/a/front.jpg'],
                ['product_page_image_large', '/a/front.jpg'],
                ['hyperion_gallery_400', '/a/front.jpg'],
                ['hyperion_gallery_600', '/a/front.jpg'],
                ['hyperion_gallery_800', '/a/front.jpg'],
                ['hyperion_gallery_1200', '/a/front.jpg'],
            ],
            $calls
        );
        self::assertSame('https://shop.test/media/cache/product_page_image_small/a/front.jpg', $images[0]['thumb']);
        self::assertSame('https://shop.test/media/cache/product_page_image_medium/a/front.jpg', $images[0]['img']);
        self::assertSame('https://shop.test/media/cache/product_page_image_large/a/front.jpg', $images[0]['full']);
    }

    public function testEveryImageCarriesFourStageCandidatesInWidthOrder(): void
    {
        $images = $this->viewModel()->getGalleryImages(
            $this->product([new DataObject(['file' => '/a/front.jpg']), new DataObject(['file' => '/a/back.jpg'])])
        );

        self::assertCount(2, $images);
        foreach ($images as $image) {
            self::assertSame([400, 600, 800, 1200], array_column($image['sources'], 'w'));
        }
        self::assertSame(
            'https://shop.test/media/cache/hyperion_gallery_800/a/back.jpg',
            $images[1]['sources'][2]['url']
        );
    }

    public function testAFormatIsListedOnlyWhenEveryCandidateHasItsCompanion(): void
    {
        $imageConfig = $this->imageConfig(
            static fn (): bool => true,
            static fn (string $url): bool => str_contains($url, 'hyperion_gallery_1200')
        );

        $sources = $this->viewModel(['imageConfig' => $imageConfig])->getGalleryImages(
            $this->product([new DataObject(['file' => '/a/front.jpg'])])
        )[0]['sources'];

        self::assertSame('https://shop.test/media/cache/hyperion_gallery_400/a/front.jpg.webp', $sources[0]['webp']);
        self::assertSame('https://shop.test/media/cache/hyperion_gallery_1200/a/front.jpg.webp', $sources[3]['webp']);
        self::assertSame(
            ['', '', '', ''],
            array_column($sources, 'avif'),
            'one AVIF companion out of four is no AVIF source at all'
        );
    }

    public function testThePixelSizeOfTheFullFileIsReported(): void
    {
        $imageConfig = $this->imageConfig(
            static fn (): bool => false,
            static fn (): bool => false,
            static fn (string $url): ?array => str_contains($url, '/a/front.jpg') ? [1200, 1500] : null
        );

        $images = $this->viewModel(['imageConfig' => $imageConfig])->getGalleryImages(
            $this->product([new DataObject(['file' => '/a/front.jpg']), new DataObject(['file' => '/a/gone.jpg'])])
        );

        self::assertSame(1200, $images[0]['fullW']);
        self::assertSame(1500, $images[0]['fullH']);
        self::assertNull($images[1]['fullW']);
        self::assertNull($images[1]['fullH']);
    }

    public function testMissingStageIdsFallBackToTheProductPageImagesAndAreLoggedOnce(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('hyperion_gallery_400'));
        $viewModel = $this->viewModel(['viewXml' => self::LEGACY_VIEW_XML, 'logger' => $logger]);

        $first = $viewModel->getGalleryImages($this->product([new DataObject(['file' => '/a/front.jpg'])], 1));
        $second = $viewModel->getGalleryImages($this->product([new DataObject(['file' => '/b/front.jpg'])], 2));

        self::assertSame(
            [
                ['w' => 800, 'url' => 'https://shop.test/media/cache/product_page_image_medium/a/front.jpg'],
                ['w' => 1200, 'url' => 'https://shop.test/media/cache/product_page_image_large/a/front.jpg'],
            ],
            array_map(static fn (array $s): array => ['w' => $s['w'], 'url' => $s['url']], $first[0]['sources'])
        );
        self::assertCount(2, $second[0]['sources']);
    }

    public function testThePayloadIsBuiltOncePerProductAndRequest(): void
    {
        $count = 0;
        $renderer = $this->createStub(ImageRenderer::class);
        $renderer->method('getUrl')->willReturnCallback(
            static function (Product $product, string $imageId, string $file) use (&$count): string {
                $count++;

                return 'https://shop.test/media/cache/' . $imageId . $file;
            }
        );
        $viewModel = $this->viewModel(['renderer' => $renderer]);
        $product = $this->product([new DataObject(['file' => '/a/front.jpg'])]);

        $first = $viewModel->getGalleryImages($product);
        $second = $viewModel->getGalleryImages($product);

        self::assertSame($first, $second);
        self::assertSame(7, $count);
    }

    public function testAFailingImageHelperLeavesAnEmptyLoggedGallery(): void
    {
        $renderer = $this->createStub(ImageRenderer::class);
        $renderer->method('getUrl')->willThrowException(new \RuntimeException('media storage down'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('media storage down'));

        $images = $this->viewModel(['renderer' => $renderer, 'logger' => $logger])->getGalleryImages(
            $this->product([new DataObject(['file' => '/a/front.jpg', 'position' => 1])])
        );

        self::assertSame([], $images);
    }

    public function testTheStageRatioIsTheReducedBoxOfTheFirstCandidate(): void
    {
        self::assertSame([4, 5], $this->viewModel()->getGalleryRatio());
    }

    public function testTheStageRatioFollowsTheFallbackImageWhenTheCandidatesAreMissing(): void
    {
        self::assertSame([5, 8], $this->viewModel(['viewXml' => self::LEGACY_VIEW_XML])->getGalleryRatio());
    }

    public function testTheStageRatioIsSquareWithoutAnyImageBox(): void
    {
        self::assertSame([1, 1], $this->viewModel(['viewXml' => []])->getGalleryRatio());
    }

    public function testTheSizesMatchTheMediaColumn(): void
    {
        self::assertSame(
            '(min-width: 1536px) 728px, (min-width: 1280px) 600px, (min-width: 1024px) 472px, '
            . '(min-width: 768px) 736px, (min-width: 640px) 608px, calc(100vw - 2rem)',
            $this->viewModel()->getGallerySizes()
        );
    }

    public function testAnEnabledSizeGuideBlockOfTheStoreShowsTheGuide(): void
    {
        $lookup = $this->createMock(GetBlockByIdentifierInterface::class);
        $lookup->expects(self::once())->method('execute')->with('hyperion_size_guide', 3)
            ->willReturn($this->cmsBlock(true));
        $viewModel = $this->viewModel(['sizeGuide' => 'hyperion_size_guide', 'lookup' => $lookup]);

        self::assertTrue($viewModel->hasSizeGuide());
        self::assertTrue($viewModel->hasSizeGuide());
        self::assertSame(['cms_b_12', 'cms_b_hyperion_size_guide'], $viewModel->getSizeGuideIdentities());
    }

    public function testADisabledSizeGuideBlockHidesTheGuide(): void
    {
        $lookup = $this->createStub(GetBlockByIdentifierInterface::class);
        $lookup->method('execute')->willReturn($this->cmsBlock(false));
        $viewModel = $this->viewModel(['sizeGuide' => 'hyperion_size_guide', 'lookup' => $lookup]);

        self::assertFalse($viewModel->hasSizeGuide());
        self::assertSame(['cms_b_hyperion_size_guide'], $viewModel->getSizeGuideIdentities());
    }

    public function testAnEmptySettingNeverLooksForABlock(): void
    {
        $lookup = $this->createMock(GetBlockByIdentifierInterface::class);
        $lookup->expects(self::never())->method('execute');

        $viewModel = $this->viewModel(['sizeGuide' => '  ', 'lookup' => $lookup]);

        self::assertFalse($viewModel->hasSizeGuide());
        self::assertSame([], $viewModel->getSizeGuideIdentities());
    }

    public function testAMissingSizeGuideBlockHidesTheGuide(): void
    {
        $lookup = $this->createStub(GetBlockByIdentifierInterface::class);
        $lookup->method('execute')->willThrowException(new NoSuchEntityException(__('No such block')));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::never())->method('error');

        self::assertFalse(
            $this->viewModel(['sizeGuide' => 'hyperion_size_guide', 'lookup' => $lookup, 'logger' => $logger])
                ->hasSizeGuide()
        );
    }

    private function cmsBlock(bool $active): CmsBlock
    {
        $block = $this->createStub(CmsBlock::class);
        $block->method('isActive')->willReturn($active);
        $block->method('getId')->willReturn(12);
        $block->method('getIdentities')->willReturn(['cms_b_12', 'cms_b_hyperion_size_guide']);

        return $block;
    }

    private function placeholder(): Placeholder
    {
        $placeholder = $this->createStub(Placeholder::class);
        $placeholder->method('getUrl')->willReturn(self::PLACEHOLDER);

        return $placeholder;
    }

    /**
     * @param DataObject[] $entries
     * @param int $id
     */
    private function product(array $entries, int $id = 7): Product
    {
        $product = $this->createStub(Product::class);
        $product->method('getId')->willReturn($id);
        $product->method('getImage')->willReturn('/a/front.jpg');
        $product->method('getMediaGalleryImages')->willReturn(new \ArrayIterator($entries));

        return $product;
    }

    /**
     * @param callable $webp URL => whether the WebP companion exists
     * @param callable $avif URL => whether the AVIF companion exists
     * @param callable|null $size URL => pixel size or null
     */
    private function imageConfig(callable $webp, callable $avif, ?callable $size = null): ImageConfig
    {
        $imageConfig = $this->createStub(ImageConfig::class);
        $imageConfig->method('hasWebpCompanion')->willReturnCallback($webp);
        $imageConfig->method('hasAvifCompanion')->willReturnCallback($avif);
        $imageConfig->method('getWebpUrl')->willReturnCallback(static fn (string $url): string => $url . '.webp');
        $imageConfig->method('getAvifUrl')->willReturnCallback(static fn (string $url): string => $url . '.avif');
        // The rule of ImageConfig::getCompanionUrls(): every candidate's companion, or none.
        $imageConfig->method('getCompanionUrls')->willReturnCallback(
            static function (array $urls, string $format) use ($webp, $avif): array {
                $exists = $format === 'webp' ? $webp : $avif;
                $companions = [];
                foreach ($urls as $key => $url) {
                    if (!$exists($url)) {
                        return [];
                    }
                    $companions[$key] = $url . '.' . $format;
                }

                return $companions;
            }
        );
        $imageConfig->method('getIntrinsicSize')->willReturnCallback($size ?? static fn (): ?array => null);

        return $imageConfig;
    }

    /**
     * @param array<string, mixed> $options factory, renderer, logger, imageConfig, viewXml, sizeGuide, lookup
     */
    private function viewModel(array $options = []): ProductView
    {
        $renderer = $options['renderer'] ?? null;
        if ($renderer === null) {
            $renderer = $this->createStub(ImageRenderer::class);
            $renderer->method('getUrl')->willReturnCallback(
                static fn (Product $product, string $imageId, string $file): string
                    => 'https://shop.test/media/cache/' . $imageId . $file
            );
        }
        $boxes = $options['viewXml'] ?? self::VIEW_XML;
        $viewXml = $this->createStub(ViewXml::class);
        $viewXml->method('getMediaAttributes')->willReturnCallback(
            static fn (string $module, string $type, string $id): array => $boxes[$id] ?? []
        );
        $viewConfig = $this->createStub(ViewConfig::class);
        $viewConfig->method('getViewConfig')->willReturn($viewXml);
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $sizeGuide = $options['sizeGuide'] ?? '';
        $scopeConfig->method('getValue')->willReturnCallback(
            static fn (string $path): ?string => $path === ProductView::XML_PATH_SIZE_GUIDE_BLOCK ? $sizeGuide : null
        );
        $store = $this->createStub(StoreInterface::class);
        $store->method('getId')->willReturn(3);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);

        $logger = $options['logger'] ?? $this->createStub(LoggerInterface::class);

        return new ProductView(
            $this->createStub(PriceRender::class),
            $this->createStub(Escaper::class),
            $this->createStub(UrlInterface::class),
            $this->createStub(PostHelper::class),
            $logger,
            $renderer,
            $this->createStub(OutputHelper::class),
            new DegradedResponse(),
            $options['factory'] ?? $this->createStub(PlaceholderFactory::class),
            $scopeConfig,
            $storeManager,
            $options['lookup'] ?? $this->createStub(GetBlockByIdentifierInterface::class),
            new StageSources(
                $renderer,
                $options['imageConfig'] ?? $this->imageConfig(static fn (): bool => false, static fn (): bool => false),
                $viewConfig,
                $logger
            )
        );
    }
}
