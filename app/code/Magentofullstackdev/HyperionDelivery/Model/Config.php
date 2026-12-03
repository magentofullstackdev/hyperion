<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Serialize\Serializer\Json;
use Magento\Store\Model\ScopeInterface;
use Psr\Log\LoggerInterface;

/**
 * The `hyperion_delivery` settings (`etc/adminhtml/system.xml`), read for a
 * store view (null: the current one). Website values reach a store view
 * through the usual inheritance. Every getter normalizes its value, so a
 * hand edited setting never reaches the calendar out of range.
 */
class Config
{
    public const XML_DATE_ENABLED = 'hyperion_delivery/date/enabled';
    public const XML_DATE_REQUIRED = 'hyperion_delivery/date/required';
    public const XML_DATE_FIRST_DAY_OFFSET = 'hyperion_delivery/date/first_day_offset';
    public const XML_DATE_HORIZON_DAYS = 'hyperion_delivery/date/horizon_days';
    public const XML_DATE_METHODS = 'hyperion_delivery/date/methods';
    public const XML_SLOTS_ENABLED = 'hyperion_delivery/slots/enabled';
    public const XML_SLOTS_ROWS = 'hyperion_delivery/slots/rows';
    public const XML_NOTE_ENABLED = 'hyperion_delivery/note/enabled';
    public const XML_NOTE_MAX_LENGTH = 'hyperion_delivery/note/max_length';
    public const XML_NOTE_LABEL = 'hyperion_delivery/note/label';
    public const XML_NOTE_LEAVE_SAFE = 'hyperion_delivery/note/leave_safe';
    public const XML_CUTOFF = 'hyperion_delivery/calendar/cutoff';
    public const XML_HANDLING_DAYS = 'hyperion_delivery/calendar/handling_days';
    public const XML_DISPATCH_WEEKDAYS = 'hyperion_delivery/calendar/dispatch_weekdays';
    public const XML_DELIVERY_WEEKDAYS = 'hyperion_delivery/calendar/delivery_weekdays';
    public const XML_HOLIDAYS = 'hyperion_delivery/calendar/holidays';
    public const XML_ESTIMATE_ENABLED = 'hyperion_delivery/estimate/enabled';
    public const XML_TRANSIT_MIN = 'hyperion_delivery/estimate/transit_min';
    public const XML_TRANSIT_MAX = 'hyperion_delivery/estimate/transit_max';
    public const XML_SHOW_COUNTDOWN = 'hyperion_delivery/estimate/show_countdown';
    public const XML_BACKORDER_EXTRA_DAYS = 'hyperion_delivery/estimate/backorder_extra_days';

    public const DEFAULT_CUTOFF = '14:00';
    public const HORIZON_MAX = 60;
    public const NOTE_MAX = 500;
    public const NOTE_DEFAULT_LENGTH = 250;
    /** Upper bound of handling, transit and lead time days. */
    public const DAYS_MAX = 60;

    /**
     * @param ScopeConfigInterface $scopeConfig
     * @param Json $json
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly Json $json,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Whether the delivery date kit is on.
     *
     * @param int|null $storeId
     * @return bool
     */
    public function isDateEnabled(?int $storeId = null): bool
    {
        return $this->flag(self::XML_DATE_ENABLED, $storeId);
    }

    /**
     * Whether the shopper must choose a date.
     *
     * @param int|null $storeId
     * @return bool
     */
    public function isDateRequired(?int $storeId = null): bool
    {
        return $this->isDateEnabled($storeId) && $this->flag(self::XML_DATE_REQUIRED, $storeId);
    }

    /**
     * Whether time slots are offered for the chosen date.
     *
     * @param int|null $storeId
     * @return bool
     */
    public function isSlotsEnabled(?int $storeId = null): bool
    {
        return $this->isDateEnabled($storeId) && $this->flag(self::XML_SLOTS_ENABLED, $storeId);
    }

    /**
     * Whether the courier note kit is on.
     *
     * @param int|null $storeId
     * @return bool
     */
    public function isNoteEnabled(?int $storeId = null): bool
    {
        return $this->flag(self::XML_NOTE_ENABLED, $storeId);
    }

