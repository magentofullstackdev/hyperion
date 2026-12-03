// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { describe, expect, it } from 'vitest';

import type { PickupOpeningHours } from '../../types/pickup-point.js';
import {
    formatTime,
    openState,
    openStateText,
    parseTime,
    weekTable,
    weekdayName,
    type OpeningHoursLabels,
} from '../opening-hours.js';

const LABELS: OpeningHoursLabels = {
    openNow: 'Open now',
    closedNow: 'Closed now',
    open24: 'Open 24 hours',
    opensAt: 'Opens at {time}',
    closesAt: 'Closes at {time}',
    closed: 'Closed',
};

/** A local moment of the week of 1 January 2024 (a Monday): day 1 to 7, hour, minute. */
function at(day: number, hour: number, minute = 0): Date {
    return new Date(2024, 0, day, hour, minute);
}

const WEEKDAYS: PickupOpeningHours[] = [1, 2, 3, 4, 5].map((day) => ({
    day: day as PickupOpeningHours['day'], open: '08:00', close: '20:00',
}));

function text(hours: readonly PickupOpeningHours[] | null, now: Date, alwaysOpen = false): string | null {
    const result = openStateText(openState(hours, alwaysOpen, now), LABELS, 'en_US', now);
    return result === null ? null : [result.status, result.detail].filter(Boolean).join(' / ');
}

describe('parseTime and formatTime', () => {
    it.each([
        ['08:00', 480], ['8:05', 485], ['00:00', 0], ['24:00', 1440], [' 23:59 ', 1439],
        ['24:30', null], ['12:60', null], ['noon', null], ['', null], [null, null], [800, null],
    ] as const)('reads %s as %s', (value, expected) => {
        expect(parseTime(value)).toBe(expected);
    });

    it('writes two digit hours and minutes', () => {
        expect(formatTime(485)).toBe('08:05');
        expect(formatTime(1440)).toBe('00:00');
    });
});

