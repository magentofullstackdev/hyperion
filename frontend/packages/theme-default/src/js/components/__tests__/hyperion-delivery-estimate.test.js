// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-delivery-estimate -- the server's sentence is replaced by the
// dates of the store calendar, once at connect and then once a minute while
// the cutoff of today is ahead, else at the store's next midnight; nothing
// changes for a payload it cannot use.

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import '../hyperion-delivery-estimate.js';
import { mount } from './helpers.js';

const STATIC = 'Delivery in 1 to 2 working days after dispatch';

const PAYLOAD = {
    v: 1,
    tz: 'Europe/Rome',
    cutoff: '14:00',
    handling: 1,
    dispatch: [1, 2, 3, 4, 5],
    deliver: [1, 2, 3, 4, 5, 6],
    holidays: ['2026-12-25', '2026-12-26', '2027-01-01'],
    min: 1,
    max: 2,
    state: 'in_stock',
    countdown: true,
    locale: 'en-GB',
};

const PHRASES = {
    single: 'Order within %1 for delivery on %2',
    range: 'Order within %1 for delivery between %2 and %3',
    laterSingle: 'Order now for delivery on %1',
    laterRange: 'Order now for delivery between %1 and %2',
    hm: '%1 h %2 min',
    m: '%1 min',
};

function estimate(payload = PAYLOAD, phrases = PHRASES) {
    const el = document.createElement('hyperion-delivery-estimate');
    el.setAttribute('data-estimate', typeof payload === 'string' ? payload : JSON.stringify(payload));
    el.setAttribute('data-l10n', JSON.stringify(phrases));
    const text = document.createElement('span');
    text.setAttribute('data-hyperion-estimate-text', '');
    text.textContent = STATIC;
    el.appendChild(text);
    return el;
}

const textOf = (el) => el.querySelector('[data-hyperion-estimate-text]').textContent;

let hidden = false;

beforeEach(() => {
    hidden = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
});

afterEach(() => {
    vi.useRealTimers();
    delete document.hidden;
});

const at = (iso) => vi.useFakeTimers({ now: Date.parse(iso), toFake: ['setTimeout', 'clearTimeout', 'Date'] });

