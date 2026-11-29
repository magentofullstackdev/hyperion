<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Model;

use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\Filesystem;
use Magento\Framework\Filesystem\Driver\File as FileDriver;
use Magento\Framework\Module\Dir\Reader as ModuleDirReader;
use Psr\Log\LoggerInterface;

/**
 * Writes the module's sample content stylesheet
 * (`view/frontend/web/css/source/luma-sample.css`) over the Luma sample data
 * stylesheet `pub/media/styles.css`, which the sample data links through
 * design/head/includes. Luma's file lays the sample CMS content out with
 * floats and fixed widths that fight the Hyperion theme; the module's sheet
 * styles the same content (promo grid, content headings, category menus,
 * the sample privacy policy page) with the theme tokens.
 *
 * Only the sample data file or a copy this class wrote is replaced: the Luma
 * file is recognized by its selectors (SIGNATURES), a copy written here by
 * the marker comment the sheet starts with, so a stylesheet a merchant keeps
 * under the same name is left alone. The Luma original is copied to
 * `styles.css.luma.bak` next to it before the first write. Idempotent: a
 * media file equal to the module's sheet is not written again, and a store
 * without the file (no sample data) is not touched. A copy written by an
 * earlier version of the module is brought up to date.
 */
class LumaStylesheetReplacer
{
    public const MEDIA_FILE = 'styles.css';
    public const BACKUP_FILE = 'styles.css.luma.bak';
    public const MARKER = 'Hyperion: replaces the Luma sample data stylesheet';
    /** The sheet, relative to the module directory. */
    public const SHEET = 'view/frontend/web/css/source/luma-sample.css';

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
    private const MODULE = 'Magentofullstackdev_HyperionSampleData';

    public function __construct(
        private readonly Filesystem $filesystem,
        private readonly ModuleDirReader $moduleDirReader,
        private readonly FileDriver $fileDriver,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @return bool true when the file was written
     */
    public function replace(): bool
    {
        $media = $this->filesystem->getDirectoryWrite(DirectoryList::MEDIA);
        if (!$media->isFile(self::MEDIA_FILE)) {
            return false;
        }
        $current = (string) $media->readFile(self::MEDIA_FILE);
        $sheet = (string) $this->fileDriver->fileGetContents(
            $this->moduleDirReader->getModuleDir('', self::MODULE) . '/' . self::SHEET
        );
        if ($sheet === '' || $current === $sheet) {
            return false;
        }
        $ours = str_contains($current, self::MARKER);
        if (!$ours && !$this->isLumaSampleStylesheet($current)) {
            $this->logger->info(
                'HyperionSampleData: pub/media/styles.css is not the Luma sample data stylesheet, left as it is.'
            );
            return false;
        }
        if (!$ours && !$media->isFile(self::BACKUP_FILE)) {
            $media->copyFile(self::MEDIA_FILE, self::BACKUP_FILE);
        }
        $media->writeFile(self::MEDIA_FILE, $sheet);
        return true;
    }

    private function isLumaSampleStylesheet(string $css): bool
    {
        $found = 0;
        foreach (self::SIGNATURES as $signature) {
            if (str_contains($css, $signature)) {
                $found++;
            }
        }

        return $found >= self::REQUIRED_SIGNATURES;
    }
}
