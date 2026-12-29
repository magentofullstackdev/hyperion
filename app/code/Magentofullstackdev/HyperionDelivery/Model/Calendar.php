<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model;

/**
 * The delivery calendar: dispatch and delivery days from the store's cutoff,
 * handling days, weekdays and holidays.
 *
 * `estimate()` is pure and is the algorithm the product page script ports
 * to the browser; both implementations are checked against the same vector
 * file (`Test/Unit/_files/calendar-vectors.json`):
 *
 *  1. `today` and the minutes since midnight are read in the STORE time zone.
 *  2. A dispatch day is a date whose ISO weekday is in `dispatch` and that is
 *     not a holiday; a delivery day likewise with `deliver`.
 *  3. `start` is today when today is a dispatch day and the time is before
 *     the cutoff, otherwise the first dispatch day after today. A `from`
 *     date later than today (a preorder) replaces this: `start` is `from`
 *     when it is a dispatch day, otherwise the first dispatch day after it.
 *     The countdown exists only when `start` is today.
 *  4. `dispatch` is `start` advanced by `handling` dispatch days.
 *  5. `earliest` and `latest` are `dispatch` advanced by `min` and `max`
 *     delivery days. "Advanced by n" steps to the next calendar day n times
 *     counting only qualifying days (0 keeps the date).
 *  6. Stepping is on civil dates, never on timestamps.
 *
 * The other methods apply the store's settings to it.
 *
 * @internal
 */
class Calendar
{
    /** Days of holidays expanded ahead of the render date (covers every horizon). */
    public const HOLIDAY_WINDOW_DAYS = 400;
    /** Longest search for one qualifying day: past it the settings leave no day at all. */
    private const MAX_SCAN_DAYS = 400;

    /**
     * @param Config $config
     */
    public function __construct(private readonly Config $config)
    {
    }

    /**
     * Dispatch and delivery dates for one set of rules, null when the rules
     * are invalid or leave no qualifying day.
     *
     * Rules: `tz` (IANA zone), `cutoff` (`HH:MM`), `handling`, `dispatch` and
     * `deliver` (ISO weekdays), `holidays` (ISO dates), `min`, `max`, and the
     * optional `from` (ISO date).
     *
     * @param array<string, mixed> $rules
     * @param \DateTimeInterface $now
     * @return array{today: string, start: string, countdown: bool, cutoffInstant?: string,
     *     dispatch: string, earliest: string, latest: string}|null
     */
    public function estimate(array $rules, \DateTimeInterface $now): ?array
    {
        $zoneName = (string) ($rules['tz'] ?? '');
        $cutoff = (string) ($rules['cutoff'] ?? '');
        if (!self::isValidZone($zoneName) || !Config::isValidCutoff($cutoff)) {
            return null;
        }
        $zone = new \DateTimeZone($zoneName);
        $dispatchDays = array_flip(Config::weekdays($rules['dispatch'] ?? [], false));
        $deliveryDays = array_flip(Config::weekdays($rules['deliver'] ?? [], false));
        $holidays = [];
        foreach ((array) ($rules['holidays'] ?? []) as $holiday) {
            $holidays[(string) $holiday] = true;
        }

        $local = \DateTimeImmutable::createFromInterface($now)->setTimezone($zone);
        $todayIso = $local->format('Y-m-d');
        $today = self::civil($todayIso);
        $nowMinutes = (int) $local->format('G') * 60 + (int) $local->format('i');
        [$hours, $minutes] = array_map('intval', explode(':', $cutoff));
        $cutoffMinutes = $hours * 60 + $minutes;

        $isDispatch = static fn (\DateTimeImmutable $d): bool => self::qualifies($d, $dispatchDays, $holidays);
        $isDelivery = static fn (\DateTimeImmutable $d): bool => self::qualifies($d, $deliveryDays, $holidays);

        $from = self::civil((string) ($rules['from'] ?? ''));
        $countdown = false;
        if ($from !== null && $from > $today) {
            $start = $isDispatch($from) ? $from : self::advance($from, 1, $isDispatch);
        } elseif ($today !== null && $isDispatch($today) && $nowMinutes < $cutoffMinutes) {
            $start = $today;
            $countdown = true;
        } else {
            $start = $today === null ? null : self::advance($today, 1, $isDispatch);
        }
        if ($start === null) {
            return null;
        }
        $dispatch = self::advance($start, max(0, (int) ($rules['handling'] ?? 0)), $isDispatch);
        if ($dispatch === null) {
            return null;
        }
        $earliest = self::advance($dispatch, max(0, (int) ($rules['min'] ?? 0)), $isDelivery);
        $latest = self::advance($dispatch, max(0, (int) ($rules['max'] ?? 0)), $isDelivery);
        if ($earliest === null || $latest === null) {
            return null;
        }

        $result = [
            'today' => $todayIso,
            'start' => $start->format('Y-m-d'),
            'countdown' => $countdown,
            'dispatch' => $dispatch->format('Y-m-d'),
            'earliest' => $earliest->format('Y-m-d'),
            'latest' => $latest->format('Y-m-d'),
        ];
        if ($countdown) {
            $instant = new \DateTimeImmutable($todayIso . ' ' . $cutoff . ':00', $zone);
            $result['cutoffInstant'] = $instant->setTimezone(new \DateTimeZone('UTC'))->format('Y-m-d\TH:i:s\Z');
        }
        return $result;
    }