    /**
     * Longest courier note, 1 to 500 characters.
     *
     * @param int|null $storeId
     * @return int
     */
    public function getNoteMaxLength(?int $storeId = null): int
    {
        $value = $this->value(self::XML_NOTE_MAX_LENGTH, $storeId);
        $length = is_numeric($value) ? (int) $value : self::NOTE_DEFAULT_LENGTH;
        return max(1, min(self::NOTE_MAX, $length));
    }

    /**
     * The label of the note field set for the store view, empty for the default label.
     *
     * @param int|null $storeId
     * @return string
     */
    public function getNoteLabel(?int $storeId = null): string
    {
        return trim((string) $this->value(self::XML_NOTE_LABEL, $storeId));
    }

    /**
     * Whether the "leave in a safe place" checkbox is offered.
     *
     * @param int|null $storeId
     * @return bool
     */
    public function isLeaveSafeEnabled(?int $storeId = null): bool
    {
        return $this->isNoteEnabled($storeId) && $this->flag(self::XML_NOTE_LEAVE_SAFE, $storeId);
    }

    /**
     * Whether the product page shows the delivery estimate.
     *
     * @param int|null $storeId
     * @return bool
     */
    public function isEstimateEnabled(?int $storeId = null): bool
    {
        return $this->flag(self::XML_ESTIMATE_ENABLED, $storeId);
    }

    /**
     * Whether the estimate shows the "Order within ..." countdown.
     *
     * @param int|null $storeId
     * @return bool
     */
    public function isCountdownShown(?int $storeId = null): bool
    {
        return $this->flag(self::XML_SHOW_COUNTDOWN, $storeId);
    }

    /**
     * Fastest and slowest transit, in delivery days, slowest never below fastest.
     *
     * @param int|null $storeId
     * @return array{0: int, 1: int}
     */
    public function getTransitDays(?int $storeId = null): array
    {
        $min = $this->days(self::XML_TRANSIT_MIN, $storeId, 1);
        $max = $this->days(self::XML_TRANSIT_MAX, $storeId, 2);
        return [$min, max($min, $max)];
    }

    /**
     * Handling days added for a product on backorder.
     *
     * @param int|null $storeId
     * @return int
     */
    public function getBackorderExtraDays(?int $storeId = null): int
    {
        return $this->days(self::XML_BACKORDER_EXTRA_DAYS, $storeId, 0);
    }

    /**
     * The order cutoff `HH:MM` in the store time zone.
     *
     * @param int|null $storeId
     * @return string
     */
    public function getCutoff(?int $storeId = null): string
    {
        $value = trim((string) $this->value(self::XML_CUTOFF, $storeId));
        return self::isValidCutoff($value) ? $value : self::DEFAULT_CUTOFF;
    }

    /**
     * Dispatch days between the order and the dispatch.
     *
     * @param int|null $storeId
     * @return int
     */
    public function getHandlingDays(?int $storeId = null): int
    {
        return $this->days(self::XML_HANDLING_DAYS, $storeId, 1);
    }

    /**
     * ISO weekdays (1 = Monday to 7 = Sunday) the warehouse dispatches on.
     *
     * @param int|null $storeId
     * @return int[]
     */
    public function getDispatchWeekdays(?int $storeId = null): array
    {
        return self::weekdays($this->value(self::XML_DISPATCH_WEEKDAYS, $storeId));
    }

    /**
     * ISO weekdays carriers deliver on.
     *
     * @param int|null $storeId
     * @return int[]
     */
    public function getDeliveryWeekdays(?int $storeId = null): array
    {
        return self::weekdays($this->value(self::XML_DELIVERY_WEEKDAYS, $storeId));
    }

    /**
     * The holiday lines (`YYYY-MM-DD` once, `MM-DD` every year), trimmed, blanks dropped.
     *
     * @param int|null $storeId
     * @return string[]
     */
    public function getHolidayLines(?int $storeId = null): array
    {
        $lines = preg_split('/\R/', (string) $this->value(self::XML_HOLIDAYS, $storeId)) ?: [];
        return array_values(array_filter(array_map('trim', $lines), static fn (string $l): bool => $l !== ''));
    }

