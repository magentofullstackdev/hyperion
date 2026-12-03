<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Model;

use Psr\Log\LoggerInterface;

/**
 * Keeps the Luma sample data stylesheet `pub/media/styles.css` off the
 * Hyperion store views, which load the module's sample content sheet
 * through layout instead: the `{{MEDIA_URL}}styles.css` link leaves their
 * `design/head/includes` (MediaStylesheetUnlinker), then the module's copy
 * in the media file is given back (MediaStylesheet::neutralize()).
 *
 * Nothing changes while the media file is a stylesheet of the merchant.
 * Idempotent: the data patch Setup\Patch\Data\UnlinkMediaStylesheet runs it
 * once, Setup\RecurringData on every setup:upgrade (the sample data can be
 * installed after this module, and its installer links the file for every
 * store view). A failure is logged and never stops setup:upgrade.
 */
class MediaStylesheetCleanup
{
    /**
     * @param MediaStylesheet $mediaStylesheet
     * @param MediaStylesheetUnlinker $unlinker
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly MediaStylesheet $mediaStylesheet,
        private readonly MediaStylesheetUnlinker $unlinker,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Removes the link for the Hyperion store views and gives the media file back.
     *
     * @return void
     */
    public function run(): void
    {
        try {
            if (!$this->mediaStylesheet->isSampleFile()) {
                $this->logger->info(
                    'HyperionSampleData: pub/media/styles.css is not the Luma sample data stylesheet,'
                    . ' it and its links are left as they are.'
                );
                return;
            }
            $rows = $this->unlinker->unlink();
            if ($rows > 0) {
                $this->logger->info(sprintf(
                    'HyperionSampleData: removed the styles.css link from %s for the Hyperion store views'
                    . ' (%d scope rows).',
                    MediaStylesheetUnlinker::PATH,
                    $rows
                ));
            }
            if ($this->mediaStylesheet->neutralize($this->unlinker->isLinkedAnywhere())) {
                $this->logger->info(
                    'HyperionSampleData: pub/media/styles.css no longer holds the sample content styles of the module.'
                );
            }
        } catch (\Throwable $e) {
            $this->logger->error('HyperionSampleData: the media stylesheet was not cleaned up: ' . $e->getMessage());
        }
    }
}
