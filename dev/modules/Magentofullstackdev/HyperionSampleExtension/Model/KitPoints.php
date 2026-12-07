<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Model;

/**
 * The points of the `locker_kit` method: five fixed points in the answer
 * shape of the pickup points kit's endpoint (`docs/shipping-extensions.md`),
 * the one source of truth for the endpoint, the validation plugin, the
 * order address plugin and the value provider.
 *
 * The list covers what the kit has to draw: a locker open around the clock,
 * a shop with structured opening hours, a point that cannot be chosen, a
 * point whose name is markup (it must render as text) and a point with
 * opening hours as plain text. Every point has coordinates, so a map draws
 * all five.
 *
 * Search: a term that occurs in the name, the street, the city or the
 * postcode answers the points that contain it; a term that matches no point
 * answers every point, like a carrier that answers the points nearest to a
 * postcode it does not serve. A country other than the points' one answers
 * none.
 */
class KitPoints
{
    public const COUNTRY = 'US';
    public const DEFAULT_LIMIT = 20;
    public const MAX_LIMIT = 50;

    /**
     * The name of the point whose name is markup, kept as one literal so a
     * check can compare the text the browser shows with it. The kit copies
     * the name into the address field `company`, so it holds no `<script>`
     * element: the web API refuses any string that does
     * (`Magento\Framework\Webapi\ServiceInputProcessor`), and the point
     * could be chosen but never saved.
     */
    public const HOSTILE_NAME = '<img src="x" onerror="window.__sampleHostilePoint=1">Riverside Drive Locker';

    private const TEXAS = ['region' => 'Texas', 'region_id' => 57];

    /**
     * @var array<string, array<string, mixed>>
     */
    private const POINTS = [
        'HK-101' => [
            'id' => 'HK-101',
            'name' => 'Congress Avenue Parcel Locker',
            'type' => 'locker',
            'street' => ['200 Congress Ave'],
            'city' => 'Austin',
            'postcode' => '78701',
            'lat' => 30.2650,
            'lng' => -97.7437,
            'always_open' => true,
            'features' => ['Parcel locker'],
        ],
        'HK-102' => [
            'id' => 'HK-102',
            'name' => 'Lamar Boulevard Pickup Shop',
            'type' => 'shop',
            'street' => ['1000 N Lamar Blvd'],
            'city' => 'Austin',
            'postcode' => '78703',
            'lat' => 30.2779,
            'lng' => -97.7531,
            'opening_hours' => [
                ['day' => 1, 'open' => '09:00', 'close' => '18:00'],
                ['day' => 2, 'open' => '09:00', 'close' => '18:00'],
                ['day' => 3, 'open' => '09:00', 'close' => '18:00'],
                ['day' => 4, 'open' => '09:00', 'close' => '18:00'],
                ['day' => 5, 'open' => '09:00', 'close' => '18:00'],
                ['day' => 6, 'open' => '10:00', 'close' => '14:00'],
                ['day' => 7, 'closed' => true],
            ],
            'phone' => '512-555-0102',
        ],
        'HK-103' => [
            'id' => 'HK-103',
            'name' => 'South First Street Locker',
            'type' => 'locker',
            'street' => ['1500 S 1st St'],
            'city' => 'Austin',
            'postcode' => '78704',
            'lat' => 30.2500,
            'lng' => -97.7550,
            'available' => false,
            'unavailable_note' => 'This locker is full.',
        ],
        'HK-104' => [
            'id' => 'HK-104',
            'name' => self::HOSTILE_NAME,
            'type' => 'locker',
            'street' => ['300 E Riverside Dr'],
            'city' => 'Austin',
            'postcode' => '78704',
            'lat' => 30.2560,
            'lng' => -97.7450,
            'opening_hours_text' => 'Every day 6:00 to 22:00',
        ],
        'HK-105' => [
            'id' => 'HK-105',
            'name' => 'Barton Springs Pickup Point',
            'type' => 'shop',
            'street' => ['2100 Barton Springs Rd'],
            'city' => 'Austin',
            'postcode' => '78704',
            'lat' => 30.2615,
            'lng' => -97.7690,
            'opening_hours_text' => 'Monday to Saturday 8:00 to 20:00',
        ],
    ];

