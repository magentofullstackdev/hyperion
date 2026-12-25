// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { describe, expect, it } from 'vitest';

import { PointsCache, answerMessage, cacheKey, clampLimit, parseAnswer, parsePoint, queryString, type PointQuery } from '../endpoint.js';

const QUERY: PointQuery = {
    q: '20121', country: 'IT', lat: null, lng: null, type: '', limit: 20,
    carrier: 'acme', method: 'locker_std', cart: 'mask123',
};

const VALID = {
    id: 'IT12345',
    name: 'Locker Porta Venezia',
    type: 'locker',
    address: { street: ['Corso Buenos Aires 1'], city: 'Milano', postcode: '20124', country_id: 'IT', region: 'MI', region_id: null },
    lat: 45.4781,
    lng: 9.2055,
    distance_m: 850,
    opening_hours: [{ day: 1, open: '08:00', close: '20:00' }, { day: 7, closed: true }, { day: 8, open: '08:00' }],
    opening_hours_text: null,
    always_open: false,
    features: ['card_payment', 'wheelchair'],
    note: 'Inside the supermarket',
    unknown_key: { nested: true },
};

describe('the query', () => {
    it('sends the parameters in the documented order', () => {
        expect(queryString(QUERY)).toBe('q=20121&country=IT&lat=&lng=&type=&limit=20&carrier=acme&method=locker_std&cart=mask123');
        expect(queryString({ ...QUERY, q: '', lat: 45.123456789, lng: 9.1 })).toBe(
            'q=&country=IT&lat=45.123457&lng=9.1&type=&limit=20&carrier=acme&method=locker_std&cart=mask123'
        );
    });

    it.each([[undefined, 20], [0, 1], [-3, 1], [7.4, 7], [80, 50], ['12', 12], ['many', 20], [Number.NaN, 20]])(
        'clamps the limit %s to %s', (raw, expected) => {
            expect(clampLimit(raw)).toBe(expected);
        }
    );

    it('keys the cache by term, country, position, type and method, not by cart or limit', () => {
        expect(cacheKey(QUERY)).toBe(cacheKey({ ...QUERY, q: ' 20121 ', cart: '', limit: 5, carrier: 'other' }));
        expect(cacheKey(QUERY)).not.toBe(cacheKey({ ...QUERY, type: 'locker' }));
        expect(cacheKey(QUERY)).not.toBe(cacheKey({ ...QUERY, method: 'locker_xl' }));
        expect(cacheKey(QUERY)).not.toBe(cacheKey({ ...QUERY, country: 'FR' }));
        expect(cacheKey(QUERY)).not.toBe(cacheKey({ ...QUERY, lat: 1, lng: 2 }));
    });
});

describe('PointsCache', () => {
    it('forgets the oldest answer beyond its size', () => {
        const cache = new PointsCache(2);
        cache.set('a', []);
        cache.set('b', []);
        cache.set('c', []);
        expect(cache.get('a')).toBeUndefined();
        expect(cache.get('b')).toEqual([]);
        expect(cache.get('c')).toEqual([]);
    });
});

