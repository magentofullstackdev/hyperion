<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Test\Unit\Model\Payment;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Module\Manager as ModuleManager;
use Magentofullstackdev\HyperionStorePickup\Model\Payment\PickupRestrictions;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionStorePickup\Model\Payment\PickupRestrictions
 */
class PickupRestrictionsTest extends TestCase
{
    /** PayPal returns straight to the order and receives no shipping options: nothing is blocked. */
    private const SAFE = [
        'payment/paypal_express/skip_order_review_step' => true,
        'payment/paypal_express/transfer_shipping_options' => false,
        'payment/paypal_express/line_items_enabled' => true,
        'payment/payflow_express/transfer_shipping_options' => false,
        'payment/payflow_express/line_items_enabled' => true,
    ];

    public function testExpressMethodsThatReturnStraightToTheOrderAreOffered(): void
    {
        self::assertSame([], $this->restrictions(self::SAFE)->getBlockedMethods(1));
    }

    public function testTheReviewStepBlocksBothExpressMethodsAndTheirPayLaterButtons(): void
    {
        $flags = ['payment/paypal_express/skip_order_review_step' => false] + self::SAFE;

        self::assertSame(
            ['paypal_express', 'paypal_express_bml', 'payflow_express', 'payflow_express_bml'],
            $this->restrictions($flags)->getBlockedMethods(1)
        );
    }

    public function testTransferredShippingOptionsBlockTheMethodThatSendsThem(): void
    {
        $flags = ['payment/payflow_express/transfer_shipping_options' => true] + self::SAFE;

        self::assertSame(
            ['payflow_express', 'payflow_express_bml'],
            $this->restrictions($flags)->getBlockedMethods(1)
        );
    }

    /**
     * The Pay Later flow runs through the controllers of its parent method,
     * which read the review step and the shipping options of the parent.
     *
     * @param array<string, bool> $flags
     * @param string $payLaterCode
     * @param string[] $expected
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('payLaterCases')]
    public function testAPayLaterButtonIsBlockedWithItsParentMethod(
        array $flags,
        string $payLaterCode,
        array $expected
    ): void {
        $blocked = $this->restrictions($flags + self::SAFE)->getBlockedMethods(1);

        self::assertContains($payLaterCode, $blocked);
        self::assertSame($expected, $blocked);
    }

    /**
     * @return array<string, array{0: array<string, bool>, 1: string, 2: string[]}>
     */
    public static function payLaterCases(): array
    {
        $everyExpressMethod = ['paypal_express', 'paypal_express_bml', 'payflow_express', 'payflow_express_bml'];
        return [
            'PayPal Pay Later with the review step' => [
                ['payment/paypal_express/skip_order_review_step' => false],
                'paypal_express_bml',
                $everyExpressMethod,
            ],
            'PayPal Pay Later with the shipping options of PayPal Express' => [
                ['payment/paypal_express/transfer_shipping_options' => true],
                'paypal_express_bml',
                ['paypal_express', 'paypal_express_bml'],
            ],
            'Payflow Pay Later with the review step' => [
                ['payment/paypal_express/skip_order_review_step' => false],
                'payflow_express_bml',
                $everyExpressMethod,
            ],
            'Payflow Pay Later with the shipping options of Payflow Express' => [
                ['payment/payflow_express/transfer_shipping_options' => true],
                'payflow_express_bml',
                ['payflow_express', 'payflow_express_bml'],
            ],
        ];
    }

    public function testThePayLaterButtonsIgnoreSettingsUnderTheirOwnCode(): void
    {
        $flags = [
            'payment/paypal_express_bml/transfer_shipping_options' => true,
            'payment/paypal_express_bml/line_items_enabled' => true,
            'payment/payflow_express_bml/transfer_shipping_options' => true,
            'payment/payflow_express_bml/line_items_enabled' => true,
        ] + self::SAFE;

        self::assertSame([], $this->restrictions($flags)->getBlockedMethods(1));
    }

    public function testShippingOptionsWithoutLineItemsAreNotSent(): void
    {
        $flags = [
            'payment/paypal_express/transfer_shipping_options' => true,
            'payment/paypal_express/line_items_enabled' => false,
        ] + self::SAFE;

        self::assertSame([], $this->restrictions($flags)->getBlockedMethods(1));
    }

    public function testWithoutThePaypalModuleOnlyTheIntegratorListIsBlocked(): void
    {
        $flags = ['payment/paypal_express/skip_order_review_step' => false] + self::SAFE;

        self::assertSame(
            ['vendor_wallet'],
            $this->restrictions($flags, false, ['vendor_wallet', ' ', 'vendor_wallet'])->getBlockedMethods(1)
        );
    }

    public function testTheIntegratorListComesFirstAndCodesAreNotRepeated(): void
    {
        $flags = ['payment/paypal_express/skip_order_review_step' => false] + self::SAFE;

        self::assertSame(
            ['paypal_express', 'vendor_wallet', 'paypal_express_bml', 'payflow_express', 'payflow_express_bml'],
            $this->restrictions($flags, true, ['paypal_express', 'vendor_wallet'])->getBlockedMethods(1)
        );
    }

    /**
     * @param array<string, bool> $flags
     * @param string[] $always
     */
    private function restrictions(array $flags, bool $paypalEnabled = true, array $always = []): PickupRestrictions
    {
        $config = $this->createStub(ScopeConfigInterface::class);
        $config->method('isSetFlag')->willReturnCallback(
            static fn (string $path): bool => $flags[$path] ?? false
        );
        $modules = $this->createStub(ModuleManager::class);
        $modules->method('isEnabled')->willReturnCallback(
            static fn (string $name): bool => $name === 'Magento_Paypal' && $paypalEnabled
        );
        return new PickupRestrictions($config, $modules, $always);
    }
}