describe('openState', () => {
    it.each([
        ['Monday 10:00, during the hours', at(1, 10), 'Open now / Closes at 20:00'],
        ['Monday 08:00, the opening minute', at(1, 8), 'Open now / Closes at 20:00'],
        ['Monday 20:00, the closing minute', at(1, 20), 'Closed now / Opens at Tue 08:00'],
        ['Monday 07:59, before opening', at(1, 7, 59), 'Closed now / Opens at 08:00'],
        ['Friday 21:00, the weekend follows', at(5, 21), 'Closed now / Opens at Mon 08:00'],
        ['Sunday 12:00, a closed day', at(7, 12), 'Closed now / Opens at Mon 08:00'],
    ])('%s', (_name, now, expected) => {
        expect(text(WEEKDAYS, now)).toBe(expected);
    });

    it('keeps an interval that runs past midnight open on the next day', () => {
        const night: PickupOpeningHours[] = [{ day: 5, open: '22:00', close: '02:00' }];
        expect(text(night, at(5, 23, 30))).toBe('Open now / Closes at 02:00');
        expect(text(night, at(6, 0, 0))).toBe('Open now / Closes at 02:00');
        expect(text(night, at(6, 1, 59))).toBe('Open now / Closes at 02:00');
        expect(text(night, at(6, 2, 0))).toBe('Closed now / Opens at Fri 22:00');
    });

    it('runs Sunday night into Monday morning across the week boundary', () => {
        const sunday: PickupOpeningHours[] = [{ day: 7, open: '20:00', close: '03:00' }];
        expect(text(sunday, at(1, 1))).toBe('Open now / Closes at 03:00');
        expect(text(sunday, at(7, 21))).toBe('Open now / Closes at 03:00');
        expect(text(sunday, at(1, 4))).toBe('Closed now / Opens at Sun 20:00');
    });

    it('reads 00:00 to 24:00 and equal times as a whole day', () => {
        expect(text([{ day: 3, open: '00:00', close: '24:00' }], at(3, 23, 59))).toBe('Open now / Closes at 00:00');
        expect(text([{ day: 3, open: '00:00', close: '00:00' }], at(3, 0))).toBe('Open now / Closes at 00:00');
    });

    it('is always open when every day is a whole day, or when the point says so', () => {
        const all: PickupOpeningHours[] = [1, 2, 3, 4, 5, 6, 7].map((day) => ({
            day: day as PickupOpeningHours['day'], open: '00:00', close: '24:00',
        }));
        expect(text(all, at(4, 3))).toBe('Open 24 hours');
        expect(text(null, at(4, 3), true)).toBe('Open 24 hours');
    });

    it('keeps split shifts apart', () => {
        const split: PickupOpeningHours[] = [
            { day: 2, open: '15:00', close: '19:00' },
            { day: 2, open: '09:00', close: '12:30' },
        ];
        expect(text(split, at(2, 13))).toBe('Closed now / Opens at 15:00');
        expect(text(split, at(2, 11))).toBe('Open now / Closes at 12:30');
    });

    it('ignores closed days and unreadable entries', () => {
        const hours = [
            { day: 1, closed: true, open: '08:00', close: '20:00' },
            { day: 2, open: 'morning', close: '20:00' },
            { day: 9, open: '08:00', close: '20:00' },
        ] as unknown as PickupOpeningHours[];
        expect(text(hours, at(1, 10))).toBe('Closed now');
    });

    it('fills a Magento style placeholder as well', () => {
        const now = at(1, 10);
        const labels = { ...LABELS, closesAt: 'Chiude alle %1' };
        expect(openStateText(openState(WEEKDAYS, false, now), labels, 'it_IT', now)?.detail).toBe('Chiude alle 20:00');
    });

    it('knows nothing without hours', () => {
        expect(openState(null, false, at(1, 10))).toBeNull();
        expect(openState([], false, at(1, 10))).toBeNull();
        expect(text(null, at(1, 10))).toBeNull();
    });
});

describe('weekTable', () => {
    it('groups consecutive days with the same hours', () => {
        const hours: PickupOpeningHours[] = [
            ...WEEKDAYS,
            { day: 6, open: '09:00', close: '13:00' },
            { day: 7, closed: true },
        ];
        expect(weekTable(hours, false, LABELS, 'en_US')).toEqual([
            { days: 'Mon-Fri', hours: '08:00-20:00' },
            { days: 'Sat', hours: '09:00-13:00' },
            { days: 'Sun', hours: 'Closed' },
        ]);
    });

    it('writes split shifts, a whole day and missing days', () => {
        const hours: PickupOpeningHours[] = [
            { day: 1, open: '15:00', close: '19:00' },
            { day: 1, open: '09:00', close: '12:30' },
            { day: 3, open: '00:00', close: '24:00' },
            { day: 4, open: '22:00', close: '02:00' },
        ];
        expect(weekTable(hours, false, LABELS, 'en_US')).toEqual([
            { days: 'Mon', hours: '09:00-12:30, 15:00-19:00' },
            { days: 'Tue', hours: 'Closed' },
            { days: 'Wed', hours: 'Open 24 hours' },
            { days: 'Thu', hours: '22:00-02:00' },
            { days: 'Fri-Sun', hours: 'Closed' },
        ]);
    });

    it('uses the week day names of the locale', () => {
        expect(weekdayName(1, 'it_IT')).toBe('lun');
        expect(weekTable(WEEKDAYS, false, LABELS, 'it_IT')[0]?.days).toBe('lun-ven');
    });

    it('is one row for a point that is always open and empty without hours', () => {
        expect(weekTable(null, true, LABELS, 'en_US')).toEqual([{ days: 'Mon-Sun', hours: 'Open 24 hours' }]);
        expect(weekTable(null, false, LABELS, 'en_US')).toEqual([]);
    });
});
