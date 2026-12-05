// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-mini-cart status line: the drawer makes the page inert, so the
// result of a quantity change or a removal made in the drawer is said by one
// visually hidden role="status" line of its own panel, outside the list the
// fragment replaces.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import '../hyperion-mini-cart.js';
import { mount } from './helpers.js';
import { resetScrollLock } from '../../lib/scroll-lock.js';

const UPDATE_URL = '/checkout/cart/updatePost/';

// The line as the fragment template prints it: the thumbnail link, then a
// column that starts with the name.
function fragment(qty) {
    return `
        <div data-hyperion-minicart-body data-hyperion-minicart-count="${qty}">
            <ul role="list" data-hyperion-minicart-update-url="${UPDATE_URL}">
                <li data-hyperion-minicart-item data-item-id="7">
                    <a href="/joust-duffle-bag.html"><img src="/i.jpg" alt="Joust Duffle Bag"></a>
                    <div>
                        <a href="/joust-duffle-bag.html">
                            Joust Duffle Bag
                        </a>
                        <div role="group">
                            <button type="button" data-hyperion-minicart-qty-step="-1">-</button>
                            <input type="number" data-hyperion-minicart-qty name="qty" value="${qty}" min="1">
                            <button type="button" data-hyperion-minicart-qty-step="1">+</button>
                        </div>
                    </div>
                    <button type="button" data-hyperion-minicart-remove data-remove-url="/checkout/cart/delete/id/7/">x</button>
                </li>
            </ul>
        </div>`;
}

const EMPTY = '<div data-hyperion-minicart-body data-hyperion-minicart-count="0"><div data-hyperion-minicart-empty>Your cart is empty.</div></div>';

async function openWith(qty, attributes = {}) {
    document.cookie = 'form_key=KEY123';
    const el = document.createElement('hyperion-mini-cart');
    el.setAttribute('fragment-url', '/hyperion/minicart/fragment');
    for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
    el.innerHTML = `<a slot="trigger" href="/checkout/cart/">Cart</a><span id="hyperion-mini-cart-count">${qty}</span>`;
    await mount(el);
    await el.openPanel();
    await el.updateComplete;
    return el;
}

const respond = (body) => Promise.resolve(new Response(body, { status: 200, headers: { 'Content-Type': 'text/html' } }));
// One animation frame and the task after it: a status write waits for a frame.
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
const statusOf = (el) => el.shadowRoot.querySelector('[data-hyperion-minicart-status]');

/** An htmx.ajax that answers like the server, with a status and a body. */
function answer(status, responseText = '') {
    return vi.fn((_method, _url, options) => {
        options.source.dispatchEvent(new CustomEvent('htmx:beforeSend', { detail: { xhr: { status, responseText } } }));
        return Promise.resolve();
    });
}

