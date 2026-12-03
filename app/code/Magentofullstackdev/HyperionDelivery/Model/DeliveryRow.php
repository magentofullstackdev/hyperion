<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model;

/**
 * The shape of a delivery preferences row (quote and order tables):
 * `delivery_date` (ISO date or null), `slot_code`, `slot_label`,
 * `courier_note` (strings or null) and `leave_safe` (0 or 1).
 */
class DeliveryRow
{
    public const COLUMNS = ['delivery_date', 'slot_code', 'slot_label', 'courier_note', 'leave_safe'];

    /**
     * A row with every column, empty strings as null.
     *
     * @param array<string, mixed> $data
     * @return array{delivery_date: string|null, slot_code: string|null, slot_label: string|null,
     *     courier_note: string|null, leave_safe: int}
     */
    public static function normalize(array $data): array
    {
        $text = static function (mixed $value): ?string {
            if ($value === null || !is_scalar($value)) {
                return null;
            }
            $value = (string) $value;
            return $value === '' ? null : $value;
        };
        $date = $text($data['delivery_date'] ?? null);
        return [
            'delivery_date' => $date === null ? null : substr($date, 0, 10),
            'slot_code' => $text($data['slot_code'] ?? null),
            'slot_label' => $text($data['slot_label'] ?? null),
            'courier_note' => $text($data['courier_note'] ?? null),
            'leave_safe' => empty($data['leave_safe']) ? 0 : 1,
        ];
    }

    /**
     * Whether a row holds no preference at all (nothing worth storing or showing).
     *
     * @param array<string, mixed> $row
     * @return bool
     */
    public static function isEmpty(array $row): bool
    {
        $row = self::normalize($row);
        return $row['delivery_date'] === null && $row['slot_code'] === null
            && $row['courier_note'] === null && $row['leave_safe'] === 0;
    }
}