    /**
     * One point in the endpoint's shape, null for an unknown id.
     *
     * @param string $id
     * @return array<string, mixed>|null
     */
    public function get(string $id): ?array
    {
        $point = self::POINTS[$id] ?? null;

        return $point === null ? null : $this->answerPoint($point);
    }

    /**
     * Whether the id names a point the shopper may choose.
     *
     * @param string $id
     * @return bool
     */
    public function isSelectable(string $id): bool
    {
        $point = self::POINTS[$id] ?? null;

        return $point !== null && ($point['available'] ?? true) === true;
    }

    /**
     * The answer of a search: `points` (at most `$limit`) and `total` (every match).
     *
     * @param string $query the term, empty for a search by position
     * @param string $country the country of the shipping address, empty for any
     * @param string $type a point type, empty for every type
     * @param int $limit 1 to 50
     * @return array{points: array<int, array<string, mixed>>, total: int}
     */
    public function search(
        string $query,
        string $country = '',
        string $type = '',
        int $limit = self::DEFAULT_LIMIT
    ): array {
        $country = strtoupper(trim($country));
        if ($country !== '' && $country !== self::COUNTRY) {
            return ['points' => [], 'total' => 0];
        }
        $type = trim($type);
        $candidates = array_values(array_filter(
            self::POINTS,
            static fn (array $point): bool => $type === '' || $point['type'] === $type
        ));
        $needle = mb_strtolower(trim($query));
        $found = $needle === '' ? $candidates : array_values(array_filter(
            $candidates,
            static fn (array $point): bool => str_contains(mb_strtolower(implode(' ', [
                $point['name'],
                implode(' ', $point['street']),
                $point['city'],
                $point['postcode'],
            ])), $needle)
        ));
        if ($found === []) {
            $found = $candidates;
        }
        $limit = max(1, min(self::MAX_LIMIT, $limit));

        return [
            'points' => array_map(
                fn (array $point): array => $this->answerPoint($point),
                array_slice($found, 0, $limit)
            ),
            'total' => count($found),
        ];
    }

    /**
     * A point in the shape the kit keeps in `state.point` (camelCase, the
     * street as a list), so a reload shows the whole card without a request.
     *
     * @param array<string, mixed> $point a point of `get()`
     * @return array<string, mixed>
     */
    public function statePoint(array $point): array
    {
        $keys = [
            'opening_hours' => 'openingHours',
            'opening_hours_text' => 'openingHoursText',
            'always_open' => 'alwaysOpen',
            'unavailable_note' => 'unavailableNote',
            'distance_m' => 'distanceM',
        ];
        $state = [];
        foreach ($point as $key => $value) {
            $state[$keys[$key] ?? $key] = $value;
        }

        return $state;
    }

    /**
     * The summary lines the kit prints for a point: the name, then
     * `street, postcode city`.
     *
     * @param array<string, mixed> $point a point of `get()`
     * @return string[]
     */
    public function summaryLines(array $point): array
    {
        $address = $point['address'];

        return [
            (string) $point['name'],
            sprintf('%s, %s %s', implode(' ', $address['street']), $address['postcode'], $address['city']),
        ];
    }

    /**
     * A point of the list in the endpoint's shape.
     *
     * @param array<string, mixed> $point
     * @return array<string, mixed>
     */
    private function answerPoint(array $point): array
    {
        $answer = [
            'id' => $point['id'],
            'name' => $point['name'],
            'type' => $point['type'],
            'address' => [
                'street' => $point['street'],
                'city' => $point['city'],
                'postcode' => $point['postcode'],
                'country_id' => self::COUNTRY,
            ] + self::TEXAS,
            'lat' => $point['lat'],
            'lng' => $point['lng'],
            'available' => $point['available'] ?? true,
        ];
        $optional = ['opening_hours', 'opening_hours_text', 'always_open', 'unavailable_note', 'features', 'phone'];
        foreach ($optional as $key) {
            if (array_key_exists($key, $point)) {
                $answer[$key] = $point[$key];
            }
        }

        return $answer;
    }
}
