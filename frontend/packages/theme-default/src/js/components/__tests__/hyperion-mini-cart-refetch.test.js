// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-mini-cart: one change of the cart asks for the drawer body once.
//
// An answer of the cart page can tell the drawer twice about the same change
// in the same task: `hyperion:cart-changed` (the cart section or the totals
// card was swapped in) and the badge it swapped out of band, whose observer
// runs a moment later. Each answer below lands as htmx swaps one: the badge
// first, then the `htmx:afterSwap` of the cart section, in one task.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import '../hyperion-mini-cart.js';
import { mount } from './helpers.js';
import { resetScrollLock } from '../../lib/scroll-lock.js';
import { installCartChangeSignal } from '../../lib/cart-qty.js';

const FRAGMENT_URL = '/hyperion/minicart/fragment';
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function fragment(count) {
    const lines = Array.from({ length: count }, (_v, index) => `
        <li data-hyperion-minicart-item data-item-id="${index + 1}">
            <input type="number" data-hyperion-minicart-qty name="qty" value="1" min="1">
        </li>`).join('');
    return `<div data-hyperion-minicart-body data-hyperion-minicart-count="${count}"><ul role="list">${lines}</ul></div>`;
}

const ok = (body) => Promise.resolve(new Response(body, { status: 200, headers: { 'Content-Type': 'text/html' } }));

function create(badge) {
    const el = document.createElement('hyperion-mini-cart');
    el.setAttribute('fragment-url', FRAGMENT_URL);
    el.setAttribute('trigger-url', '/checkout/cart/');
    el.setAttribute('trigger-label', 'Shopping cart');
    el.setAttribute('close-label', 'Close');
    el.innerHTML = `<a slot="trigger" href="/checkout/cart/">Cart<span id="hyperion-mini-cart-count">${badge}</span></a>`;
    return el;
}

// One answer, swapped in one task: the out of band badge (outerHTML, as
// htmx does), then the main swap of the cart section.
function answerLands(el, { badge, cart }) {
    if (badge !== undefined) {
        const next = document.createElement('span');
        next.id = 'hyperion-mini-cart-count';
        next.textContent = badge;
        el.querySelector('#hyperion-mini-cart-count').replaceWith(next);
    }
    if (cart) {
        document.querySelector('[data-hyperion-cart-root]')
            .dispatchEvent(new CustomEvent('htmx:afterSwap', { bubbles: true, detail: { xhr: {} } }));
    }
}

async function settle(el) {
    for (let round = 0; round < 4; round += 1) {
        await tick();
        await el.updateComplete;
    }
}

const fragmentRequests = () => globalThis.fetch.mock.calls.filter(([url]) => url === FRAGMENT_URL).length;

describe('<hyperion-mini-cart> fragment requests after a cart change', () => {
    let uninstall;

    beforeEach(() => {
        resetScrollLock();
        document.cookie = 'private_content_version=abc';
        document.body.innerHTML = '<section data-hyperion-cart-root></section>';
        uninstall = installCartChangeSignal(document);
    });

    afterEach(() => {
        uninstall();
        vi.restoreAllMocks();
        document.cookie = 'private_content_version=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
        resetScrollLock();
    });

    async function openDrawer(badge = '1') {
        vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment(Number(badge))));
        const el = await mount(create(badge));
        await el.openPanel();
        await settle(el);
        globalThis.fetch.mockClear();
        return el;
    }

    test('an answer that changes the count and the cart section of an open drawer asks once', async () => {
        const el = await openDrawer('1');
        globalThis.fetch.mockImplementation(() => ok(fragment(2)));
        answerLands(el, { badge: '2', cart: true });
        await settle(el);
        expect(fragmentRequests()).toBe(1);
        expect(el.count).toBe(2);
        expect(el.shadowRoot.querySelectorAll('[data-hyperion-minicart-item]').length).toBe(2);
    });

    test('an answer that changes the cart section only (a coupon, an estimate) asks once', async () => {
        const el = await openDrawer('1');
        answerLands(el, { cart: true });
        await settle(el);
        expect(fragmentRequests()).toBe(1);
    });

    test('a header state answer that changes the badge of an open drawer asks once', async () => {
        const el = await openDrawer('1');
        globalThis.fetch.mockImplementation(() => ok(fragment(3)));
        answerLands(el, { badge: '3' });
        await settle(el);
        expect(fragmentRequests()).toBe(1);
        expect(el.count).toBe(3);
    });

    test('a fraction in the badge is a count of its own', async () => {
        const el = await openDrawer('2');
        answerLands(el, { badge: '2.5' });
        await settle(el);
        expect(el.count).toBe(2.5);
        expect(fragmentRequests()).toBe(1);
        answerLands(el, { badge: '0.5' });
        await settle(el);
        expect(el.count).toBe(0.5);
        expect(fragmentRequests()).toBe(2);
    });

    test('an answer that lands while a request runs asks once more, after that request', async () => {
        const el = await openDrawer('1');
        const answers = [];
        globalThis.fetch.mockImplementation(() => new Promise((resolve) => {
            answers.push(() => resolve(new Response(fragment(answers.length === 1 ? 1 : 2), { status: 200 })));
        }));
        el.refresh();
        expect(fragmentRequests()).toBe(1);
        answerLands(el, { badge: '2', cart: true });
        await settle(el);
        expect(fragmentRequests()).toBe(1);
        answers[0]();
        await settle(el);
        expect(fragmentRequests()).toBe(2);
        answers[1]();
        await settle(el);
        expect(fragmentRequests()).toBe(2);
        expect(el.shadowRoot.querySelectorAll('[data-hyperion-minicart-item]').length).toBe(2);
    });

    test('a badge that changes after the request left asks once more, after that request', async () => {
        const el = await openDrawer('1');
        const answers = [];
        globalThis.fetch.mockImplementation(() => new Promise((resolve) => {
            answers.push(() => resolve(new Response(fragment(2), { status: 200 })));
        }));
        answerLands(el, { cart: true });
        await settle(el);
        expect(fragmentRequests()).toBe(1);
        answerLands(el, { badge: '2' });
        await settle(el);
        answers[0]();
        await settle(el);
        expect(fragmentRequests()).toBe(2);
        answers[1]();
        await settle(el);
        expect(fragmentRequests()).toBe(2);
    });

    test('a closed drawer only marks its body stale: one request at the next open', async () => {
        const el = await openDrawer('1');
        el.close();
        await settle(el);
        globalThis.fetch.mockImplementation(() => ok(fragment(2)));
        answerLands(el, { badge: '2', cart: true });
        await settle(el);
        expect(fragmentRequests()).toBe(0);
        await el.openPanel();
        await settle(el);
        expect(fragmentRequests()).toBe(1);
        expect(el.shadowRoot.querySelectorAll('[data-hyperion-minicart-item]').length).toBe(2);
    });
});
