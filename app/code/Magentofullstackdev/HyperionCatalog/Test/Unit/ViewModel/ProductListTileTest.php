<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\ViewModel;

use Magento\Catalog\Helper\Image as ImageHelper;
use Magento\Catalog\Helper\Product\Compare as CompareHelper;
use Magento\Catalog\Model\Product;
use Magento\Checkout\Helper\Cart as CartHelper;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Data\Helper\PostHelper;
use Magento\Framework\Escaper;
use Magento\Framework\Pricing\Render as PriceRender;
use Magento\Framework\UrlInterface;
use Magento\Swatches\Model\SwatchAttributesProvider;
use Magento\Wishlist\Helper\Data as WishlistHelper;
use Magentofullstackdev\HyperionCatalog\ViewModel\ProductList;
use Magentofullstackdev\HyperionCatalog\ViewModel\SwatchConfig;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\Model\Purchase\Availability;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * What a tile asks the product list view model besides prices: whether the
 * quick add replaces the option pickers, the image shown on hover and the
 * lifetime of the recently viewed and compared records.
 */
class ProductListTileTest extends TestCase
{
    /** @var array<string, bool> */
    private array $flags = [];
    /** @var array<string, mixed> */
    private array $values = [];
    private bool $canPurchase = true;
    /** @var string[] image files the helper was asked for */
    private array $requestedFiles = [];

