// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Distances of pickup points: the great circle distance between two
 * coordinates and the way a distance is written for the shopper, with the
 * number format of the store's locale (`Intl.NumberFormat`, unit style).
 *
 * Metric: below one kilometer in meters rounded to 10 m (`850 m`), then in
 * kilometers with one decimal below 10 km (`1.2 km`) and none above.
 * Imperial: below a tenth of a mile in feet rounded to 10 ft, then in miles
 * with the same decimals.
 */
import type { DistanceUnit } from '../types/pickup-point.js';

const EARTH_RADIUS_KM = 6371.0088;
const METERS_PER_MILE = 1609.344;
const FEET_PER_METER = 3.280839895;

export interface Coordinates {
    readonly lat: number;
    readonly lng: number;
}

/** The distance in kilometers along the earth's surface. */
export function haversineKm(from: Coordinates, to: Coordinates): number {
    const rad = (deg: number): number => (deg * Math.PI) / 180;
    const dLat = rad(to.lat - from.lat);
    const dLng = rad(to.lng - from.lng);
    const a = Math.sin(dLat / 2) ** 2
        + Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** `it_IT` and `it-IT` alike; a tag `Intl` refuses falls back to `en-US`. */
function languageTag(locale: string): string {
    const tag = String(locale || '').replace(/_/g, '-');
    try {
        return Intl.getCanonicalLocales(tag)[0] ?? 'en-US';
    } catch {
        return 'en-US';
    }
}

function format(value: number, unit: 'meter' | 'kilometer' | 'foot' | 'mile', locale: string, digits: number): string {
    return new Intl.NumberFormat(languageTag(locale), {
        style: 'unit',
        unit,
        unitDisplay: 'short',
        maximumFractionDigits: digits,
    }).format(value);
}

function large(value: number, unit: 'kilometer' | 'mile', locale: string): string {
    const digits = value < 9.95 ? 1 : 0;
    return format(value, unit, locale, digits);
}

/** The distance as the shopper reads it; an empty string for a missing or invalid one. */
export function formatDistance(meters: number | null | undefined, unit: DistanceUnit = 'km', locale = 'en_US'): string {
    if (typeof meters !== 'number' || !Number.isFinite(meters) || meters < 0) return '';
    if (unit === 'mi') {
        const miles = meters / METERS_PER_MILE;
        if (miles < 0.1) return format(Math.round((meters * FEET_PER_METER) / 10) * 10, 'foot', locale, 0);
        return large(miles, 'mile', locale);
    }
    const rounded = Math.round(meters / 10) * 10;
    if (rounded < 1000) return format(rounded, 'meter', locale, 0);
    return large(meters / 1000, 'kilometer', locale);
}
