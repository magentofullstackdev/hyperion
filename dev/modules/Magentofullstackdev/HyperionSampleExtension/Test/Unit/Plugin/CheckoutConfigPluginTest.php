<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Test\Unit\Plugin;

use Magento\Checkout\Model\CompositeConfigProvider;
use Magentofullstackdev\HyperionSampleExtension\Model\Config;
use Magentofullstackdev\HyperionSampleExtension\Plugin\CheckoutConfigPlugin;
use PHPUnit\Framework\TestCase;

class CheckoutConfigPluginTest extends TestCase
{
    public function testDropsEveryEntryOfTheModuleWhileItIsSwitchedOff(): void
    {
        $result = $this->plugin(false)
            ->afterGetConfig($this->createStub(CompositeConfigProvider::class), $this->config());

        self::assertSame(['other_checkout'], array_column($result['hyperion']['extensions'], 'name'));
        self::assertSame(['other_shipping'], array_column($result['hyperion']['shippingExtensions'], 'id'));
        self::assertSame(['other_field'], array_column($result['hyperion']['addressFields'], 'code'));
        self::assertSame('kept', $result['other']);
    }

    public function testTheDeliveryFieldFollowsItsOwnSwitch(): void
    {
        $codes = fn (bool $enabled, bool $field): array => array_column(
            $this->plugin($enabled, $field)
                ->afterGetConfig($this->createStub(CompositeConfigProvider::class), $this->config())
                ['hyperion']['addressFields'],
            'code'
        );

        self::assertSame(['hyperion_sample_delivery_code', 'other_field'], $codes(false, true));
        self::assertSame(['hyperion_sample_tax_code', 'other_field'], $codes(true, false));
    }

    public function testKeepsEveryEntryWhileTheSwitchesAreOn(): void
    {
        $config = $this->config();

        self::assertSame(
            $config,
            $this->plugin(true, true)->afterGetConfig($this->createStub(CompositeConfigProvider::class), $config)
        );
    }

    public function testLeavesAConfigurationWithoutTheListsAlone(): void
    {
        $config = ['hyperion' => ['shippingExtensions' => 'not a list'], 'other' => 'kept'];

        self::assertSame(
            $config,
            $this->plugin(false)->afterGetConfig($this->createStub(CompositeConfigProvider::class), $config)
        );
    }

    /**
     * @param bool $enabled the module's switch
     * @param bool $deliveryField the switch of the delivery address field
     * @return CheckoutConfigPlugin
     */
    private function plugin(bool $enabled, bool $deliveryField = false): CheckoutConfigPlugin
    {
        $config = $this->createStub(Config::class);
        $config->method('isEnabled')->willReturn($enabled);
        $config->method('isDeliveryFieldEnabled')->willReturn($deliveryField);

        return new CheckoutConfigPlugin($config);
    }

    /**
     * A checkout configuration holding every entry of the module next to one entry of another module per list.
     *
     * @return array<string, mixed>
     */
    private function config(): array
    {
        return [
            'hyperion' => [
                'extensions' => [['name' => 'hyperion_sample_checkout'], ['name' => 'other_checkout']],
                'shippingExtensions' => [
                    ['id' => 'hyperion_sample_locker'],
                    ['id' => 'other_shipping'],
                    ['id' => 'hyperion_sample_locker_kit'],
                ],
                'addressFields' => [
                    ['code' => 'hyperion_sample_tax_code'],
                    ['code' => 'hyperion_sample_delivery_code'],
                    ['code' => 'other_field'],
                ],
            ],
            'other' => 'kept',
        ];
    }
}
