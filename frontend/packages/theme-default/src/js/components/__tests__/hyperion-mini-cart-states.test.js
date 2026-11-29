// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-mini-cart drawer states: the title and the regions of the body,
// the error state with Try again, the empty state without a session, the
// focus after Remove, Escape under the confirmation dialog, a refused
// quantity, the prefetch on intent, the tab synchronization and the
// announcement of the rendered body to the chunk loader.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import '../hyperion-mini-cart.js';
import { mount } from './helpers.js';
import { resetScrollLock } from '../../lib/scroll-lock.js';
import { HyperionConfirm } from '../confirm.js';

const UPDATE_URL = '/checkout/cart/updatePost/';
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function line(id, qty = 1) {
    return `
        <li data-hyperion-minicart-item data-item-id="${id}">
            <div role="group">
                <button type="button" data-hyperion-minicart-qty-step="-1" ${qty <= 1 ? 'disabled' : ''}>-</button>
                <input type="number" data-hyperion-minicart-qty name="qty" value="${qty}" min="1">
                <button type="button" data-hyperion-minicart-qty-step="1">+</button>
            </div>
            <button type="button" data-hyperion-minicart-remove data-remove-url="/checkout/cart/delete/id/${id}/">x</button>
        </li>`;
}

function fragment(ids, { qty = 1, count = ids.length, crosssell = false } = {}) {
    if (!ids.length) {
        return `<div data-hyperion-minicart-body data-hyperion-minicart-count="0">
            <div data-hyperion-minicart-empty><button type="button" data-hyperion-minicart-continue>Continue</button></div>
        </div>`;
    }
    return `<div data-hyperion-minicart-body data-hyperion-minicart-count="${count}">
        <ul role="list" data-hyperion-minicart-update-url="${UPDATE_URL}">${ids.map((id) => line(id, qty)).join('')}</ul>
        ${crosssell ? '<section data-hyperion-minicart-crosssell><a href="/p.html">P</a></section>' : ''}
        <footer data-hyperion-minicart-footer><a href="/checkout/" data-hyperion-checkout-link>Checkout</a>
            <hyperion-express-slot placement="minicart" style="min-height: 104px"></hyperion-express-slot></footer>
    </div>`;
}

const ok = (body) => Promise.resolve(new Response(body, { status: 200, headers: { 'Content-Type': 'text/html' } }));

function create({ badge = '', attributes = {} } = {}) {
    const el = document.createElement('hyperion-mini-cart');
    el.setAttribute('fragment-url', '/hyperion/minicart/fragment');
    el.setAttribute('trigger-url', '/checkout/cart/');
    el.setAttribute('trigger-label', 'Shopping cart');
    el.setAttribute('close-label', 'Close');
    for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
    el.innerHTML = `<a slot="trigger" href="/checkout/cart/">Cart<span id="hyperion-mini-cart-count">${badge}</span></a>`;
    return el;
}

function clearCookies() {
    for (const name of ['private_content_version', 'form_key']) {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    }
}

