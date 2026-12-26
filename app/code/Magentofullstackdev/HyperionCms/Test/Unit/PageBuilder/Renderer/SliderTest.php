<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCms\Test\Unit\PageBuilder\Renderer;

use Magentofullstackdev\HyperionCms\PageBuilder\Renderer\Slider;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

#[CoversClass(Slider::class)]
class SliderTest extends TestCase
{
    private function render(string $html): \DOMElement
    {
        $renderer = new Slider($this->createStub(LoggerInterface::class));

        $document = new \DOMDocument();
        $document->loadHTML($html, LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD);
        /** @var \DOMElement $element */
        $element = $document->getElementsByTagName('div')->item(0);

        $output = new \DOMDocument();
        $previous = libxml_use_internal_errors(true);
        $output->loadHTML($renderer->render($element), LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);
        /** @var \DOMElement $rendered */
        $rendered = $output->getElementsByTagName('hyperion-slider')->item(0);
        return $rendered;
    }

    public function testKeepsTheStoredSettingsAndWrapsEverySlide(): void
    {
        $slider = $this->render(
            '<div data-content-type="slider" data-autoplay="true" data-autoplay-speed="4000" data-fade="false"'
            . ' data-infinite-loop="true" data-show-arrows="true" data-show-dots="false" class="pb" style="min-height: 300px">'
            . '<div data-content-type="slide" data-slide-name="One"><p>One</p></div>'
            . '<div data-content-type="slide" data-slide-name="Two"><p>Two</p></div>'
            . '</div>'
        );

        self::assertSame('true', $slider->getAttribute('data-autoplay'));
        self::assertSame('4000', $slider->getAttribute('data-autoplay-speed'));
        self::assertSame('false', $slider->getAttribute('data-fade'));
        self::assertSame('true', $slider->getAttribute('data-infinite-loop'));
        self::assertSame('true', $slider->getAttribute('data-show-arrows'));
        self::assertSame('false', $slider->getAttribute('data-show-dots'));
        self::assertSame('min-height: 300px', $slider->getAttribute('style'));
        self::assertSame(2, $slider->getElementsByTagName('hyperion-slide')->length);
    }

    public function testPrintsTheTranslatedLabelsOfTheControlsAndTheSlides(): void
    {
        $slider = $this->render('<div data-content-type="slider"></div>');

        self::assertSame('Previous', $slider->getAttribute('prev-label'));
        self::assertSame('Next', $slider->getAttribute('next-label'));
        self::assertSame('Go to slide', $slider->getAttribute('dot-label'));
        self::assertSame('carousel', $slider->getAttribute('roledescription-label'));
        self::assertSame('%1 of %2', $slider->getAttribute('slide-label'));
        self::assertSame('Stop automatic slide show', $slider->getAttribute('pause-label'));
        self::assertSame('Start automatic slide show', $slider->getAttribute('play-label'));
    }

    public function testASliderWithoutANameIsAGroupNotALandmark(): void
    {
        $slider = $this->render('<div data-content-type="slider"></div>');

        self::assertFalse($slider->hasAttribute('label'));
        self::assertSame('group', $slider->getAttribute('role'));
    }
}
