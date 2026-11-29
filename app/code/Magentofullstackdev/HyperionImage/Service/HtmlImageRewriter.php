<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Service;

use Magentofullstackdev\HyperionImage\Model\Format\AvifFormat;
use Magentofullstackdev\HyperionImage\Model\Format\FormatInterface;
use Magentofullstackdev\HyperionImage\Model\Format\WebpFormat;
use Magentofullstackdev\HyperionImage\ViewModel\ImageConfig;

/**
 * Rewrites `<img>` tags in arbitrary HTML to `<picture>` wrappers
 * with WebP/AVIF `<source>` siblings -- used for content that can't
 * be templated explicitly (CMS blocks, CMS pages, widget HTML).
 *
 * Conservative by design:
 *   * Only rewrites `<img>` tags whose `src` resolves to the local
 *     /media/ root -- third-party CDN URLs are skipped.
 *   * Skips `<img>` already inside a `<picture>` element so we
 *     never double-wrap.
 *   * Emits `<source>` ONLY when the companion file exists on disk
 *     (browsers don't fall through `<picture>` on a 404).
 *
 * Cost is bounded: one regex pass per cached HTML string, then per-
 * image `file_exists()` calls memoized inside ImageConfig. With the
 * full_page cache hot, this runs once per cache fill -- not per
 * request.
 */
class HtmlImageRewriter
{
    public function __construct(
        private readonly ImageConfig $imageConfig,
        private readonly WebpFormat $webpFormat,
        private readonly AvifFormat $avifFormat
    ) {
    }

    /**
     * The HTML with intrinsic sizes and `<picture>` wrappers. `$priorityHint`
     * gives the first image of THIS output `fetchpriority="high"`: the caller
     * asks for it once per request, for the first main content output of a
     * CMS page that holds an image (its first image is the usual largest
     * contentful paint), so a block in a header, footer or sidebar never
     * takes the hint.
     */
    public function rewrite(string $html, bool $priorityHint = false): string
    {
        if ($html === '' || stripos($html, '<img') === false) {
            return $html;
        }
        $html = $this->addIntrinsicSizes($html);
        if ($priorityHint) {
            $html = $this->addPriorityHint($html);
        }
        if (!$this->imageConfig->isWebpEnabled() && !$this->imageConfig->isAvifEnabled()) {
            return $html;
        }

        // First neutralise <img> tags already inside a <picture> so
        // they don't get wrapped a second time.
        $protected = preg_replace_callback(
            '/<picture\b[^>]*>.*?<\/picture>/is',
            static fn (array $m): string => str_replace('<img', '<img data-hyperion-skip-picture', $m[0]),
            $html
        );
        if ($protected === null) {
            return $html;
        }

        $rewritten = preg_replace_callback(
            '/<img\b([^>]*)>/i',
            function (array $match): string {
                $attrs = $match[1];
                if (strpos($attrs, 'data-hyperion-skip-picture') !== false) {
                    return $match[0];
                }
                // Group 1 is the quote character, group 2 the (non-empty) value.
                if (!preg_match('/\bsrc\s*=\s*(["\'])(.+?)\1/is', $attrs, $srcMatch)) {
                    return $match[0];
                }
                $src = $srcMatch[2];

                $sources = '';
                if ($this->imageConfig->hasAvifCompanion($src)) {
                    $sources .= $this->source($src, $this->avifFormat, $this->imageConfig->getAvifUrl($src));
                }
                if ($this->imageConfig->hasWebpCompanion($src)) {
                    $sources .= $this->source($src, $this->webpFormat, $this->imageConfig->getWebpUrl($src));
                }
                if ($sources === '') {
                    return $match[0];
                }
                return '<picture>' . $sources . $match[0] . '</picture>';
            },
            $protected
        );
        if ($rewritten === null) {
            return $html;
        }

        return str_replace(' data-hyperion-skip-picture', '', $rewritten);
    }

    /**
     * One `<source>`: the resized variants with `sizes` when they exist, the
     * full size companion alone otherwise.
     */
    private function source(string $src, FormatInterface $format, string $companionUrl): string
    {
        $srcset = $this->imageConfig->getSrcset($src, $format);
        if ($srcset === '') {
            return '<source type="' . $format->getMimeType() . '" srcset="'
                . htmlspecialchars($companionUrl, ENT_QUOTES, 'UTF-8') . '">';
        }

        return '<source type="' . $format->getMimeType() . '" srcset="'
            . htmlspecialchars($srcset, ENT_QUOTES, 'UTF-8') . '" sizes="'
            . htmlspecialchars($this->imageConfig->getSizes($src), ENT_QUOTES, 'UTF-8') . '">';
    }

    /**
     * `fetchpriority="high"` on the first image of the output: on a CMS page
     * it is the hero banner, the usual largest contentful paint. Without the
     * hint the browser queues it behind the stylesheet and the module
     * preloads. The first image takes it also when an earlier pass (a widget
     * or block rendered inside the page) already wrapped it in a `<picture>`.
     * A lazy first image keeps its attributes, and content where any image
     * sets its own `fetchpriority` is left as the merchant wrote it: the hint
     * then goes to no image of the output.
     */
    private function addPriorityHint(string $html): string
    {
        if (preg_match('/<img\b[^>]*\bfetchpriority\s*=/i', $html)
            || !preg_match('/<img\b([^>]*)>/i', $html, $match, PREG_OFFSET_CAPTURE)
        ) {
            return $html;
        }
        $attrs = $match[1][0];
        if (preg_match('/\b(fetchpriority\s*=|loading\s*=\s*(["\']?)lazy\2)/i', $attrs)) {
            return $html;
        }
        $end = str_ends_with($attrs, '/') ? ' /' : '';
        $attrs = $end === '' ? $attrs : rtrim(substr($attrs, 0, -1));
        $tag = '<img' . rtrim($attrs) . ' fetchpriority="high"' . $end . '>';

        return substr_replace($html, $tag, $match[0][1], strlen($match[0][0]));
    }

    /**
     * `width` and `height` for the local images that carry neither (no layout shift):
     * the browser reserves the box from the attributes and the content around
     * the image never moves when it loads. The theme's `img { height: auto;
     * max-width: 100% }` keeps the attributes to the aspect ratio only.
     */
    private function addIntrinsicSizes(string $html): string
    {
        $result = preg_replace_callback(
            '/<img\b([^>]*)>/i',
            function (array $match): string {
                $attrs = $match[1];
                if (preg_match('/\b(width|height)\s*=/i', $attrs)) {
                    return $match[0];
                }
                if (!preg_match('/\bsrc\s*=\s*(["\'])(.+?)\1/is', $attrs, $srcMatch)) {
                    return $match[0];
                }
                $size = $this->imageConfig->getIntrinsicSize(html_entity_decode($srcMatch[2], ENT_QUOTES, 'UTF-8'));
                if ($size === null) {
                    return $match[0];
                }
                $end = str_ends_with($attrs, '/') ? ' /' : '';
                $attrs = $end === '' ? $attrs : rtrim(substr($attrs, 0, -1));

                return '<img' . rtrim($attrs) . ' width="' . $size[0] . '" height="' . $size[1] . '"' . $end . '>';
            },
            $html
        );

        return $result ?? $html;
    }
}
