<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalogMode\Test\Unit\Observer;

use Magento\Framework\Event;
use Magento\Framework\Event\Observer;
use Magento\Framework\Exception\LocalizedException;
use Magento\Quote\Model\Quote;
use Magentofullstackdev\HyperionCatalogMode\Model\Config;
use Magentofullstackdev\HyperionCatalogMode\Model\GroupPolicy;
use Magentofullstackdev\HyperionCatalogMode\Observer\QuoteSubmitGuard;
use PHPUnit\Framework\MockObject\Stub;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCatalogMode\Observer\QuoteSubmitGuard
 */
class QuoteSubmitGuardTest extends TestCase
{
    /** @var Config&Stub */
    private Config $config;

    protected function setUp(): void
    {
        $this->config = $this->createStub(Config::class);
    }

    private function guard(?LoggerInterface $logger = null): QuoteSubmitGuard
    {
        return new QuoteSubmitGuard(
            new GroupPolicy($this->config),
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }

    /**
     * The event of the order submission, with a quote of the given group and customer.
     */
    private function submission(int $groupId, ?int $customerId): Observer
    {
        $quote = $this->createStub(Quote::class);
        $quote->method('getCustomerGroupId')->willReturn($groupId);
        $quote->method('getData')->willReturnCallback(
            static fn (string $key = '') => $key === 'customer_id' ? $customerId : null
        );

        return new Observer(['event' => new Event(['quote' => $quote, 'order' => new \stdClass()])]);
    }

    /**
     * @param bool $enabled
     * @param int[] $allowedGroups
     */
    private function catalogMode(bool $enabled, array $allowedGroups): void
    {
        $this->config->method('isEnabled')->willReturn($enabled);
        $this->config->method('getAllowedGroupIds')->willReturn($allowedGroups);
    }

    public function testAGuestQuoteIsRefusedWhenGuestsMayNotBuy(): void
    {
        $this->catalogMode(true, [1]);

        $this->expectException(LocalizedException::class);
        $this->expectExceptionMessage('Please log in to purchase items.');
        $this->guard()->execute($this->submission(0, null));
    }

    public function testACustomerQuoteOfARestrictedGroupIsRefusedWithTheAccountMessage(): void
    {
        $this->catalogMode(true, [1]);

        $this->expectException(LocalizedException::class);
        $this->expectExceptionMessage('Your account is not allowed to purchase items.');
        $this->guard()->execute($this->submission(3, 42));
    }

    public function testAQuoteOfAnAllowedGroupPasses(): void
    {
        $this->catalogMode(true, [1]);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::never())->method('error');

        $this->guard($logger)->execute($this->submission(1, 42));
    }

    public function testNothingIsRefusedWhileCatalogModeIsOff(): void
    {
        $this->catalogMode(false, []);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::never())->method('error');

        $this->guard($logger)->execute($this->submission(0, null));
    }

    public function testAnEventWithoutAQuoteIsIgnored(): void
    {
        $this->catalogMode(true, []);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::never())->method('error');

        $this->guard($logger)->execute(new Observer(['event' => new Event([])]));
    }

    public function testAFailingCheckLetsTheOrderThroughWithALogLine(): void
    {
        $this->config->method('isEnabled')->willThrowException(new \RuntimeException('config gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('config gone'));

        $this->guard($logger)->execute($this->submission(0, null));
    }
}