    /**
     * @return array<string, array{bool, bool, bool, bool}>
     */
    public static function quickAddStates(): array
    {
        return [
            'everything on' => [true, true, true, true],
            'quick add off' => [false, true, true, false],
            'tiles cannot add to the cart' => [true, false, true, false],
            'purchases restricted' => [true, true, false, false],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('quickAddStates')]
    public function testQuickAddNeedsItsFlagAndTheListingAddToCart(
        bool $quickAdd,
        bool $listingAddToCart,
        bool $canPurchase,
        bool $expected
    ): void {
        $this->flags = [
            'hyperion/catalog/quick_add' => $quickAdd,
            'hyperion/catalog/add_to_cart_from_listing' => $listingAddToCart,
        ];
        $this->canPurchase = $canPurchase;

        self::assertSame($expected, $this->viewModel()->isQuickAddEnabled());
    }

    /**
     * @return array<string, array{bool, string, bool, bool}>
     */
    public static function quickAddTiles(): array
    {
        return [
            'a salable configurable' => [true, 'configurable', true, true],
            'quick add off' => [false, 'configurable', true, false],
            'a simple product' => [true, 'simple', true, false],
            'a bundle' => [true, 'bundle', true, false],
            'a configurable that is not salable' => [true, 'configurable', false, false],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('quickAddTiles')]
    public function testATileOpensTheQuickAddForASalableProductOfAServedType(
        bool $quickAdd,
        string $type,
        bool $salable,
        bool $expected
    ): void {
        $this->flags = [
            'hyperion/catalog/quick_add' => $quickAdd,
            'hyperion/catalog/add_to_cart_from_listing' => true,
        ];
        $product = $this->createStub(Product::class);
        $product->method('getTypeId')->willReturn($type);
        $product->method('isSaleable')->willReturn($salable);

        self::assertSame($expected, $this->viewModel()->isQuickAddServed($product));
    }

    public function testAProductWhoseSalabilityFailsOpensNoQuickAdd(): void
    {
        $this->flags = [
            'hyperion/catalog/quick_add' => true,
            'hyperion/catalog/add_to_cart_from_listing' => true,
        ];
        $product = $this->createStub(Product::class);
        $product->method('getTypeId')->willReturn('configurable');
        $product->method('isSaleable')->willThrowException(new \RuntimeException('stock index missing'));

        self::assertFalse($this->viewModel()->isQuickAddServed($product));
    }

    /**
     * @return array<string, array{bool}>
     */
    public static function ratingOnPhones(): array
    {
        return ['hidden' => [true], 'shown' => [false]];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('ratingOnPhones')]
    public function testTheTileRatingOnPhonesFollowsItsStoreSetting(bool $hidden): void
    {
        $this->flags = ['hyperion/catalog/tile_hide_rating_mobile' => $hidden];

        self::assertSame($hidden, $this->viewModel()->isTileRatingHiddenOnPhones());
    }

    public function testTheHoverImageIsTheFirstOtherEnabledImageByPosition(): void
    {
        $product = $this->product('/m/h/main.jpg', [
            ['file' => '/m/h/main.jpg', 'position' => '1', 'disabled' => '0', 'media_type' => 'image'],
            ['file' => '/m/h/video.jpg', 'position' => '2', 'disabled' => '0', 'media_type' => 'external-video'],
            ['file' => '/m/h/hidden.jpg', 'position' => '2', 'disabled' => '1', 'media_type' => 'image'],
            ['file' => '/m/h/back.jpg', 'position' => '4', 'disabled' => '0', 'media_type' => 'image'],
            ['file' => '/m/h/side.jpg', 'position' => '3', 'disabled' => '0', 'media_type' => 'image'],
        ]);

        self::assertSame('https://shop.test/cache/category_page_grid/m/h/side.jpg', $this->viewModel()->getHoverImageUrl($product));
        self::assertSame(
            'https://shop.test/cache/category_page_grid_600/m/h/side.jpg',
            $this->viewModel()->getHoverImageUrl($product, 'category_page_grid_600')
        );
    }

    public function testNoHoverImageWithoutALoadedGalleryOrASecondImage(): void
    {
        $viewModel = $this->viewModel();

        self::assertNull($viewModel->getHoverImageUrl($this->product('/m/h/main.jpg', null)));
        self::assertNull($viewModel->getHoverImageUrl($this->product('/m/h/main.jpg', [
            ['file' => '/m/h/main.jpg', 'position' => '1', 'disabled' => '0', 'media_type' => 'image'],
        ])));
        self::assertNull($viewModel->getHoverImageUrl($this->product('no_selection', [
            ['file' => '/m/h/back.jpg', 'position' => '1', 'disabled' => '0', 'media_type' => 'image'],
        ])), 'a product without its own tile image gets no hover swap');
        self::assertSame([], $this->requestedFiles, 'no image URL is built when there is no hover image');
    }

    /**
     * @return array<string, array{string, mixed, mixed, int}>
     */
    public static function historyLifetimes(): array
    {
        return [
            'viewed follows the viewed lifetime' => ['viewed', '1000', '86400', 1000],
            'compared follows the compared lifetime' => ['compared', '1000', '86400', 86400],
            'an unknown kind is the viewed history' => ['other', '600', '86400', 600],
            'a lifetime that is not set' => ['viewed', null, null, 0],
            'a negative lifetime' => ['viewed', '-5', null, 0],
            'a lifetime that is not a number' => ['compared', null, 'forever', 0],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('historyLifetimes')]
    public function testTheHistoryLifetimeIsTheCatalogSettingOfItsKind(
        string $kind,
        mixed $viewed,
        mixed $compared,
        int $expected
    ): void {
        $this->values = [
            'catalog/recently_products/recently_viewed_lifetime' => $viewed,
            'catalog/recently_products/recently_compared_lifetime' => $compared,
        ];

        self::assertSame($expected, $this->viewModel()->getHistoryLifetime($kind));
    }

    /**
     * @param array<int, array<string, string>>|null $images null: the collection did not load the gallery
     */
    private function product(string $smallImage, ?array $images): Product
    {
        $data = ['small_image' => $smallImage];
        if ($images !== null) {
            $data['media_gallery'] = ['images' => $images, 'values' => []];
        }
        $product = $this->createStub(Product::class);
        $product->method('getData')->willReturnCallback(
            static fn (string $key = '', mixed $index = null): mixed => $data[$key] ?? null
        );

        return $product;
    }

    private function viewModel(): ProductList
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturnCallback(fn (string $path): bool => $this->flags[$path] ?? false);
        $scopeConfig->method('getValue')->willReturnCallback(fn (string $path): mixed => $this->values[$path] ?? null);
        $availability = $this->createStub(Availability::class);
        $availability->method('canPurchase')->willReturnCallback(fn (): bool => $this->canPurchase);
        $imageHelper = $this->createStub(ImageHelper::class);
        $imageId = '';
        $file = '';
        $imageHelper->method('init')->willReturnCallback(
            function (Product $product, string $id) use ($imageHelper, &$imageId): ImageHelper {
                $imageId = $id;

                return $imageHelper;
            }
        );
        $imageHelper->method('setImageFile')->willReturnCallback(
            function (string $requested) use ($imageHelper, &$file): ImageHelper {
                $file = $requested;
                $this->requestedFiles[] = $requested;

                return $imageHelper;
            }
        );
        $imageHelper->method('getUrl')->willReturnCallback(
            static function () use (&$imageId, &$file): string {
                return 'https://shop.test/cache/' . $imageId . $file;
            }
        );

        return new ProductList(
            $imageHelper,
            $this->createStub(PriceRender::class),
            $this->createStub(CartHelper::class),
            $this->createStub(PostHelper::class),
            $this->createStub(UrlInterface::class),
            $this->createStub(Escaper::class),
            $this->createStub(LoggerInterface::class),
            $this->createStub(SwatchConfig::class),
            $this->createStub(CompareHelper::class),
            $this->createStub(WishlistHelper::class),
            $this->createStub(SwatchAttributesProvider::class),
            $scopeConfig,
            $availability,
            new DegradedResponse()
        );
    }
}
