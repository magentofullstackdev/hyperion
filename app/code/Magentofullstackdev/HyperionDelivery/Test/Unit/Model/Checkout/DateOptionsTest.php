<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Model\Checkout;

use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magento\Quote\Model\Quote\Address\Rate;
use Magento\Shipping\Model\Carrier\CarrierInterface;
use Magento\Shipping\Model\Config as ShippingConfig;
use Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException;
use Magentofullstackdev\HyperionDelivery\Model\Calendar;
use Magentofullstackdev\HyperionDelivery\Model\Checkout\DateOptions;
use Magentofullstackdev\HyperionDelivery\Model\Clock;
use Magentofullstackdev\HyperionDelivery\Model\Config;
use Magentofullstackdev\HyperionDelivery\Model\SlotProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class DateOptionsTest extends TestCase
{
    public function testADisabledDateSkipsTheEntry(): void
    {
        $this->expectException(SkipExtensionException::class);
        $this->options(enabled: false)->getOptions($this->quote([]));
    }

    public function testWithoutMethodRowsEveryDayAppliesToEveryMethod(): void
    {
        $options = $this->options(required: true, slots: [
            ['code' => 'am', 'label' => 'Morning', 'from' => '09:00', 'to' => '12:00', 'weekdays' => [1, 2], 'methods' => []],
        ])->getOptions($this->quote(['flatrate_flatrate']));

        self::assertSame([
            'required' => true,
            'days' => [['date' => '2026-12-07', 'methods' => null], ['date' => '2026-12-08', 'methods' => null]],
            'slots' => [['code' => 'am', 'label' => 'Morning', 'weekdays' => [1, 2], 'methods' => null]],
        ], $options);
    }

    public function testNoSelectableDaySkipsTheEntry(): void
    {
        $this->expectException(SkipExtensionException::class);
        $this->options(defaultDates: [])->getOptions($this->quote([]));
    }

    public function testMethodRowsListTheMethodsOfEachDay(): void
    {
        $options = $this->options(
            rows: [
                ['pattern' => 'tablerate_*', 'first_day_offset' => 1, 'horizon_days' => 2],
                ['pattern' => 'ups_GND', 'first_day_offset' => 2, 'horizon_days' => 2],
            ],
            slots: [['code' => 'am', 'label' => 'Morning', 'from' => '', 'to' => '', 'weekdays' => [], 'methods' => ['ups_*']]],
            datesByMethod: [
                'tablerate_bestway' => ['2026-12-07', '2026-12-08'],
                'ups_GND' => ['2026-12-08', '2026-12-09'],
            ]
        )->getOptions($this->quote(['tablerate_bestway', 'instore_pickup', 'flatrate_flatrate']));

        self::assertSame([
            ['date' => '2026-12-07', 'methods' => ['tablerate_bestway']],
            ['date' => '2026-12-08', 'methods' => ['tablerate_bestway', 'ups_GND']],
            ['date' => '2026-12-09', 'methods' => ['ups_GND']],
        ], $options['days']);
        self::assertSame(['ups_GND'], $options['slots'][0]['methods']);
    }

    public function testAWildcardRowResolvesThroughTheActiveCarriersOnAQuoteWithoutRates(): void
    {
        $carrier = $this->createStub(CarrierInterface::class);
        $carrier->method('getAllowedMethods')->willReturn(['bestway' => 'Best Way']);

        $options = $this->options(
            rows: [['pattern' => 'tablerate_*', 'first_day_offset' => 1, 'horizon_days' => 2]],
            datesByMethod: ['tablerate_bestway' => ['2026-12-07']],
            carriers: ['tablerate' => $carrier]
        )->getOptions($this->quote([]));

        self::assertSame([['date' => '2026-12-07', 'methods' => ['tablerate_bestway']]], $options['days']);
    }

    /**
     * @param array<int, array<string, mixed>> $rows
     * @param array<int, array<string, mixed>> $slots
     * @param string[] $defaultDates
     * @param array<string, string[]> $datesByMethod
     * @param array<string, CarrierInterface> $carriers
     */
    private function options(
        bool $enabled = true,
        bool $required = false,
        array $rows = [],
        array $slots = [],
        array $defaultDates = ['2026-12-07', '2026-12-08'],
        array $datesByMethod = [],
        array $carriers = []
    ): DateOptions {
        $config = $this->createStub(Config::class);
        $config->method('isDateEnabled')->willReturn($enabled);
        $config->method('isDateRequired')->willReturn($required);
        $config->method('getMethodRows')->willReturn($rows);
        $config->method('getDefaultMethodRule')->willReturn(['first_day_offset' => 1, 'horizon_days' => 2]);
        $calendar = $this->createStub(Calendar::class);
        $calendar->method('getDatesForRule')->willReturn($defaultDates);
        $calendar->method('getSelectableDates')->willReturnCallback(
            static fn (string $method): array => $datesByMethod[$method] ?? []
        );
        $slotProvider = $this->createStub(SlotProvider::class);
        $slotProvider->method('getSlots')->willReturn($slots);
        $clock = $this->createStub(Clock::class);
        $clock->method('now')->willReturn(new \DateTimeImmutable('2026-12-03T09:30:00Z'));
        $shippingConfig = $this->createStub(ShippingConfig::class);
        $shippingConfig->method('getActiveCarriers')->willReturn($carriers);
        return new DateOptions(
            $config,
            $calendar,
            $slotProvider,
            $clock,
            $shippingConfig,
            $this->createStub(LoggerInterface::class)
        );
    }

    /**
     * @param string[] $rateCodes
     */
    private function quote(array $rateCodes): Quote
    {
        $rates = [];
        foreach ($rateCodes as $code) {
            $rate = $this->createStub(Rate::class);
            $rate->method('getData')->willReturn($code);
            $rates[] = $rate;
        }
        $address = $this->createStub(Address::class);
        $address->method('getAllShippingRates')->willReturn($rates);
        $quote = $this->createStub(Quote::class);
        $quote->method('getStoreId')->willReturn(1);
        $quote->method('getIsVirtual')->willReturn(false);
        $quote->method('getShippingAddress')->willReturn($address);
        return $quote;
    }
}
