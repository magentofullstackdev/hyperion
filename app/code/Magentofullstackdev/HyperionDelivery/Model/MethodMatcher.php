<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model;

/**
 * Matches a shipping method code (`carrier_method`, `flatrate_flatrate`)
 * against the method patterns of the delivery settings: an exact code, or a
 * pattern where `*` stands for any run of characters (`tablerate_*`, `*`).
 * The pattern must match the whole code; letter case is ignored.
 */
class MethodMatcher
{
    /** The in-store pickup method of Magento's inventory modules: never a delivery. */
    public const PICKUP_METHOD = 'instore_pickup';

    /**
     * Whether the method is a delivery to an address (not the in-store pickup).
     *
     * @param string $method
     * @return bool
     */
    public static function isDelivery(string $method): bool
    {
        return $method !== '' && $method !== self::PICKUP_METHOD && !str_starts_with($method, 'instore_');
    }

    /**
     * Whether `$method` matches `$pattern`.
     *
     * @param string $pattern
     * @param string $method
     * @return bool
     */
    public static function matches(string $pattern, string $method): bool
    {
        $pattern = trim($pattern);
        if ($pattern === '' || $method === '') {
            return false;
        }
        $regex = '/^' . str_replace('\*', '.*', preg_quote($pattern, '/')) . '$/i';
        return preg_match($regex, $method) === 1;
    }

    /**
     * Whether `$method` matches one of `$patterns`; an empty list matches every method.
     *
     * @param string[] $patterns
     * @param string $method
     * @return bool
     */
    public static function matchesAny(array $patterns, string $method): bool
    {
        if ($patterns === []) {
            return true;
        }
        foreach ($patterns as $pattern) {
            if (self::matches((string) $pattern, $method)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Splits a comma or space separated list of patterns.
     *
     * @param mixed $value
     * @return string[]
     */
    public static function split(mixed $value): array
    {
        if (is_array($value)) {
            $value = implode(',', array_map('strval', $value));
        }
        $parts = preg_split('/[\s,]+/', (string) $value) ?: [];
        return array_values(array_filter($parts, static fn (string $part): bool => $part !== ''));
    }
}