describe('hyperion-delivery-estimate', () => {
    test('registers the custom element tag', () => {
        expect(customElements.get('hyperion-delivery-estimate')).toBeTypeOf('function');
    });

    test('replaces the sentence once at connect with the countdown and the dates', async () => {
        at('2026-12-03T09:30:00Z');
        const el = estimate();
        const text = el.firstElementChild;
        await mount(el);
        expect(textOf(el)).toBe('Order within 3 h 30 min for delivery between Saturday 5 December and Monday 7 December');
        // The same node: only its text changed.
        expect(el.firstElementChild).toBe(text);
        expect(el.children).toHaveLength(1);
    });

    test('a single delivery day and less than an hour use their phrases', async () => {
        at('2026-12-03T12:15:00Z');
        const el = await mount(estimate({ ...PAYLOAD, min: 2, max: 2 }));
        expect(textOf(el)).toBe('Order within 45 min for delivery on Monday 7 December');
    });

    test('recomputes on every minute boundary while the cutoff is ahead', async () => {
        at('2026-12-03T09:30:20Z');
        const el = await mount(estimate());
        expect(textOf(el)).toBe('Order within 3 h 29 min for delivery between Saturday 5 December and Monday 7 December');
        expect(vi.getTimerCount()).toBe(1);
        vi.advanceTimersByTime(40_000);
        expect(textOf(el)).toBe('Order within 3 h 29 min for delivery between Saturday 5 December and Monday 7 December');
        vi.advanceTimersByTime(60_000);
        expect(textOf(el)).toBe('Order within 3 h 28 min for delivery between Saturday 5 December and Monday 7 December');
        expect(vi.getTimerCount()).toBe(1);
    });

    test('switches to the later phrase and the next dates when the cutoff passes, then waits for the store midnight', async () => {
        at('2026-12-03T12:58:30Z');
        const el = await mount(estimate());
        expect(textOf(el)).toBe('Order within 1 min for delivery between Saturday 5 December and Monday 7 December');
        vi.advanceTimersByTime(30_000);
        expect(textOf(el)).toBe('Order within 1 min for delivery between Saturday 5 December and Monday 7 December');
        vi.advanceTimersByTime(60_000);
        expect(textOf(el)).toBe('Order now for delivery between Tuesday 8 December and Wednesday 9 December');
        expect(vi.getTimerCount()).toBe(1);
    });

    test('under one minute before the cutoff the countdown counts as passed', async () => {
        at('2026-12-03T12:59:30Z');
        const el = await mount(estimate());
        expect(textOf(el)).toBe('Order now for delivery between Tuesday 8 December and Wednesday 9 December');
        expect(vi.getTimerCount()).toBe(1);
    });

    test('after the cutoff one timer waits for the midnight of the store zone', async () => {
        // 17:00 in Rome: midnight is seven hours away.
        at('2026-12-03T16:00:00Z');
        const el = await mount(estimate());
        expect(textOf(el)).toBe('Order now for delivery between Tuesday 8 December and Wednesday 9 December');
        expect(vi.getTimerCount()).toBe(1);
        vi.advanceTimersByTime(7 * 3_600_000 - 1);
        expect(textOf(el)).toBe('Order now for delivery between Tuesday 8 December and Wednesday 9 December');
        vi.advanceTimersByTime(1);
        expect(textOf(el)).toBe('Order within 14 h 0 min for delivery between Tuesday 8 December and Wednesday 9 December');
        expect(vi.getTimerCount()).toBe(1);
    });

    test('without the countdown the later phrase shows, and the dates still follow the cutoff', async () => {
        at('2026-12-03T12:59:00Z');
        const el = await mount(estimate({ ...PAYLOAD, countdown: false }));
        expect(textOf(el)).toBe('Order now for delivery between Saturday 5 December and Monday 7 December');
        vi.advanceTimersByTime(60_000);
        expect(textOf(el)).toBe('Order now for delivery between Tuesday 8 December and Wednesday 9 December');
    });

    test('a hidden document pauses the timer, showing it again recomputes', async () => {
        at('2026-12-03T09:30:00Z');
        const el = await mount(estimate());
        hidden = true;
        document.dispatchEvent(new Event('visibilitychange'));
        expect(vi.getTimerCount()).toBe(0);
        vi.advanceTimersByTime(10 * 60_000);
        expect(textOf(el)).toBe('Order within 3 h 30 min for delivery between Saturday 5 December and Monday 7 December');
        hidden = false;
        document.dispatchEvent(new Event('visibilitychange'));
        expect(textOf(el)).toBe('Order within 3 h 20 min for delivery between Saturday 5 December and Monday 7 December');
        expect(vi.getTimerCount()).toBe(1);
    });

    test('a page left open over a weekend follows the store calendar from one cutoff to the next', async () => {
        // Friday 18:00 in Rome, past the cutoff: dispatch on Tuesday.
        at('2026-12-04T17:00:00Z');
        const el = await mount(estimate());
        expect(textOf(el)).toBe('Order now for delivery between Wednesday 9 December and Thursday 10 December');
        expect(vi.getTimerCount()).toBe(1);
        // Monday 09:00 in Rome: the cutoff of the day is ahead again.
        vi.advanceTimersByTime(63 * 3_600_000);
        expect(textOf(el)).toBe('Order within 5 h 0 min for delivery between Wednesday 9 December and Thursday 10 December');
        expect(vi.getTimerCount()).toBe(1);
        // Monday 15:00 in Rome, past that cutoff.
        vi.advanceTimersByTime(6 * 3_600_000);
        expect(textOf(el)).toBe('Order now for delivery between Thursday 10 December and Friday 11 December');
        expect(vi.getTimerCount()).toBe(1);
    });

    test('where a clock change skips the store midnight the day still turns, with one timer and no loop', async () => {
        // Saturday 19:00 in Santiago; the clocks move from 23:59 to 01:00 at 04:00 UTC.
        at('2026-09-05T23:00:00Z');
        const el = await mount(estimate({ ...PAYLOAD, tz: 'America/Santiago', holidays: [] }));
        const saturday = textOf(el);
        expect(saturday).toMatch(/^Order now for delivery between /);
        vi.advanceTimersByTime(4 * 3_600_000);
        expect(textOf(el)).toBe(saturday);
        expect(vi.getTimerCount()).toBe(1);
        // Sunday 01:00 in Santiago, the first minute of the day.
        vi.advanceTimersByTime(3_600_000);
        expect(vi.getTimerCount()).toBe(1);
        // Monday 00:00 in Santiago: the cutoff of the day is ahead.
        vi.advanceTimersByTime(23 * 3_600_000);
        expect(textOf(el)).toMatch(/^Order within 14 h 0 min for delivery /);
        expect(vi.getTimerCount()).toBe(1);
    });

    test('after the cutoff a hidden document waits for nothing and a disconnected element leaves no timer', async () => {
        at('2026-12-04T17:00:00Z');
        const el = await mount(estimate());
        hidden = true;
        document.dispatchEvent(new Event('visibilitychange'));
        expect(vi.getTimerCount()).toBe(0);
        vi.advanceTimersByTime(63 * 3_600_000);
        expect(textOf(el)).toBe('Order now for delivery between Wednesday 9 December and Thursday 10 December');
        hidden = false;
        document.dispatchEvent(new Event('visibilitychange'));
        expect(textOf(el)).toBe('Order within 5 h 0 min for delivery between Wednesday 9 December and Thursday 10 December');
        el.remove();
        expect(vi.getTimerCount()).toBe(0);
    });

    test('disconnecting clears the timer', async () => {
        at('2026-12-03T09:30:00Z');
        const el = await mount(estimate());
        expect(vi.getTimerCount()).toBe(1);
        el.remove();
        expect(vi.getTimerCount()).toBe(0);
    });

    test.each([
        ['malformed JSON', '{"v":1,'],
        ['another payload version', { ...PAYLOAD, v: 2 }],
        ['an unknown time zone', { ...PAYLOAD, tz: 'Mars/Olympus' }],
        ['a locale the browser refuses', { ...PAYLOAD, locale: 'not a locale!' }],
        ['a missing cutoff', { ...PAYLOAD, cutoff: undefined }],
    ])('%s keeps the server sentence', async (_name, payload) => {
        at('2026-12-03T09:30:00Z');
        const el = await mount(estimate(payload));
        expect(textOf(el)).toBe(STATIC);
        expect(vi.getTimerCount()).toBe(0);
    });

    test('a missing phrase keeps the server sentence', async () => {
        at('2026-12-03T09:30:00Z');
        const phrases = { ...PHRASES };
        delete phrases.hm;
        const el = await mount(estimate(PAYLOAD, phrases));
        expect(textOf(el)).toBe(STATIC);
    });
});

