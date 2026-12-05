<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCms\Test\Unit\Model\Content;

use Magentofullstackdev\HyperionCms\Model\Content\HtmlTokenizer;
use Magentofullstackdev\HyperionCms\Model\Content\VideoBackgroundLabels;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class VideoBackgroundLabelsTest extends TestCase
{
    private const LABELS = ' data-hyperion-video-pause-label="Pause background video"'
        . ' data-hyperion-video-play-label="Play background video"';

    private function labels(): VideoBackgroundLabels
    {
        return new VideoBackgroundLabels(new HtmlTokenizer(), $this->createStub(LoggerInterface::class));
    }

    public function testRowBannerAndSlideBackgroundsGetTheButtonNamesOnTheElementWithTheVideo(): void
    {
        $row = '<div data-content-type="row" data-appearance="contained" data-element="main">'
            . '<div data-background-type="video" data-video-src="https://www.youtube.com/embed/a"'
            . ' data-video-loop="true" data-element="inner">';
        $banner = '<div data-content-type="banner" data-element="main"><div class="pagebuilder-banner-wrapper"'
            . " data-background-type='video' data-video-src='https://example.test/a.mp4' data-element='wrapper'>";
        $slide = '<div data-content-type="slide" data-element="main"><div data-element="wrapper"'
            . ' data-video-src=https://vimeo.com/1 data-background-type=video>';
        $html = $row . '<p>Row</p></div></div>' . $banner . '</div></div>' . $slide . '</div></div>';

        $this->assertSame(
            substr($row, 0, -1) . self::LABELS . '><p>Row</p></div></div>'
            . substr($banner, 0, -1) . self::LABELS . '></div></div>'
            . substr($slide, 0, -1) . self::LABELS . '></div></div>',
            $this->labels()->label($html)
        );
    }

    public function testAnElementWithoutAVideoUrlIsLeftAlone(): void
    {
        $html = '<div data-background-type="image" data-video-src="" data-element="inner"></div>'
            . '<p data-video-source="x">Text</p>';

        $this->assertSame($html, $this->labels()->label($html));
    }

    public function testASecondPassChangesNothing(): void
    {
        $once = $this->labels()->label('<div data-video-src="https://example.test/a.mp4"></div>');

        $this->assertSame('<div data-video-src="https://example.test/a.mp4"' . self::LABELS . '></div>', $once);
        $this->assertSame($once, $this->labels()->label($once));
    }

    public function testATagWrittenSelfClosingKeepsItsSlash(): void
    {
        $this->assertSame(
            '<div data-video-src="v.mp4"' . self::LABELS . ' />',
            $this->labels()->label('<div data-video-src="v.mp4" />')
        );
        $this->assertSame(
            '<div data-video-src=v.mp4/' . self::LABELS . '>',
            $this->labels()->label('<div data-video-src=v.mp4/>')
        );
    }

    public function testAVideoUrlInsideACommentOrAScriptIsNotMarkup(): void
    {
        $html = '<!-- <div data-video-src="a.mp4"> --><script type="text/x-template">'
            . '<div data-video-src="a.mp4"></div></script>';

        $this->assertSame($html, $this->labels()->label($html));
    }
}
