// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The delivery estimate arithmetic runs on civil dates in the store zone.
// The vectors of the PHP calendar (HyperionDelivery, Test/Unit/_files) are
// the referee: every one must give the same dates here, whatever the time
// zone of the browser.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';
import { computeEstimate, dateFormatter, formatCivilDate, minutesLeft, nextMidnight, normalizeCalendar } from '../delivery-calendar.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../../..');
const VECTOR_FILE = resolve(repoRoot, 'app/code/Magentofullstackdev/HyperionDelivery/Test/Unit/_files/calendar-vectors.json');

function readVectors() {
    if (!existsSync(VECTOR_FILE)) return null;
    const file = JSON.parse(readFileSync(VECTOR_FILE, 'utf8'));
    return Array.isArray(file?.vectors) ? file.vectors : null;
}

const vectors = readVectors();

const run = (vector) => {
    const { now, ...payload } = vector.input;
    return computeEstimate(payload, now);
};

const WEEK = [1, 2, 3, 4, 5];
const base = {
    tz: 'Europe/Rome',
    cutoff: '14:00',
    handling: 1,
    dispatch: WEEK,
    deliver: [1, 2, 3, 4, 5, 6],
    holidays: ['2026-12-25', '2026-12-26', '2027-01-01'],
    min: 1,
    max: 2,
};

const originalTz = process.env.TZ;
const forceZone = (zone) => {
    process.env.TZ = zone;
};

afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
});

describe('delivery calendar vectors', () => {
    test('the shared vector file exists and holds vectors', () => {
        expect(vectors, `missing or empty: ${VECTOR_FILE}`).not.toBeNull();
        expect(vectors.length).toBeGreaterThan(0);
    });

    for (const zone of vectors?.length ? [undefined, 'Pacific/Auckland', 'America/Los_Angeles'] : []) {
        describe(`with the browser in ${zone ?? 'the default zone'}`, () => {
            test.each(vectors.map((vector) => [vector.name, vector]))('%s', (_name, vector) => {
                if (zone) forceZone(zone);
                expect(run(vector)).toEqual(vector.expected);
            });
        });
    }
});

describe('delivery calendar', () => {
    test('a weekday before the cutoff starts today and counts down to the cutoff', () => {
        expect(computeEstimate(base, '2026-12-03T09:30:00Z')).toEqual({
            today: '2026-12-03',
            start: '2026-12-03',
            countdown: true,
            cutoffInstant: '2026-12-03T13:00:00Z',
            dispatch: '2026-12-04',
            earliest: '2026-12-05',
            latest: '2026-12-07',
        });
    });

    test('at the cutoff the start moves to the next dispatch day and the countdown goes', () => {
        expect(computeEstimate(base, '2026-12-03T13:00:00Z')).toEqual({
            today: '2026-12-03',
            start: '2026-12-04',
            countdown: false,
            dispatch: '2026-12-07',
            earliest: '2026-12-08',
            latest: '2026-12-09',
        });
    });

    test('holidays are skipped as dispatch and as delivery days', () => {
        // Thursday 24 December after the cutoff: Friday 25 is a holiday, the
        // start is Monday 28; Saturday 26 is a holiday inside no span here.
        expect(computeEstimate({ ...base, handling: 0 }, '2026-12-24T15:00:00Z')).toMatchObject({
            today: '2026-12-24',
            start: '2026-12-28',
            dispatch: '2026-12-28',
            earliest: '2026-12-29',
            latest: '2026-12-30',
        });
        // The span crosses New Year's Day.
        expect(computeEstimate({ ...base, handling: 0, min: 2, max: 3 }, '2026-12-30T08:00:00Z')).toMatchObject({
            start: '2026-12-30',
            earliest: '2027-01-02',
            latest: '2027-01-04',
        });
    });

    test('a minimum of 0 delivers on the dispatch day', () => {
        expect(computeEstimate({ ...base, handling: 0, min: 0, max: 0 }, '2026-12-03T09:30:00Z')).toMatchObject({
            dispatch: '2026-12-03',
            earliest: '2026-12-03',
            latest: '2026-12-03',
        });
    });

    test('the cutoff instant is the true one on the days the clocks change', () => {
        const everyDay = { ...base, dispatch: [1, 2, 3, 4, 5, 6, 7] };
        // 29 March 2026: 02:00 becomes 03:00, 14:00 is summer time (UTC+2).
        expect(computeEstimate(everyDay, '2026-03-29T00:30:00Z')).toMatchObject({
            today: '2026-03-29',
            countdown: true,
            cutoffInstant: '2026-03-29T12:00:00Z',
        });
        // 25 October 2026: 03:00 becomes 02:00, 14:00 is winter time (UTC+1).
        expect(computeEstimate(everyDay, '2026-10-25T00:30:00Z')).toMatchObject({
            today: '2026-10-25',
            countdown: true,
            cutoffInstant: '2026-10-25T13:00:00Z',
        });
    });

    test('today is the civil date of the store zone, not of UTC', () => {
        // 20:00 UTC on Thursday is 09:00 on Friday in Auckland.
        expect(computeEstimate({ ...base, tz: 'Pacific/Auckland' }, '2026-12-03T20:00:00Z')).toMatchObject({
            today: '2026-12-04',
            start: '2026-12-04',
            countdown: true,
            cutoffInstant: '2026-12-04T01:00:00Z',
            dispatch: '2026-12-07',
        });
    });

    test('a future preorder date replaces today as the earliest start', () => {
        // Saturday 9 January 2027 is no dispatch day: the start is Monday 11.
        expect(computeEstimate({ ...base, from: '2027-01-09' }, '2026-12-03T09:30:00Z')).toEqual({
            today: '2026-12-03',
            start: '2027-01-11',
            countdown: false,
            dispatch: '2027-01-12',
            earliest: '2027-01-13',
            latest: '2027-01-14',
        });
        // A date that has passed changes nothing.
        expect(computeEstimate({ ...base, from: '2026-11-01' }, '2026-12-03T09:30:00Z'))
            .toEqual(computeEstimate(base, '2026-12-03T09:30:00Z'));
    });

    test('a week with a single delivery weekday waits for that weekday', () => {
        expect(computeEstimate({ ...base, deliver: [3], min: 1, max: 2 }, '2026-12-03T09:30:00Z')).toMatchObject({
            dispatch: '2026-12-04',
            earliest: '2026-12-09',
            latest: '2026-12-16',
        });
    });

    test('the result does not depend on the zone of the browser', () => {
        const expected = computeEstimate(base, '2026-03-29T00:30:00Z');
        for (const zone of ['Pacific/Auckland', 'America/Los_Angeles', 'Asia/Kolkata']) {
            forceZone(zone);
            // The zone of the process really changed: the local offset of a
            // winter date differs from the one of UTC.
            expect(new Date(Date.UTC(2026, 0, 15)).getTimezoneOffset()).not.toBe(0);
            expect(computeEstimate(base, '2026-03-29T00:30:00Z')).toEqual(expected);
        }
    });

    test.each([
        ['nothing', null],
        ['a text', 'calendar'],
        ['an unknown time zone', { ...base, tz: 'Mars/Olympus' }],
        ['an empty time zone', { ...base, tz: '' }],
        ['a cutoff without minutes', { ...base, cutoff: '14' }],
        ['a cutoff past midnight', { ...base, cutoff: '24:00' }],
        ['a negative handling', { ...base, handling: -1 }],
        ['a fractional minimum', { ...base, min: 1.5 }],
        ['a maximum below the minimum', { ...base, min: 3, max: 2 }],
        ['an empty dispatch week', { ...base, dispatch: [] }],
        ['a weekday 8', { ...base, deliver: [1, 8] }],
        ['a holiday that is no date', { ...base, holidays: ['2026-02-30'] }],
        ['a preorder date that is no date', { ...base, from: '2027-13-01' }],
    ])('a payload with %s gives no estimate', (_name, payload) => {
        expect(normalizeCalendar(payload)).toBeNull();
        expect(computeEstimate(payload, '2026-12-03T09:30:00Z')).toBeNull();
    });

    test('an invalid instant gives no estimate', () => {
        expect(computeEstimate(base, 'not a date')).toBeNull();
        expect(computeEstimate(base, Number.NaN)).toBeNull();
    });

    test('a calendar where no day qualifies gives no estimate instead of stepping forever', () => {
        const holidays = [];
        for (let day = 0; day < 900; day += 1) {
            holidays.push(new Date(Date.UTC(2026, 11, 3 + day)).toISOString().slice(0, 10));
        }
        expect(computeEstimate({ ...base, holidays }, '2026-12-03T09:30:00Z')).toBeNull();
    });
});

