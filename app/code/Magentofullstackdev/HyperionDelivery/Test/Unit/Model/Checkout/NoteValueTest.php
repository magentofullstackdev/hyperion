<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Model\Checkout;

use Magento\Quote\Api\Data\CartInterface;
use Magentofullstackdev\HyperionDelivery\Model\Checkout\NoteValue;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryRow;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\QuoteDelivery;
use PHPUnit\Framework\TestCase;

class NoteValueTest extends TestCase
{
    public function testTheStoredNoteAndFlagAreRestored(): void
    {
        self::assertSame(
            ['information' => ['hyperion_courier_note' => 'Ring twice', 'hyperion_leave_safe' => true]],
            $this->provider(['courier_note' => 'Ring twice', 'leave_safe' => 1])->getValue($this->quote())
        );
    }

    public function testAFlagWithoutNoteIsRestored(): void
    {
        self::assertSame(
            ['information' => ['hyperion_courier_note' => '', 'hyperion_leave_safe' => true]],
            $this->provider(['leave_safe' => 1])->getValue($this->quote())
        );
    }

    public function testNoNoteAndNoFlagGiveNoValue(): void
    {
        self::assertNull($this->provider(['delivery_date' => '2026-12-10'])->getValue($this->quote()));
        self::assertNull($this->provider(null)->getValue($this->quote()));
    }

    /**
     * @param array<string, mixed>|null $row
     */
    private function provider(?array $row): NoteValue
    {
        $quoteDelivery = $this->createStub(QuoteDelivery::class);
        $quoteDelivery->method('load')->willReturn($row === null ? null : DeliveryRow::normalize($row));
        return new NoteValue($quoteDelivery);
    }

    private function quote(): CartInterface
    {
        $quote = $this->createStub(CartInterface::class);
        $quote->method('getId')->willReturn(42);
        return $quote;
    }
}
