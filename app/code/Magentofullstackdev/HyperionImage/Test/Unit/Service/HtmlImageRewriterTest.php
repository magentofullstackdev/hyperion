<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit\Service;

use Magentofullstackdev\HyperionImage\Model\Format\AvifFormat;
use Magentofullstackdev\HyperionImage\Model\Format\WebpFormat;
use Magentofullstackdev\HyperionImage\Service\HtmlImageRewriter;
use Magentofullstackdev\HyperionImage\ViewModel\ImageConfig;
use PHPUnit\Framework\MockObject\Stub;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionImage\Service\HtmlImageRewriter
 */
class HtmlImageRewriterTest extends TestCase
{
    /** @var ImageConfig&Stub */
    private ImageConfig $imageConfig;
    private HtmlImageRewriter $rewriter;

    protected function setUp(): void
    {
        $this->imageConfig = $this->createStub(ImageConfig::class);
        $this->rewriter = new HtmlImageRewriter($this->imageConfig, new WebpFormat(), new AvifFormat());
    }

    public function testEmptyHtmlReturnsUnchanged(): void
    {
        self::assertSame('', $this->rewriter->rewrite('', true));
    }

    public function testHtmlWithoutImgReturnsUnchanged(): void
    {
        $html = '<div class="banner">No images here</div>';
        self::assertSame($html, $this->rewriter->rewrite($html, true));
    }

    public function testReturnsUnchangedWhenAllFormatsDisabled(): void
    {
        $this->imageConfig->method('isWebpEnabled')->willReturn(false);
        $this->imageConfig->method('isAvifEnabled')->willReturn(false);

        $html = '<img src="https://example.com/media/wysiwyg/banner.jpg" alt="">';
        self::assertSame(
            '<img src="https://example.com/media/wysiwyg/banner.jpg" alt="" fetchpriority="high">',
            $this->rewriter->rewrite($html, true),
            'no picture wrap, only the priority hint of the first image'
        );
    }

    public function testWrapsImgWithWebpSourceWhenCompanionExists(): void
    {
        $this->imageConfig->method('isWebpEnabled')->willReturn(true);
        $this->imageConfig->method('isAvifEnabled')->willReturn(false);
        $this->imageConfig->method('hasWebpCompanion')->willReturn(true);
        $this->imageConfig->method('getWebpUrl')
            ->willReturn('https://example.com/media/wysiwyg/banner.jpg.webp');
        $this->imageConfig->method('hasAvifCompanion')->willReturn(false);

        $html = '<img src="https://example.com/media/wysiwyg/banner.jpg" alt="">';
        $result = $this->rewriter->rewrite($html, true);

        self::assertStringContainsString('<picture>', $result);
        self::assertStringContainsString(
            '<source type="image/webp" srcset="https://example.com/media/wysiwyg/banner.jpg.webp">',
            $result
        );
        self::assertStringContainsString('<img src="https://example.com/media/wysiwyg/banner.jpg"', $result);
        self::assertStringContainsString('</picture>', $result);
    }

    public function testWrapsImgWithBothAvifAndWebpWhenBothExist(): void
    {
        $this->imageConfig->method('isWebpEnabled')->willReturn(true);
        $this->imageConfig->method('isAvifEnabled')->willReturn(true);
        $this->imageConfig->method('hasAvifCompanion')->willReturn(true);
        $this->imageConfig->method('hasWebpCompanion')->willReturn(true);
        $this->imageConfig->method('getAvifUrl')->willReturn('https://x.test/a.jpg.avif');
        $this->imageConfig->method('getWebpUrl')->willReturn('https://x.test/a.jpg.webp');

        $result = $this->rewriter->rewrite('<img src="https://x.test/a.jpg" alt="">', true);

        // AVIF must come BEFORE WebP -- browser picks the first matching <source>.
        $avifPos = strpos($result, 'image/avif');
        $webpPos = strpos($result, 'image/webp');
        self::assertNotFalse($avifPos);
        self::assertNotFalse($webpPos);
        self::assertLessThan($webpPos, $avifPos, 'AVIF source must appear before WebP source');
    }

