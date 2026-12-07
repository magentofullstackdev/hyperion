// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Opening hours of a pickup point: a compact week table and the state of
 * the moment ("Open now", "Closes at 20:00"). Pure functions.
 *
 * The hours are local times of the point and the clock is the browser's:
 * no time zone conversion, so a shopper in another zone reads the point's
 * own times. An interval whose `close` is not after its `open` runs past
 * midnight into the next day (`22:00` to `02:00`); equal times are a
 * whole day, and so is `00:00` to `24:00`. A day the list does not name,
 * or names as `closed`, is a closed day. Days are ISO week days, 1 Monday
 * to 7 Sunday; Sunday's night runs into Monday.
 *
 * Strings come from the caller (`OpeningHoursLabels`, already translated);
 * `{time}` (or `%1`) in `opensAt` and `closesAt` is replaced. Week day
 * names come from `Intl.DateTimeFormat(locale, { weekday: 'short' })`.
 */
import type { PickupOpeningHours, PickupWeekDay } from '../types/pickup-point.js';

const DAY = 1440;
const WEEK = 7 * DAY;

export interface OpeningHoursLabels {
    /** "Open now" */
    readonly openNow: string;
    /** "Closed now" */
    readonly closedNow: string;
    /** "Open 24 hours" */
    readonly open24: string;
    /** "Opens at {time}" */
    readonly opensAt: string;
    /** "Closes at {time}" */
    readonly closesAt: string;
    /** "Closed all day", a closed day of the week table */
    readonly closed: string;
}

/** The state of a point at a given moment. */
export type OpenState =
    | { readonly kind: 'always' }
    | { readonly kind: 'open'; readonly closesAt: WeekTime }
    | { readonly kind: 'closed'; readonly opensAt: WeekTime | null };

/** A moment of the week: the ISO day and the minutes after midnight. */
export interface WeekTime {
    readonly day: PickupWeekDay;
    readonly minutes: number;
}

/** One line of the week table: one day or a run of days with the same hours. */
export interface WeekRow {
    readonly days: string;
    readonly hours: string;
}

interface Interval {
    readonly start: number;
    readonly end: number;
}

/** Minutes after midnight of `HH:MM` (`24:00` allowed); null when it is not a time. */
export function parseTime(value: unknown): number | null {
    if (typeof value !== 'string') return null;
    const match = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(value);
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (minutes > 59 || hours > 24 || (hours === 24 && minutes !== 0)) return null;
    return hours * 60 + minutes;
}

