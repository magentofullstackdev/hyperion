<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\ViewModel;

use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\View\Element\Block\ArgumentInterface;

/**
 * Tells the product page whether the optional MageOS_ShoppingFeed module is enabled.
 *
 * The feed's variant links name the options of a configurable product in the URL. With the
 * module enabled the swatches also accept its query form (`preselect-from-url`); without it
 * the product page prints exactly the markup it printed before. The answer is the same for
 * every visitor, so the cached page stays valid.
 *
 * @api
 */
class ShoppingFeed implements ArgumentInterface
{
    private const MODULE_NAME = 'MageOS_ShoppingFeed';

    public function __construct(
        private readonly ModuleManager $moduleManager
    ) {
    }

    public function isEnabled(): bool
    {
        return $this->moduleManager->isEnabled(self::MODULE_NAME);
    }
}
