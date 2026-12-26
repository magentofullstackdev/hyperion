// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The client half of the pickup points endpoint: the one JSON controller a
 * carrier writes for the `pickup-points` kit.
 *
 *   GET <endpoint>?q=&country=&lat=&lng=&type=&limit=&carrier=&method=&cart=
 *   200 { "points": [ ... ], "total": 14 }
 *
 * The query keeps that order and those names. An answer is untrusted: a
 * point without `id` (a string of at most 64 characters), `name` or the
 * four address fields (`street`, `city`, `postcode`, `country_id`) is
 * dropped, an unknown key is ignored, a field of the wrong type is left
 * out, at most 50 points are kept. A street, city or postcode counts only
 * when it still holds text once cleaned as an address field
 * (`addressText()`), because that is what the checkout sends when the
 * parcel goes to the point. Every string stays text: nothing here or in
 * the components that draw a point reads HTML from the endpoint. An
 * answer without a `points` list is a failure; its `message` is shown
 * when it is a string of at most 300 characters.
 */
import type { PickupOpeningHours, PickupPoint } from '../../types/pickup-point.js';

export const MAX_POINTS = 50;
export const MAX_ID_LENGTH = 64;
export const MAX_MESSAGE_LENGTH = 300;
export const DEFAULT_LIMIT = 20;
export const CACHE_SIZE = 20;

/** What the quote stores per address text. */
export const MAX_ADDRESS_TEXT = 255;
/** The length the platform's city rule allows. */
export const MAX_CITY = 100;
export const MAX_POSTCODE = 20;

/**
 * A text of the carrier's endpoint as an address field: one line (control
 * characters, unpaired surrogates and runs of whitespace become one space),
 * no `<` or `>`, no invisible format character, at most `max` code points.
 * The platform checks this address like a typed one and refuses
 * markup-shaped values, the quote cuts longer ones silently, and an unpaired
 * surrogate makes the JSON body unreadable for PHP, so a third party text
 * must not reach it as answered.
 *
 * The format characters go without a space in their place, because they take
 * none on the screen: direction controls, which would turn the text that
 * follows them on a label, zero width spaces, soft hyphens and the two
 * joiners. The joiners shape some scripts, but the platform's city rule
 * takes letters and marks only and would refuse the address. A cut never
 * parts a letter from its combining marks: the letter goes with them.
 */
export function addressText(value: string, max: number): string {
    const text = value.replace(/\p{Cf}/gu, '').replace(/[\p{Cc}\p{Cs}<>]/gu, ' ').replace(/\s+/gu, ' ').trim();
    const points = Array.from(text);
    let end = max;
    while (end > 0 && /\p{M}/u.test(points[end] ?? '')) end -= 1;
    return points.slice(0, end).join('').trim();
}

/** Everything one search sends. */
export interface PointQuery {
    readonly q: string;
    readonly country: string;
    readonly lat: number | null;
    readonly lng: number | null;
    readonly type: string;
    readonly limit: number;
    readonly carrier: string;
    readonly method: string;
    readonly cart: string;
}

export type PointsAnswer =
    | { readonly ok: true; readonly points: PickupPoint[]; readonly dropped: number }
    | { readonly ok: false; readonly message: string | null };

/** `options.limit` as a whole number from 1 to 50; 20 when it is not a number. */
export function clampLimit(raw: unknown): number {
    const value = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
    if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_LIMIT;
    return Math.min(MAX_POINTS, Math.max(1, Math.round(value)));
}

function coordinate(value: number | null): string {
    return value === null ? '' : String(Math.round(value * 1e6) / 1e6);
}

/** The query string of a search, in the documented order. */
export function queryString(query: PointQuery): string {
    return new URLSearchParams([
        ['q', query.q],
        ['country', query.country],
        ['lat', coordinate(query.lat)],
        ['lng', coordinate(query.lng)],
        ['type', query.type],
        ['limit', String(query.limit)],
        ['carrier', query.carrier],
        ['method', query.method],
        ['cart', query.cart],
    ]).toString();
}

/** The key of the per-term cache: the term, where, what type, for which method. */
export function cacheKey(query: PointQuery): string {
    return JSON.stringify([query.q.trim().toLowerCase(), query.country, coordinate(query.lat), coordinate(query.lng), query.type, query.method]);
}

/** The answers of the last searches, the oldest forgotten first. */
export class PointsCache {
    private readonly entries = new Map<string, PickupPoint[]>();

    public constructor(private readonly size: number = CACHE_SIZE) {}

    public get(key: string): PickupPoint[] | undefined {
        return this.entries.get(key);
    }

    public set(key: string, points: PickupPoint[]): void {
        this.entries.delete(key);
        this.entries.set(key, points);
        while (this.entries.size > this.size) {
            const oldest = this.entries.keys().next().value;
            if (oldest === undefined) break;
            this.entries.delete(oldest);
        }
    }