describe('hyperion-delivery-estimate with variants', () => {
    function productPage() {
        const view = document.createElement('section');
        view.setAttribute('data-hyperion-product-view', '');
        const swatches = document.createElement('div');
        const el = estimate();
        view.append(swatches, el);
        const tile = document.createElement('div');
        tile.setAttribute('data-hyperion-tile', '');
        const tileSwatches = document.createElement('div');
        tile.appendChild(tileSwatches);
        view.appendChild(tile);
        return { view, swatches, tileSwatches, el };
    }

    const change = (origin, detail) => origin.dispatchEvent(new CustomEvent('hyperion-swatch-change', { bubbles: true, composed: true, detail }));

    const COMPUTED = 'Order within 3 h 30 min for delivery between Saturday 5 December and Monday 7 December';

    test('without the back order lead time, a back-ordered or preordered child shows the server sentence, an in-stock child the dates again', async () => {
        at('2026-12-03T09:30:00Z');
        const { view, swatches, el } = productPage();
        await mount(view);
        expect(textOf(el)).toBe(COMPUTED);

        change(swatches, { productId: 12, state: 'backorder' });
        expect(textOf(el)).toBe(STATIC);
        expect(vi.getTimerCount()).toBe(0);

        change(swatches, { productId: 13, state: 'low' });
        expect(textOf(el)).toBe(COMPUTED);

        change(swatches, { productId: 14, state: 'preorder' });
        expect(textOf(el)).toBe(STATIC);

        // No matched child: the product's own state applies.
        change(swatches, { productId: null, state: 'in_stock' });
        expect(textOf(el)).toBe(COMPUTED);
    });

    test('the swatches of a product tile on the page are ignored', async () => {
        at('2026-12-03T09:30:00Z');
        const { view, tileSwatches, el } = productPage();
        await mount(view);
        change(tileSwatches, { productId: 12, state: 'backorder' });
        expect(textOf(el)).toBe(COMPUTED);
    });

    test('without the back order lead time, a product printed on back order keeps its dates for a back-ordered child only', async () => {
        at('2026-12-03T09:30:00Z');
        const view = document.createElement('section');
        view.setAttribute('data-hyperion-product-view', '');
        const el = estimate({ ...PAYLOAD, state: 'backorder' });
        view.appendChild(el);
        await mount(view);
        expect(textOf(el)).toBe(COMPUTED);
        change(el, { productId: 12, state: 'in_stock' });
        expect(textOf(el)).toBe(STATIC);
        change(el, { productId: 13, state: 'backorder' });
        expect(textOf(el)).toBe(COMPUTED);
    });
});

