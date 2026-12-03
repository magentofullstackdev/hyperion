<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Model;

use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\Filesystem;

/**
 * The Luma sample data stylesheet `pub/media/styles.css`, which the sample
 * data links from `design/head/includes` on every page.
 *
 * The 0.9.0-beta.8 release of this module wrote its sample content sheet
 * over that file (recognized by MODULE_COPY_MARKER) and kept the Luma
 * original as `styles.css.luma.bak`. The sheet ships as a static view file
 * of the module, so `neutralize()` gives the media file back: the Luma
 * original when its copy is there, else a sheet without rules, and the
 * latter only while no store view links the file (a store view on another
 * theme keeps the copy it was served).
 *
 * `kind()` tells the sample data file, the module's copy and the sheet
 * without rules from a stylesheet of the merchant kept under the same name,
 * which nothing here ever changes.
 */
class MediaStylesheet
{
    public const FILE = 'styles.css';
    public const BACKUP_FILE = 'styles.css.luma.bak';

    /** The first line of the copy the module wrote into the media file. */
    public const MODULE_COPY_MARKER = 'Hyperion: replaces the Luma sample data stylesheet';
    /** The first line of the sheet without rules that neutralize() writes. */
    public const EMPTY_SHEET_MARKER = 'Hyperion sample data: this stylesheet is intentionally empty.';
    public const EMPTY_SHEET = '/* ' . self::EMPTY_SHEET_MARKER . ' The sample content styles of the Hyperion theme'
        . ' are served by Magentofullstackdev_HyperionSampleData (css/sample-content.css). */' . "\n";

    public const KIND_MISSING = 'missing';
    public const KIND_LUMA = 'luma';
    public const KIND_MODULE_COPY = 'module_copy';
    public const KIND_EMPTY_SHEET = 'empty_sheet';
    public const KIND_OTHER = 'other';

    /**
     * Selectors of the two sample data fixtures that end up in the media
     * file (Magento_CmsSampleData and Magento_ThemeSampleData
     * fixtures/styles.css, two from each): the file is the sample one when
     * it carries at least REQUIRED_SIGNATURES of them.
     */
    private const SIGNATURES = [
        '.block-promo-wrapper .block-promo',
        '.privacy-policy .block-collapsible-nav',
        '.contact-info-number',
        '._rwd_width_float',
    ];
    private const REQUIRED_SIGNATURES = 2;

    /**
     * @param Filesystem $filesystem
     */
    public function __construct(private readonly Filesystem $filesystem)
    {
    }

    /**
     * What pub/media/styles.css holds: one of the KIND_* constants.
     *
     * @return string
     */
    public function kind(): string
    {
        $media = $this->filesystem->getDirectoryRead(DirectoryList::MEDIA);
        if (!$media->isFile(self::FILE)) {
            return self::KIND_MISSING;
        }

        return $this->kindOf((string) $media->readFile(self::FILE));
    }

    /**
     * Whether the file is one the Luma sample data or this module wrote, or there is none.
     *
     * A link to such a file is never wanted on a Hyperion store view.
     *
     * @return bool
     */
    public function isSampleFile(): bool
    {
        return $this->kind() !== self::KIND_OTHER;
    }

    /**
     * Replaces the module's copy in pub/media/styles.css: with the Luma original when its copy is there (the copy
     * is moved back), else with a sheet without rules while no store view links the file. Any other file is left
     * as it is.
     *
     * @param bool $stillLinked whether a store view still links the file
     * @return bool true when the file was written
     */
    public function neutralize(bool $stillLinked): bool
    {
        $media = $this->filesystem->getDirectoryWrite(DirectoryList::MEDIA);
        if (!$media->isFile(self::FILE)
            || $this->kindOf((string) $media->readFile(self::FILE)) !== self::KIND_MODULE_COPY
        ) {
            return false;
        }
        if ($media->isFile(self::BACKUP_FILE)
            && $this->kindOf((string) $media->readFile(self::BACKUP_FILE)) === self::KIND_LUMA
        ) {
            $media->renameFile(self::BACKUP_FILE, self::FILE);
            return true;
        }
        if ($stillLinked) {
            return false;
        }
        $media->writeFile(self::FILE, self::EMPTY_SHEET);

        return true;
    }

    /**
     * The KIND_* constant of a stylesheet's content.
     *
     * @param string $css
     * @return string
     */
    private function kindOf(string $css): string
    {
        if (str_contains($css, self::MODULE_COPY_MARKER)) {
            return self::KIND_MODULE_COPY;
        }
        if (str_contains($css, self::EMPTY_SHEET_MARKER)) {
            return self::KIND_EMPTY_SHEET;
        }
        $found = 0;
        foreach (self::SIGNATURES as $signature) {
            if (str_contains($css, $signature)) {
                $found++;
            }
        }

        return $found >= self::REQUIRED_SIGNATURES ? self::KIND_LUMA : self::KIND_OTHER;
    }
}
