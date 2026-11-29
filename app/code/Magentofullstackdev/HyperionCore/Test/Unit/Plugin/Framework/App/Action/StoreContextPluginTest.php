<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Framework\App\Action;

use Magento\Framework\App\ActionInterface;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Session\Generic as Session;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Plugin\Framework\App\Action\StoreContextPlugin;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The store and currency values of the HTTP context, with the default each one
 * is compared to (the vary string leaves a value out when it equals its default).
 */
class StoreContextPluginTest extends TestCase
{
    /** @var array<string, array{0: mixed, 1: mixed}> */
    private array $values = [];

    public function testAStoreCodeInTheUrlMakesTheStoreItsOwnDefault(): void
    {
        $current = $this->store('fr', 'EUR', true);
        $manager = $this->storeManager($current, ['fr' => $current], $this->store('default', 'USD'));

        $this->plugin($manager, null)->beforeExecute($this->createStub(ActionInterface::class));

        self::assertSame(['fr', 'fr'], $this->values[StoreManagerInterface::CONTEXT_STORE]);
        self::assertSame(['EUR', 'EUR'], $this->values[HttpContext::CONTEXT_CURRENCY]);
    }

    public function testAStoreRunCodeIsTheDefaultOfTheEntryPoint(): void
    {
        $current = $this->store('fr', 'EUR');
        $entry = $this->store('de', 'CHF');
        $manager = $this->storeManager($current, ['de' => $entry], $this->store('default', 'USD'));

        $this->plugin($manager, null, ['MAGE_RUN_TYPE' => 'store', 'MAGE_RUN_CODE' => 'de'])
            ->beforeExecute($this->createStub(ActionInterface::class));

        self::assertSame(['fr', 'de'], $this->values[StoreManagerInterface::CONTEXT_STORE]);
        self::assertSame(['EUR', 'CHF'], $this->values[HttpContext::CONTEXT_CURRENCY]);
    }

    public function testOtherwiseTheDefaultStoreViewIsTheDefault(): void
    {
        $current = $this->store('fr', 'EUR');
        $default = $this->store('default', 'USD');
        $manager = $this->storeManager($current, ['default' => $default], $default);

        $this->plugin($manager, 'GBP', ['MAGE_RUN_TYPE' => 'website', 'MAGE_RUN_CODE' => 'base'])
            ->beforeExecute($this->createStub(ActionInterface::class));

        self::assertSame(['fr', 'default'], $this->values[StoreManagerInterface::CONTEXT_STORE]);
        self::assertSame(['GBP', 'USD'], $this->values[HttpContext::CONTEXT_CURRENCY]);
    }

    public function testAContextAlreadySetIsLeftAlone(): void
    {
        $context = $this->createMock(HttpContext::class);
        $context->expects(self::once())->method('getValue')->willReturn('fr');
        $context->expects(self::never())->method('setValue');

        $plugin = new StoreContextPlugin(
            $context,
            $this->createStub(StoreManagerInterface::class),
            $this->createStub(Session::class),
            $this->createStub(HttpRequest::class),
            $this->createStub(LoggerInterface::class)
        );

        $plugin->beforeExecute($this->createStub(ActionInterface::class));
    }

    /**
     * @param array<string, string> $server
     */
    private function plugin(StoreManagerInterface $manager, ?string $sessionCurrency, array $server = []): StoreContextPlugin
    {
        $context = $this->createStub(HttpContext::class);
        $context->method('getValue')->willReturn(null);
        $context->method('setValue')->willReturnCallback(
            function (string $name, $value, $default) use ($context) {
                $this->values[$name] = [$value, $default];
                return $context;
            }
        );
        $session = $this->createStub(Session::class);
        $session->method('getData')->willReturn($sessionCurrency);
        $request = $this->createStub(HttpRequest::class);
        $request->method('getServerValue')->willReturnCallback(
            static fn (string $name) => $server[$name] ?? null
        );

        return new StoreContextPlugin($context, $manager, $session, $request, $this->createStub(LoggerInterface::class));
    }

    /**
     * @param array<string, Store> $byCode
     */
    private function storeManager(Store $current, array $byCode, Store $defaultView): StoreManagerInterface
    {
        $manager = $this->createStub(StoreManagerInterface::class);
        $manager->method('getStore')->willReturnCallback(
            static fn ($code = null) => $code === null ? $current : ($byCode[$code] ?? $current)
        );
        $manager->method('getDefaultStoreView')->willReturn($defaultView);

        return $manager;
    }

    private function store(string $code, string $currency, bool $codeInUrl = false): Store
    {
        $store = $this->createStub(Store::class);
        $store->method('getCode')->willReturn($code);
        $store->method('getDefaultCurrencyCode')->willReturn($currency);
        $store->method('isUseStoreInUrl')->willReturn($codeInUrl);

        return $store;
    }
}
