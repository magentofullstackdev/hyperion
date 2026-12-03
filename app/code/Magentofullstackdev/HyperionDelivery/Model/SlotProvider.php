<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model;

/**
 * The delivery time slots of a store view (`hyperion_delivery/slots/rows`),
 * empty while slots are off.
 */
class SlotProvider
{
    /**
     * @param Config $config
     */
    public function __construct(private readonly Config $config)
    {
    }

    /**
     * Every configured slot, with its display label.
     *
     * @param int|null $storeId
     * @return array<int, array{code: string, label: string, from: string, to: string,
     *     weekdays: int[], methods: string[]}>
     */
    public function getSlots(?int $storeId = null): array
    {
        if (!$this->config->isSlotsEnabled($storeId)) {
            return [];
        }
        $slots = [];
        foreach ($this->config->getSlotRows($storeId) as $row) {
            $row['label'] = $this->labelOf($row);
            $slots[] = $row;
        }
        return $slots;
    }

    /**
     * The slots that apply to a method on a date.
     *
     * @param string $method `carrier_method`
     * @param string $date ISO date
     * @param int|null $storeId
     * @return array<int, array{code: string, label: string, from: string, to: string,
     *     weekdays: int[], methods: string[]}>
     */
    public function getSlotsFor(string $method, string $date, ?int $storeId = null): array
    {
        $day = Calendar::civil($date);
        if ($day === null || !MethodMatcher::isDelivery($method)) {
            return [];
        }
        $weekday = (int) $day->format('N');
        return array_values(array_filter(
            $this->getSlots($storeId),
            static fn (array $slot): bool => ($slot['weekdays'] === [] || in_array($weekday, $slot['weekdays'], true))
                && MethodMatcher::matchesAny($slot['methods'], $method)
        ));
    }

    /**
     * The label a shopper reads: the configured label, else the time range.
     *
     * @param array{code: string, label: string, from: string, to: string} $slot
     * @return string
     */
    private function labelOf(array $slot): string
    {
        if ($slot['label'] !== '') {
            return $slot['label'];
        }
        if ($slot['from'] !== '' && $slot['to'] !== '') {
            return (string) __('%1 to %2', $slot['from'], $slot['to']);
        }
        return $slot['code'];
    }
}