describe('hyperion-delivery-estimate with the back order lead time', () => {
    const change = (origin, detail) => origin.dispatchEvent(new CustomEvent('hyperion-swatch-change', { bubbles: true, composed: true, detail }));

    async function page(payload) {
        const view = document.createElement('section');
        view.setAttribute('data-hyperion-product-view', '');
        const el = estimate(payload);
        view.appendChild(el);
        await mount(view);
        return el;
    }

    const IN_STOCK = 'Order within 3 h 30 min for delivery between Saturday 5 December and Monday 7 December';
    // Handling 1 plus 2 extra days: dispatch on Tuesday 8 December.
    const BACKORDER = 'Order within 3 h 30 min for delivery between Wednesday 9 December and Thursday 10 December';

    test('a back-ordered child on a page printed in stock adds the extra days to the handling', async () => {
        at('2026-12-03T09:30:00Z');
        const el = await page({ ...PAYLOAD, backorderExtra: 2 });
        expect(textOf(el)).toBe(IN_STOCK);
        change(el, { productId: 12, state: 'backorder' });
        expect(textOf(el)).toBe(BACKORDER);
        expect(vi.getTimerCount()).toBe(1);
        change(el, { productId: 13, state: 'in_stock' });
        expect(textOf(el)).toBe(IN_STOCK);
    });

    test('the cutoff of a back-ordered child is computed with the extra days as well', async () => {
        at('2026-12-03T12:59:30Z');
        const el = await page({ ...PAYLOAD, backorderExtra: 2 });
        change(el, { productId: 12, state: 'backorder' });
        // Past the cutoff: start Friday 4, three dispatch days to Wednesday 9.
        expect(textOf(el)).toBe('Order now for delivery between Thursday 10 December and Friday 11 December');
    });

    test('an in-stock or low stock child on a page printed on back order takes the extra days off', async () => {
        at('2026-12-03T09:30:00Z');
        const el = await page({ ...PAYLOAD, state: 'backorder', handling: 3, backorderExtra: 2 });
        expect(textOf(el)).toBe(BACKORDER);
        change(el, { productId: 12, state: 'in_stock' });
        expect(textOf(el)).toBe(IN_STOCK);
        change(el, { productId: 13, state: 'low' });
        expect(textOf(el)).toBe(IN_STOCK);
        change(el, { productId: 14, state: 'backorder' });
        expect(textOf(el)).toBe(BACKORDER);
    });

    test('the handling of an in-stock child never goes below zero', async () => {
        at('2026-12-03T09:30:00Z');
        const el = await page({ ...PAYLOAD, state: 'backorder', handling: 1, backorderExtra: 3 });
        change(el, { productId: 12, state: 'in_stock' });
        expect(textOf(el)).toBe('Order within 3 h 30 min for delivery between Friday 4 December and Saturday 5 December');
    });

    test('no extra days still give a back-ordered child the dates', async () => {
        at('2026-12-03T09:30:00Z');
        const el = await page({ ...PAYLOAD, backorderExtra: 0 });
        change(el, { productId: 12, state: 'backorder' });
        expect(textOf(el)).toBe(IN_STOCK);
        expect(vi.getTimerCount()).toBe(1);
    });

    test('a preordered child shows the server sentence', async () => {
        at('2026-12-03T09:30:00Z');
        const el = await page({ ...PAYLOAD, backorderExtra: 2 });
        change(el, { productId: 12, state: 'preorder' });
        expect(textOf(el)).toBe(STATIC);
        expect(vi.getTimerCount()).toBe(0);
    });

    test('a page printed for a preorder shows the server sentence for any other child', async () => {
        at('2026-12-03T09:30:00Z');
        const el = await page({ ...PAYLOAD, state: 'preorder', from: '2026-12-10', backorderExtra: 2 });
        change(el, { productId: 12, state: 'backorder' });
        expect(textOf(el)).toBe(STATIC);
        change(el, { productId: 13, state: 'in_stock' });
        expect(textOf(el)).toBe(STATIC);
    });

    test('an extra that is not a whole number of days keeps the server sentence for another state', async () => {
        at('2026-12-03T09:30:00Z');
        for (const backorderExtra of [-1, 1.5, '2', null]) {
            const el = await page({ ...PAYLOAD, backorderExtra });
            change(el, { productId: 12, state: 'backorder' });
            expect(textOf(el)).toBe(STATIC);
            el.closest('section').remove();
        }
    });
});
