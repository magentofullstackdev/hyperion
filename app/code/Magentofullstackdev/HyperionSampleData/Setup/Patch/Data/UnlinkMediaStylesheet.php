<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Setup\Patch\Data;

use Magento\Framework\Setup\Patch\DataPatchInterface;
use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheetCleanup;

/**
 * Removes the `{{MEDIA_URL}}styles.css` link from the design configuration
 * of the Hyperion store views and gives `pub/media/styles.css` back when it
 * holds the module's copy of the sample content styles
 * (Model\MediaStylesheetCleanup): those store views load the sheet as a
 * static view file of the module, on the sample content pages only. Store
 * views on another theme keep their link. Setup\RecurringData repeats the
 * same idempotent step on every setup:upgrade, so a store view assigned to
 * Hyperion after this patch ran gets its rows cleaned at the next one; its
 * pages never print the link in the meantime
 * (Plugin\Framework\View\Page\ConfigPlugin).
 */
class UnlinkMediaStylesheet implements DataPatchInterface
{
    /**
     * @param MediaStylesheetCleanup $cleanup
     */
    public function __construct(private readonly MediaStylesheetCleanup $cleanup)
    {
    }

    /**
     * @inheritDoc
     */
    public function apply(): self
    {
        $this->cleanup->run();

        return $this;
    }

    /**
     * @inheritDoc
     */
    public static function getDependencies(): array
    {
        return [];
    }

    /**
     * @inheritDoc
     */
    public function getAliases(): array
    {
        return [];
    }
}
