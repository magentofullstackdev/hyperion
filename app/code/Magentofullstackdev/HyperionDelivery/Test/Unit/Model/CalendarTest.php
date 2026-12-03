<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Model;

use Magentofullstackdev\HyperionDelivery\Model\Calendar;
use Magentofullstackdev\HyperionDelivery\Model\Config;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class CalendarTest extends TestCase
{
    /**
     * @return array<string, array{0: array<string, mixed>, 1: array<string, mixed>}>
     */
    public static function vectors(): array
    {
        $file = dirname(__DIR__) . '/_files/calendar-vectors.json';
        $data = json_decode((string) file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
        $cases = [];
        foreach ($data['vectors'] as $vector) {
            $cases[$vector['name']] = [$vector['input'], $vector['expected']];
        }
        return $cases;
    }

    public function testVectorFileHasTheSharedFormat(): void
    {
        $file = dirname(__DIR__) . '/_files/calendar-vectors.json';
        $data = json_decode((string) file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
        self::assertSame(1, $data['version']);
        self::assertGreaterThanOrEqual(20, count($data['vectors']));
        foreach ($data['vectors'] as $vector) {
            self::assertSame(['name', 'input', 'expected'], array_keys($vector));
            self::assertMatchesRegularExpression('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/', $vector['input']['now']);
            self::assertSame($vector['expected']['countdown'], isset($vector['expected']['cutoffInstant']));
        }
    }

    /**
     * @param array<string, mixed> $input
     * @param array<string, mixed> $expected
     */
    #[DataProvider('vectors')]
    public function testEstimateMatchesTheSharedVector(array $input, array $expected): void
    {
        $calendar = new Calendar($this->createStub(Config::class));
        $now = new \DateTimeImmutable($input['now']);
        unset($input['now']);

        $result = $calendar->estimate($input, $now);

        self::assertNotNull($result);
        ksort($expected);
        ksort($result);
        self::assertSame($expected, $result);
    }

    public function testEstimateRefusesAnUnknownZoneOrCutoff(): void
    {
        $calendar = new Calendar($this->createStub(Config::class));
        $rules = [
            'tz' => 'Mars/Olympus', 'cutoff' => '14:00', 'handling' => 1,
            'dispatch' => [1, 2, 3, 4, 5], 'deliver' => [1, 2, 3, 4, 5], 'holidays' => [], 'min' => 1, 'max' => 2,
        ];
        $now = new \DateTimeImmutable('2026-12-03T09:30:00Z');

        self::assertNull($calendar->estimate($rules, $now));
        self::assertNull($calendar->estimate(['tz' => 'Europe/Rome', 'cutoff' => '25:00'] + $rules, $now));
    }

    public function testEstimateGivesNothingWithoutDispatchDays(): void
    {
        $calendar = new Calendar($this->createStub(Config::class));
        $rules = [
            'tz' => 'Europe/Rome', 'cutoff' => '14:00', 'handling' => 1,
            'dispatch' => [], 'deliver' => [1, 2, 3, 4, 5], 'holidays' => [], 'min' => 1, 'max' => 2,
        ];

        self::assertNull($calendar->estimate($rules, new \DateTimeImmutable('2026-12-03T09:30:00Z')));
    }

    public function testYearlyHolidaysRepeatAcrossTheYearBoundary(): void
    {
        $from = new \DateTimeImmutable('2026-12-20', new \DateTimeZone('Europe/Rome'));

        $dates = Calendar::expandHolidayLines(['12-25', '01-01', '2027-01-06', '2026-09-01', 'not a date'], $from, 400);

        self::assertSame(['2026-12-25', '2027-01-01', '2027-01-06', '2027-12-25', '2028-01-01'], $dates);
    }

    public function testTheWindowEndIsExcluded(): void
    {
        $from = new \DateTimeImmutable('2026-12-20', new \DateTimeZone('UTC'));

        self::assertSame(['2026-12-25'], Calendar::expandHolidayLines(['12-25', '12-26'], $from, 6));
    }

    public function testYearlyTwentyNinthOfFebruaryExistsInLeapYearsOnly(): void
    {
        $from = new \DateTimeImmutable('2027-01-01', new \DateTimeZone('UTC'));

        self::assertSame(['2028-02-29'], Calendar::expandHolidayLines(['02-29', '2027-02-29'], $from, 800));
    }

    public function testExpandHolidaysReadsTheConfiguredLines(): void
    {
        $config = $this->createStub(Config::class);
        $config->method('getHolidayLines')->willReturn(['2026-12-08', '12-25']);
        $calendar = new Calendar($config);

        $dates = $calendar->expandHolidays(new \DateTimeImmutable('2026-12-01', new \DateTimeZone('UTC')), 30);

        self::assertSame(['2026-12-08', '2026-12-25'], $dates);
    }

    public function testHolidayLineValidation(): void
    {
        self::assertTrue(Calendar::isValidHolidayLine('2026-12-25'));
        self::assertTrue(Calendar::isValidHolidayLine('02-29'));
        self::assertFalse(Calendar::isValidHolidayLine('2026-02-29'));
        self::assertFalse(Calendar::isValidHolidayLine('13-01'));
        self::assertFalse(Calendar::isValidHolidayLine('25/12'));
    }

    public function testSelectableDatesStartAtTheMethodOffsetAndSpanTheHorizon(): void
    {
        $calendar = new Calendar($this->config(['first_day_offset' => 1, 'horizon_days' => 5], ['12-08']));

        $dates = $calendar->getSelectableDates('flatrate_flatrate', new \DateTimeImmutable('2026-12-03T09:30:00Z'));

        // Dispatch on Friday 4, first delivery day Monday 7, Tuesday 8 is a holiday.
        self::assertSame(['2026-12-07', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14'], $dates);
    }

    public function testSelectableDatesWithAZeroOffsetStartOnTheDispatchDay(): void
    {
        $calendar = new Calendar($this->config(['first_day_offset' => 0, 'horizon_days' => 2], []));

        $dates = $calendar->getSelectableDates('flatrate_flatrate', new \DateTimeImmutable('2026-12-03T14:30:00Z'));

        self::assertSame(['2026-12-07', '2026-12-08'], $dates);
    }

    public function testAMethodOutsideTheDateScopeHasNoDate(): void
    {
        $calendar = new Calendar($this->config(null, []));

        self::assertSame([], $calendar->getSelectableDates('instore_pickup', new \DateTimeImmutable('2026-12-03T09:30:00Z')));
    }

    public function testRulesCarryTheStoreSettingsAndTheHolidayWindow(): void
    {
        $calendar = new Calendar($this->config(null, ['2026-12-03', '2028-12-25', '12-25']));

        $rules = $calendar->getRules(new \DateTimeImmutable('2026-12-03T23:30:00Z'));

        // 00:30 on 4 December in Rome: the window starts on the store date.
        self::assertSame('Europe/Rome', $rules['tz']);
        self::assertSame(['2026-12-25', '2027-12-25'], $rules['holidays']);
        self::assertSame([1, 2], [$rules['min'], $rules['max']]);
    }

    /**
     * @param array{first_day_offset: int, horizon_days: int}|null $rule
     * @param string[] $holidays
     * @return Config
     */
    private function config(?array $rule, array $holidays): Config
    {
        $config = $this->createStub(Config::class);
        $config->method('getMethodRule')->willReturn($rule);
        $config->method('getTimezone')->willReturn('Europe/Rome');
        $config->method('getCutoff')->willReturn('14:00');
        $config->method('getHandlingDays')->willReturn(1);
        $config->method('getDispatchWeekdays')->willReturn([1, 2, 3, 4, 5]);
        $config->method('getDeliveryWeekdays')->willReturn([1, 2, 3, 4, 5]);
        $config->method('getHolidayLines')->willReturn($holidays);
        $config->method('getTransitDays')->willReturn([1, 2]);
        return $config;
    }
}
