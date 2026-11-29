<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Setup\Patch\Data;

use Magento\Framework\Setup\Patch\DataPatchInterface;
use Magentofullstackdev\HyperionSampleData\Model\LumaStylesheetLinker;
use Psr\Log\LoggerInterface;

/**
 * Links the sample content stylesheet (`pub/media/styles.css`, written by
 * Model\LumaStylesheetReplacer) from the design configuration of the
 * Hyperion store views where the link is missing (Model\LumaStylesheetLinker).
 * The patch runs once: a link removed in the admin later stays removed.
 */
class LinkLumaStylesheet implements DataPatchInterface
{
    public function __construct(
        private readonly LumaStylesheetLinker $linker,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @inheritDoc
     */
    public function apply(): self
    {
        try {
            $rows = $this->linker->link();
            if ($rows > 0) {
                $this->logger->info(
                    'HyperionSampleData: linked styles.css from design/head/includes (' . $rows . ' scope rows).'
                );
            }
        } catch (\Throwable $e) {
            $this->logger->error('HyperionSampleData: the styles.css link was not added: ' . $e->getMessage());
        }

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
