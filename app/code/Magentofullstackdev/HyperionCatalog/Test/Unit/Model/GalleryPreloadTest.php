<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\Model;

use Magento\Catalog\Model\Product;
use Magento\Framework\Escaper;
use Magentofullstackdev\HyperionCatalog\Model\GalleryPreload;
use Magentofullstackdev\HyperionCatalog\ViewModel\ProductView;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCatalog\Model\GalleryPreload
 */
class GalleryPreloadTest extends TestCase
{
    private const SIZES = '(min-width: 1024px) calc(min(100vw, 80rem) / 2 - 3.5rem), calc(100vw - 2rem)';

    /**
     * @return array<string, array{array<int, array<string, mixed>>, string, string}>
     */
    public static function formatProvider(): array
    {
        $all = self::sources(['400', '1200'], ['400', '1200']);
        $webpOnly = self::sources(['1200'], ['400', '1200']);
        $partial = self::sources(['400'], ['400']);

        return [
            'every candidate has an AVIF companion' => [
                $all,
                ' type="image/avif"',
                'https://shop.test/m/400.jpg.avif 400w, https://shop.test/m/1200.jpg.avif 1200w',
            ],
            'one AVIF companion is missing, every WebP one exists' => [
                $webpOnly,
                ' type="image/webp"',
                'https://shop.test/m/400.jpg.webp 400w, https://shop.test/m/1200.jpg.webp 1200w',
            ],
            'no format is complete' => [
                $partial,
                '',
                'https://shop.test/m/400.jpg 400w, https://shop.test/m/1200.jpg 1200w',
            ],
        ];
    }

    #[DataProvider('formatProvider')]
    public function testOnePreloadIsTypedByTheBestCompleteFormat(array $sources, string $type, string $srcset): void
    {
        $html = $this->preload([['type' => 'image', 'sources' => $sources]])->render($this->createStub(Product::class));

        self::assertSame(1, substr_count($html, '<link'));
        self::assertSame(
            '<link rel="preload" as="image" imagesrcset="' . $srcset . '" imagesizes="' . self::SIZES
            . '" fetchpriority="high"' . $type . '/>' . "\n",
            $html
        );
    }

    public function testAPlaceholderWithoutCandidatesGetsNoPreload(): void
    {
        $html = $this->preload([['type' => 'image', 'sources' => []]])->render($this->createStub(Product::class));

        self::assertSame('', $html);
    }

    public function testAVideoAsFirstEntryGetsNoPreload(): void
    {
        $html = $this->preload([['type' => 'video', 'sources' => self::sources([], [])]])
            ->render($this->createStub(Product::class));

        self::assertSame('', $html);
    }

    public function testAnEmptyGalleryGetsNoPreload(): void
    {
        self::assertSame('', $this->preload([])->render($this->createStub(Product::class)));
    }

    public function testAttributeValuesAreEscaped(): void
    {
        $sources = [['w' => 400, 'url' => 'https://shop.test/m/a"b.jpg', 'webp' => '', 'avif' => '']];

        $html = $this->preload([['type' => 'image', 'sources' => $sources]])->render($this->createStub(Product::class));

        self::assertStringContainsString('imagesrcset="https://shop.test/m/a&quot;b.jpg 400w"', $html);
    }

    public function testAFailureIsLoggedAndPrintsNothing(): void
    {
        $productView = $this->createStub(ProductView::class);
        $productView->method('getGalleryImages')->willThrowException(new \RuntimeException('gallery down'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('gallery down'));

        $preload = new GalleryPreload($productView, new Escaper(), $logger);

        self::assertSame('', $preload->render($this->createStub(Product::class)));
    }

    /**
     * @param string[] $avif Widths with an AVIF companion
     * @param string[] $webp Widths with a WebP companion
     * @return array<int, array{w: int, url: string, webp: string, avif: string}>
     */
    private static function sources(array $avif, array $webp): array
    {
        $result = [];
        foreach (['400', '1200'] as $width) {
            $url = 'https://shop.test/m/' . $width . '.jpg';
            $result[] = [
                'w' => (int) $width,
                'url' => $url,
                'webp' => in_array($width, $webp, true) ? $url . '.webp' : '',
                'avif' => in_array($width, $avif, true) ? $url . '.avif' : '',
            ];
        }

        return $result;
    }

    /**
     * @param array<int, array<string, mixed>> $images
     */
    private function preload(array $images): GalleryPreload
    {
        $productView = $this->createStub(ProductView::class);
        $productView->method('getGalleryImages')->willReturn($images);
        $productView->method('getGallerySizes')->willReturn(self::SIZES);

        return new GalleryPreload($productView, new Escaper(), $this->createStub(LoggerInterface::class));
    }
}
