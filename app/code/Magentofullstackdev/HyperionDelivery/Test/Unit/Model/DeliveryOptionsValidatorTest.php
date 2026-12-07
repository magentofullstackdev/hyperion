<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Model;

use Magento\Framework\Exception\InputException;
use Magentofullstackdev\HyperionDelivery\Model\Calendar;
use Magentofullstackdev\HyperionDelivery\Model\Clock;
use Magentofullstackdev\HyperionDelivery\Model\Config;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryOptionsValidator;
use Magentofullstackdev\HyperionDelivery\Model\MethodMatcher;
use Magentofullstackdev\HyperionDelivery\Model\SlotProvider;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class DeliveryOptionsValidatorTest extends TestCase
{
    /** Thursday 3 December 2026, 10:30 in Rome: Monday 7 is selectable. */
    private const THURSDAY = '2026-12-03T09:30:00Z';

    public function testASelectableDateIsKept(): void
    {
        $row = $this->validator()->validate(5, 'flatrate_flatrate', ['hyperion_delivery_date' => '2026-12-07']);

        self::assertSame('2026-12-07', $row['delivery_date']);
        self::assertNull($row['slot_code']);
    }

    public function testADateThatWasSelectableYesterdayIsRefused(): void
    {
        $values = ['hyperion_delivery_date' => '2026-12-07'];
        self::assertSame('2026-12-07', $this->validator()->validate(5, 'flatrate_flatrate', $values)['delivery_date']);

        $this->expectException(InputException::class);
        $this->expectExceptionMessage('The delivery date is not available. Choose another date.');
        // Friday after the cutoff: the first selectable day is now Wednesday 9.
        $this->validator(now: '2026-12-04T14:30:00Z')->validate(5, 'flatrate_flatrate', $values);
    }

    public function testAMalformedDateIsRefused(): void
    {
        $this->expectException(InputException::class);
        $this->validator()->validate(5, 'flatrate_flatrate', ['hyperion_delivery_date' => '07/12/2026']);
    }

    public function testADateForAMethodOutsideTheDateScopeIsRefused(): void
    {
        $this->expectException(InputException::class);
        $this->validator(methodRows: [['pattern' => 'ups_*', 'first_day_offset' => 1, 'horizon_days' => 14]])
            ->validate(5, 'flatrate_flatrate', ['hyperion_delivery_date' => '2026-12-07']);
    }

    public function testASlotOfTheDateWeekdayAndMethodIsKeptWithItsLabel(): void
    {
        $row = $this->validator()->validate(5, 'flatrate_flatrate', [
            'hyperion_delivery_date' => '2026-12-07',
            'hyperion_delivery_slot' => 'morning',
        ]);

        self::assertSame(['2026-12-07', 'morning', 'Morning'], [$row['delivery_date'], $row['slot_code'], $row['slot_label']]);
    }

    public function testASlotWithoutALabelShowsItsTimes(): void
    {
        $row = $this->validator()->validate(5, 'flatrate_flatrate', [
            'hyperion_delivery_date' => '2026-12-07',
            'hyperion_delivery_slot' => 'evening',
        ]);

        self::assertSame('18:00 to 21:00', $row['slot_label']);
    }

    public function testASlotForAnotherWeekdayIsRefused(): void
    {
        $this->expectException(InputException::class);
        $this->expectExceptionMessage('The time slot is not available for this date. Choose another time slot.');
        // "saturday" applies on weekday 6 only; 7 December is a Monday.
        $this->validator()->validate(5, 'flatrate_flatrate', [
            'hyperion_delivery_date' => '2026-12-07',
            'hyperion_delivery_slot' => 'saturday',
        ]);
    }

    public function testASlotForAnotherMethodIsRefused(): void
    {
        $this->expectException(InputException::class);
        $this->validator()->validate(5, 'tablerate_bestway', [
            'hyperion_delivery_date' => '2026-12-07',
            'hyperion_delivery_slot' => 'morning',
        ]);
    }

    public function testAnUnknownSlotIsRefused(): void
    {
        $this->expectException(InputException::class);
        $this->validator()->validate(5, 'flatrate_flatrate', [
            'hyperion_delivery_date' => '2026-12-07',
            'hyperion_delivery_slot' => 'midnight',
        ]);
    }

    public function testASlotWithoutADateIsRefused(): void
    {
        $this->expectException(InputException::class);
        $this->expectExceptionMessage('Choose a delivery date for the time slot.');
        $this->validator()->validate(5, 'flatrate_flatrate', ['hyperion_delivery_slot' => 'morning']);
    }

    public function testASlotIsIgnoredWhileSlotsAreOff(): void
    {
        $row = $this->validator(slots: false)->validate(5, 'flatrate_flatrate', [
            'hyperion_delivery_date' => '2026-12-07',
            'hyperion_delivery_slot' => 'midnight',
        ]);

        self::assertSame('2026-12-07', $row['delivery_date']);
        self::assertNull($row['slot_code']);
    }

    public function testANoteOfTheMaximumLengthIsKept(): void
    {
        $note = str_repeat('é', 500);

        self::assertSame($note, $this->validator()->validate(5, 'flatrate_flatrate', ['hyperion_courier_note' => $note])['courier_note']);
    }

    public function testANoteLongerThanTheMaximumIsRefused(): void
    {
        $this->expectException(InputException::class);
        $this->expectExceptionMessage('The note for the courier can have at most 500 characters.');
        $this->validator()->validate(5, 'flatrate_flatrate', ['hyperion_courier_note' => str_repeat('a', 501)]);
    }

    public function testATabCountsTowardTheMaximumLength(): void
    {
        $this->expectException(InputException::class);
        $this->expectExceptionMessage('The note for the courier can have at most 500 characters.');
        $this->validator()->validate(5, 'flatrate_flatrate', [
            'hyperion_courier_note' => str_repeat('a', 250) . "\t" . str_repeat('b', 250),
        ]);
    }

    /**
     * @return array<string, array{0: string}>
     */
    public static function htmlNotes(): array
    {
        return [
            'a tag' => ['Ring <b>twice</b>'],
            'a script' => ['<script>alert(1)</script>'],
            'an unclosed script' => ['Hello <script'],
            'a style' => ['< style>body{}'],
            'an attribute' => ['<img src=x onerror=alert(1)>'],
            'a script split by a control character' => ["<scr\x01ipt"],
            'a style after a null byte' => ["<\x00style"],
            'a script after a tab' => ["Hello <\tscript"],
            'a tag split by a tab' => ["<scr\tipt>"],
        ];
    }

    #[DataProvider('htmlNotes')]
    public function testHtmlInTheNoteIsRefused(string $note): void
    {
        $this->expectException(InputException::class);
        $this->expectExceptionMessage('HTML tags are not allowed in the courier note.');
        $this->validator()->validate(5, 'flatrate_flatrate', ['hyperion_courier_note' => $note]);
    }

    /**
     * @return array<string, array{0: string, 1: string}>
     */
    public static function keptNotes(): array
    {
        return [
            'control characters stripped, line breaks kept' => [
                "  Gate code 12\x0734\r\nRing twice\x00  ",
                "Gate code 1234\nRing twice",
            ],
            'a tab between words becomes a space' => ["Gate\tcode 1234", 'Gate code 1234'],
            'every tab becomes one space, next to a space too' => ["Gate \tcode\t\t1234", 'Gate  code  1234'],
            'tabs at the ends are trimmed' => ["\tRing twice\t", 'Ring twice'],
            'a word split by a tab stays split, as with a space' => ["Hello <scr\tipt", 'Hello <scr ipt'],
            'a tab counts as one character' => [
                str_repeat('a', 249) . "\t" . str_repeat('b', 250),
                str_repeat('a', 249) . ' ' . str_repeat('b', 250),
            ],
        ];
    }

    #[DataProvider('keptNotes')]
    public function testTheNoteIsKeptAsPlainText(string $note, string $expected): void
    {
        $row = $this->validator()->validate(5, 'flatrate_flatrate', ['hyperion_courier_note' => $note]);

        self::assertSame($expected, $row['courier_note']);
    }

    public function testLeaveSafeIsKeptOnlyWhenOffered(): void
    {
        $values = ['hyperion_leave_safe' => true];

        self::assertSame(1, $this->validator()->validate(5, 'flatrate_flatrate', $values)['leave_safe']);
        self::assertSame(0, $this->validator(leaveSafe: false)->validate(5, 'flatrate_flatrate', $values)['leave_safe']);
    }

    public function testValuesForDisabledKitsAreIgnored(): void
    {
        $row = $this->validator(date: false, note: false)->validate(5, 'flatrate_flatrate', [
            'hyperion_delivery_date' => '1999-01-01',
            'hyperion_delivery_slot' => 'midnight',
            'hyperion_courier_note' => '<script>alert(1)</script>',
            'hyperion_leave_safe' => true,
        ]);

        self::assertSame([null, null, null, 0], [$row['delivery_date'], $row['slot_code'], $row['courier_note'], $row['leave_safe']]);
    }

    public function testThePickupMethodAcceptsNoValue(): void
    {
        $row = $this->validator()->validate(5, 'instore_pickup', [
            'hyperion_delivery_date' => '2026-12-07',
            'hyperion_courier_note' => 'Ring twice',
            'hyperion_leave_safe' => true,
        ]);

        self::assertSame([null, null, 0], [$row['delivery_date'], $row['courier_note'], $row['leave_safe']]);
    }

    public function testAStaleDateIsDroppedWithItsSlot(): void
    {
        $row = ['delivery_date' => '2026-12-07', 'slot_code' => 'morning', 'slot_label' => 'Morning', 'courier_note' => 'Hi'];

        $kept = $this->validator(now: '2026-12-04T14:30:00Z')->withoutStaleDate($row, 'flatrate_flatrate');

        self::assertSame([null, null, null, 'Hi'], [$kept['delivery_date'], $kept['slot_code'], $kept['slot_label'], $kept['courier_note']]);
    }

    /**
     * @param array<int, array<string, mixed>> $methodRows
     */
    private function validator(
        string $now = self::THURSDAY,
        bool $date = true,
        bool $slots = true,
        bool $note = true,
        bool $leaveSafe = true,
        array $methodRows = []
    ): DeliveryOptionsValidator {
        $config = $this->createStub(Config::class);
        $config->method('isDateEnabled')->willReturn($date);
        $config->method('isSlotsEnabled')->willReturn($date && $slots);
        $config->method('isNoteEnabled')->willReturn($note);
        $config->method('isLeaveSafeEnabled')->willReturn($note && $leaveSafe);
        $config->method('getNoteMaxLength')->willReturn(500);
        $config->method('getTimezone')->willReturn('Europe/Rome');
        $config->method('getCutoff')->willReturn('14:00');
        $config->method('getHandlingDays')->willReturn(1);
        $config->method('getDispatchWeekdays')->willReturn([1, 2, 3, 4, 5]);
        $config->method('getDeliveryWeekdays')->willReturn([1, 2, 3, 4, 5, 6]);
        $config->method('getHolidayLines')->willReturn([]);
        $config->method('getTransitDays')->willReturn([1, 2]);
        $config->method('getMethodRule')->willReturnCallback(
            static function (string $method) use ($methodRows): ?array {
                if ($method === 'instore_pickup') {
                    return null;
                }
                foreach ($methodRows as $row) {
                    if (MethodMatcher::matches($row['pattern'], $method)) {
                        return ['first_day_offset' => $row['first_day_offset'], 'horizon_days' => $row['horizon_days']];
                    }
                }
                return $methodRows === [] ? ['first_day_offset' => 1, 'horizon_days' => 14] : null;
            }
        );
        $config->method('getSlotRows')->willReturn([
            ['code' => 'morning', 'label' => 'Morning', 'from' => '09:00', 'to' => '12:00', 'weekdays' => [], 'methods' => ['flatrate_*']],
            ['code' => 'evening', 'label' => '', 'from' => '18:00', 'to' => '21:00', 'weekdays' => [1, 2, 3, 4, 5], 'methods' => []],
            ['code' => 'saturday', 'label' => 'Saturday', 'from' => '09:00', 'to' => '13:00', 'weekdays' => [6], 'methods' => []],
        ]);
        $clock = $this->createStub(Clock::class);
        $clock->method('now')->willReturn(new \DateTimeImmutable($now));

        return new DeliveryOptionsValidator($config, new Calendar($config), new SlotProvider($config), $clock);
    }
}