describe('parsePoint', () => {
    it('reads a complete point into the component shape and ignores unknown keys', () => {
        expect(parsePoint(VALID)).toEqual({
            id: 'IT12345',
            name: 'Locker Porta Venezia',
            type: 'locker',
            address: { street: ['Corso Buenos Aires 1'], city: 'Milano', postcode: '20124', country_id: 'IT', region: 'MI' },
            lat: 45.4781,
            lng: 9.2055,
            distanceM: 850,
            openingHours: [{ day: 1, open: '08:00', close: '20:00' }, { day: 7, closed: true }],
            features: ['card_payment', 'wheelchair'],
            available: true,
            note: 'Inside the supermarket',
        });
    });

    it.each([
        ['no id', { ...VALID, id: undefined }],
        ['a numeric id', { ...VALID, id: 12345 }],
        ['an id longer than 64 characters', { ...VALID, id: 'x'.repeat(65) }],
        ['no name', { ...VALID, name: '  ' }],
        ['no street', { ...VALID, address: { ...VALID.address, street: [] } }],
        ['no city', { ...VALID, address: { ...VALID.address, city: undefined } }],
        ['no postcode', { ...VALID, address: { ...VALID.address, postcode: '' } }],
        ['no country', { ...VALID, address: { ...VALID.address, country_id: null } }],
        ['no address', { ...VALID, address: 'Milano' }],
        ['a city made only of angle brackets', { ...VALID, address: { ...VALID.address, city: '<>' } }],
        ['a postcode made only of control characters', { ...VALID, address: { ...VALID.address, postcode: '\u0000\u0007\u001b' } }],
        ['street lines that are empty once cleaned', { ...VALID, address: { ...VALID.address, street: ['<>', ' \u0001 '] } }],
        ['an id that holds a tag', { ...VALID, id: 'IT<script>1</script>' }],
        ['an id that holds one angle bracket', { ...VALID, id: 'IT>12345' }],
        ['an id that holds a control character', { ...VALID, id: 'IT\u000012345' }],
        ['an id that holds a line break inside', { ...VALID, id: 'IT\n12345' }],
        ['an id that holds a lone surrogate', { ...VALID, id: 'IT\ud83d12345' }],
        ['a country name instead of its code', { ...VALID, address: { ...VALID.address, country_id: 'Italy' } }],
        ['a three letter country code', { ...VALID, address: { ...VALID.address, country_id: 'ITA' } }],
        ['a country code with a digit', { ...VALID, address: { ...VALID.address, country_id: 'I1' } }],
        ['a country code that holds a lone surrogate', { ...VALID, address: { ...VALID.address, country_id: 'I\ud83d' } }],
    ])('drops a point with %s', (_name, raw) => {
        expect(parsePoint(raw)).toBeNull();
    });

    it('keeps the id and the country code as answered when the store can read them back', () => {
        const parsed = parsePoint({ ...VALID, id: 'it/12 345_\u00e9-#7', address: { ...VALID.address, country_id: 'it' } });
        expect(parsed?.id).toBe('it/12 345_\u00e9-#7');
        expect(parsed?.address.country_id).toBe('it');
    });

    it('keeps the text of an address that holds text once cleaned, as answered', () => {
        const parsed = parsePoint({ ...VALID, address: { ...VALID.address, street: ['<>', 'Corso\tBuenos Aires 1'], city: '<Milano>' } });
        expect(parsed?.address.street).toEqual(['<>', 'Corso\tBuenos Aires 1']);
        expect(parsed?.address.city).toBe('<Milano>');
    });

    it('keeps an unavailable point and leaves out fields of the wrong type', () => {
        const parsed = parsePoint({ ...VALID, available: false, unavailable_note: 'Full', lat: 'north', distance_m: -5, features: 'all' });
        expect(parsed?.available).toBe(false);
        expect(parsed?.unavailableNote).toBe('Full');
        expect(parsed).not.toHaveProperty('lat');
        expect(parsed).not.toHaveProperty('lng');
        expect(parsed).not.toHaveProperty('distanceM');
        expect(parsed).not.toHaveProperty('features');
    });
});

describe('parseAnswer', () => {
    it('counts the dropped points, removes duplicates and keeps at most 50', () => {
        const many = Array.from({ length: 60 }, (_, i) => ({ ...VALID, id: `P${i}` }));
        const answer = parseAnswer({ points: [{ name: 'no id' }, VALID, VALID, ...many], total: 62 });
        expect(answer.ok).toBe(true);
        if (!answer.ok) return;
        expect(answer.dropped).toBe(1);
        expect(answer.points).toHaveLength(50);
        expect(answer.points.filter((p) => p.id === 'IT12345')).toHaveLength(1);
    });

    it('is a failure without a points list, with a message that may be shown', () => {
        expect(parseAnswer({ message: 'The service is closed for maintenance.' })).toEqual({ ok: false, message: 'The service is closed for maintenance.' });
        expect(parseAnswer({ message: 'x'.repeat(301) })).toEqual({ ok: false, message: null });
        expect(parseAnswer(null)).toEqual({ ok: false, message: null });
        expect(parseAnswer('<html>')).toEqual({ ok: false, message: null });
        expect(answerMessage({ message: 42 })).toBeNull();
    });
});
