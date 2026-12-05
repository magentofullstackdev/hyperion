<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCms\PageBuilder\Renderer;

/**
 * PageBuilder "Video" content type.
 *
 * Core prints the YouTube or Vimeo player as an `<iframe>` without a title,
 * and the admin form has no field for one, so the frame has no accessible
 * name. The renderer gives a frame without a title the translated "Video
 * player" and puts the same text on the content type element as
 * `data-hyperion-video-title`, for a frame the storefront script builds later.
 * A title the stored markup already has is kept; nothing else changes.
 */
class Video extends AbstractRenderer implements RendererInterface
{
    public const TITLE_ATTRIBUTE = 'data-hyperion-video-title';

    /**
     * @return string
     */
    public function getContentType(): string
    {
        return 'video';
    }

    /**
     * @param \DOMElement $element
     * @return string
     */
    public function render(\DOMElement $element): string
    {
        $title = (string) __('Video player');
        $element->setAttribute(self::TITLE_ATTRIBUTE, $title);

        /** @var \DOMElement $frame */
        foreach ($element->getElementsByTagName('iframe') as $frame) {
            if (trim($frame->getAttribute('title')) === '') {
                $frame->setAttribute('title', $title);
            }
        }

        return (string) $element->ownerDocument->saveHTML($element);
    }
}
