<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\ViewModel\Product;

use Magento\Catalog\Helper\Image as ImageHelper;
use Magento\Catalog\Model\Product;
use Magento\ConfigurableProduct\Model\Product\Type\Configurable;
use Magento\Swatches\Helper\Data as SwatchesHelper;
use Magento\Swatches\Helper\Media as SwatchesMediaHelper;
use Magentofullstackdev\HyperionCore\ViewModel\Product\Swatches;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The swatch data of listing tiles: the visual strip of the first swatch attribute that
 * has color or image swatches, and the quick add panel of a configurable product (size
 * options, color options, the first image of a child per color).
 *
 * @covers \Magentofullstackdev\HyperionCore\ViewModel\Product\Swatches
 */
class SwatchesTest extends TestCase
{
    /** Option ids of the sample catalog: colors 49 Black, 50 Blue, 56 Orange; sizes 166 S, 167 M. */
    private const SWATCHES = [
        49 => ['type' => '1', 'value' => '#000000'],
        50 => ['type' => '2', 'value' => '/b/l/blue.png'],
        56 => ['type' => '1', 'value' => '#eb6703'],
        166 => ['type' => '0', 'value' => 'S'],
        167 => ['type' => '0', 'value' => 'M'],
    ];

    public function testTheVisualStripSkipsATextAttributeAndResolvesImageSwatches(): void
    {
        $swatches = $this->createStub(SwatchesHelper::class);
        $swatches->method('getSwatchAttributesAsArray')->willReturn([
            ['options' => [166 => 'S', 167 => 'M']],
            ['options' => [49 => 'Black', 50 => 'Blue']],
        ]);
        $swatches->method('getSwatchesByOptionsId')->willReturnCallback(
            static fn (array $ids): array => array_intersect_key(self::SWATCHES, array_flip($ids))
        );

        self::assertSame(
            [
                ['option_id' => 49, 'label' => 'Black', 'type' => 1, 'value' => '#000000'],
                ['option_id' => 50, 'label' => 'Blue', 'type' => 2, 'value' => 'https://shop.test/media/attribute/swatch/swatch_thumb/b/l/blue.png'],
            ],
            $this->viewModel($swatches)->getVisualSwatches($this->configurable([]))
        );
    }

    public function testASimpleProductHasNoSwatchData(): void
    {
        $product = $this->createStub(Product::class);
        $product->method('getTypeId')->willReturn('simple');
        $swatches = $this->createMock(SwatchesHelper::class);
        $swatches->expects(self::never())->method('getSwatchAttributesAsArray');

        self::assertSame([], $this->viewModel($swatches)->getVisualSwatches($product));
        self::assertNull($this->viewModel($swatches)->getListingTileData($product));
    }

    public function testTheTilePanelMapsEachColorToTheImageOfItsFirstChildWithOne(): void
    {
        $product = $this->configurable([
            $this->child(1, 49, 'no_selection'),
            $this->child(2, 49, '/m/b/black-1.jpg'),
            $this->child(3, 49, '/m/b/black-2.jpg'),
            $this->child(4, 56, '/m/b/orange.jpg'),
            $this->child(5, 0, '/m/b/none.jpg'),
        ]);

        $data = $this->viewModel($this->swatchesHelper())->getListingTileData($product);

        self::assertNotNull($data);
        self::assertSame(['attribute_id' => 144, 'code' => 'size', 'options' => [
            ['option_id' => 166, 'label' => 'S'],
            ['option_id' => 167, 'label' => 'M'],
        ]], $data['sizes']);
        $colors = $data['colors'];
        self::assertNotNull($colors);
        self::assertSame(93, $colors['attribute_id']);
        self::assertSame(['#000000', '#eb6703'], array_column($colors['options'], 'value'));
        self::assertSame([
            49 => 'https://shop.test/media/catalog/product/m/b/black-1.jpg',
            56 => 'https://shop.test/media/catalog/product/m/b/orange.jpg',
        ], $data['color_images']);
    }

    public function testAChildImageThatFailsIsLoggedAndTheOtherColorsKeepTheirImage(): void
    {
        $product = $this->configurable([
            $this->child(2, 49, '/m/b/broken.jpg'),
            $this->child(4, 56, '/m/b/orange.jpg'),
        ]);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('child product 2'));

        $data = $this->viewModel($this->swatchesHelper(), $logger)->getListingTileData($product);

        self::assertSame([56 => 'https://shop.test/media/catalog/product/m/b/orange.jpg'], $data['color_images'] ?? null);
    }

    private function swatchesHelper(): SwatchesHelper
    {
        $swatches = $this->createStub(SwatchesHelper::class);
        $swatches->method('getSwatchesByOptionsId')->willReturnCallback(
            static fn (array $ids): array => array_intersect_key(self::SWATCHES, array_flip($ids))
        );

        return $swatches;
    }

    private function viewModel(SwatchesHelper $swatches, ?LoggerInterface $logger = null): Swatches
    {
        $current = null;
        $images = $this->createStub(ImageHelper::class);
        $images->method('init')->willReturnCallback(function (Product $child) use (&$current, $images) {
            $current = $child;
            return $images;
        });
        $images->method('getUrl')->willReturnCallback(static function () use (&$current): string {
            $file = (string) $current?->getImage();
            if (str_contains($file, 'broken')) {
                throw new \RuntimeException('image cache not writable');
            }
            return 'https://shop.test/media/catalog/product' . $file;
        });
        $media = $this->createStub(SwatchesMediaHelper::class);
        $media->method('getSwatchAttributeImage')->willReturnCallback(
            static fn (string $type, string $file): string => 'https://shop.test/media/attribute/swatch/' . $type . $file
        );

        return new Swatches($swatches, $images, $media, $logger ?? $this->createStub(LoggerInterface::class));
    }

    /**
     * A configurable product with a size and a color attribute.
     *
     * @param Product[] $children
     */
    private function configurable(array $children): Product
    {
        $type = $this->createStub(Configurable::class);
        $type->method('getConfigurableAttributesAsArray')->willReturn([
            ['attribute_id' => '144', 'attribute_code' => 'size', 'options' => [
                ['value_index' => '166', 'label' => 'S'],
                ['value_index' => '167', 'label' => 'M'],
            ]],
            ['attribute_id' => '93', 'attribute_code' => 'color', 'options' => [
                ['value_index' => '49', 'label' => 'Black'],
                ['value_index' => '56', 'label' => 'Orange'],
            ]],
        ]);
        $type->method('getUsedProducts')->willReturn($children);

        $product = $this->createStub(Product::class);
        $product->method('getTypeId')->willReturn(Configurable::TYPE_CODE);
        $product->method('getTypeInstance')->willReturn($type);
        $product->method('getId')->willReturn('1');

        return $product;
    }

    private function child(int $id, int $color, string $image): Product
    {
        $child = $this->createStub(Product::class);
        $child->method('getId')->willReturn((string) $id);
        $child->method('getData')->willReturnCallback(
            static fn ($key = '') => $key === 'color' ? (string) $color : null
        );
        $child->method('getImage')->willReturn($image);

        return $child;
    }
}
