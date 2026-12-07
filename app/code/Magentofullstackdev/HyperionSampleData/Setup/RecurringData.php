<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Setup;

use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheetCleanup;
use Magentofullstackdev\HyperionSampleData\Model\SampleProducts;
use Magentofullstackdev\HyperionSampleData\Model\WidgetThemeRebinder;
use Magento\Framework\Setup\InstallDataInterface;
use Magento\Framework\Setup\ModuleContextInterface;
use Magento\Framework\Setup\ModuleDataSetupInterface;
use Psr\Log\LoggerInterface;

/**
 * Runs on every `bin/magento setup:upgrade`, after all module data patches.
 *
 * A recurring script was chosen over a one-shot data patch on purpose:
 * the Luma sample data can be installed (or re-installed) after this
 * module, and Magento only registers themes during setup:upgrade, so a
 * patch that ran once before the Hyperion theme or the sample data existed
 * would silently do nothing forever. Every step is idempotent and limited
 * to what the sample data created (see the model classes), so re-running
 * it changes nothing once the sample content is on Hyperion.
 */
class RecurringData implements InstallDataInterface
{
    /**
     * @param WidgetThemeRebinder $rebinder
     * @param MediaStylesheetCleanup $stylesheetCleanup
     * @param LoggerInterface $logger
     * @param SampleProducts $sampleProducts
     */
    public function __construct(
        private readonly WidgetThemeRebinder $rebinder,
        private readonly MediaStylesheetCleanup $stylesheetCleanup,
        private readonly LoggerInterface $logger,
        private readonly SampleProducts $sampleProducts
    ) {
    }

    /**
     * @inheritDoc
     */
    public function install(ModuleDataSetupInterface $setup, ModuleContextInterface $context): void
    {
        try {
            $this->rebinder->rebind($setup);
        } catch (\Throwable $e) {
            $this->logger->error('HyperionSampleData: widgets not rebound -- ' . $e->getMessage());
        }
        // Takes the Luma sample data stylesheet link out of the stored configuration of the Hyperion store views
        // (the pages already leave it out at render time); logs and never throws.
        $this->stylesheetCleanup->run();
        // Completes the sample products when the sample catalog arrived after the data patches ran.
        $this->sampleProducts->create();
    }
}
