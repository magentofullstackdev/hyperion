<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Test\Unit\Plugin;

use Magento\Quote\Model\Quote\Address as QuoteAddress;
use Magento\Quote\Model\Quote\Address\ToOrderAddress;
use Magento\Sales\Model\Order\Address as OrderAddress;
use Magentofullstackdev\HyperionSampleExtension\Model\Config;
use Magentofullstackdev\HyperionSampleExtension\Model\KitPoints;
use Magentofullstackdev\HyperionSampleExtension\Model\LockerPoints;
use Magentofullstackdev\HyperionSampleExtension\Plugin\ToOrderAddressPlugin;
use PHPUnit\Framework\TestCase;

class ToOrderAddressPluginTest extends TestCase
{
    /**
     * @return array<string, array{string, string}>
     */
    public static function copiedPoints(): array
    {
        return [
            'a point of the locker method' => ['hyperionlocker_locker', 'HL-002'],
            'a point of the kit method' => ['hyperionlocker_locker_kit', 'HK-104'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('copiedPoints')]
    public function testCopiesThePointOfALockerMethodToTheOrderAddress(string $method, string $lockerId): void
    {
        $order = $this->orderAddress();

        $result = $this->plugin(true)->afterConvert(
            $this->createStub(ToOrderAddress::class),
            $order,
            $this->quoteAddress($method, $lockerId)
        );

        self::assertSame($order, $result);
        self::assertSame($lockerId, $order->getData('hyperion_sample_locker_id'));
    }

    /**
     * @return array<string, array{string|null, string}>
     */
    public static function droppedPoints(): array
    {
        return [
            'another carrier' => ['flatrate_flatrate', 'HL-002'],
            'no shipping method (the billing address)' => [null, 'HL-002'],
            'a kit point under the locker method' => ['hyperionlocker_locker', 'HK-102'],
            'a locker point under the kit method' => ['hyperionlocker_locker_kit', 'HL-001'],
            'an unknown point of the locker method' => ['hyperionlocker_locker', 'HL-999'],
            'an unknown point of the kit method' => ['hyperionlocker_locker_kit', 'HK-999'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('droppedPoints')]
    public function testCopiesNothingOutsideTheMethodThePointBelongsTo(?string $method, string $lockerId): void
    {
        $order = $this->orderAddress();

        $this->plugin(true)->afterConvert(
            $this->createStub(ToOrderAddress::class),
            $order,
            $this->quoteAddress($method, $lockerId)
        );

        self::assertFalse($order->hasData('hyperion_sample_locker_id'));
    }

    public function testLeavesAnAddressWithoutAPointUntouched(): void
    {
        $order = $this->orderAddress();

        $this->plugin(true)->afterConvert(
            $this->createStub(ToOrderAddress::class),
            $order,
            $this->quoteAddress('hyperionlocker_locker', null)
        );

        self::assertFalse($order->hasData('hyperion_sample_locker_id'));
    }

    public function testCopiesNothingWhileTheModuleIsSwitchedOff(): void
    {
        $order = $this->orderAddress();

        $this->plugin(false)->afterConvert(
            $this->createStub(ToOrderAddress::class),
            $order,
            $this->quoteAddress('hyperionlocker_locker', 'HL-002')
        );

        self::assertFalse($order->hasData('hyperion_sample_locker_id'));
    }

    /**
     * @param bool $enabled
     * @return ToOrderAddressPlugin
     */
    private function plugin(bool $enabled): ToOrderAddressPlugin
    {
        $config = $this->createStub(Config::class);
        $config->method('isEnabled')->willReturn($enabled);

        return new ToOrderAddressPlugin($config, new LockerPoints(), new KitPoints());
    }

    /**
     * A quote address holding a shipping method and the column, built without its dependencies (only its data is read).
     *
     * @param string|null $method
     * @param string|null $lockerId
     * @return QuoteAddress
     */
    private function quoteAddress(?string $method, ?string $lockerId): QuoteAddress
    {
        $address = (new \ReflectionClass(QuoteAddress::class))->newInstanceWithoutConstructor();
        if ($method !== null) {
            $address->setData('shipping_method', $method);
        }
        if ($lockerId !== null) {
            $address->setData('hyperion_sample_locker_id', $lockerId);
        }

        return $address;
    }

    /**
     * @return OrderAddress
     */
    private function orderAddress(): OrderAddress
    {
        return (new \ReflectionClass(OrderAddress::class))->newInstanceWithoutConstructor();
    }
}