    public clear(): void {
        this.entries.clear();
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
}

function finite(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function hoursOf(raw: unknown): PickupOpeningHours[] | null {
    if (!Array.isArray(raw)) return null;
    const out: PickupOpeningHours[] = [];
    for (const entry of raw) {
        if (!isRecord(entry)) continue;
        const day = entry.day;
        if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 7) continue;
        const item: Record<string, unknown> = { day };
        if (entry.closed === true) item.closed = true;
        const open = text(entry.open);
        const close = text(entry.close);
        if (open !== null) item.open = open;
        if (close !== null) item.close = close;
        out.push(item as unknown as PickupOpeningHours);
    }
    return out;
}

/**
 * What a point id may not hold. The id goes back to the store as answered,
 * with the shipping save: a control character or an angle bracket is refused
 * there, and a lone surrogate makes the request body unreadable. The id is
 * the carrier's identity of the point, so such a point is dropped, never
 * given a cleaned id.
 */
const UNSAFE_ID = /[\p{Cc}\p{Cs}<>]/u;
/** A country code as the store saves it: two letters. */
const COUNTRY_CODE = /^[A-Za-z]{2}$/;

/**
 * A point of the answer in the shape the components draw; null when a
 * required field is missing, or when the id or the country code could not
 * be sent back to the store.
 */
export function parsePoint(raw: unknown): PickupPoint | null {
    if (!isRecord(raw)) return null;
    const id = text(raw.id);
    const name = text(raw.name);
    if (id === null || id.length > MAX_ID_LENGTH || UNSAFE_ID.test(id) || name === null || !isRecord(raw.address)) return null;
    const source = raw.address;
    const streetSource = typeof source.street === 'string' ? [source.street] : source.street;
    const street = Array.isArray(streetSource)
        ? streetSource.map(text).filter((line): line is string => line !== null)
        : [];
    const city = text(source.city);
    const postcode = text(source.postcode);
    const country = text(source.country_id);
    if (city === null || postcode === null || country === null || !COUNTRY_CODE.test(country)) return null;
    // The address the parcel would go to: a field empty once cleaned would be
    // refused by the checkout's completeness rule after the point was chosen.
    if (!street.some((line) => addressText(line, MAX_ADDRESS_TEXT) !== '')
        || addressText(city, MAX_CITY) === ''
        || addressText(postcode, MAX_POSTCODE) === '') return null;

    const address: Record<string, unknown> = { street, city, postcode, country_id: country };
    const region = text(source.region);
    if (region !== null) address.region = region;
    const regionId = finite(source.region_id);
    if (regionId !== null && Number.isInteger(regionId)) address.region_id = regionId;

    const point: Record<string, unknown> = { id, name, address, available: raw.available !== false };
    const type = text(raw.type);
    if (type !== null) point.type = type;
    const lat = finite(raw.lat);
    const lng = finite(raw.lng);
    if (lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        point.lat = lat;
        point.lng = lng;
    }
    const distance = finite(raw.distance_m);
    if (distance !== null && distance >= 0) point.distanceM = distance;
    const hours = hoursOf(raw.opening_hours);
    if (hours !== null && hours.length > 0) point.openingHours = hours;
    const hoursText = text(raw.opening_hours_text);
    if (hoursText !== null) point.openingHoursText = hoursText;
    if (raw.always_open === true) point.alwaysOpen = true;
    if (Array.isArray(raw.features)) {
        point.features = raw.features.map(text).filter((feature): feature is string => feature !== null);
    }
    const unavailableNote = text(raw.unavailable_note);
    if (unavailableNote !== null) point.unavailableNote = unavailableNote;
    const phone = text(raw.phone);
    if (phone !== null) point.phone = phone;
    const note = text(raw.note);
    if (note !== null) point.note = note;
    return point as unknown as PickupPoint;
}

/** The `message` of an answer when it may be shown as it is. */
export function answerMessage(raw: unknown): string | null {
    if (!isRecord(raw)) return null;
    const message = text(raw.message);
    return message !== null && message.length <= MAX_MESSAGE_LENGTH ? message : null;
}

/** Read an answer of the endpoint. */
export function parseAnswer(raw: unknown): PointsAnswer {
    if (!isRecord(raw) || !Array.isArray(raw.points)) return { ok: false, message: answerMessage(raw) };
    const points: PickupPoint[] = [];
    const seen = new Set<string>();
    let dropped = 0;
    for (const entry of raw.points) {
        const point = parsePoint(entry);
        if (point === null) {
            dropped += 1;
            continue;
        }
        if (seen.has(point.id) || points.length >= MAX_POINTS) continue;
        seen.add(point.id);
        points.push(point);
    }
    return { ok: true, points, dropped };
}