    public function testDoesNotEmitSourceWhenCompanionMissing(): void
    {
        $this->imageConfig->method('isWebpEnabled')->willReturn(true);
        $this->imageConfig->method('isAvifEnabled')->willReturn(false);
        $this->imageConfig->method('hasWebpCompanion')->willReturn(false);
        $this->imageConfig->method('hasAvifCompanion')->willReturn(false);

        $html = '<img src="https://x.test/missing.jpg">';
        $result = $this->rewriter->rewrite($html, true);

        // No companions exist -> don't wrap (no point in <picture> with no <source>).
        self::assertStringNotContainsString('<picture>', $result);
        self::assertSame('<img src="https://x.test/missing.jpg" fetchpriority="high">', $result);
    }

    public function testDoesNotDoubleWrapImgAlreadyInsidePicture(): void
    {
        $this->imageConfig->method('isWebpEnabled')->willReturn(true);
        $this->imageConfig->method('isAvifEnabled')->willReturn(false);
        $this->imageConfig->method('hasWebpCompanion')->willReturn(true);
        $this->imageConfig->method('getWebpUrl')->willReturn('https://x.test/a.jpg.webp');
        $this->imageConfig->method('hasAvifCompanion')->willReturn(false);

        $html = '<picture><source type="image/webp" srcset="x.webp"><img src="https://x.test/a.jpg"></picture>';
        $result = $this->rewriter->rewrite($html, true);

        // Pre-existing <picture> stays at exactly one wrapping.
        self::assertSame(1, substr_count($result, '<picture>'));
        self::assertSame(1, substr_count($result, '</picture>'));
    }

    public function testHandlesSingleQuotedSrcAttribute(): void
    {
        $this->imageConfig->method('isWebpEnabled')->willReturn(true);
        $this->imageConfig->method('isAvifEnabled')->willReturn(false);
        $this->imageConfig->method('hasWebpCompanion')->willReturn(true);
        $this->imageConfig->method('getWebpUrl')
            ->willReturn('https://x.test/single.jpg.webp');
        $this->imageConfig->method('hasAvifCompanion')->willReturn(false);

        $html = "<img src='https://x.test/single.jpg' alt='banner'>";
        $result = $this->rewriter->rewrite($html, true);

        self::assertStringContainsString('<picture>', $result);
        self::assertStringContainsString('image/webp', $result);
    }

    public function testWrapsMultipleImgsInSameHtml(): void
    {
        $this->imageConfig->method('isWebpEnabled')->willReturn(true);
        $this->imageConfig->method('isAvifEnabled')->willReturn(false);
        $this->imageConfig->method('hasWebpCompanion')->willReturn(true);
        $this->imageConfig->method('getWebpUrl')->willReturnCallback(
            static fn (string $url): string => $url . '.webp'
        );
        $this->imageConfig->method('hasAvifCompanion')->willReturn(false);

        $html = '<div>'
            . '<img src="https://x.test/a.jpg">'
            . '<img src="https://x.test/b.jpg">'
            . '</div>';
        $result = $this->rewriter->rewrite($html, true);

        self::assertSame(2, substr_count($result, '<picture>'));
        self::assertSame(2, substr_count($result, '</picture>'));
        self::assertStringContainsString('a.jpg.webp', $result);
        self::assertStringContainsString('b.jpg.webp', $result);
    }

    public function testOnlyTheFirstImageOfAPageRenderGetsThePriorityHint(): void
    {
        $this->imageConfig->method('isWebpEnabled')->willReturn(false);
        $this->imageConfig->method('isAvifEnabled')->willReturn(false);
        $this->imageConfig->method('getIntrinsicSize')->willReturn(null);

        $first = $this->rewriter->rewrite('<p><img src="/media/a.jpg" alt="" width="10" height="5" /><img src="/media/b.jpg"></p>', true);
        self::assertSame(
            '<p><img src="/media/a.jpg" alt="" width="10" height="5" fetchpriority="high" /><img src="/media/b.jpg"></p>',
            $first,
            'the first image of the page gets the hint, the second image does not'
        );
        self::assertSame(
            '<img src="/media/c.jpg">',
            $this->rewriter->rewrite('<img src="/media/c.jpg">'),
            'a block or a widget never gets the hint'
        );
        self::assertSame(
            '<img src="/media/d.jpg" fetchpriority="high">',
            $this->rewriter->rewrite('<img src="/media/d.jpg">', true),
            'the next page render starts again'
        );
    }