/** `HH:MM` of minutes after midnight. */
export function formatTime(minutes: number): string {
    const m = ((minutes % DAY) + DAY) % DAY;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function isDay(value: unknown): value is PickupWeekDay {
    return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 7;
}

/** The open interval of one entry in minutes of the week, or null (closed day, unreadable times). */
function intervalOf(entry: PickupOpeningHours): Interval | null {
    if (!isDay(entry.day) || entry.closed === true) return null;
    const open = parseTime(entry.open);
    const close = parseTime(entry.close);
    if (open === null || close === null || open === DAY) return null;
    const start = (entry.day - 1) * DAY + open;
    const length = close > open ? close - open : close + DAY - open;
    return { start, end: start + length };
}

/** The open intervals over three weeks (the one before, this one, the next), merged. */
function weekIntervals(hours: readonly PickupOpeningHours[]): Interval[] {
    const base = hours.map(intervalOf).filter((interval): interval is Interval => interval !== null);
    const all: Interval[] = [];
    for (const offset of [-WEEK, 0, WEEK]) {
        for (const interval of base) all.push({ start: interval.start + offset, end: interval.end + offset });
    }
    all.sort((a, b) => a.start - b.start);
    const merged: Interval[] = [];
    for (const interval of all) {
        const last = merged[merged.length - 1];
        if (last !== undefined && interval.start <= last.end) {
            merged[merged.length - 1] = { start: last.start, end: Math.max(last.end, interval.end) };
        } else {
            merged.push(interval);
        }
    }
    return merged;
}

function weekTimeOf(minuteOfWeek: number): WeekTime {
    const m = ((minuteOfWeek % WEEK) + WEEK) % WEEK;
    return { day: (Math.floor(m / DAY) + 1) as PickupWeekDay, minutes: m % DAY };
}

/** The ISO day and the minute of the week of a moment of the browser clock. */
export function weekMinuteOf(now: Date): number {
    const day = now.getDay() === 0 ? 7 : now.getDay();
    return (day - 1) * DAY + now.getHours() * 60 + now.getMinutes();
}

/**
 * Open or closed at `now`, when it closes or opens next. Null when nothing
 * is known (no hours, not always open).
 */
export function openState(
    hours: readonly PickupOpeningHours[] | null | undefined,
    alwaysOpen: boolean | null | undefined,
    now: Date
): OpenState | null {
    if (alwaysOpen === true) return { kind: 'always' };
    if (!Array.isArray(hours) || hours.length === 0) return null;
    const intervals = weekIntervals(hours);
    if (intervals.some((interval) => interval.end - interval.start >= WEEK)) return { kind: 'always' };
    const minute = weekMinuteOf(now);
    const current = intervals.find((interval) => interval.start <= minute && minute < interval.end);
    if (current !== undefined) return { kind: 'open', closesAt: weekTimeOf(current.end) };
    const next = intervals.find((interval) => interval.start > minute);
    return { kind: 'closed', opensAt: next === undefined ? null : weekTimeOf(next.start) };
}

function languageTag(locale: string): string {
    const tag = String(locale || '').replace(/_/g, '-');
    try {
        return Intl.getCanonicalLocales(tag)[0] ?? 'en-US';
    } catch {
        return 'en-US';
    }
}

/** The short name of an ISO week day in `locale` (`Mon`, `lun`). */
export function weekdayName(day: PickupWeekDay, locale: string): string {
    // 1 January 2024 is a Monday.
    return new Intl.DateTimeFormat(languageTag(locale), { weekday: 'short', timeZone: 'UTC' })
        .format(new Date(Date.UTC(2024, 0, day)));
}

/** `{time}` (the checkout's placeholder) or `%1` (Magento's) in a label. */
function fill(template: string, time: string): string {
    return template.includes('{time}') ? template.replace('{time}', time) : template.replace('%1', time);
}

/**
 * The state as two texts: the status ("Open now", "Closed now", "Open 24
 * hours") and the detail ("Closes at 20:00", "Opens at 08:00", "Opens at
 * Tue 08:00" when it opens on another day), or null when nothing is known.
 */
export function openStateText(
    state: OpenState | null,
    labels: OpeningHoursLabels,
    locale: string,
    now: Date
): { readonly status: string; readonly detail: string | null } | null {
    if (state === null) return null;
    if (state.kind === 'always') return { status: labels.open24, detail: null };
    if (state.kind === 'open') return { status: labels.openNow, detail: fill(labels.closesAt, formatTime(state.closesAt.minutes)) };
    if (state.opensAt === null) return { status: labels.closedNow, detail: null };
    const today = weekTimeOf(weekMinuteOf(now)).day;
    const time = formatTime(state.opensAt.minutes);
    const when = state.opensAt.day === today ? time : `${weekdayName(state.opensAt.day, locale)} ${time}`;
    return { status: labels.closedNow, detail: fill(labels.opensAt, when) };
}

/** The hours of one day as text: `08:00-12:00, 15:00-19:00`, the "Open 24 hours" label, or the closed day label. */
function dayText(hours: readonly PickupOpeningHours[], day: PickupWeekDay, labels: OpeningHoursLabels): string {
    const ranges: { open: number; close: number }[] = [];
    for (const entry of hours) {
        if (entry.day !== day || entry.closed === true) continue;
        const open = parseTime(entry.open);
        const close = parseTime(entry.close);
        if (open === null || close === null || open === DAY) continue;
        if (close === open || (open === 0 && close === DAY)) return labels.open24;
        ranges.push({ open, close });
    }
    if (ranges.length === 0) return labels.closed;
    ranges.sort((a, b) => a.open - b.open);
    return ranges.map((range) => `${formatTime(range.open)}-${range.close === DAY ? '24:00' : formatTime(range.close)}`).join(', ');
}

/**
 * The week as rows, Monday first, consecutive days with the same hours in
 * one row (`Mon-Fri`). Empty when there are no hours; one row for a point
 * that is always open.
 */
export function weekTable(
    hours: readonly PickupOpeningHours[] | null | undefined,
    alwaysOpen: boolean | null | undefined,
    labels: OpeningHoursLabels,
    locale: string
): WeekRow[] {
    if (alwaysOpen === true) {
        return [{ days: `${weekdayName(1, locale)}-${weekdayName(7, locale)}`, hours: labels.open24 }];
    }
    if (!Array.isArray(hours) || hours.length === 0) return [];
    const rows: WeekRow[] = [];
    let first: PickupWeekDay = 1;
    let text = dayText(hours, 1, labels);
    for (let day = 2; day <= 8; day += 1) {
        const next = day <= 7 ? dayText(hours, day as PickupWeekDay, labels) : null;
        if (next === text) continue;
        const last = (day - 1) as PickupWeekDay;
        const days = first === last ? weekdayName(first, locale) : `${weekdayName(first, locale)}-${weekdayName(last, locale)}`;
        rows.push({ days, hours: text });
        if (next !== null) {
            first = day as PickupWeekDay;
            text = next;
        }
    }
    return rows;
}
