// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Delivery estimate arithmetic of the product page, in the STORE time zone.
//
// Pure functions, no DOM. The server prints the calendar of the store in the
// `data-estimate` attribute of <hyperion-delivery-estimate> and the same
// algorithm runs in PHP (HyperionDelivery `Model\Calendar`); both are tested
// against one vector file.
//
//   1. `today` and the minutes since midnight are read in the store zone
//      (`Intl.DateTimeFormat` with `timeZone`); the visitor's zone is never
//      used.
//   2. A dispatch day is a date whose ISO weekday is in `dispatch` and that
//      is not a holiday; a delivery day likewise with `deliver`.
//   3. `start` is today when today is a dispatch day and the cutoff has not
//      passed, otherwise the first dispatch day after today. For a preorder,
//      a future `from` date replaces today: `start` is `from` when it is a
//      dispatch day, else the first dispatch day after it. The countdown
//      exists only when `start` is today.
//   4. `dispatch` is `start` advanced by `handling` dispatch days.
//   5. `earliest` and `latest` are `dispatch` advanced by `min` and `max`
//      delivery days. "Advanced by n" steps to the next calendar day n times,
//      counting only qualifying days.
//
// Dates are civil dates (year, month, day) stepped as integers; a weekday
// comes from `Date.UTC()`, which knows no daylight saving time. The only
// instant computed is the cutoff of today, solved for the UTC instant whose
// wall time in the store zone is the cutoff, so a countdown on the day a
// clock change happens is the true remaining time.

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CUTOFF = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MINUTE = 60_000;

// A calendar where no day qualifies (every weekday a holiday for a year)
// would step forever: past this many days the estimate is not shown.
const MAX_STEPS = 800;

