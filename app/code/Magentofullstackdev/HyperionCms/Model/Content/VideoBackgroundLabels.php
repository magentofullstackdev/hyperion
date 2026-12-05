<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCms\Model\Content;

use Psr\Log\LoggerInterface;

/**
 * Translated names of the pause and play button of a PageBuilder video
 * background. A row, a banner or a slide with a video background carries the
 * video URL in `data-video-src` (on the row's main or inner element, on the
 * wrapper of a banner or a slide); the storefront script that plays the
 * background (`lib/pagebuilder.js`) reads the two names from the same element:
 *
 *   data-hyperion-video-pause-label="Pause background video"
 *   data-hyperion-video-play-label="Play background video"
 *
 * The attributes are spliced into the element's start tag; the rest of the
 * content keeps its bytes. A content type renderer would have to parse the
 * whole row (rows hold every other content type) to reach the element, so
 * this runs over the content as a string instead. A tag that already carries
 * the pause label is left alone, so a second pass changes nothing.
 */
class VideoBackgroundLabels
{
    public const PAUSE_ATTRIBUTE = 'data-hyperion-video-pause-label';
    public const PLAY_ATTRIBUTE = 'data-hyperion-video-play-label';

    /**
     * @param HtmlTokenizer $tokenizer
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly HtmlTokenizer $tokenizer,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The content with the two names on every element whose `data-video-src` is not empty.
     *
     * @param string $html
     * @return string
     */
    public function label(string $html): string
    {
        if (!str_contains($html, 'data-video-src')) {
            return $html;
        }
        $tokens = $this->tokenizer->tokenize($html);
        if ($tokens === null) {
            $this->logger->warning(
                'Hyperion PageBuilder video labels: the content could not be scanned: ' . preg_last_error_msg()
            );
            return $html;
        }

        $output = '';
        $copied = 0;
        $labels = null;

        foreach ($tokens as $token) {
            if ($token['end']
                || trim((string) $this->tokenizer->attribute($token['attrs'], 'data-video-src')) === ''
                || $this->tokenizer->attribute($token['attrs'], self::PAUSE_ATTRIBUTE) !== null
            ) {
                continue;
            }
            $labels ??= ' ' . self::PAUSE_ATTRIBUTE . '="' . $this->escape((string) __('Pause background video'))
                . '" ' . self::PLAY_ATTRIBUTE . '="' . $this->escape((string) __('Play background video')) . '"';
            $tag = substr($html, $token['offset'], $token['length']);
            // Before the closing `>`, the white space in front of it and the
            // slash of a tag written self-closing (a slash right after an
            // unquoted value belongs to the value).
            $cut = preg_match('~\s*(?:(?<=[\s"\'])/)?>$~', $tag, $suffix, PREG_OFFSET_CAPTURE) === 1
                ? (int) $suffix[0][1]
                : strlen($tag) - 1;
            $output .= substr($html, $copied, $token['offset'] - $copied)
                . substr($tag, 0, $cut) . $labels . substr($tag, $cut);
            $copied = $token['offset'] + $token['length'];
        }

        if ($copied === 0) {
            return $html;
        }

        return $output . substr($html, $copied);
    }

    /**
     * @param string $value
     * @return string
     */
    private function escape(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
}
