<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Test\Unit\Model\Hyperion;

use Magento\Quote\Api\Data\CartInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magentofullstackdev\HyperionSampleExtension\Model\Hyperion\LockerKitValue;
use Magentofullstackdev\HyperionSampleExtension\Model\Hyperion\LockerValue;
use Magentofullstackdev\HyperionSampleExtension\Model\KitPoints;
use Magentofullstackdev\HyperionSampleExtension\Model\LockerPoints;
use PHPUnit\Framework\TestCase;

/**
 * The two value providers of the locker carrier: each answers only for its own method.
 */
class LockerKitValueTest extends TestCase
{
    public function testRestoresTheKitPointWithItsStateAndSummary(): void
    {
        $value = (new LockerKitValue(new KitPoints()))->getValue($this->quote('hyperionlocker_locker_kit', 'HK-102'));

        self::assertNotNull($value);
        self::assertSame(['hyperion_sample_locker_id' => 'HK-102'], $value['address']);
        self::assertSame([
            'label' => 'Your pickup point',
            'lines' => ['Lamar Boulevard Pickup Shop', '1000 N Lamar Blvd, 78703 Austin'],
        ], $value['summary'] ?? null);
        $point = $value['state']['point'] ?? [];
        self::assertSame('HK-102', $point['id'] ?? null);
        self::assertSame('78703', $point['address']['postcode'] ?? null);
        self::assertCount(7, $point['openingHours'] ?? []);
    }

    /**
     * @return array<string, array{string, string|null}>
     */
    public static function nothingToRestore(): array
    {
        return [
            'the locker method' => ['hyperionlocker_locker', 'HK-102'],
            'another carrier' => ['flatrate_flatrate', 'HK-102'],
            'no stored point' => ['hyperionlocker_locker_kit', null],
            'a point of the locker method' => ['hyperionlocker_locker_kit', 'HL-001'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('nothingToRestore')]
    public function testAnswersNullForAnythingButAKitPoint(string $method, ?string $stored): void
    {
        self::assertNull((new LockerKitValue(new KitPoints()))->getValue($this->quote($method, $stored)));
    }

    public function testAnswersNullForAVirtualQuote(): void
    {
        $quote = $this->createStub(Quote::class);
        $quote->method('isVirtual')->willReturn(true);

        self::assertNull((new LockerKitValue(new KitPoints()))->getValue($quote));
        self::assertNull((new LockerKitValue(new KitPoints()))->getValue($this->createStub(CartInterface::class)));
    }

    public function testTheLockerMethodValueLeavesTheKitMethodAlone(): void
    {
        $provider = new LockerValue(new LockerPoints());

        self::assertNull($provider->getValue($this->quote('hyperionlocker_locker_kit', 'HL-001')));
        self::assertSame(
            ['hyperion_sample_locker_id' => 'HL-001'],
            $provider->getValue($this->quote('hyperionlocker_locker', 'HL-001'))['address'] ?? null
        );
    }

    /**
     * A quote whose shipping address holds the method and the stored point.
     *
     * @param string $method
     * @param string|null $stored
     * @return Quote
     */
    private function quote(string $method, ?string $stored): Quote
    {
        $data = ['shipping_method' => $method, 'hyperion_sample_locker_id' => $stored];
        $address = $this->getMockBuilder(Address::class)
            ->disableOriginalConstructor()
            ->onlyMethods(['getData'])
            ->getMock();
        $address->expects($this->atLeastOnce())->method('getData')->willReturnCallback(
            static fn (string $key = ''): mixed => $data[$key] ?? null
        );
        $quote = $this->createStub(Quote::class);
        $quote->method('isVirtual')->willReturn(false);
        $quote->method('getShippingAddress')->willReturn($address);

        return $quote;
    }
}
