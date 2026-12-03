// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { describe, expect, it } from 'vitest';

import { formatDistance, haversineKm } from '../distance.js';

/** Intl may print a narrow no-break space between number and unit. */
const plain = (text: string): string => text.replace(/[\u00a0\u202f]/g, ' ');

describe('formatDistance', () => {
    it.each([
        [850, 'km', 'en_US', '850 m'],
        [853, 'km', 'en_US', '850 m'],
        [0, 'km', 'en_US', '0 m'],
        [996, 'km', 'en_US', '1 km'],
        [1234, 'km', 'en_US', '1.2 km'],
        [1234, 'km', 'it_IT', '1,2 km'],
        [1234, 'km', 'de-DE', '1,2 km'],
        [9940, 'km', 'en_US', '9.9 km'],
        [12_600, 'km', 'en_US', '13 km'],
        [1_250_000, 'km', 'en_US', '1,250 km'],
        [1_250_000, 'km', 'it_IT', '1250 km'],
        [100, 'mi', 'en_US', '330 ft'],
        [1609.344, 'mi', 'en_US', '1 mi'],
        [4023.36, 'mi', 'en_US', '2.5 mi'],
    ] as const)('writes %d m in %s for %s as "%s"', (meters, unit, locale, expected) => {
        expect(plain(formatDistance(meters, unit, locale))).toBe(expected);
    });

    it.each([null, undefined, Number.NaN, -1, Number.POSITIVE_INFINITY])('writes nothing for %s', (meters) => {
        expect(formatDistance(meters as number | null | undefined)).toBe('');
    });

    it('falls back to English for a locale Intl refuses', () => {
        expect(plain(formatDistance(1234, 'km', 'not a locale!'))).toBe('1.2 km');
    });
});

describe('haversineKm', () => {
    it('is zero for the same point', () => {
        expect(haversineKm({ lat: 45.4642, lng: 9.19 }, { lat: 45.4642, lng: 9.19 })).toBe(0);
    });

    it('measures Milan to Rome within a kilometer', () => {
        const km = haversineKm({ lat: 45.4642, lng: 9.19 }, { lat: 41.9028, lng: 12.4964 });
        expect(km).toBeGreaterThan(476);
        expect(km).toBeLessThan(478);
    });

    it('is symmetric and handles the antimeridian', () => {
        const a = { lat: 0, lng: 179.5 };
        const b = { lat: 0, lng: -179.5 };
        expect(haversineKm(a, b)).toBeCloseTo(haversineKm(b, a), 10);
        expect(haversineKm(a, b)).toBeCloseTo(111.2, 0);
    });
});
