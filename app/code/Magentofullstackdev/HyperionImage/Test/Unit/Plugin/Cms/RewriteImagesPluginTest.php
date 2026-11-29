<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit\Plugin\Cms;

use Magento\Cms\Block\Block;
use Magento\Cms\Block\Page;
use Magento\Cms\Block\Widget\Block as WidgetBlock;
use Magento\Email\Model\Template;
use Magento\Framework\App\Request\Http;
use Magento\Framework\App\State;
use Magento\Framework\View\LayoutInterface;
use Magentofullstackdev\HyperionCore\Model\Design\ThemeScope;
use Magentofullstackdev\HyperionImage\Model\EmailRenderState;
use Magentofullstackdev\HyperionImage\Model\Format\AvifFormat;
use Magentofullstackdev\HyperionImage\Model\Format\WebpFormat;
use Magentofullstackdev\HyperionImage\Model\PriorityHintState;
use Magentofullstackdev\HyperionImage\Plugin\Cms\RewriteImagesPlugin;
use Magentofullstackdev\HyperionImage\Plugin\Email\TemplatePlugin;
use Magentofullstackdev\HyperionImage\Service\HtmlImageRewriter;
use Magentofullstackdev\HyperionImage\ViewModel\ImageConfig;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionImage\Plugin\Cms\RewriteImagesPlugin
 * @covers \Magentofullstackdev\HyperionImage\Plugin\Email\TemplatePlugin
 * @covers \Magentofullstackdev\HyperionImage\Model\EmailRenderState
 * @covers \Magentofullstackdev\HyperionImage\Model\PriorityHintState
 */
class RewriteImagesPluginTest extends TestCase
{
    private const HTML = '<p><img src="https://shop.test/media/wysiwyg/a.jpg"></p>';

    private const HINT = 'fetchpriority="high"';

    /**
     * Parent of each element of the layout the tests use: the main content
     * container with two widgets and the CMS page block, a footer block.
     */
    private const PARENTS = [
        'home.widget.one' => 'content',
        'home.widget.two' => 'content',
        'cms_page' => 'content',
        'content' => 'main',
        'main' => 'columns',
        'columns' => 'main.content',
        'main.content' => 'page.wrapper',
        'footer.links.block' => 'footer',
        'footer' => 'footer-container',
        'footer-container' => 'page.wrapper',
        'page.wrapper' => 'root',
    ];

