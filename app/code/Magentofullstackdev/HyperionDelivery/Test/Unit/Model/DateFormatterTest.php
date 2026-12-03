<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Model;

use Magentofullstackdev\HyperionDelivery\Model\DateFormatter;
use PHPUnit\Framework\TestCase;

class DateFormatterTest extends TestCase
{
    public function testTheDateIsWrittenWithWeekdayDayAndMonthOfTheLocale(): void
    {
        $formatter = new DateFormatter();

        // The punctuation between the parts follows the ICU data of the platform.
        self::assertMatchesRegularExpression('/^Thursday,? 10 December$/', $formatter->format('2026-12-10', 'en_GB'));
        self::assertMatchesRegularExpression('/^giovedì,? 10 dicembre$/u', $formatter->format('2026-12-10', 'it_IT'));
    }

    public function testTheCivilDateNeverMovesToAnotherDay(): void
    {
        $previous = date_default_timezone_get();
        date_default_timezone_set('Pacific/Honolulu');
        try {
            self::assertStringContainsString('10', (new DateFormatter())->format('2026-12-10', 'en_US'));
        } finally {
            date_default_timezone_set($previous);
        }
    }

    public function testAnInvalidDateIsReturnedAsIs(): void
    {
        self::assertSame('2026-02-30', (new DateFormatter())->format('2026-02-30', 'en_US'));
    }
}
