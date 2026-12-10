<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\ViewModel;

use Magento\Framework\Module\Manager as ModuleManager;
use Magentofullstackdev\HyperionCatalog\ViewModel\ShoppingFeed;
use PHPUnit\Framework\TestCase;

class ShoppingFeedTest extends TestCase
{
    public function testFollowsTheModuleState(): void
    {
        $enabled = false;
        $asked = [];
        $moduleManager = $this->createStub(ModuleManager::class);
        $moduleManager->method('isEnabled')->willReturnCallback(
            function (string $module) use (&$enabled, &$asked): bool {
                $asked[] = $module;
                return $enabled;
            }
        );
        $viewModel = new ShoppingFeed($moduleManager);

        $this->assertFalse($viewModel->isEnabled(), 'module absent or disabled');
        $enabled = true;
        $this->assertTrue($viewModel->isEnabled(), 'module enabled');
        $this->assertSame(['MageOS_ShoppingFeed', 'MageOS_ShoppingFeed'], $asked);
    }
}
