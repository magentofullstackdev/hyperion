<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Model;

/**
 * The `<link>` the Luma sample data puts in `design/head/includes` to load
 * `pub/media/styles.css` (see MediaStylesheet):
 *
 *   <link  rel="stylesheet" type="text/css"  media="all" href="{{MEDIA_URL}}styles.css" />
 *
 * `remove()` is the one definition of "the includes without that link",
 * shared by the configuration cleanup (MediaStylesheetUnlinker) and the
 * render time filter (Plugin\Framework\View\Page\ConfigPlugin). Any other
 * include, a link to another media file included, is kept byte for byte.
 */
class MediaStylesheetLink
{
    /** The placeholder the sample data writes; Magento_ThemeSampleData replaces it with the media URL at render. */
    public const MEDIA_URL_PLACEHOLDER = '{{MEDIA_URL}}';

    /**
     * The includes without the links to pub/media/styles.css, each removed with the white space before it.
     *
     * The link is matched with the placeholder and, when a media base URL is given, with the placeholder already
     * replaced by that URL. The value is returned as it is when the expression fails.
     *
     * @param string $includes
     * @param string $mediaBaseUrl the URL the placeholder stands for, empty to match the placeholder only
     * @return string
     */
    public function remove(string $includes, string $mediaBaseUrl = ''): string
    {
        $sources = [preg_quote(self::MEDIA_URL_PLACEHOLDER, '/')];
        if ($mediaBaseUrl !== '') {
            $sources[] = preg_quote($mediaBaseUrl, '/');
        }
        $pattern = '/\s*<link\b[^>]*(?:' . implode('|', $sources) . ')'
            . preg_quote(MediaStylesheet::FILE, '/') . '(?![\w.-])[^>]*>/i';

        return preg_replace($pattern, '', $includes) ?? $includes;
    }
}
