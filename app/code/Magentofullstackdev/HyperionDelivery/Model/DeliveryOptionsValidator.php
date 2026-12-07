<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model;

use Magento\Framework\Exception\InputException;

/**
 * Checks the delivery preferences a shipping information save carries and
 * reduces them to a row (`DeliveryRow`).
 *
 * A value for a kit that is switched off is ignored, not refused, and so
 * is any value for the in-store pickup. A value the shopper could not have
 * chosen (a date outside the selectable dates of the method, an unknown
 * slot, a slot for another weekday or method, HTML or an over-long note)
 * is refused with a translated `InputException`, so nothing is saved.
 */
class DeliveryOptionsValidator
{
    public const KEY_DATE = 'hyperion_delivery_date';
    public const KEY_SLOT = 'hyperion_delivery_slot';
    public const KEY_NOTE = 'hyperion_courier_note';
    public const KEY_LEAVE_SAFE = 'hyperion_leave_safe';

    /**
     * @param Config $config
     * @param Calendar $calendar
     * @param SlotProvider $slots
     * @param Clock $clock
     */
    public function __construct(
        private readonly Config $config,
        private readonly Calendar $calendar,
        private readonly SlotProvider $slots,
        private readonly Clock $clock
    ) {
    }

    /**
     * The row for the values, every column empty when nothing applies.
     *
     * @param int $quoteId
     * @param string $carrierMethod `carrier_method`
     * @param array<string, mixed> $values the four `hyperion_*` attributes
     * @param int|null $storeId
     * @return array{delivery_date: string|null, slot_code: string|null, slot_label: string|null,
     *     courier_note: string|null, leave_safe: int}
     * @throws InputException
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function validate(int $quoteId, string $carrierMethod, array $values, ?int $storeId = null): array
    {
        $row = DeliveryRow::normalize([]);
        if (!MethodMatcher::isDelivery($carrierMethod)) {
            return $row;
        }
        if ($this->config->isDateEnabled($storeId)) {
            $row = array_replace($row, $this->dateAndSlot($carrierMethod, $values, $storeId));
        }
        if ($this->config->isNoteEnabled($storeId)) {
            $row['courier_note'] = $this->note($values[self::KEY_NOTE] ?? null, $storeId);
            $row['leave_safe'] = $this->config->isLeaveSafeEnabled($storeId)
                && self::isTrue($values[self::KEY_LEAVE_SAFE] ?? false) ? 1 : 0;
        }
        return $row;
    }

    /**
     * The row without a date (and its slot) that can no longer be chosen now.
     *
     * Used where a stored choice meets a later moment (the order placement,
     * an email sent from the quote's row).
     *
     * @param array<string, mixed> $row
     * @param string $carrierMethod
     * @param int|null $storeId
     * @return array{delivery_date: string|null, slot_code: string|null, slot_label: string|null,
     *     courier_note: string|null, leave_safe: int}
     */
    public function withoutStaleDate(array $row, string $carrierMethod, ?int $storeId = null): array
    {
        $row = DeliveryRow::normalize($row);
        if ($row['delivery_date'] !== null && !$this->isSelectable($row['delivery_date'], $carrierMethod, $storeId)) {
            $row['delivery_date'] = null;
            $row['slot_code'] = null;
            $row['slot_label'] = null;
        }
        return $row;
    }

    /**
     * Whether a date can be chosen now for the method.
     *
     * @param string $date
     * @param string $carrierMethod
     * @param int|null $storeId
     * @return bool
     */
    public function isSelectable(string $date, string $carrierMethod, ?int $storeId = null): bool
    {
        return in_array(
            $date,
            $this->calendar->getSelectableDates($carrierMethod, $this->clock->now(), $storeId),
            true
        );
    }

    /**
     * Date and slot columns.
     *
     * @param string $method
     * @param array<string, mixed> $values
     * @param int|null $storeId
     * @return array{delivery_date: string|null, slot_code: string|null, slot_label: string|null}
     * @throws InputException
     */
    private function dateAndSlot(string $method, array $values, ?int $storeId): array
    {
        $date = self::text($values[self::KEY_DATE] ?? null);
        $slot = $this->config->isSlotsEnabled($storeId) ? self::text($values[self::KEY_SLOT] ?? null) : '';
        if ($date === '') {
            if ($slot !== '') {
                throw new InputException(__('Choose a delivery date for the time slot.'));
            }
            return ['delivery_date' => null, 'slot_code' => null, 'slot_label' => null];
        }
        if (Calendar::civil($date) === null || !$this->isSelectable($date, $method, $storeId)) {
            throw new InputException(__('The delivery date is not available. Choose another date.'));
        }
        if ($slot === '') {
            return ['delivery_date' => $date, 'slot_code' => null, 'slot_label' => null];
        }
        foreach ($this->slots->getSlotsFor($method, $date, $storeId) as $candidate) {
            if ($candidate['code'] === $slot) {
                return ['delivery_date' => $date, 'slot_code' => $slot, 'slot_label' => $candidate['label']];
            }
        }
        throw new InputException(__('The time slot is not available for this date. Choose another time slot.'));
    }

    /**
     * The note as plain text, null when empty.
     *
     * @param mixed $value
     * @param int|null $storeId
     * @return string|null
     * @throws InputException
     */
    private function note(mixed $value, ?int $storeId): ?string
    {
        $note = self::text($value);
        if ($note === '') {
            return null;
        }
        if (!mb_check_encoding($note, 'UTF-8')) {
            throw new InputException(__('HTML tags are not allowed in the courier note.'));
        }
        // Control characters go first: tested before, `<scr\x01ipt` would pass and be stored as `<script`.
        // A tab separates like a space, so it becomes one space instead of joining the words around it.
        $note = str_replace(["\r\n", "\r", "\t"], ["\n", "\n", ' '], $note);
        $note = trim((string) preg_replace('/[\x00-\x08\x0B-\x1F\x7F]/u', '', $note));
        if (preg_match('/<[^>]*>|<\s*\/?\s*(script|style)\b/iu', $note) === 1) {
            throw new InputException(__('HTML tags are not allowed in the courier note.'));
        }
        if ($note === '') {
            return null;
        }
        $max = $this->config->getNoteMaxLength($storeId);
        if (mb_strlen($note) > $max) {
            throw new InputException(__('The note for the courier can have at most %1 characters.', $max));
        }
        return $note;
    }

    /**
     * A scalar input as a trimmed string.
     *
     * @param mixed $value
     * @return string
     */
    private static function text(mixed $value): string
    {
        return is_scalar($value) ? trim((string) $value) : '';
    }

    /**
     * A boolean input (REST sends `true`, a form `1`).
     *
     * @param mixed $value
     * @return bool
     */
    private static function isTrue(mixed $value): bool
    {
        return $value === true || $value === 1 || $value === '1' || $value === 'true';
    }
}