describe('delivery calendar helpers', () => {
    test('minutes left are floored and under one minute count as passed', () => {
        const cutoff = '2026-12-03T13:00:00Z';
        expect(minutesLeft(cutoff, Date.parse('2026-12-03T11:58:30Z'))).toBe(61);
        expect(minutesLeft(cutoff, Date.parse('2026-12-03T12:59:00Z'))).toBe(1);
        expect(minutesLeft(cutoff, Date.parse('2026-12-03T12:59:01Z'))).toBe(0);
        expect(minutesLeft(cutoff, Date.parse('2026-12-03T13:05:00Z'))).toBe(0);
    });

    test('a civil date is formatted in the locale without moving the day', () => {
        const formatter = dateFormatter('en-GB');
        forceZone('Pacific/Auckland');
        expect(formatCivilDate('2026-12-05', formatter)).toBe('Saturday 5 December');
        forceZone('America/Los_Angeles');
        expect(formatCivilDate('2026-12-05', formatter)).toBe('Saturday 5 December');
        expect(formatCivilDate('2026-12-05', dateFormatter('it-IT'))).toBe('sabato 5 dicembre');
    });

    test('the next midnight is the start of the next day in the store zone, clock changes included', () => {
        const next = (tz, iso) => new Date(nextMidnight(tz, Date.parse(iso))).toISOString();
        expect(next('Europe/Rome', '2026-12-04T17:00:00Z')).toBe('2026-12-04T23:00:00.000Z');
        // The day the clocks go back, and the evening before they go forward.
        expect(next('Europe/Rome', '2026-10-25T12:00:00Z')).toBe('2026-10-25T23:00:00.000Z');
        expect(next('Europe/Rome', '2026-03-28T22:30:00Z')).toBe('2026-03-28T23:00:00.000Z');
        expect(next('Asia/Kathmandu', '2026-12-04T17:00:00Z')).toBe('2026-12-04T18:15:00.000Z');
    });

    test('where a clock change skips midnight the instant found is not after the start of the day', () => {
        // Santiago moves from 23:59 to 01:00 at 04:00 UTC.
        expect(nextMidnight('America/Santiago', Date.parse('2026-09-05T23:00:00Z'))).toBeLessThanOrEqual(Date.parse('2026-09-06T04:00:00Z'));
    });

    test('an unknown zone or instant gives no midnight', () => {
        expect(nextMidnight('Mars/Olympus', Date.parse('2026-12-04T17:00:00Z'))).toBeNull();
        expect(nextMidnight('', Date.parse('2026-12-04T17:00:00Z'))).toBeNull();
        expect(nextMidnight('Europe/Rome', Number.NaN)).toBeNull();
    });

    test('a locale the browser refuses gives no formatter', () => {
        expect(dateFormatter('not a locale!')).toBeNull();
    });
});
