<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Model\Checkout;

use Magento\Quote\Api\Data\CartInterface;
use Magentofullstackdev\HyperionDelivery\Model\Checkout\DateValue;
use Magentofullstackdev\HyperionDelivery\Model\Config;
use Magentofullstackdev\HyperionDelivery\Model\DateFormatter;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryRow;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\QuoteDelivery;
use PHPUnit\Framework\TestCase;

class DateValueTest extends TestCase
{
    public function testTheStoredDateAndSlotAreRestoredWithASummary(): void
    {
        $value = $this->provider(['delivery_date' => '2026-12-10', 'slot_code' => 'am', 'slot_label' => '9:00 to 12:00'])
            ->getValue($this->quote());

        self::assertSame([
            'information' => ['hyperion_delivery_date' => '2026-12-10', 'hyperion_delivery_slot' => 'am'],
            'summary' => ['label' => 'Delivery date', 'lines' => ['Thursday 10 December, 9:00 to 12:00']],
        ], $value);
    }

    public function testADateWithoutSlotSendsAnEmptySlot(): void
    {
        $value = $this->provider(['delivery_date' => '2026-12-10'])->getValue($this->quote());

        self::assertSame('', $value['information']['hyperion_delivery_slot'] ?? null);
        self::assertSame(['Thursday 10 December'], $value['summary']['lines'] ?? null);
    }

    public function testNoStoredDateGivesNoValue(): void
    {
        self::assertNull($this->provider(['courier_note' => 'Ring twice'])->getValue($this->quote()));
        self::assertNull($this->provider(null)->getValue($this->quote()));
    }

    /**
     * @param array<string, mixed>|null $row
     */
    private function provider(?array $row): DateValue
    {
        $quoteDelivery = $this->createStub(QuoteDelivery::class);
        $quoteDelivery->method('load')->willReturn($row === null ? null : DeliveryRow::normalize($row));
        $config = $this->createStub(Config::class);
        $config->method('getLocale')->willReturn('en_GB');
        $formatter = $this->createStub(DateFormatter::class);
        $formatter->method('format')->willReturn('Thursday 10 December');
        return new DateValue($quoteDelivery, $formatter, $config);
    }

    private function quote(): CartInterface
    {
        $quote = $this->createStub(CartInterface::class);
        $quote->method('getId')->willReturn(42);
        $quote->method('getStoreId')->willReturn(1);
        return $quote;
    }
}