/** `YYYY-MM-DD` of a civil date. */
const isoOf = ({ y, m, d }) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** A civil date from `YYYY-MM-DD`, null when the text is not a real date. */
function parseIsoDate(text) {
    const match = typeof text === 'string' ? ISO_DATE.exec(text) : null;
    if (!match) return null;
    const date = { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
    return isoOf(nextDay(date, 0)) === text ? date : null;
}

/** The civil date `days` after another (0 normalizes it). */
function nextDay({ y, m, d }, days = 1) {
    const at = new Date(Date.UTC(y, m - 1, d + days));
    return { y: at.getUTCFullYear(), m: at.getUTCMonth() + 1, d: at.getUTCDate() };
}

/** ISO weekday of a civil date, 1 = Monday to 7 = Sunday. */
const isoWeekday = ({ y, m, d }) => new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;

const isWeekdayList = (list) => Array.isArray(list) && list.length > 0
    && list.every((day) => Number.isInteger(day) && day >= 1 && day <= 7);

const isCount = (value) => Number.isInteger(value) && value >= 0 && value <= 366;

/**
 * Formatter of the store's wall clock, or null for a zone the browser does
 * not know (the constructor throws a RangeError).
 *
 * @param {string} tz
 * @returns {Intl.DateTimeFormat|null}
 */
export function storeClock(tz) {
    try {
        return new Intl.DateTimeFormat('en-CA', {
            timeZone: tz,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
        });
    } catch {
        return null;
    }
}

/** Wall time of an instant in the zone of a clock: the civil date and the minutes since midnight. */
function wallTime(clock, instant) {
    const parts = {};
    for (const part of clock.formatToParts(new Date(instant))) parts[part.type] = part.value;
    const hour = Number(parts.hour) % 24;
    return {
        date: { y: Number(parts.year), m: Number(parts.month), d: Number(parts.day) },
        minutes: hour * 60 + Number(parts.minute),
    };
}

/** A wall time read as if it were UTC, in milliseconds. */
const wallAsUtc = ({ date, minutes }) => Date.UTC(date.y, date.m - 1, date.d, 0, minutes);

/**
 * The UTC instant whose wall time in the store zone is `minutes` after the
 * midnight of `date`: the offset of the zone observed at `now` gives a first
 * candidate, the wall time read again at the candidate corrects it once.
 */
function instantOfWallTime(clock, date, minutes, now) {
    const wanted = Date.UTC(date.y, date.m - 1, date.d, 0, minutes);
    const nowMinute = Math.floor(now / MINUTE) * MINUTE;
    const offset = wallAsUtc(wallTime(clock, nowMinute)) - nowMinute;
    const candidate = wanted - offset;
    return candidate + (wanted - wallAsUtc(wallTime(clock, candidate)));
}

/**
 * The calendar of a payload in a normalized form, or null when a field is
 * missing or malformed. Only the keys the arithmetic reads are checked.
 *
 * @param {unknown} payload
 */
export function normalizeCalendar(payload) {
    if (!payload || typeof payload !== 'object') return null;
    const { tz, cutoff, handling, dispatch, deliver, holidays = [], min, max, from } = /** @type {Record<string, any>} */ (payload);
    if (typeof tz !== 'string' || tz === '') return null;
    const cut = typeof cutoff === 'string' ? CUTOFF.exec(cutoff) : null;
    if (!cut || !isCount(handling) || !isCount(min) || !isCount(max) || max < min) return null;
    if (!isWeekdayList(dispatch) || !isWeekdayList(deliver)) return null;
    if (!Array.isArray(holidays) || !holidays.every((day) => parseIsoDate(day))) return null;
    let fromDate = null;
    if (from !== undefined && from !== null && from !== '') {
        fromDate = parseIsoDate(from);
        if (!fromDate) return null;
    }
    const clock = storeClock(tz);
    if (!clock) return null;
    return {
        clock,
        cutoffMinutes: Number(cut[1]) * 60 + Number(cut[2]),
        handling,
        min,
        max,
        dispatch: new Set(dispatch),
        deliver: new Set(deliver),
        holidays: new Set(holidays),
        from: fromDate,
    };
}

/**
 * Advance a date by `count` qualifying days; null when no qualifying day
 * comes within the step limit.
 */
function advance(date, count, qualifies) {
    let day = date;
    for (let left = count, steps = 0; left > 0; steps += 1) {
        if (steps > MAX_STEPS) return null;
        day = nextDay(day);
        if (qualifies(day)) left -= 1;
    }
    return day;
}

/** The first qualifying day on or after a date; null past the step limit. */
function firstOnOrAfter(date, qualifies) {
    let day = date;
    for (let steps = 0; !qualifies(day); steps += 1) {
        if (steps > MAX_STEPS) return null;
        day = nextDay(day);
    }
    return day;
}

/**
 * The estimate of a payload at an instant.
 *
 * @param {unknown} payload the `data-estimate` keys: tz, cutoff, handling,
 *     dispatch, deliver, holidays, min, max and the optional from
 * @param {number|Date|string} now the instant (milliseconds, a Date or an ISO text)
 * @returns {{today: string, start: string, countdown: boolean, cutoffInstant?: string,
 *     dispatch: string, earliest: string, latest: string}|null}
 *     civil ISO dates in the store zone; `cutoffInstant` (UTC, only with a
 *     countdown) is the instant the cutoff of today passes; null for an
 *     invalid payload or instant
 */
export function computeEstimate(payload, now) {
    const calendar = normalizeCalendar(payload);
    const instant = now instanceof Date ? now.getTime() : (typeof now === 'string' ? Date.parse(now) : now);
    if (!calendar || typeof instant !== 'number' || !Number.isFinite(instant)) return null;

    const isHoliday = (day) => calendar.holidays.has(isoOf(day));
    const isDispatchDay = (day) => calendar.dispatch.has(isoWeekday(day)) && !isHoliday(day);
    const isDeliveryDay = (day) => calendar.deliver.has(isoWeekday(day)) && !isHoliday(day);

    const { date: today, minutes } = wallTime(calendar.clock, instant);
    let start;
    if (calendar.from && isoOf(calendar.from) > isoOf(today)) {
        start = firstOnOrAfter(calendar.from, isDispatchDay);
    } else if (isDispatchDay(today) && minutes < calendar.cutoffMinutes) {
        start = today;
    } else {
        start = firstOnOrAfter(nextDay(today), isDispatchDay);
    }
    if (!start) return null;

    const dispatch = advance(start, calendar.handling, isDispatchDay);
    const earliest = dispatch && advance(dispatch, calendar.min, isDeliveryDay);
    const latest = earliest && advance(earliest, calendar.max - calendar.min, isDeliveryDay);
    if (!dispatch || !earliest || !latest) return null;

    const countdown = isoOf(start) === isoOf(today);
    const result = { today: isoOf(today), start: isoOf(start), countdown };
    if (countdown) {
        const cutoff = instantOfWallTime(calendar.clock, today, calendar.cutoffMinutes, instant);
        result.cutoffInstant = new Date(cutoff).toISOString().replace(/\.\d{3}Z$/, 'Z');
    }
    return { ...result, dispatch: isoOf(dispatch), earliest: isoOf(earliest), latest: isoOf(latest) };
}

/**
 * The instant the next day begins in the store zone, in milliseconds: the
 * order day, and with it the estimate, can change there. Null for a zone the
 * browser does not know or an invalid instant. Where a clock change skips
 * midnight the instant found may lie before the change, so it can be at or
 * before `now`: a caller schedules from it only when it is ahead.
 *
 * @param {string} tz
 * @param {number} now milliseconds
 */
export function nextMidnight(tz, now) {
    const clock = typeof tz === 'string' && tz !== '' ? storeClock(tz) : null;
    if (!clock || !Number.isFinite(now)) return null;
    return instantOfWallTime(clock, nextDay(wallTime(clock, now).date), 0, now);
}

/**
 * Whole minutes left before a cutoff instant, floored; 0 once less than one
 * minute is left (the countdown then counts as passed).
 *
 * @param {string} cutoffInstant
 * @param {number} now milliseconds
 */
export function minutesLeft(cutoffInstant, now) {
    const left = Math.floor((Date.parse(cutoffInstant) - now) / MINUTE);
    return Number.isFinite(left) && left >= 1 ? left : 0;
}

/**
 * A civil date as the shopper reads it in the store locale ("Thursday 3
 * December"): formatted in UTC from `Date.UTC()` of the date, so neither
 * zone moves the day.
 *
 * @param {string} iso `YYYY-MM-DD`
 * @param {Intl.DateTimeFormat} formatter from `dateFormatter()`
 */
export function formatCivilDate(iso, formatter) {
    const date = parseIsoDate(iso);
    return date ? formatter.format(new Date(Date.UTC(date.y, date.m - 1, date.d))) : '';
}

/**
 * The formatter of the result dates in a locale, null for a locale the
 * browser refuses.
 *
 * @param {string} locale BCP 47 tag
 * @returns {Intl.DateTimeFormat|null}
 */
export function dateFormatter(locale) {
    try {
        return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    } catch {
        return null;
    }
}
