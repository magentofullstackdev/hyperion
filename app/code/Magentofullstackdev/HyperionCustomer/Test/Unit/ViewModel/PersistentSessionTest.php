<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCustomer\Test\Unit\ViewModel;

use Magento\Customer\Api\CustomerRepositoryInterface;
use Magento\Customer\Api\Data\CustomerInterface;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\UrlInterface;
use Magentofullstackdev\HyperionCustomer\ViewModel\PersistentSession;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCustomer\ViewModel\PersistentSession
 */
class PersistentSessionTest extends TestCase
{
    protected function setUp(): void
    {
        if (!class_exists('Magento\Persistent\Helper\Session')) {
            self::markTestSkipped('Magento_Persistent is not installed.');
        }
    }

    private function helper(bool $persistent): object
    {
        return new class ($persistent) {
            /**
             * @param bool $persistent
             */
            public function __construct(private readonly bool $persistent)
            {
            }

            /**
             * @return bool
             */
            public function isPersistent(): bool
            {
                return $this->persistent;
            }

            /**
             * @return object
             */
            public function getSession(): object
            {
                return new class {
                    /**
                     * @return string
                     */
                    public function getCustomerId(): string
                    {
                        return '7';
                    }
                };
            }
        };
    }

    private function viewModel(
        bool $persistent,
        bool $loggedIn = false,
        bool $moduleEnabled = true,
        ?CustomerRepositoryInterface $repository = null,
        ?LoggerInterface $logger = null,
        ?ObjectManagerInterface $objectManager = null
    ): PersistentSession {
        $moduleManager = $this->createStub(ModuleManager::class);
        $moduleManager->method('isEnabled')->willReturn($moduleEnabled);
        if ($objectManager === null) {
            $objectManager = $this->createStub(ObjectManagerInterface::class);
            $objectManager->method('get')->willReturn($this->helper($persistent));
        }
        $session = $this->createStub(CustomerSession::class);
        $session->method('isLoggedIn')->willReturn($loggedIn);
        if ($repository === null) {
            $customer = $this->createStub(CustomerInterface::class);
            $customer->method('getFirstname')->willReturn(' Veronica ');
            $customer->method('getLastname')->willReturn('Costello');
            $repository = $this->createStub(CustomerRepositoryInterface::class);
            $repository->method('getById')->willReturn($customer);
        }
        $urlBuilder = $this->createStub(UrlInterface::class);
        $urlBuilder->method('getUrl')->willReturnCallback(static fn (string $route): string => 'https://store.test/' . $route);

        return new PersistentSession(
            $moduleManager,
            $objectManager,
            $session,
            $repository,
            $urlBuilder,
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }

    public function testARememberedVisitorIsGreetedByTheFirstNameOnly(): void
    {
        $viewModel = $this->viewModel(true);

        self::assertTrue($viewModel->isPersistent());
        self::assertSame('Veronica', $viewModel->getCustomerName());
        self::assertSame('https://store.test/persistent/index/unsetCookie', $viewModel->getNotYouUrl());
    }

    public function testASignedInCustomerAndAGuestAreNotRemembered(): void
    {
        foreach ([$this->viewModel(true, loggedIn: true), $this->viewModel(false)] as $viewModel) {
            self::assertFalse($viewModel->isPersistent());
            self::assertSame('', $viewModel->getCustomerName());
        }
    }

    public function testWithoutThePersistentModuleNothingIsResolved(): void
    {
        $objectManager = $this->createMock(ObjectManagerInterface::class);
        $objectManager->expects(self::never())->method('get');

        self::assertFalse($this->viewModel(true, moduleEnabled: false, objectManager: $objectManager)->isPersistent());
    }

    public function testAnUnreadableSessionCountsAsAGuestAndIsLogged(): void
    {
        $objectManager = $this->createStub(ObjectManagerInterface::class);
        $objectManager->method('get')->willThrowException(new \RuntimeException('no session'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        self::assertFalse($this->viewModel(true, logger: $logger, objectManager: $objectManager)->isPersistent());
    }

    public function testAnUnreadableCustomerLeavesTheNameEmptyAndIsLogged(): void
    {
        $repository = $this->createStub(CustomerRepositoryInterface::class);
        $repository->method('getById')->willThrowException(new \RuntimeException('no customer'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        $viewModel = $this->viewModel(true, repository: $repository, logger: $logger);

        self::assertTrue($viewModel->isPersistent());
        self::assertSame('', $viewModel->getCustomerName());
    }
}