    /**
     * @return array<string, array{bool, bool, bool}> Hyperion theme, emulated area, inside an email
     */
    public static function untouchedContexts(): array
    {
        return [
            'the admin area or another theme (no Hyperion theme)' => [false, false, false],
            'an email sent from the admin (emulated frontend area)' => [true, true, false],
            'an email sent from a storefront request' => [true, false, true],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('untouchedContexts')]
    public function testTheOutputIsLeftAloneOutsideAHyperionStorefront(bool $hyperion, bool $emulated, bool $email): void
    {
        $rewriter = $this->createMock(HtmlImageRewriter::class);
        $rewriter->expects(self::never())->method('rewrite');
        $state = new EmailRenderState();
        if ($email) {
            $state->enter();
        }

        $plugin = $this->makePlugin($rewriter, $hyperion, $emulated, $state);

        self::assertSame(self::HTML, $plugin->afterToHtml($this->createStub(Block::class), self::HTML));
    }

    public function testAHyperionStorefrontRewritesBlocksWithoutAndPagesWithThePriorityHint(): void
    {
        $rewriter = $this->createMock(HtmlImageRewriter::class);
        $rewriter->expects(self::exactly(2))->method('rewrite')->willReturnCallback(
            static fn (string $html, bool $hint): string => $hint ? 'page' : 'block'
        );
        $plugin = $this->makePlugin($rewriter, true, false, new EmailRenderState(), 'cms_page_view');

        self::assertSame('block', $plugin->afterToHtml($this->createStub(Block::class), self::HTML));
        self::assertSame('page', $plugin->afterToHtml($this->createStub(Page::class), self::HTML));
    }

    public function testOnAWidgetBuiltHomeOnlyTheFirstImageOfTheFirstContentWidgetGetsTheHint(): void
    {
        $plugin = $this->hintPlugin(new PriorityHintState(), 'cms_index_index');

        $page = $plugin->afterToHtml($this->block(Page::class, 'cms_page'), '<div class="cms-content"></div>');
        $first = $plugin->afterToHtml(
            $this->block(WidgetBlock::class, 'home.widget.one'),
            '<img src="/media/wysiwyg/a.jpg" alt=""><img src="/media/wysiwyg/b.jpg" alt="">'
        );
        $second = $plugin->afterToHtml($this->block(WidgetBlock::class, 'home.widget.two'), self::HTML);

        self::assertSame('<div class="cms-content"></div>', $page, 'an empty page leaves the hint to the widgets');
        self::assertSame(
            '<img src="/media/wysiwyg/a.jpg" alt="" ' . self::HINT . '><img src="/media/wysiwyg/b.jpg" alt="">',
            $first
        );
        self::assertSame(self::HTML, $second, 'the second widget gets none');
    }

    public function testThePageContentTakesTheHintWhenItHoldsTheFirstImage(): void
    {
        $plugin = $this->hintPlugin(new PriorityHintState(), 'cms_page_view');

        self::assertStringContainsString(self::HINT, $plugin->afterToHtml($this->block(Page::class, 'cms_page'), self::HTML));
        self::assertStringNotContainsString(
            self::HINT,
            $plugin->afterToHtml($this->block(WidgetBlock::class, 'home.widget.one'), self::HTML)
        );
    }

    public function testABlockOutsideTheMainContentNeverTakesTheHint(): void
    {
        $plugin = $this->hintPlugin(new PriorityHintState(), 'cms_index_index');

        $footer = $plugin->afterToHtml($this->block(Block::class, 'footer.links.block'), self::HTML);
        $unnamed = $plugin->afterToHtml($this->block(WidgetBlock::class, ''), self::HTML);
        $content = $plugin->afterToHtml($this->block(WidgetBlock::class, 'home.widget.one'), self::HTML);

        self::assertSame(self::HTML, $footer, 'a footer block on a CMS page gets none');
        self::assertSame(self::HTML, $unnamed, 'a block without a layout name gets none');
        self::assertStringContainsString(self::HINT, $content, 'the content block still gets it');
    }

    public function testAnImageWithItsOwnPrioritySpendsTheHint(): void
    {
        $plugin = $this->hintPlugin(new PriorityHintState(), 'cms_index_index');
        $own = '<img src="/media/wysiwyg/a.jpg" fetchpriority="low">';

        self::assertSame($own, $plugin->afterToHtml($this->block(WidgetBlock::class, 'home.widget.one'), $own));
        self::assertSame(self::HTML, $plugin->afterToHtml($this->block(WidgetBlock::class, 'home.widget.two'), self::HTML));
    }

    public function testTheNextRequestStartsClean(): void
    {
        $state = new PriorityHintState();
        $plugin = $this->hintPlugin($state, 'cms_index_index');
        $widget = $this->block(WidgetBlock::class, 'home.widget.one');

        self::assertStringContainsString(self::HINT, $plugin->afterToHtml($widget, self::HTML));
        self::assertTrue($state->isGiven());
        self::assertSame(self::HTML, $plugin->afterToHtml($widget, self::HTML), 'once per request');

        $state->_resetState();

        self::assertStringContainsString(self::HINT, $plugin->afterToHtml($widget, self::HTML));
    }

    /**
     * @return array<string, array{string}>
     */
    public static function routesWithoutTheHint(): array
    {
        return [
            'a category page' => ['catalog_category_view'],
            'a product page' => ['catalog_product_view'],
            'the contact page' => ['contact_index_index'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('routesWithoutTheHint')]
    public function testAnotherRouteGivesNoHint(string $route): void
    {
        $state = new PriorityHintState();
        $plugin = $this->hintPlugin($state, $route);

        self::assertSame(self::HTML, $plugin->afterToHtml($this->block(WidgetBlock::class, 'home.widget.one'), self::HTML));
        self::assertSame(self::HTML, $plugin->afterToHtml($this->block(Page::class, 'cms_page'), self::HTML));
        self::assertFalse($state->isGiven());
    }

    public function testTheEmailStateLastsForTheTemplateProcessingOnly(): void
    {
        $state = new EmailRenderState();
        $seen = null;
        $plugin = new TemplatePlugin($state);

        $result = $plugin->aroundProcessTemplate(
            $this->createStub(Template::class),
            static function () use ($state, &$seen): string {
                $seen = $state->isRendering();
                return 'mail';
            }
        );

        self::assertSame('mail', $result);
        self::assertTrue($seen);
        self::assertFalse($state->isRendering());

        try {
            $plugin->aroundProcessTemplate(
                $this->createStub(Template::class),
                static fn () => throw new \RuntimeException('broken template')
            );
            self::fail('The exception of the template was expected.');
        } catch (\RuntimeException $e) {
            self::assertSame('broken template', $e->getMessage());
        }
        self::assertFalse($state->isRendering(), 'a failed template leaves the state clean');
    }

    private function makePlugin(
        HtmlImageRewriter $rewriter,
        bool $hyperion,
        bool $emulated,
        EmailRenderState $state,
        string $route = 'cms_index_index',
        ?PriorityHintState $hint = null
    ): RewriteImagesPlugin {
        $themeScope = $this->createStub(ThemeScope::class);
        $themeScope->method('isHyperionActive')->willReturn($hyperion);
        $appState = $this->createStub(State::class);
        $appState->method('isAreaCodeEmulated')->willReturn($emulated);
        $request = $this->createStub(Http::class);
        $request->method('getFullActionName')->willReturn($route);

        return new RewriteImagesPlugin(
            $rewriter,
            $themeScope,
            $appState,
            $state,
            $hint ?? new PriorityHintState(),
            $request,
            $this->createStub(LoggerInterface::class)
        );
    }

    /**
     * A plugin over the real rewriter (no companions, no intrinsic sizes), so
     * only the priority hint changes the output.
     */
    private function hintPlugin(PriorityHintState $hint, string $route): RewriteImagesPlugin
    {
        $imageConfig = $this->createStub(ImageConfig::class);
        $imageConfig->method('isWebpEnabled')->willReturn(false);
        $imageConfig->method('isAvifEnabled')->willReturn(false);
        $imageConfig->method('getIntrinsicSize')->willReturn(null);
        $rewriter = new HtmlImageRewriter($imageConfig, new WebpFormat(), new AvifFormat());

        return $this->makePlugin($rewriter, true, false, new EmailRenderState(), $route, $hint);
    }

    /**
     * A block of the class, at the layout position of the name ('' = no layout name).
     *
     * @param class-string<Block|WidgetBlock|Page> $class
     */
    private function block(string $class, string $name): Block|WidgetBlock|Page
    {
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getParentName')->willReturnCallback(
            static fn (string $child): string|bool => self::PARENTS[$child] ?? false
        );
        $block = $this->createStub($class);
        $block->method('getNameInLayout')->willReturn($name);
        $block->method('getLayout')->willReturn($layout);

        return $block;
    }
}
