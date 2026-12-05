<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCms\Test\Unit\PageBuilder\Renderer;

use Magentofullstackdev\HyperionCms\PageBuilder\Renderer\Video;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class VideoTest extends TestCase
{
    /**
     * libxml's HTML 4 parser reports `<video>` as an unknown tag.
     */
    private const QUIET = LIBXML_NOERROR | LIBXML_NOWARNING;

    /**
     * The stored video element rendered, then parsed again.
     */
    private function render(string $frame): \DOMDocument
    {
        $html = '<div data-content-type="video" data-appearance="default" data-element="main">'
            . '<div class="pagebuilder-video-inner" data-element="inner">'
            . '<div class="pagebuilder-video-container">' . $frame . '</div></div></div>';
        $document = new \DOMDocument();
        $document->loadHTML($html, LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD | self::QUIET);
        /** @var \DOMElement $element */
        $element = $document->getElementsByTagName('div')->item(0);

        $rendered = (new Video($this->createStub(LoggerInterface::class)))->render($element);

        $output = new \DOMDocument();
        $output->loadHTML($rendered, LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD | self::QUIET);
        return $output;
    }

    public function testAPlayerFrameWithoutTitleIsNamedVideoPlayer(): void
    {
        $output = $this->render(
            '<iframe frameborder="0" allowfullscreen="" src="https://www.youtube.com/embed/a"'
            . ' data-element="video"></iframe>'
        );
        /** @var \DOMElement $frame */
        $frame = $output->getElementsByTagName('iframe')->item(0);
        /** @var \DOMElement $element */
        $element = $output->getElementsByTagName('div')->item(0);

        $this->assertSame('Video player', $frame->getAttribute('title'));
        $this->assertSame('https://www.youtube.com/embed/a', $frame->getAttribute('src'));
        $this->assertSame('video', $element->getAttribute('data-content-type'));
        $this->assertSame('Video player', $element->getAttribute('data-hyperion-video-title'));
    }

    public function testATitleTheContentAlreadyHasIsKeptAndAnEmptyOneIsReplaced(): void
    {
        /** @var \DOMElement $kept */
        $kept = $this->render('<iframe src="https://player.vimeo.com/video/1" title="Our store tour"></iframe>')
            ->getElementsByTagName('iframe')->item(0);
        /** @var \DOMElement $replaced */
        $replaced = $this->render('<iframe src="https://player.vimeo.com/video/1" title=" "></iframe>')
            ->getElementsByTagName('iframe')->item(0);

        $this->assertSame('Our store tour', $kept->getAttribute('title'));
        $this->assertSame('Video player', $replaced->getAttribute('title'));
    }

    public function testAnUploadedVideoKeepsItsElementAndOnlyTheContentTypeIsMarked(): void
    {
        $output = $this->render('<video controls="" src="https://example.test/a.mp4" data-element="video"></video>');
        /** @var \DOMElement $video */
        $video = $output->getElementsByTagName('video')->item(0);
        /** @var \DOMElement $element */
        $element = $output->getElementsByTagName('div')->item(0);

        $this->assertFalse($video->hasAttribute('title'));
        $this->assertSame('https://example.test/a.mp4', $video->getAttribute('src'));
        $this->assertSame('Video player', $element->getAttribute('data-hyperion-video-title'));
    }
}
