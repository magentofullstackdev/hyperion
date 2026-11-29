<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Observer;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Event\Observer;
use Magento\Framework\View\Page\Config as PageConfig;
use Magento\Store\Model\ScopeInterface;
use Magentofullstackdev\HyperionCore\Observer\AddMotionBodyClass;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The storefront body carries the class of the tile to product page
 * transition only while the store has the setting on.
 */
class AddMotionBodyClassTest extends TestCase
{
    public function testTheBodyClassIsAddedWhileTheSettingIsOn(): void
    {
        $pageConfig = $this->createMock(PageConfig::class);
        $pageConfig->expects(self::once())->method('addBodyClass')->with('hyperion-vt-product');

        $this->observer($this->config(true), $pageConfig)->execute(new Observer());
    }

    public function testTheBodyLacksTheClassWhileTheSettingIsOff(): void
    {
        $pageConfig = $this->createMock(PageConfig::class);
        $pageConfig->expects(self::never())->method('addBodyClass');

        $this->observer($this->config(false), $pageConfig)->execute(new Observer());
    }

    public function testTheSettingIsReadForTheStoreView(): void
    {
        $config = $this->createMock(ScopeConfigInterface::class);
        $config->expects(self::once())
            ->method('isSetFlag')
            ->with('hyperion/performance/product_transition', ScopeInterface::SCOPE_STORE)
            ->willReturn(true);

        $this->observer($config, $this->createStub(PageConfig::class))->execute(new Observer());
    }

    public function testAFailureIsLoggedAndThePageRenders(): void
    {
        $config = $this->createStub(ScopeConfigInterface::class);
        $config->method('isSetFlag')->willThrowException(new \RuntimeException('config storage down'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('config storage down'));

        $this->observer($config, $this->createStub(PageConfig::class), $logger)->execute(new Observer());
    }

    private function config(bool $enabled): ScopeConfigInterface
    {
        $config = $this->createStub(ScopeConfigInterface::class);
        $config->method('isSetFlag')->willReturn($enabled);

        return $config;
    }

    private function observer(
        ScopeConfigInterface $config,
        PageConfig $pageConfig,
        ?LoggerInterface $logger = null
    ): AddMotionBodyClass {
        return new AddMotionBodyClass($config, $pageConfig, $logger ?? $this->createStub(LoggerInterface::class));
    }
}
