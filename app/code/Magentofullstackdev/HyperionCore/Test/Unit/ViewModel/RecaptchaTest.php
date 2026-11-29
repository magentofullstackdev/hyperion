<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\ViewModel;

use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManagerInterface;
use Magentofullstackdev\HyperionCore\ViewModel\Recaptcha;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The reCAPTCHA read model: the optional Magento_ReCaptchaUi services are
 * resolved by name only while the module is enabled.
 *
 * @covers \Magentofullstackdev\HyperionCore\ViewModel\Recaptcha
 */
class RecaptchaTest extends TestCase
{
    public function testWithoutTheModuleNoFormHasARecaptchaAndNoServiceIsResolved(): void
    {
        $objectManager = $this->createMock(ObjectManagerInterface::class);
        $objectManager->expects(self::never())->method('get');

        $viewModel = new Recaptcha(
            $this->moduleManager(false),
            $objectManager,
            $this->createStub(LoggerInterface::class)
        );

        self::assertFalse($viewModel->isEnabledFor('customer_login'));
        self::assertSame('', $viewModel->getTypeFor('customer_login'));
        self::assertSame([], $viewModel->getUiConfig('customer_login'));
        self::assertSame([], $viewModel->getClientConfig('customer_login'));
    }

    public function testWithTheModuleTheClientConfigComesFromItsResolvers(): void
    {
        $viewModel = new Recaptcha(
            $this->moduleManager(true),
            $this->objectManager(['customer_login' => true]),
            $this->createStub(LoggerInterface::class)
        );

        self::assertTrue($viewModel->isEnabledFor('customer_login'));
        self::assertSame('invisible', $viewModel->getTypeFor('customer_login'));
        self::assertSame(
            [
                'siteKey' => 'site-key',
                'type' => 'v2-invisible',
                'action' => 'customer_login',
                'badge' => 'inline',
                'theme' => 'light',
                'size' => 'invisible',
                'hl' => '',
            ],
            $viewModel->getClientConfig('customer_login')
        );
    }

    public function testAFormWithoutRecaptchaHasNoClientConfig(): void
    {
        $viewModel = new Recaptcha(
            $this->moduleManager(true),
            $this->objectManager(['customer_login' => true]),
            $this->createStub(LoggerInterface::class)
        );

        self::assertFalse($viewModel->isEnabledFor('contact'));
        self::assertSame([], $viewModel->getClientConfig('contact'));
    }

    public function testAFailingResolverIsLoggedAndAnswersNoRecaptcha(): void
    {
        $objectManager = $this->createStub(ObjectManagerInterface::class);
        $objectManager->method('get')->willThrowException(new \RuntimeException('Broken configuration'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('isEnabledFor(contact)'));

        $viewModel = new Recaptcha($this->moduleManager(true), $objectManager, $logger);

        self::assertSame([], $viewModel->getClientConfig('contact'));
    }

    private function moduleManager(bool $enabled): ModuleManager
    {
        $moduleManager = $this->createStub(ModuleManager::class);
        $moduleManager->method('isEnabled')->willReturnCallback(
            static fn(string $module): bool => $enabled && $module === 'Magento_ReCaptchaUi'
        );

        return $moduleManager;
    }

    /**
     * An object manager that answers the three resolvers by interface name.
     *
     * @param array<string, bool> $enabledForms
     */
    private function objectManager(array $enabledForms): ObjectManagerInterface
    {
        $services = [
            'Magento\ReCaptchaUi\Model\IsCaptchaEnabledInterface' => new class ($enabledForms) {
                /** @param array<string, bool> $forms */
                public function __construct(private readonly array $forms)
                {
                }

                public function isCaptchaEnabledFor(string $key): bool
                {
                    return $this->forms[$key] ?? false;
                }
            },
            'Magento\ReCaptchaUi\Model\CaptchaTypeResolverInterface' => new class {
                public function getCaptchaTypeFor(string $key): ?string
                {
                    return 'invisible';
                }
            },
            'Magento\ReCaptchaUi\Model\UiConfigResolverInterface' => new class {
                /** @return array<string, mixed> */
                public function get(string $key): array
                {
                    return ['rendering' => ['sitekey' => 'site-key', 'badge' => 'inline', 'size' => 'invisible']];
                }
            },
        ];
        $objectManager = $this->createStub(ObjectManagerInterface::class);
        $objectManager->method('get')->willReturnCallback(
            static fn(string $type): object => $services[$type] ?? throw new \LogicException('Unexpected ' . $type)
        );

        return $objectManager;
    }
}
