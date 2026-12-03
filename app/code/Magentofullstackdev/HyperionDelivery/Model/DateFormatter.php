<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model;

/**
 * Formats a civil delivery date for people: weekday, day and month in the
 * order the locale writes them ("Thursday 14 November", "giovedì 14 novembre").
 * The date is a calendar day, not an instant: it is formatted in UTC so no
 * time zone can move it to the day before.
 */
class DateFormatter
{
    private const SKELETON = 'EEEEdMMMM';

    /** @var array<string, \IntlDateFormatter|null> */
    private array $formatters = [];

    /**
     * The formatted date, the ISO date itself when it cannot be formatted.
     *
     * @param string $isoDate `YYYY-MM-DD`
     * @param string $locale `it_IT`
     * @return string
     */
    public function format(string $isoDate, string $locale): string
    {
        $date = Calendar::civil($isoDate);
        $formatter = $this->formatter($locale);
        if ($date === null || $formatter === null) {
            return $isoDate;
        }
        $text = $formatter->format($date);
        return is_string($text) && $text !== '' ? $text : $isoDate;
    }

    /**
     * One formatter per locale.
     *
     * @param string $locale
     * @return \IntlDateFormatter|null
     */
    private function formatter(string $locale): ?\IntlDateFormatter
    {
        if (!array_key_exists($locale, $this->formatters)) {
            $pattern = 'EEEE d MMMM';
            if (class_exists(\IntlDatePatternGenerator::class)) {
                $best = (new \IntlDatePatternGenerator($locale))->getBestPattern(self::SKELETON);
                if (is_string($best) && $best !== '') {
                    $pattern = $best;
                }
            }
            $this->formatters[$locale] = \IntlDateFormatter::create(
                $locale,
                \IntlDateFormatter::NONE,
                \IntlDateFormatter::NONE,
                'UTC',
                \IntlDateFormatter::GREGORIAN,
                $pattern
            ) ?: null;
        }
        return $this->formatters[$locale];
    }
}