    public function testAnImageThatOptsOutKeepsTheHintFromEveryOtherImage(): void
    {
        $this->imageConfig->method('isWebpEnabled')->willReturn(false);
        $this->imageConfig->method('isAvifEnabled')->willReturn(false);
        $this->imageConfig->method('getIntrinsicSize')->willReturn(null);

        $html = '<img src="/media/a.jpg" loading="lazy"><img src="/media/b.jpg">';
        self::assertSame($html, $this->rewriter->rewrite($html, true), 'lazy first image: no hint anywhere');

        $rewriter = new HtmlImageRewriter($this->imageConfig, new WebpFormat(), new AvifFormat());
        $html = '<img src="/media/a.jpg" fetchpriority="low">';
        self::assertSame($html, $rewriter->rewrite($html, true), 'an explicit priority is kept');
    }

    public function testAFirstImageAlreadyInsideAPictureGetsTheHintOnce(): void
    {
        $this->imageConfig->method('isWebpEnabled')->willReturn(true);
        $this->imageConfig->method('isAvifEnabled')->willReturn(false);
        $this->imageConfig->method('hasWebpCompanion')->willReturn(true);
        $this->imageConfig->method('hasAvifCompanion')->willReturn(false);
        $this->imageConfig->method('getWebpUrl')->willReturn('/media/b.jpg.webp');
        $this->imageConfig->method('getIntrinsicSize')->willReturn(null);
        $html = '<div class="widget"><picture><source type="image/webp" srcset="/media/a.jpg.webp">'
            . '<img src="/media/a.jpg" alt="" width="10" height="5" /></picture>'
            . '<picture><source type="image/webp" srcset="/media/b.jpg.webp">'
            . '<img src="/media/b.jpg" alt=""></picture></div>';

        $result = $this->rewriter->rewrite($html, true);

        self::assertSame(
            '<div class="widget"><picture><source type="image/webp" srcset="/media/a.jpg.webp">'
            . '<img src="/media/a.jpg" alt="" width="10" height="5" fetchpriority="high" /></picture>'
            . '<picture><source type="image/webp" srcset="/media/b.jpg.webp">'
            . '<img src="/media/b.jpg" alt=""></picture></div>',
            $result
        );
        self::assertSame($result, $this->rewriter->rewrite($result, true), 'a second page pass adds nothing');
        self::assertSame($html, $this->rewriter->rewrite($html), 'a block or widget pass gives no hint');
    }

    public function testContentWhereAnyImageSetsItsOwnPriorityGetsNoHint(): void
    {
        $this->imageConfig->method('isWebpEnabled')->willReturn(false);
        $this->imageConfig->method('isAvifEnabled')->willReturn(false);
        $this->imageConfig->method('getIntrinsicSize')->willReturn(null);
        $html = '<picture><img src="/media/a.jpg" alt=""></picture><img src="/media/b.jpg" fetchpriority="high">';

        self::assertSame($html, $this->rewriter->rewrite($html, true));
    }

    public function testThePriorityHintAndThePictureWrapTogether(): void
    {
        $this->imageConfig->method('isWebpEnabled')->willReturn(true);
        $this->imageConfig->method('isAvifEnabled')->willReturn(false);
        $this->imageConfig->method('hasWebpCompanion')->willReturn(true);
        $this->imageConfig->method('hasAvifCompanion')->willReturn(false);
        $this->imageConfig->method('getWebpUrl')->willReturn('/media/hero.jpg.webp');
        $this->imageConfig->method('getIntrinsicSize')->willReturn([1280, 460]);

        self::assertSame(
            '<picture><source type="image/webp" srcset="/media/hero.jpg.webp">'
            . '<img src="/media/hero.jpg" alt="" width="1280" height="460" fetchpriority="high"></picture>',
            $this->rewriter->rewrite('<img src="/media/hero.jpg" alt="">', true)
        );
    }