describe('<hyperion-mini-cart> status line', () => {
    let fetchSpy;
    beforeEach(() => {
        resetScrollLock();
        document.body.innerHTML = '';
        fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => respond(fragment(2)));
        window.htmx = { ajax: answer(200) };
    });
    afterEach(() => {
        vi.restoreAllMocks();
        delete window.htmx;
    });

    test('one visually hidden status line inside the panel, outside the item list, empty at first', async () => {
        const el = await openWith(2);
        const status = statusOf(el);
        expect(status).not.toBeNull();
        expect(status.getAttribute('role')).toBe('status');
        expect(el.shadowRoot.querySelector('[part="panel"]').contains(status)).toBe(true);
        expect(el.shadowRoot.querySelector('[part="item-list"]').contains(status)).toBe(false);
        expect(status.textContent).toBe('');
        expect(el.shadowRoot.querySelectorAll('[role="status"]')).toHaveLength(1);
    });

    test('after a quantity change the status line holds the name and the new quantity, and stays the same node', async () => {
        const el = await openWith(2);
        const status = statusOf(el);
        const list = el.shadowRoot.querySelector('[data-hyperion-minicart-item]');
        fetchSpy.mockImplementation(() => respond(fragment(3)));
        el.shadowRoot.querySelector('[data-hyperion-minicart-qty-step="1"]').click();
        await vi.waitFor(() => expect(status.textContent).toBe('Quantity updated: Joust Duffle Bag, 3'));
        // The refetched fragment replaced the line, not the status line.
        await vi.waitFor(() => expect(el.shadowRoot.querySelector('[data-hyperion-minicart-item]')).not.toBe(list));
        expect(statusOf(el)).toBe(status);
        expect(status.textContent).toBe('Quantity updated: Joust Duffle Bag, 3');
    });

    test('after a removal the status line holds the removal phrase', async () => {
        const el = await openWith(2);
        const status = statusOf(el);
        fetchSpy.mockImplementation(() => respond(EMPTY));
        el.shadowRoot.querySelector('[data-hyperion-minicart-remove]').click();
        await vi.waitFor(() => expect(status.textContent).toBe('Joust Duffle Bag was removed from your cart.'));
        await vi.waitFor(() => expect(el.shadowRoot.querySelector('[data-hyperion-minicart-empty]')).not.toBeNull());
        expect(statusOf(el)).toBe(status);
    });

    test('the phrases come from line-updated-label and line-removed-label', async () => {
        const el = await openWith(2, {
            'line-updated-label': 'Quantità aggiornata: %1, %2',
            'line-removed-label': '%1 è stato rimosso dal carrello.',
        });
        const status = statusOf(el);
        const line = el.shadowRoot.querySelector('[data-hyperion-minicart-item]');
        el.shadowRoot.querySelector('[data-hyperion-minicart-qty-step="1"]').click();
        await vi.waitFor(() => expect(status.textContent).toBe('Quantità aggiornata: Joust Duffle Bag, 3'));
        // The drawer was refetched after the change: its new Remove button is the one to press.
        await vi.waitFor(() => expect(el.shadowRoot.querySelector('[data-hyperion-minicart-item]')).not.toBe(line));
        el.shadowRoot.querySelector('[data-hyperion-minicart-remove]').click();
        await vi.waitFor(() => expect(status.textContent).toBe('Joust Duffle Bag è stato rimosso dal carrello.'));
    });

    test('the same change twice is written twice: emptied first, then the text', async () => {
        const el = await openWith(2);
        const status = statusOf(el);
        const writes = [];
        new MutationObserver(() => writes.push(status.textContent)).observe(status, { childList: true, characterData: true, subtree: true });
        el.shadowRoot.querySelector('[data-hyperion-minicart-qty-step="1"]').click();
        await vi.waitFor(() => expect(status.textContent).toBe('Quantity updated: Joust Duffle Bag, 3'));
        await vi.waitFor(() => expect(el.shadowRoot.querySelector('[data-hyperion-minicart-qty]').value).toBe('2'));
        el.shadowRoot.querySelector('[data-hyperion-minicart-qty-step="1"]').click();
        await vi.waitFor(() => expect(writes).toEqual([
            'Quantity updated: Joust Duffle Bag, 3', '', 'Quantity updated: Joust Duffle Bag, 3',
        ]));
    });

    test('a refused change keeps the alert of the panel and writes nothing into the status line', async () => {
        const el = await openWith(2);
        const status = statusOf(el);
        window.htmx.ajax = answer(422, '<hyperion-notification id="hyperion-notification" data-hyperion-notification data-tone="error">'
            + '<p>Your session has expired</p></hyperion-notification>');
        el.shadowRoot.querySelector('[data-hyperion-minicart-qty-step="1"]').click();
        await vi.waitFor(() => expect(el.shadowRoot.querySelector('[data-hyperion-minicart-notice]')?.textContent.trim()).toBe('Your session has expired'));
        const fetches = fetchSpy.mock.calls.length;
        el.shadowRoot.querySelector('[data-hyperion-minicart-remove]').click();
        // The removal was answered and the drawer refetched after it.
        await vi.waitFor(() => expect(window.htmx.ajax).toHaveBeenCalledTimes(2));
        await vi.waitFor(() => expect(fetchSpy.mock.calls.length).toBeGreaterThan(fetches));
        await nextFrame();
        expect(status.textContent).toBe('');
    });

    test('an accepted answer that carries an error toast writes nothing into the status line', async () => {
        const el = await openWith(2);
        const status = statusOf(el);
        window.htmx.ajax = answer(200, '<hyperion-notification id="hyperion-notification" data-hyperion-notification hx-swap-oob="outerHTML"'
            + ' data-tone="error"><p>The requested qty is not available</p></hyperion-notification>');
        const fetches = fetchSpy.mock.calls.length;
        el.shadowRoot.querySelector('[data-hyperion-minicart-qty-step="1"]').click();
        // The change was answered and the drawer refetched after it.
        await vi.waitFor(() => expect(window.htmx.ajax).toHaveBeenCalledTimes(1));
        await vi.waitFor(() => expect(fetchSpy.mock.calls.length).toBeGreaterThan(fetches));
        await nextFrame();
        expect(status.textContent).toBe('');
    });

    test('a quantity change that starts empties the sentence of the previous change, so a refused one leaves none standing', async () => {
        const el = await openWith(2);
        const status = statusOf(el);
        el.shadowRoot.querySelector('[data-hyperion-minicart-qty-step="1"]').click();
        await vi.waitFor(() => expect(status.textContent).toBe('Quantity updated: Joust Duffle Bag, 3'));
        await vi.waitFor(() => expect(el.shadowRoot.querySelector('[data-hyperion-minicart-qty]').value).toBe('2'));
        window.htmx.ajax = answer(422, '<hyperion-notification id="hyperion-notification" data-hyperion-notification data-tone="error">'
            + '<p>Your session has expired</p></hyperion-notification>');
        const fetches = fetchSpy.mock.calls.length;
        el.shadowRoot.querySelector('[data-hyperion-minicart-qty-step="1"]').click();
        expect(status.textContent).toBe('');
        await vi.waitFor(() => expect(window.htmx.ajax).toHaveBeenCalledTimes(1));
        await vi.waitFor(() => expect(fetchSpy.mock.calls.length).toBeGreaterThan(fetches));
        await nextFrame();
        expect(status.textContent).toBe('');
    });

    test('a removal that starts empties the sentence of the previous change, so a warned one leaves none standing', async () => {
        const el = await openWith(2);
        const status = statusOf(el);
        el.shadowRoot.querySelector('[data-hyperion-minicart-qty-step="1"]').click();
        await vi.waitFor(() => expect(status.textContent).toBe('Quantity updated: Joust Duffle Bag, 3'));
        await vi.waitFor(() => expect(el.shadowRoot.querySelector('[data-hyperion-minicart-qty]').value).toBe('2'));
        window.htmx.ajax = answer(200, '<hyperion-notification id="hyperion-notification" data-hyperion-notification hx-swap-oob="outerHTML"'
            + ' data-tone="error"><p>The item could not be removed</p></hyperion-notification>');
        const fetches = fetchSpy.mock.calls.length;
        el.shadowRoot.querySelector('[data-hyperion-minicart-remove]').click();
        // The removal starts once the (absent) confirmation answered, a microtask later.
        await Promise.resolve();
        expect(status.textContent).toBe('');
        await vi.waitFor(() => expect(window.htmx.ajax).toHaveBeenCalledTimes(1));
        await vi.waitFor(() => expect(fetchSpy.mock.calls.length).toBeGreaterThan(fetches));
        await nextFrame();
        expect(status.textContent).toBe('');
    });

    test('closing the drawer empties the status line', async () => {
        const el = await openWith(2);
        const status = statusOf(el);
        el.shadowRoot.querySelector('[data-hyperion-minicart-qty-step="1"]').click();
        await vi.waitFor(() => expect(status.textContent).toBe('Quantity updated: Joust Duffle Bag, 3'));
        el.close();
        expect(status.textContent).toBe('');
    });

    test('the trigger name still carries the count of the badge, which carries no aria-live', async () => {
        const el = await openWith(2, { 'trigger-label': 'Shopping cart', 'trigger-count-label': 'Shopping cart, items: %1' });
        expect(el.shadowRoot.querySelector('[part="trigger"]').getAttribute('aria-label')).toBe('Shopping cart, items: 2');
        expect(el.querySelector('#hyperion-mini-cart-count').hasAttribute('aria-live')).toBe(false);
    });
});