    /**
     * The lead time of a method in the date scope, null when the method gets no date.
     *
     * With no row in `date/methods` every delivery method takes the default
     * offset and horizon; with rows only a method that matches one does
     * (the first matching row wins). The in-store pickup never does.
     *
     * @param string $method `carrier_method`
     * @param int|null $storeId
     * @return array{first_day_offset: int, horizon_days: int}|null
     */
    public function getMethodRule(string $method, ?int $storeId = null): ?array
    {
        if (!MethodMatcher::isDelivery($method)) {
            return null;
        }
        $default = $this->getDefaultMethodRule($storeId);
        $rows = $this->getMethodRows($storeId);
        if ($rows === []) {
            return $default;
        }
        foreach ($rows as $row) {
            if (MethodMatcher::matches($row['pattern'], $method)) {
                return [
                    'first_day_offset' => $row['first_day_offset'] ?? $default['first_day_offset'],
                    'horizon_days' => $row['horizon_days'] ?? $default['horizon_days'],
                ];
            }
        }
        return null;
    }

    /**
     * The lead time of `date/first_day_offset` and `date/horizon_days`.
     *
     * @param int|null $storeId
     * @return array{first_day_offset: int, horizon_days: int}
     */
    public function getDefaultMethodRule(?int $storeId = null): array
    {
        return [
            'first_day_offset' => $this->days(self::XML_DATE_FIRST_DAY_OFFSET, $storeId, 1),
            'horizon_days' => $this->horizon($this->value(self::XML_DATE_HORIZON_DAYS, $storeId), 14),
        ];
    }

    /**
     * The rows of `date/methods`.
     *
     * @param int|null $storeId
     * @return array<int, array{pattern: string, first_day_offset: int|null, horizon_days: int|null}>
     */
    public function getMethodRows(?int $storeId = null): array
    {
        $rows = [];
        foreach ($this->rows(self::XML_DATE_METHODS, $storeId) as $row) {
            $pattern = trim((string) ($row['pattern'] ?? ''));
            if ($pattern === '') {
                continue;
            }
            $offset = $row['first_day_offset'] ?? '';
            $horizon = $row['horizon_days'] ?? '';
            $rows[] = [
                'pattern' => $pattern,
                'first_day_offset' => is_numeric($offset) ? max(0, min(self::DAYS_MAX, (int) $offset)) : null,
                'horizon_days' => is_numeric($horizon) ? $this->horizon($horizon, 14) : null,
            ];
        }
        return $rows;
    }

    /**
     * The time slot rows: code, label, `HH:MM` bounds, ISO weekdays (empty: every
     * day) and method patterns (empty: every delivery method).
     *
     * @param int|null $storeId
     * @return array<int, array{code: string, label: string, from: string, to: string,
     *     weekdays: int[], methods: string[]}>
     */
    public function getSlotRows(?int $storeId = null): array
    {
        $rows = [];
        $seen = [];
        foreach ($this->rows(self::XML_SLOTS_ROWS, $storeId) as $row) {
            $code = trim((string) ($row['code'] ?? ''));
            if (isset($seen[$code]) || !$this->isValidSlotCode($code)) {
                continue;
            }
            $seen[$code] = true;
            $from = trim((string) ($row['from'] ?? ''));
            $to = trim((string) ($row['to'] ?? ''));
            $label = trim((string) ($row['label'] ?? ''));
            $rows[] = [
                'code' => $code,
                'label' => mb_substr($label, 0, 255),
                'from' => self::isValidCutoff($from) ? $from : '',
                'to' => self::isValidCutoff($to) ? $to : '',
                'weekdays' => self::weekdays($row['weekdays'] ?? '', false),
                'methods' => MethodMatcher::split($row['methods'] ?? ''),
            ];
        }
        return $rows;
    }