describe('<hyperion-mini-cart> drawer states', () => {
    let ajax;

    beforeEach(() => {
        resetScrollLock();
        document.body.innerHTML = '';
        clearCookies();
        document.cookie = 'private_content_version=abc';
        document.cookie = 'form_key=KEY123';
        ajax = vi.fn(() => Promise.resolve());
        window.htmx = { ajax };
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
        delete window.htmx;
        clearCookies();
        resetScrollLock();
    });

    test('the title states the count of the fragment and the footer is pinned outside the list', async () => {
        vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment([1, 2], { count: 3 })));
        const el = await mount(create({ badge: '3', attributes: { 'title-label': 'Cart (%1)' } }));
        await el.openPanel();
        await el.updateComplete;
        const sr = el.shadowRoot;
        expect(sr.querySelector('[data-hyperion-minicart-title]').textContent).toBe('Cart (3)');
        const list = sr.querySelector('[part="item-list"]');
        const footer = sr.querySelector('footer[part="footer"]');
        expect(list.querySelectorAll('[data-hyperion-minicart-item]').length).toBe(2);
        expect(list.querySelector('[data-hyperion-minicart-footer]')).toBeNull();
        expect(footer.querySelector('[data-hyperion-minicart-footer] [data-hyperion-checkout-link]')).not.toBeNull();
        expect(sr.querySelectorAll('h2, h3').length).toBe(0);
    });

    test('a failed fetch shows the error with Try again and a cart link, never the empty cart, and clears on success', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementationOnce(() => Promise.resolve(new Response('', { status: 503 })));
        const el = await mount(create({ badge: '1', attributes: { 'error-label': 'Could not load', 'retry-label': 'Retry' } }));
        const errors = [];
        el.addEventListener('hyperion-mini-cart-error', (event) => errors.push(event.detail.status));
        await el.openPanel();
        await el.updateComplete;
        const sr = el.shadowRoot;
        const alert = sr.querySelector('[data-hyperion-minicart-error]');
        expect(alert.getAttribute('role')).toBe('alert');
        expect(alert.textContent).toContain('Could not load');
        expect(alert.querySelector('a[href="/checkout/cart/"]')).not.toBeNull();
        expect(sr.querySelector('[data-hyperion-minicart-empty]')).toBeNull();
        expect(errors).toEqual([503]);

        fetchSpy.mockImplementation(() => ok(fragment([1])));
        const retry = sr.querySelector('[data-hyperion-minicart-retry]');
        expect(retry.textContent.trim()).toBe('Retry');
        retry.focus();
        retry.click();
        await tick();
        await el.updateComplete;
        await tick();
        expect(sr.querySelector('[data-hyperion-minicart-error]')).toBeNull();
        expect(sr.querySelectorAll('[data-hyperion-minicart-item]').length).toBe(1);
        // Try again is gone: the focus is on the close button.
        expect(sr.activeElement).toBe(sr.querySelector('[part="close"]'));
    });

    test('a failed refresh keeps the previous body under the error note', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment([1, 2])));
        const el = await mount(create({ badge: '2' }));
        await el.openPanel();
        await el.updateComplete;
        fetchSpy.mockImplementation(() => Promise.reject(new TypeError('offline')));
        el.refresh();
        await tick();
        await el.updateComplete;
        const sr = el.shadowRoot;
        expect(sr.querySelector('[data-hyperion-minicart-error]')).not.toBeNull();
        expect(sr.querySelectorAll('[data-hyperion-minicart-item]').length).toBe(2);
        expect(sr.querySelector('footer[part="footer"] [data-hyperion-minicart-footer]')).not.toBeNull();
    });

    test('without a session marker the drawer shows the empty state without any request', async () => {
        clearCookies();
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment([1])));
        const el = await mount(create({ attributes: { 'empty-label': 'Nothing here', 'continue-label': 'Keep shopping' } }));
        el.shadowRoot.querySelector('[part="trigger"]').dispatchEvent(new Event('pointerenter'));
        await el.openPanel();
        await el.updateComplete;
        expect(fetchSpy).not.toHaveBeenCalled();
        const empty = el.shadowRoot.querySelector('[data-hyperion-minicart-empty]');
        expect(empty.textContent).toContain('Nothing here');
        const resume = empty.querySelector('[data-hyperion-minicart-continue]');
        expect(resume.textContent.trim()).toBe('Keep shopping');
        resume.click();
        await el.updateComplete;
        expect(el.hasAttribute('open')).toBe(false);
    });

    test('the pointer over the trigger prefetches a stale body once; the open uses it', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment([1])));
        const el = await mount(create({ badge: '1' }));
        const trigger = el.shadowRoot.querySelector('[part="trigger"]');
        trigger.dispatchEvent(new Event('pointerenter'));
        trigger.dispatchEvent(new Event('focusin', { bubbles: true }));
        await tick();
        await el.updateComplete;
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        await el.openPanel();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    test('an open while the prefetch is on its way waits for it instead of fetching again', async () => {
        let answer;
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise((resolve) => {
            answer = () => resolve(new Response(fragment([1]), { status: 200 }));
        }));
        const el = await mount(create({ badge: '1' }));
        el.shadowRoot.querySelector('[part="trigger"]').dispatchEvent(new Event('pointerenter'));
        const opened = el.openPanel();
        answer();
        await opened;
        await el.updateComplete;
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(el.shadowRoot.querySelectorAll('[data-hyperion-minicart-item]').length).toBe(1);
    });

    test('the rendered body is announced to the chunk loader once, and only while open', async () => {
        vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment([1])));
        const el = await mount(create({ badge: '1' }));
        const roots = [];
        document.addEventListener('hyperion:rendered', (event) => roots.push(event.detail.root));
        el.shadowRoot.querySelector('[part="trigger"]').dispatchEvent(new Event('pointerenter'));
        await tick();
        await el.updateComplete;
        expect(roots).toEqual([]);
        await el.openPanel();
        await el.updateComplete;
        expect(roots).toEqual([el.shadowRoot]);
        expect(roots[0].querySelector('hyperion-express-slot')).not.toBeNull();
        el.requestUpdate();
        await el.updateComplete;
        expect(roots.length).toBe(1);
    });

    test.each([
        ['the first line', 0, 'remove', 0],
        ['the last line', 2, 'remove', 1],
        ['the only line', 0, 'close', 0],
    ])('after Remove of %s the focus goes to the next, the previous or the close button', async (_name, index, expected, expectedIndex) => {
        const ids = expected === 'close' ? [1] : [1, 2, 3];
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment(ids)));
        vi.spyOn(HyperionConfirm, 'ask').mockResolvedValue(true);
        const el = await mount(create({ badge: String(ids.length), attributes: { 'remove-confirm': 'Remove it?' } }));
        await el.openPanel();
        await el.updateComplete;
        await frame();
        const remaining = ids.filter((_id, i) => i !== index);
        fetchSpy.mockImplementation(() => ok(fragment(remaining)));
        el.shadowRoot.querySelectorAll('[data-hyperion-minicart-remove]')[index].click();
        await tick();
        await tick();
        await el.updateComplete;
        await tick();
        const sr = el.shadowRoot;
        if (expected === 'close') {
            expect(sr.activeElement).toBe(sr.querySelector('[part="close"]'));
        } else {
            expect(sr.activeElement).toBe(sr.querySelectorAll('[data-hyperion-minicart-remove]')[expectedIndex]);
        }
    });

    test('the confirmation labels its destructive button with remove-label', async () => {
        vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment([1])));
        const ask = vi.spyOn(HyperionConfirm, 'ask').mockResolvedValue(false);
        const el = await mount(create({ badge: '1', attributes: { 'remove-confirm': 'Remove it?', 'remove-label': 'Delete' } }));
        await el.openPanel();
        await el.updateComplete;
        el.shadowRoot.querySelector('[data-hyperion-minicart-remove]').click();
        expect(ask).toHaveBeenCalledWith('Remove it?', { confirmLabel: 'Delete' });
    });

    test('Escape inside an open dialog over the drawer leaves the drawer open', async () => {
        vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment([1])));
        const el = await mount(create({ badge: '1' }));
        await el.openPanel();
        await el.updateComplete;
        const dialog = document.createElement('dialog');
        dialog.setAttribute('open', '');
        const button = document.createElement('button');
        dialog.appendChild(button);
        document.body.appendChild(dialog);
        button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
        await el.updateComplete;
        expect(el.hasAttribute('open')).toBe(true);
        dialog.remove();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await el.updateComplete;
        expect(el.hasAttribute('open')).toBe(false);
    });

    test('the page behind the open drawer is inert and comes back on close', async () => {
        const main = document.createElement('main');
        document.body.appendChild(main);
        vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment([1])));
        const el = await mount(create({ badge: '1' }));
        await el.openPanel();
        await el.updateComplete;
        expect(main.hasAttribute('inert')).toBe(true);
        el.close();
        await el.updateComplete;
        expect(main.hasAttribute('inert')).toBe(false);
    });

    test('five taps 50 ms apart end at the tapped value with one request', async () => {
        vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment([7], { qty: 2 })));
        const el = await mount(create({ badge: '2' }));
        await el.openPanel();
        await el.updateComplete;
        vi.useFakeTimers();
        const plus = el.shadowRoot.querySelector('[data-hyperion-minicart-qty-step="1"]');
        for (let i = 0; i < 5; i++) {
            plus.click();
            vi.advanceTimersByTime(50);
        }
        expect(plus.disabled).toBe(false);
        expect(el.shadowRoot.querySelector('[data-hyperion-minicart-qty]').value).toBe('7');
        expect(ajax).not.toHaveBeenCalled();
        vi.advanceTimersByTime(250);
        expect(ajax).toHaveBeenCalledTimes(1);
        expect(ajax.mock.calls[0][2].values['cart[7][qty]']).toBe(7);
    });

    test('a refused quantity goes back to the server value, refetches and shows the message of the answer', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment([7], { qty: 2 })));
        const el = await mount(create({ badge: '2' }));
        await el.openPanel();
        await el.updateComplete;
        ajax.mockImplementation((_method, _url, options) => {
            options.source.dispatchEvent(new CustomEvent('htmx:beforeSend', {
                detail: {
                    xhr: {
                        status: 422,
                        responseText: '<hyperion-notification id="hyperion-notification" data-hyperion-notification hx-swap-oob="true">'
                            + '<p>Your session has expired</p></hyperion-notification>',
                    },
                },
            }));
            return Promise.resolve();
        });
        const sr = el.shadowRoot;
        sr.querySelector('[data-hyperion-minicart-qty-step="1"]').click();
        expect(sr.querySelector('[data-hyperion-minicart-qty]').value).toBe('3');
        await wait(300);
        await tick();
        expect(sr.querySelector('[data-hyperion-minicart-qty]').value).toBe('2');
        await el.updateComplete;
        await tick();
        expect(fetchSpy).toHaveBeenCalledTimes(2);
        expect(sr.querySelector('[data-hyperion-minicart-notice]').textContent.trim()).toBe('Your session has expired');
        expect(sr.querySelector('[data-hyperion-minicart-qty]').value).toBe('2');
    });

    test('a cart change is posted to the other tabs; a message from one marks the body stale and asks for the header state', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment([1])));
        const el = await mount(create({ badge: '1' }));
        const posted = vi.spyOn(el._channel, 'postMessage');
        document.dispatchEvent(new CustomEvent('hyperion:cart-added', { detail: { productId: 5 } }));
        expect(posted).toHaveBeenCalledWith({ type: 'changed' });

        await el.openPanel();
        await el.updateComplete;
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        const refreshes = [];
        document.addEventListener('hyperion:header-state-refresh', () => refreshes.push(1));
        el._onChannelMessage({ data: { type: 'changed' } });
        await tick();
        expect(refreshes.length).toBe(1);
        expect(fetchSpy).toHaveBeenCalledTimes(2);
        el._onChannelMessage({ data: { type: 'other' } });
        expect(refreshes.length).toBe(1);
    });

    test('a product added opens the drawer only with data-open-after-add', async () => {
        vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment([1])));
        const plain = await mount(create({ badge: '1' }));
        document.dispatchEvent(new CustomEvent('hyperion:cart-added', { detail: { productId: 5 } }));
        await plain.updateComplete;
        expect(plain.hasAttribute('open')).toBe(false);
        plain.remove();

        const opening = await mount(create({ badge: '1', attributes: { 'data-open-after-add': '' } }));
        document.dispatchEvent(new CustomEvent('hyperion:cart-added', { detail: { productId: 5 } }));
        await opening.updateComplete;
        expect(opening.hasAttribute('open')).toBe(true);
    });

    test('works without BroadcastChannel', async () => {
        const original = globalThis.BroadcastChannel;
        // @ts-ignore
        delete globalThis.BroadcastChannel;
        try {
            vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment([1])));
            const el = await mount(create({ badge: '1' }));
            expect(el._channel).toBeFalsy();
            document.dispatchEvent(new CustomEvent('hyperion:cart-added', { detail: { productId: 5 } }));
            await el.openPanel();
            await el.updateComplete;
            expect(el.shadowRoot.querySelectorAll('[data-hyperion-minicart-item]').length).toBe(1);
        } finally {
            globalThis.BroadcastChannel = original;
        }
    });

    test('the cross-sell row is in the scrolling list and named', async () => {
        vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment([1], { crosssell: true })));
        const el = await mount(create({ badge: '1', attributes: { 'crosssell-label': 'Also' } }));
        await el.openPanel();
        await el.updateComplete;
        const row = el.shadowRoot.querySelector('[part="item-list"] [data-hyperion-minicart-crosssell]');
        expect(row.getAttribute('aria-label')).toBe('Also');
    });
});
