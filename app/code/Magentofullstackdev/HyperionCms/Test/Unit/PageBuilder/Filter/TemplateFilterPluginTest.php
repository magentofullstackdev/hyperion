<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCms\Test\Unit\PageBuilder\Filter;

use Magento\Cms\Model\Template\Filter as CmsTemplateFilter;
use Magento\Framework\App\Area;
use Magento\Framework\App\State as AppState;
use Magento\Framework\Exception\LocalizedException;
use Magento\Framework\Filter\Template as FrameworkTemplateFilter;
use Magento\Framework\View\Design\ThemeInterface;
use Magento\Framework\View\DesignInterface;
use Magentofullstackdev\HyperionCms\Model\Content\HtmlTokenizer;
use Magentofullstackdev\HyperionCms\Model\Content\TableScrollWrapper;
use Magentofullstackdev\HyperionCms\Model\Content\VideoBackgroundLabels;
use Magentofullstackdev\HyperionCms\PageBuilder\ContentTypePool;
use Magentofullstackdev\HyperionCms\PageBuilder\Filter\TemplateFilterPlugin;
use Magentofullstackdev\HyperionCms\PageBuilder\Renderer\RendererInterface;
use Magentofullstackdev\HyperionCms\PageBuilder\Renderer\Slider;
use Magentofullstackdev\HyperionCms\PageBuilder\Renderer\Video;
use Magentofullstackdev\HyperionCore\Model\Design\ThemeScope;
use PHPUnit\Framework\MockObject\Stub;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class TemplateFilterPluginTest extends TestCase
{
    private const SLIDER_HTML = '<div data-content-type="row" data-appearance="contained" data-element="main">'
        . '<div class="pagebuilder-slider" data-content-type="slider" data-appearance="default"'
        . ' data-autoplay="true" data-autoplay-speed="3000" data-fade="false" data-infinite-loop="true"'
        . ' data-show-arrows="true" data-show-dots="false" data-element="main" data-pb-style="S1">'
        . '<div data-content-type="slide" data-slide-name="One" data-appearance="collage-left"'
        . ' data-show-button="hover" data-show-overlay="hover" data-element="main">'
        . '<div class="pagebuilder-slide-wrapper" data-element="wrapper" data-pb-style="W1">'
        . '<p>Caf&eacute;&nbsp;<br><img src="a.jpg" alt="A"></p></div></div>'
        . '</div></div>';

    /**
     * The leading style block the admin editor writes in front of the rows.
     */
    private const STORED_STYLE = '<style>#html-body [data-pb-style=A1]{justify-content:flex-start;display:flex}'
        . '@media only screen and (max-width: 767px){#html-body [data-pb-style=A1]{display:block}}</style>';

    /**
     * A text row with a picture, entities and a query string link: no handled content type inside.
     */
    private const STORED_TEXT_ROW = '<div data-content-type="row" data-appearance="contained" data-element="main">'
        . '<div data-enable-parallax="0" data-parallax-speed="0.5" data-background-images="{}"'
        . ' data-background-type="image" data-element="inner" data-pb-style="A1">'
        . '<div data-content-type="text" data-appearance="default" data-element="main">'
        . '<p>Fresh&nbsp;picks &amp; more, <a href="/sale?a=1&amp;b=2">see the sale</a></p>'
        . '<picture><source srcset="/media/wysiwyg/a.webp" type="image/webp">'
        . '<img src="/media/wysiwyg/a.jpg" alt="Spring" width="640" height="320"></picture>'
        . '</div></div></div>';

    private FrameworkTemplateFilter $filter;

    /** @var DesignInterface&Stub */
    private DesignInterface $design;

    /** @var AppState&Stub */
    private AppState $appState;

    protected function setUp(): void
    {
        $this->filter = $this->createStub(FrameworkTemplateFilter::class);
        $this->design = $this->createStub(DesignInterface::class);
        $this->appState = $this->createStub(AppState::class);
    }

    /**
     * @param string[] $enabledThemes
     */
    private function plugin(array $enabledThemes = ['Magentofullstackdev/hyperion']): TemplateFilterPlugin
    {
        $logger = $this->createStub(LoggerInterface::class);
        return $this->newPlugin(
            new ContentTypePool($logger, [new Slider($logger), new Video($logger)]),
            $logger,
            $enabledThemes
        );
    }

    /**
     * @param string[] $enabledThemes
     */
    private function newPlugin(
        ContentTypePool $pool,
        LoggerInterface $logger,
        array $enabledThemes = ['Magentofullstackdev/hyperion']
    ): TemplateFilterPlugin {
        $tokenizer = new HtmlTokenizer();
        return new TemplateFilterPlugin(
            $pool,
            $logger,
            new ThemeScope($this->design, $this->appState, $logger),
            $tokenizer,
            new TableScrollWrapper($tokenizer, $logger),
            new VideoBackgroundLabels($tokenizer, $logger),
            $enabledThemes
        );
    }

    /**
     * @param string[] $chain theme paths from the active theme up to the root
     */
    private function activeDesign(string $area, array $chain): void
    {
        if ($area === '') {
            $this->appState->method('getAreaCode')
                ->willThrowException(new LocalizedException(__('Area code is not set')));
        } else {
            $this->appState->method('getAreaCode')->willReturn($area);
        }
        $themes = [];
        foreach ($chain as $path) {
            $theme = $this->createStub(ThemeInterface::class);
            $theme->method('getThemePath')->willReturn($path);
            $themes[] = $theme;
        }
        $active = $this->createStub(ThemeInterface::class);
        $active->method('getInheritedThemes')->willReturn($themes);
        $this->design->method('getDesignTheme')->willReturn($active);
    }

    public function testContentWithoutHandledTypesIsReturnedUntouched(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $html = '<style>#html-body [data-pb-style=A1]{display:flex}</style>'
            . '<div data-content-type="row" data-appearance="contained" data-element="main">'
            . '<div data-element="inner" data-pb-style="A1"><img src="a.jpg" alt="">caf&eacute;&nbsp;</div></div>';

        $this->assertSame($html, $this->plugin()->afterFilter($this->filter, $html));
    }

    public function testSliderBecomesComponentAndKeepsEverySetting(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);

        $result = $this->plugin()->afterFilter($this->filter, self::SLIDER_HTML);

        $this->assertStringContainsString('<hyperion-slider class="pagebuilder-slider"', $result);
        $this->assertStringNotContainsString('<div class="pagebuilder-slider"', $result);
        foreach (['data-autoplay="true"', 'data-autoplay-speed="3000"', 'data-show-dots="false"',
            'data-pb-style="S1"', 'data-content-type="slider"', 'prev-label="Previous"'] as $attribute) {
            $this->assertStringContainsString($attribute, $result);
        }
        $this->assertMatchesRegularExpression(
            '/<hyperion-slide [^>]*data-appearance="collage-left"[^>]*data-show-overlay="hover"/',
            $result
        );
        // Free-form slide markup (void elements, entities) survives the rewrite.
        $this->assertStringContainsString('<img src="a.jpg" alt="A">', $result);
        $this->assertStringContainsString('data-pb-style="W1"', $result);
        $this->assertStringContainsString('Café', html_entity_decode($result));
    }

    public function testChildThemeOfHyperionIsRewritten(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Acme/storefront', 'Magentofullstackdev/hyperion']);

        $result = $this->plugin()->afterFilter($this->filter, self::SLIDER_HTML);

        $this->assertStringContainsString('<hyperion-slider', $result);
    }

    public function testOtherThemesKeepPageBuilderMarkup(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magento/luma', 'Magento/blank']);

        $this->assertSame(self::SLIDER_HTML, $this->plugin()->afterFilter($this->filter, self::SLIDER_HTML));
    }

    public function testAThemeListedInEnabledThemesIsRewrittenWithoutBeingAHyperionChild(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Acme/standalone']);

        $result = $this->plugin(['Acme/standalone'])->afterFilter($this->filter, self::SLIDER_HTML);

        $this->assertStringContainsString('<hyperion-slider', $result);
    }

    public function testTheHyperionThemeIsLeftAloneWhenEnabledThemesNoLongerListsIt(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);

        $this->assertSame(
            self::SLIDER_HTML,
            $this->plugin(['Acme/standalone'])->afterFilter($this->filter, self::SLIDER_HTML)
        );
    }

    public function testAdminAreaIsLeftAlone(): void
    {
        $this->activeDesign(Area::AREA_ADMINHTML, ['Magentofullstackdev/hyperion']);

        $this->assertSame(self::SLIDER_HTML, $this->plugin()->afterFilter($this->filter, self::SLIDER_HTML));
    }

    public function testMultiRootContentKeepsItsRootsAndTheTextOutsideTheRewrittenElement(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $html = self::STORED_STYLE . self::STORED_TEXT_ROW . self::SLIDER_HTML;

        $result = $this->plugin()->afterFilter($this->filter, $html);

        $this->assertStringStartsWith(self::STORED_STYLE . self::STORED_TEXT_ROW, $result);
        $this->assertSame(['style', 'div', 'div'], $this->topLevelTags($result));
        $this->assertStringContainsString('<hyperion-slider', $result);
        $this->assertStringNotContainsString('</source>', $result);
        $this->assertStringEndsWith('</hyperion-slider></div>', $result);
    }

    public function testASecondPassOverRewrittenContentChangesNothing(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $html = self::STORED_STYLE . self::STORED_TEXT_ROW . self::SLIDER_HTML;
        $plugin = $this->plugin();

        $once = $plugin->afterFilter($this->filter, $html);

        $this->assertSame($once, $plugin->afterFilter($this->filter, $once));
    }

    public function testTheRewrittenRootIsMarked(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);

        $result = $this->plugin()->afterFilter($this->filter, self::SLIDER_HTML);

        $this->assertMatchesRegularExpression('/<hyperion-slider [^>]*data-hyperion-pb="1"[^>]*>/', $result);
        $this->assertSame(1, substr_count($result, 'data-hyperion-pb='));
    }

    public function testRewrittenContentEmbeddedInAnotherPassIsLeftAsItIs(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $plugin = $this->plugin();
        $block = $plugin->afterFilter($this->filter, self::SLIDER_HTML);
        $page = self::STORED_STYLE . self::STORED_TEXT_ROW . '<div class="widget block block-static-block">'
            . $block . '</div>' . self::SLIDER_HTML;

        $result = $plugin->afterFilter($this->filter, $page);

        $this->assertStringStartsWith(
            self::STORED_STYLE . self::STORED_TEXT_ROW . '<div class="widget block block-static-block">' . $block,
            $result
        );
        $this->assertSame(2, substr_count($result, '<hyperion-slider '));
        $this->assertSame(2, substr_count($result, 'data-hyperion-pb='));
    }

    public function testHandledContentInsideAMarkedElementIsNotRewritten(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $html = '<div data-content-type="row" data-hyperion-pb="1"><div data-content-type="slider">'
            . '<div data-content-type="slide"><p>One</p></div></div></div>';

        $this->assertSame($html, $this->plugin()->afterFilter($this->filter, $html));
    }

    public function testAFailingRendererKeepsTheOriginalBytes(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $logger = $this->createStub(LoggerInterface::class);
        $renderer = $this->createStub(RendererInterface::class);
        $renderer->method('getContentType')->willReturn('slider');
        $renderer->method('render')->willThrowException(new \RuntimeException('broken'));
        $plugin = $this->newPlugin(new ContentTypePool($logger, [$renderer]), $logger);
        $html = self::STORED_STYLE . self::STORED_TEXT_ROW . self::SLIDER_HTML;

        $this->assertSame($html, $plugin->afterFilter($this->filter, $html));
    }

    public function testAHandledElementInsideAnElementWhoseRendererDeclinesIsRewritten(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $logger = $this->createStub(LoggerInterface::class);
        $row = $this->createStub(RendererInterface::class);
        $row->method('getContentType')->willReturn('row');
        $row->method('render')->willReturnCallback(
            static fn (\DOMElement $element): string => (string) $element->ownerDocument?->saveHTML($element)
        );
        $plugin = $this->pluginWith($logger, [$row, new Slider($logger)]);

        $result = $plugin->afterFilter($this->filter, self::SLIDER_HTML);

        $this->assertStringStartsWith(
            '<div data-content-type="row" data-appearance="contained" data-element="main"><hyperion-slider ',
            $result
        );
        $this->assertStringEndsWith('</hyperion-slider></div>', $result);
        $this->assertSame(1, substr_count($result, 'data-hyperion-pb='));
    }

    /**
     * @return array<string, array{string}>
     */
    public static function segmentsTheParserClosesEarly(): array
    {
        return [
            'a block inside a paragraph' => ['<p data-content-type="quote">One<div>Two</div>Three</p>'],
            'a link inside a link' => ['<a data-content-type="quote" href="/a">One<a href="/b">Two</a>Three</a>'],
            'a stray end tag of the wrapper' => ['<span data-content-type="quote">One</div>Two</span>'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('segmentsTheParserClosesEarly')]
    public function testASegmentTheParserClosesEarlyKeepsTheStoredBytes(string $segment): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $logger = $this->createStub(LoggerInterface::class);
        $quote = $this->quoteRenderer();
        $plugin = $this->pluginWith($logger, [$quote]);
        $html = '<div data-content-type="row">' . $segment . '</div>';

        $this->assertSame($html, $plugin->afterFilter($this->filter, $html));
    }

    public function testAWellFormedSegmentOfTheSameRendererIsRewritten(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $logger = $this->createStub(LoggerInterface::class);
        $quote = $this->quoteRenderer();
        $plugin = $this->pluginWith($logger, [$quote]);

        $result = $plugin->afterFilter(
            $this->filter,
            '<div data-content-type="row"><p data-content-type="quote">One <b>Two</b></p></div>'
        );

        $this->assertSame(
            '<div data-content-type="row"><blockquote data-hyperion-pb="1">One Two</blockquote></div>',
            $result
        );
    }

    public function testTagsInsideCommentsScriptsAndAttributeValuesAreNotTakenForMarkup(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $html = '<!-- <div data-content-type="slider"> -->'
            . '<script type="text/x-template"><div data-content-type="slider"></script>'
            . '<div data-content-type="row" data-note="a > b"><div data-content-type="slider" data-x=\'</div>\'>'
            . '<div data-content-type="slide"><p>One</p></div></div><p>After</p></div>';

        $result = $this->plugin()->afterFilter($this->filter, $html);

        $this->assertStringStartsWith(
            '<!-- <div data-content-type="slider"> -->'
            . '<script type="text/x-template"><div data-content-type="slider"></script>'
            . '<div data-content-type="row" data-note="a > b"><hyperion-slider ',
            $result
        );
        $this->assertStringEndsWith('</hyperion-slider><p>After</p></div>', $result);
        $this->assertStringContainsString(
            '<hyperion-slide data-content-type="slide"><p>One</p></hyperion-slide>',
            $result
        );
    }

    public function testAScriptInsideASlideKeepsAnEndTagInItsText(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $script = '<script type="application/ld+json">{"description":"<div>Winter sale</div>"}</script>';
        $html = '<div data-content-type="row"><div data-content-type="slider">'
            . '<div data-content-type="slide">' . $script . '<p>One</p></div></div><p>After</p></div>';

        $result = $this->plugin()->afterFilter($this->filter, $html);

        // libxml up to 2.13 ends a script at the first end tag in its text,
        // 2.14 and later keep it whole. The slider is rewritten only from a
        // tree that kept the script, the stored bytes stay otherwise.
        $this->assertStringContainsString($script . '<p>One</p>', $result);
        $this->assertStringEndsWith('<p>After</p></div>', $result);
    }

    public function testSingleQuotedAndUnquotedContentTypesAreRecognized(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $html = "<div data-content-type='slider'><div data-content-type='slide'><p>One</p></div></div>"
            . '<DIV DATA-CONTENT-TYPE=slider><div data-content-type=slide><p>Two</p></div></DIV>';

        $result = $this->plugin()->afterFilter($this->filter, $html);

        $this->assertSame(2, substr_count($result, '<hyperion-slider '));
        $this->assertSame(2, substr_count($result, '</hyperion-slider>'));
    }

    public function testAnElementThatIsNeverClosedIsLeftAsItIs(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $html = '<div data-content-type="row"><div data-content-type="slider"><div data-content-type="slide">'
            . '<p>One</p></div>';

        $this->assertSame($html, $this->plugin()->afterFilter($this->filter, $html));
    }

    public function testUnsetAreaIsLeftAlone(): void
    {
        $this->activeDesign('', ['Magentofullstackdev/hyperion']);

        $this->assertSame(self::SLIDER_HTML, $this->plugin()->afterFilter($this->filter, self::SLIDER_HTML));
    }

    public function testATableOfCmsContentIsWrappedInAKeyboardScrollRegion(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $table = '<table class="data-table"><tr><td>1</td></tr></table>';

        $result = $this->plugin()->afterFilter($this->createStub(CmsTemplateFilter::class), '<p>Rates</p>' . $table);

        $this->assertSame(
            '<p>Rates</p><div class="hyperion-table-scroll" role="region" tabindex="0" aria-label="Table">'
            . $table . '</div>',
            $result
        );
    }

    public function testATableOfAPageBuilderRowIsWrappedAfterTheRowIsRewritten(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $table = '<table><caption>Sizes</caption><tr><td>S</td></tr></table>';
        $html = self::SLIDER_HTML . '<div data-content-type="html">' . $table . '</div>';

        $result = $this->plugin()->afterFilter($this->createStub(CmsTemplateFilter::class), $html);

        $this->assertStringContainsString('<hyperion-slider ', $result);
        $this->assertStringEndsWith(
            '<div data-content-type="html"><div class="hyperion-table-scroll" role="region" tabindex="0"'
            . ' aria-label="Sizes">' . $table . '</div></div>',
            $result
        );
    }

    public function testTheTablesOfAnEmailBodyAreLeftAlone(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $html = '<table class="email-container"><tr><td>Order</td></tr></table>';

        // The plain framework filter stands for the email filter: not the CMS one.
        $this->assertSame($html, $this->plugin()->afterFilter($this->filter, $html));
    }

    public function testTablesKeepTheirMarkupUnderAnotherTheme(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magento/luma', 'Magento/blank']);
        $html = '<table><tr><td>1</td></tr></table>';

        $this->assertSame($html, $this->plugin()->afterFilter($this->createStub(CmsTemplateFilter::class), $html));
    }

    public function testAVideoFrameGetsItsTitleAndAVideoBackgroundItsButtonNames(): void
    {
        $this->activeDesign(Area::AREA_FRONTEND, ['Magentofullstackdev/hyperion']);
        $html = '<div data-content-type="row" data-appearance="full-width" data-background-type="video"'
            . ' data-video-src="https://www.youtube.com/embed/abc" data-element="main">'
            . '<div data-content-type="video" data-appearance="default" data-element="main">'
            . '<div class="pagebuilder-video-container"><iframe frameborder="0" allowfullscreen=""'
            . ' src="https://player.vimeo.com/video/1" data-element="video"></iframe></div></div></div>';

        $result = $this->plugin()->afterFilter($this->filter, $html);

        $this->assertStringStartsWith(
            '<div data-content-type="row" data-appearance="full-width" data-background-type="video"'
            . ' data-video-src="https://www.youtube.com/embed/abc" data-element="main"'
            . ' data-hyperion-video-pause-label="Pause background video"'
            . ' data-hyperion-video-play-label="Play background video">',
            $result
        );
        $this->assertMatchesRegularExpression('~<iframe [^>]*title="Video player"~', $result);
        $this->assertStringContainsString('data-hyperion-video-title="Video player"', $result);
        $this->assertSame($result, $this->plugin()->afterFilter($this->filter, $result), 'a second pass changes nothing');
    }

    /**
     * @param LoggerInterface $logger
     * @param RendererInterface[] $renderers
     */
    private function pluginWith(LoggerInterface $logger, array $renderers): TemplateFilterPlugin
    {
        return $this->newPlugin(new ContentTypePool($logger, $renderers), $logger);
    }

    /**
     * A renderer of a `quote` content type that prints the element's text in a blockquote.
     */
    private function quoteRenderer(): RendererInterface
    {
        $quote = $this->createStub(RendererInterface::class);
        $quote->method('getContentType')->willReturn('quote');
        $quote->method('render')->willReturnCallback(
            static fn (\DOMElement $element): string => '<blockquote>' . $element->textContent . '</blockquote>'
        );

        return $quote;
    }

    /**
     * Tag names of the top level elements of an HTML fragment.
     *
     * @param string $html
     * @return string[]
     */
    private function topLevelTags(string $html): array
    {
        $doc = new \DOMDocument('1.0', 'UTF-8');
        $previous = libxml_use_internal_errors(true);
        $doc->loadHTML(
            '<?xml encoding="UTF-8"><div id="fragment-root">' . $html . '</div>',
            LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD
        );
        libxml_clear_errors();
        libxml_use_internal_errors($previous);

        $root = $doc->getElementById('fragment-root');
        $this->assertNotNull($root);
        $tags = [];
        foreach ($root->childNodes as $child) {
            if ($child instanceof \DOMElement) {
                $tags[] = $child->tagName;
            }
        }
        return $tags;
    }
}