    /**
     * The IANA time zone of the store view.
     *
     * @param int|null $storeId
     * @return string
     */
    public function getTimezone(?int $storeId = null): string
    {
        $zone = trim((string) $this->value('general/locale/timezone', $storeId));
        return $zone !== '' ? $zone : 'UTC';
    }

    /**
     * The locale of the store view (`it_IT`).
     *
     * @param int|null $storeId
     * @return string
     */
    public function getLocale(?int $storeId = null): string
    {
        $locale = trim((string) $this->value('general/locale/code', $storeId));
        return $locale !== '' ? $locale : 'en_US';
    }

    /**
     * Whether `$value` is a valid `HH:MM` time of day.
     *
     * @param string $value
     * @return bool
     */
    public static function isValidCutoff(string $value): bool
    {
        return preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $value) === 1;
    }

    /**
     * Whether `$code` is a slot code the admin form accepts: core's
     * `validate-code` rule (a letter, then at least one letter, digit or
     * underscore), at most 64 characters, the length the quote and order
     * columns store.
     *
     * @param string $code
     * @return bool
     */
    private function isValidSlotCode(string $code): bool
    {
        return preg_match('/^[A-Za-z][A-Za-z0-9_]{1,63}$/D', $code) === 1;
    }

    /**
     * ISO weekdays from a multiselect value, sorted and unique.
     *
     * @param mixed $value comma separated or a list
     * @param bool $emptyIsWeekdays an empty value means Monday to Friday
     * @return int[]
     */
    public static function weekdays(mixed $value, bool $emptyIsWeekdays = true): array
    {
        if ($value === null || $value === '' || $value === []) {
            return $emptyIsWeekdays ? [1, 2, 3, 4, 5] : [];
        }
        $parts = is_array($value) ? $value : (preg_split('/[\s,]+/', (string) $value) ?: []);
        $days = [];
        foreach ($parts as $part) {
            if (is_numeric($part) && (int) $part >= 1 && (int) $part <= 7) {
                $days[(int) $part] = (int) $part;
            }
        }
        ksort($days);
        return array_values($days);
    }

    /**
     * A flag of the store view.
     *
     * @param string $path
     * @param int|null $storeId
     * @return bool
     */
    private function flag(string $path, ?int $storeId): bool
    {
        return $this->scopeConfig->isSetFlag($path, ScopeInterface::SCOPE_STORE, $storeId);
    }

    /**
     * A raw value of the store view.
     *
     * @param string $path
     * @param int|null $storeId
     * @return mixed
     */
    private function value(string $path, ?int $storeId): mixed
    {
        return $this->scopeConfig->getValue($path, ScopeInterface::SCOPE_STORE, $storeId);
    }

    /**
     * A day count from 0 to `DAYS_MAX`.
     *
     * @param string $path
     * @param int|null $storeId
     * @param int $default
     * @return int
     */
    private function days(string $path, ?int $storeId, int $default): int
    {
        $value = $this->value($path, $storeId);
        $days = is_numeric($value) ? (int) $value : $default;
        return max(0, min(self::DAYS_MAX, $days));
    }

    /**
     * A horizon from 1 to `HORIZON_MAX`.
     *
     * @param mixed $value
     * @param int $default
     * @return int
     */
    private function horizon(mixed $value, int $default): int
    {
        $days = is_numeric($value) ? (int) $value : $default;
        return max(1, min(self::HORIZON_MAX, $days));
    }

    /**
     * The rows of a serialized dynamic rows setting.
     *
     * @param string $path
     * @param int|null $storeId
     * @return array<int, array<string, mixed>>
     */
    private function rows(string $path, ?int $storeId): array
    {
        $value = $this->value($path, $storeId);
        if (is_string($value) && $value !== '') {
            try {
                $value = $this->json->unserialize($value);
            } catch (\InvalidArgumentException $e) {
                $this->logger->warning('Hyperion delivery: the setting ' . $path . ' is not valid JSON', [
                    'exception' => $e,
                ]);
                return [];
            }
        }
        if (!is_array($value)) {
            return [];
        }
        return array_values(array_filter($value, 'is_array'));
    }
}