    /**
     * The configured holidays inside `[$from, $from + $days)`, sorted ISO dates.
     *
     * `$from` is read as a civil date in its own time zone: pass a date in
     * the store time zone.
     *
     * @param \DateTimeImmutable $from
     * @param int $days
     * @param int|null $storeId
     * @return string[]
     */
    public function expandHolidays(\DateTimeImmutable $from, int $days, ?int $storeId = null): array
    {
        return self::expandHolidayLines($this->config->getHolidayLines($storeId), $from, $days);
    }

    /**
     * Holiday lines (`YYYY-MM-DD` once, `MM-DD` every year; anything else is
     * ignored) expanded inside `[$from, $from + $days)`.
     *
     * A yearly `02-29` exists in leap years only.
     *
     * @param string[] $lines
     * @param \DateTimeImmutable $from
     * @param int $days
     * @return string[]
     */
    public static function expandHolidayLines(array $lines, \DateTimeImmutable $from, int $days): array
    {
        if ($days <= 0) {
            return [];
        }
        $first = $from->format('Y-m-d');
        $end = self::civil($first)?->add(new \DateInterval('P' . $days . 'D'))->format('Y-m-d') ?? $first;
        $firstYear = (int) substr($first, 0, 4);
        $lastYear = (int) substr($end, 0, 4);
        $dates = [];
        foreach ($lines as $line) {
            $line = trim((string) $line);
            if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $line, $m)) {
                $candidates = [[(int) $m[1], (int) $m[2], (int) $m[3]]];
            } elseif (preg_match('/^(\d{2})-(\d{2})$/', $line, $m)) {
                $candidates = [];
                for ($year = $firstYear; $year <= $lastYear; $year++) {
                    $candidates[] = [$year, (int) $m[1], (int) $m[2]];
                }
            } else {
                continue;
            }
            foreach ($candidates as [$year, $month, $day]) {
                if (!checkdate($month, $day, $year)) {
                    continue;
                }
                $iso = sprintf('%04d-%02d-%02d', $year, $month, $day);
                if ($iso >= $first && $iso < $end) {
                    $dates[$iso] = true;
                }
            }
        }
        $dates = array_keys($dates);
        sort($dates);
        return $dates;
    }

    /**
     * Whether a holiday line has a valid form (used by the settings backend).
     *
     * @param string $line
     * @return bool
     */
    public static function isValidHolidayLine(string $line): bool
    {
        if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $line, $m)) {
            return checkdate((int) $m[2], (int) $m[3], (int) $m[1]);
        }
        if (preg_match('/^(\d{2})-(\d{2})$/', $line, $m)) {
            return checkdate((int) $m[1], (int) $m[2], 2028);
        }
        return false;
    }

    /**
     * The rules of the store view for `estimate()`, in the shape of the
     * product page payload: holidays expanded for `HOLIDAY_WINDOW_DAYS`
     * from today in the store time zone, `min` and `max` the transit days.
     *
     * @param \DateTimeImmutable $now
     * @param int|null $storeId
     * @return array{tz: string, cutoff: string, handling: int, dispatch: int[], deliver: int[],
     *     holidays: string[], min: int, max: int}
     */
    public function getRules(\DateTimeImmutable $now, ?int $storeId = null): array
    {
        $tz = $this->config->getTimezone($storeId);
        if (!self::isValidZone($tz)) {
            $tz = 'UTC';
        }
        $local = $now->setTimezone(new \DateTimeZone($tz));
        [$min, $max] = $this->config->getTransitDays($storeId);
        return [
            'tz' => $tz,
            'cutoff' => $this->config->getCutoff($storeId),
            'handling' => $this->config->getHandlingDays($storeId),
            'dispatch' => $this->config->getDispatchWeekdays($storeId),
            'deliver' => $this->config->getDeliveryWeekdays($storeId),
            'holidays' => $this->expandHolidays($local, self::HOLIDAY_WINDOW_DAYS, $storeId),
            'min' => $min,
            'max' => $max,
        ];
    }

    /**
     * The dates a shopper may choose for a method, sorted ISO dates.
     *
     * From the earliest delivery day (the method's first day offset as
     * `min`, the store's handling days) up to the method's horizon in
     * delivery days. Empty when the method is outside the date scope.
     *
     * @param string $methodCode `carrier_method`
     * @param \DateTimeImmutable $now
     * @param int|null $storeId
     * @return string[]
     */
    public function getSelectableDates(string $methodCode, \DateTimeImmutable $now, ?int $storeId = null): array
    {
        $rule = $this->config->getMethodRule($methodCode, $storeId);
        return $rule === null ? [] : $this->getDatesForRule($rule, $now, $storeId);
    }

    /**
     * The selectable dates of a lead time rule (see `getSelectableDates()`).
     *
     * @param array{first_day_offset: int, horizon_days: int} $rule
     * @param \DateTimeImmutable $now
     * @param int|null $storeId
     * @return string[]
     */
    public function getDatesForRule(array $rule, \DateTimeImmutable $now, ?int $storeId = null): array
    {
        $rules = $this->getRules($now, $storeId);
        $rules['min'] = $rule['first_day_offset'];
        $rules['max'] = $rule['first_day_offset'];
        $estimate = $this->estimate($rules, $now);
        $day = $estimate === null ? null : self::civil($estimate['earliest']);
        if ($day === null) {
            return [];
        }
        $deliveryDays = array_flip($rules['deliver']);
        $holidays = array_fill_keys($rules['holidays'], true);
        $isDelivery = static fn (\DateTimeImmutable $d): bool => self::qualifies($d, $deliveryDays, $holidays);
        if (!$isDelivery($day)) {
            $day = self::advance($day, 1, $isDelivery);
        }
        $dates = [];
        while ($day !== null && count($dates) < $rule['horizon_days']) {
            $dates[] = $day->format('Y-m-d');
            $day = self::advance($day, 1, $isDelivery);
        }
        return $dates;
    }

    /**
     * A civil date as midnight UTC, null when `$iso` is not a valid `YYYY-MM-DD`.
     *
     * @param string $iso
     * @return \DateTimeImmutable|null
     */
    public static function civil(string $iso): ?\DateTimeImmutable
    {
        if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $iso, $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1])) {
            return null;
        }
        $date = \DateTimeImmutable::createFromFormat('!Y-m-d', $iso, new \DateTimeZone('UTC'));
        return $date === false ? null : $date;
    }

    /**
     * Whether `$zone` is a time zone identifier PHP knows (aliases included).
     *
     * @param string $zone
     * @return bool
     */
    public static function isValidZone(string $zone): bool
    {
        return $zone !== '' && in_array($zone, \DateTimeZone::listIdentifiers(\DateTimeZone::ALL_WITH_BC), true);
    }

    /**
     * Whether a civil date is on one of the weekdays and not a holiday.
     *
     * @param \DateTimeImmutable $date
     * @param array<int, mixed> $weekdays ISO weekdays as keys
     * @param array<string, bool> $holidays ISO dates as keys
     * @return bool
     */
    private static function qualifies(\DateTimeImmutable $date, array $weekdays, array $holidays): bool
    {
        return isset($weekdays[(int) $date->format('N')]) && !isset($holidays[$date->format('Y-m-d')]);
    }

    /**
     * `$date` advanced by `$count` qualifying days, null when none is found.
     *
     * @param \DateTimeImmutable $date
     * @param int $count
     * @param callable(\DateTimeImmutable): bool $qualifies
     * @return \DateTimeImmutable|null
     */
    private static function advance(\DateTimeImmutable $date, int $count, callable $qualifies): ?\DateTimeImmutable
    {
        $scanned = 0;
        $limit = self::MAX_SCAN_DAYS * max(1, $count);
        $oneDay = new \DateInterval('P1D');
        while ($count > 0) {
            $date = $date->add($oneDay);
            if (++$scanned > $limit) {
                return null;
            }
            if ($qualifies($date)) {
                $count--;
            }
        }
        return $date;
    }
}