    public function testTheSourceCarriesTheVariantsAsSrcsetWithSizesWhenTheyExist(): void
    {
        $this->imageConfig->method('isWebpEnabled')->willReturn(true);
        $this->imageConfig->method('isAvifEnabled')->willReturn(false);
        $this->imageConfig->method('hasWebpCompanion')->willReturn(true);
        $this->imageConfig->method('hasAvifCompanion')->willReturn(false);
        $this->imageConfig->method('getWebpUrl')->willReturn('/media/wysiwyg/hero.jpg.webp');
        $this->imageConfig->method('getSrcset')->willReturn(
            '/media/wysiwyg/hero.jpg.w640.webp 640w, /media/wysiwyg/hero.jpg.w960.webp 960w, /media/wysiwyg/hero.jpg.webp 1280w'
        );
        $this->imageConfig->method('getSizes')->willReturn('(min-width: 1280px) 1280px, 100vw');
        $this->imageConfig->method('getIntrinsicSize')->willReturn([1280, 460]);

        self::assertSame(
            '<picture><source type="image/webp" srcset="/media/wysiwyg/hero.jpg.w640.webp 640w, '
            . '/media/wysiwyg/hero.jpg.w960.webp 960w, /media/wysiwyg/hero.jpg.webp 1280w" '
            . 'sizes="(min-width: 1280px) 1280px, 100vw">'
            . '<img src="/media/wysiwyg/hero.jpg" alt="" width="1280" height="460" fetchpriority="high"></picture>',
            $this->rewriter->rewrite('<img src="/media/wysiwyg/hero.jpg" alt="">', true)
        );
    }

    public function testAddsIntrinsicSizeToLocalImagesWithoutDimensions(): void
    {
        $this->imageConfig->method('isWebpEnabled')->willReturn(false);
        $this->imageConfig->method('isAvifEnabled')->willReturn(false);
        $this->imageConfig->method('getIntrinsicSize')->willReturnCallback(
            static fn (string $url): ?array => $url === 'https://shop.test/media/wysiwyg/a.jpg' ? [640, 480] : null
        );
        $html = '<p><img src="https://shop.test/media/wysiwyg/a.jpg" alt="" /> <img src="https://cdn.other/b.jpg" alt="b"></p>';

        self::assertSame(
            '<p><img src="https://shop.test/media/wysiwyg/a.jpg" alt="" width="640" height="480" fetchpriority="high" /> <img src="https://cdn.other/b.jpg" alt="b"></p>',
            $this->rewriter->rewrite($html, true)
        );
    }

    public function testKeepsImagesThatCarryADimension(): void
    {
        $imageConfig = $this->createMock(ImageConfig::class);
        $imageConfig->method('isWebpEnabled')->willReturn(false);
        $imageConfig->method('isAvifEnabled')->willReturn(false);
        $imageConfig->expects(self::never())->method('getIntrinsicSize');
        $html = '<img src="https://shop.test/media/wysiwyg/a.jpg" width="100"><img height="20" src="https://shop.test/media/wysiwyg/b.jpg">';

        self::assertSame(
            '<img src="https://shop.test/media/wysiwyg/a.jpg" width="100" fetchpriority="high"><img height="20" src="https://shop.test/media/wysiwyg/b.jpg">',
            (new HtmlImageRewriter($imageConfig, new WebpFormat(), new AvifFormat()))->rewrite($html, true)
        );
    }

    public function testSizesAndPictureWrapTogether(): void
    {
        $this->imageConfig->method('isWebpEnabled')->willReturn(true);
        $this->imageConfig->method('isAvifEnabled')->willReturn(false);
        $this->imageConfig->method('getIntrinsicSize')->willReturn([10, 20]);
        $this->imageConfig->method('hasWebpCompanion')->willReturn(true);
        $this->imageConfig->method('getWebpUrl')->willReturn('https://shop.test/media/wysiwyg/a.jpg.webp');

        self::assertSame(
            '<picture><source type="image/webp" srcset="https://shop.test/media/wysiwyg/a.jpg.webp"><img src="https://shop.test/media/wysiwyg/a.jpg" width="10" height="20" fetchpriority="high"></picture>',
            $this->rewriter->rewrite('<img src="https://shop.test/media/wysiwyg/a.jpg">', true)
        );
    }
}
