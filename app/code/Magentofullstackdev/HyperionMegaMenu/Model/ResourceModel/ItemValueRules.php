<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel;

use Magento\Framework\Exception\LocalizedException;
use Magentofullstackdev\HyperionMegaMenu\Model\Item as ItemModel;

/**
 * The value rules shared by the default values of an item (`Item::_beforeSave()`)
 * and its store view values (`ItemStore::saveValues()`): text lengths of the
 * columns, counted in characters, and the badge colors.
 */
class ItemValueRules
{
    /** Longest text, in characters, of the text columns of the item and store tables. */
    public const MAX_LENGTHS = ['title' => 255, 'badge_text' => 64, 'item_target_value' => 255, 'custom_class' => 255];

    /**
     * A badge color token, or null (the default color) for anything else.
     */
    public static function badgeColor(mixed $value): ?string
    {
        $color = is_scalar($value) ? (string) $value : '';

        return in_array($color, ItemModel::BADGE_COLORS, true) ? $color : null;
    }

    /**
     * @param array<string, mixed> $values column => value
     * @throws LocalizedException a text longer than its column
     */
    public static function assertLengths(array $values): void
    {
        foreach (self::MAX_LENGTHS as $column => $max) {
            $value = $values[$column] ?? null;
            if (is_scalar($value) && mb_strlen((string) $value) > $max) {
                throw new LocalizedException(__('%1 can be at most %2 characters long.', self::label($column), $max));
            }
        }
    }

    private static function label(string $column): string
    {
        return (string) match ($column) {
            'title' => __('Title'),
            'badge_text' => __('Badge'),
            'custom_class' => __('CSS class'),
            default => __('Link destination'),
        };
    }
}
