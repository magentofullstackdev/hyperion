<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\ViewModel;

use Magento\Framework\Serialize\Serializer\Json;
use Magento\Payment\Api\Data\PaymentMethodInterface;
use Magento\Payment\Api\PaymentMethodListInterface;
use Magento\Payment\Model\CcConfig;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCheckout\Model\Payment\VaultManagementPool;
use Magentofullstackdev\HyperionCheckout\ViewModel\VaultManagement;
use Magentofullstackdev\HyperionCore\ViewModel\Purchase;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The Stored Payment Methods page lists the vault management entries of the
 * methods active on the store view, none when the visitor may not buy, and
 * survives every failure with no entry.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\ViewModel\VaultManagement
 */
class VaultManagementTest extends TestCase
{
    public function testThePoolIsAskedWithTheActiveMethodsOfTheStoreView(): void
    {
        $pool = $this->createMock(VaultManagementPool::class);
        $pool->expects(self::once())->method('getEntries')
            ->with(['checkmo', 'vendor_psp'])
            ->willReturn([$this->entry()]);

        $entries = $this->viewModel(true, ['checkmo', 'vendor_psp'], $pool)->getEntries();

        self::assertSame(['vendor_psp_vault'], array_column($entries, 'id'));
    }

    public function testNoEntryWhenTheVisitorMayNotPurchase(): void
    {
        $pool = $this->createMock(VaultManagementPool::class);
        $pool->expects(self::never())->method('getEntries');

        self::assertSame([], $this->viewModel(false, ['vendor_psp'], $pool)->getEntries());
    }

    public function testNoEntryWhenNoPaymentMethodIsActive(): void
    {
        $pool = $this->createMock(VaultManagementPool::class);
        $pool->expects(self::never())->method('getEntries');

        self::assertSame([], $this->viewModel(true, [], $pool)->getEntries());
    }

    public function testAFailureLeavesNoEntryAndLogs(): void
    {
        $pool = $this->createStub(VaultManagementPool::class);
        $pool->method('getEntries')->willThrowException(new \RuntimeException('broken'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        self::assertSame([], $this->viewModel(true, ['vendor_psp'], $pool, $logger)->getEntries());
    }

    public function testTheEntryJsonCarriesEmptyOptionsAndPhrasesAsObjects(): void
    {
        $json = $this->viewModel(true, [])->getEntryJson($this->entry());

        self::assertSame(
            '{"id":"vendor_psp_vault","method":"vendor_psp","label":"Add a card","url":null,'
            . '"tag":"vendor-psp-vault","moduleUrl":"https:\/\/shop.test\/static\/vault.js","builtin":null,'
            . '"apiVersion":"1","sortOrder":0,"options":{},"phrases":{}}',
            $json
        );
    }

    public function testTheBaseUrlIsTheSecureStoreUrl(): void
    {
        self::assertSame('https://shop.test/', $this->viewModel(true, [])->getBaseUrl());
    }

    /**
     * @return array<string, array{0: string|null, 1: string}>
     */
    public static function storedTokenDetails(): array
    {
        return [
            'a known type' => ['{"type":"VI","maskedCC":"1111"}', 'Visa'],
            'a type the store has no name for' => ['{"type":"XX"}', ''],
            'no type' => ['{"maskedCC":"1111"}', ''],
            'a type that is no text' => ['{"type":["VI"]}', ''],
            'no details' => [null, ''],
        ];
    }

    #[DataProvider('storedTokenDetails')]
    public function testAStoredCardIsNamedAfterItsType(?string $details, string $name): void
    {
        self::assertSame($name, $this->viewModel(true, [])->getCardTypeName($details));
    }

    public function testBrokenTokenDetailsGiveNoNameAndLog(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        self::assertSame('', $this->viewModel(true, [], null, $logger)->getCardTypeName('{broken'));
    }

    /**
     * @return array<string, mixed>
     */
    private function entry(): array
    {
        return [
            'id' => 'vendor_psp_vault',
            'method' => 'vendor_psp',
            'label' => 'Add a card',
            'url' => null,
            'tag' => 'vendor-psp-vault',
            'moduleUrl' => 'https://shop.test/static/vault.js',
            'builtin' => null,
            'apiVersion' => '1',
            'sortOrder' => 0,
            'options' => [],
            'phrases' => [],
        ];
    }

    /**
     * @param string[] $activeCodes
     */
    private function viewModel(
        bool $canPurchase,
        array $activeCodes,
        ?VaultManagementPool $pool = null,
        ?LoggerInterface $logger = null
    ): VaultManagement {
        $purchase = $this->createStub(Purchase::class);
        $purchase->method('canPurchase')->willReturn($canPurchase);
        $methods = [];
        foreach ($activeCodes as $code) {
            $method = $this->createStub(PaymentMethodInterface::class);
            $method->method('getCode')->willReturn($code);
            $methods[] = $method;
        }
        $methodList = $this->createStub(PaymentMethodListInterface::class);
        $methodList->method('getActiveList')->willReturn($methods);
        $store = $this->createStub(Store::class);
        $store->method('getId')->willReturn(2);
        $store->method('getBaseUrl')->willReturn('https://shop.test/');
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $cardConfig = $this->createStub(CcConfig::class);
        $cardConfig->method('getCcAvailableTypes')->willReturn(['VI' => 'Visa', 'MC' => 'MasterCard']);

        return new VaultManagement(
            $pool ?? $this->createStub(VaultManagementPool::class),
            $purchase,
            $methodList,
            $storeManager,
            new Json(),
            $logger ?? $this->createStub(LoggerInterface::class),
            $cardConfig
        );
    }
}
