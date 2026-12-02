// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-mini-cart: a refused action of the open drawer is told once (the
// drawer's notice, not the page toast), a body of another session is never
// painted again (header state asked again, back / forward cache), and a
// stalled fragment request is given up with the error and Try again.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import '../hyperion-mini-cart.js';
import { mount } from './helpers.js';
import { resetScrollLock } from '../../lib/scroll-lock.js';
import { readErrorPhrases } from '../../lib/request-errors.js';
import { installPageLifecycle } from '../../lib/page-lifecycle.js';

const UPDATE_URL = '/checkout/cart/updatePost/';
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function fragment(ids) {
    const lines = ids.map((id) => `
        <li data-hyperion-minicart-item data-item-id="${id}">
            <div role="group">
                <button type="button" data-hyperion-minicart-qty-step="-1" disabled>-</button>
                <input type="number" data-hyperion-minicart-qty name="qty" value="1" min="1">
                <button type="button" data-hyperion-minicart-qty-step="1">+</button>
            </div>
            <button type="button" data-hyperion-minicart-remove data-remove-url="/checkout/cart/delete/id/${id}/">x</button>
        </li>`).join('');
    return `<div data-hyperion-minicart-body data-hyperion-minicart-count="${ids.length}">
        <ul role="list" data-hyperion-minicart-update-url="${UPDATE_URL}">${lines}</ul>
    </div>`;
}

const ok = (body) => Promise.resolve(new Response(body, { status: 200, headers: { 'Content-Type': 'text/html' } }));

function create(attributes = {}, badge = '1') {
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

// The page goes to the background (another tab, a navigation away).
function hidePage() {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.visibilityState;
}

const TOAST = '<hyperion-notification id="hyperion-notification" data-hyperion-notification hx-swap-oob="outerHTML">'
    + '<p>Your session has expired</p></hyperion-notification>';
const BADGE = '<span id="hyperion-mini-cart-count" hx-swap-oob="true">1</span>';

// What htmx does with the answer of a drawer action: the request is sent
// (`htmx:beforeSend` on the source), the answer goes through
// `htmx:beforeSwap` on the swap target, a refused one that is not swapped
// raises `htmx:responseError` on the source.
function answerWith(xhr) {
    return (_method, _url, options) => {
        const source = options.source;
        source.dispatchEvent(new CustomEvent('htmx:beforeSend', { detail: { xhr } }));
        const detail = { xhr, requestConfig: { elt: source }, serverResponse: xhr.responseText, shouldSwap: false, isError: xhr.status >= 400 };
        const swap = new CustomEvent('htmx:beforeSwap', { bubbles: true, cancelable: true, composed: true, detail });
        source.dispatchEvent(swap);
        answerWith.last = { detail, prevented: swap.defaultPrevented };
        if (detail.isError && !swap.defaultPrevented) {
            source.dispatchEvent(new CustomEvent('htmx:responseError', { bubbles: true, composed: true, detail: { xhr, elt: source } }));
        }
        return Promise.resolve();
    };
}

describe('<hyperion-mini-cart> refusals, sessions and stalled requests', () => {
    let ajax;
    let pageErrors;
    const onPageError = () => pageErrors.push(1);

    beforeEach(() => {
        resetScrollLock();
        document.body.innerHTML = '<div id="hyperion-notification" data-hyperion-notification data-error-status="Request failed (%1)" data-error-network="Network error"></div>';
        readErrorPhrases(document);
        clearCookies();
        document.cookie = 'private_content_version=abc';
        document.cookie = 'form_key=KEY123';
        ajax = vi.fn(() => Promise.resolve());
        window.htmx = { ajax };
        pageErrors = [];
        document.body.addEventListener('htmx:responseError', onPageError);
    });

    afterEach(() => {
        document.body.removeEventListener('htmx:responseError', onPageError);
        vi.restoreAllMocks();
        vi.useRealTimers();
        delete window.htmx;
        clearCookies();
        resetScrollLock();
    });

    async function openDrawer(ids = [7], badge = '1') {
        vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment(ids)));
        const el = await mount(create({}, badge));
        await el.openPanel();
        await el.updateComplete;
        return el;
    }

    async function remove(el) {
        el.shadowRoot.querySelector('[data-hyperion-minicart-remove]').click();
        await tick();
        await el.updateComplete;
        await tick();
    }

    test('a refusal with a toast in the open drawer swaps without the toast, the notice tells it', async () => {
        const el = await openDrawer();
        ajax.mockImplementation(answerWith({ status: 422, responseText: TOAST + BADGE }));
        await remove(el);
        const { detail } = answerWith.last;
        expect(detail.shouldSwap).toBe(true);
        expect(detail.isError).toBe(false);
        expect(detail.serverResponse).not.toContain('data-hyperion-notification');
        expect(detail.serverResponse).toContain('hyperion-mini-cart-count');
        expect(el.shadowRoot.querySelector('[data-hyperion-minicart-notice]').textContent.trim()).toBe('Your session has expired');
    });

    test('a refusal without a toast in the open drawer stops at the drawer, the notice says what the toast would', async () => {
        const el = await openDrawer();
        ajax.mockImplementation(answerWith({ status: 500, responseText: 'oops' }));
        await remove(el);
        expect(pageErrors).toEqual([]);
        const notice = el.shadowRoot.querySelector('[data-hyperion-minicart-notice]');
        expect(notice.getAttribute('role')).toBe('alert');
        expect(notice.textContent.trim()).toBe('Request failed (500)');
    });

    test('with the drawer closed the answer is left to the page toast', async () => {
        const el = await openDrawer();
        ajax.mockImplementation(answerWith({ status: 500, responseText: 'oops' }));
        const button = el.shadowRoot.querySelector('[data-hyperion-minicart-remove]');
        el.close();
        button.click();
        await tick();
        expect(pageErrors).toEqual([1]);
        ajax.mockImplementation(answerWith({ status: 422, responseText: TOAST }));
        button.click();
        await tick();
        expect(answerWith.last.detail.serverResponse).toContain('data-hyperion-notification');
    });

    test('the header state asked again after the page was hidden drops the body: the loading state until the fresh fragment', async () => {
        const el = await openDrawer([7]);
        let answer;
        globalThis.fetch.mockImplementation(() => new Promise((resolve) => {
            answer = () => resolve(new Response(fragment([9]), { status: 200 }));
        }));
        hidePage();
        document.dispatchEvent(new CustomEvent('hyperion:header-state'));
        await tick();
        await el.updateComplete;
        const sr = el.shadowRoot;
        expect(sr.querySelectorAll('[data-hyperion-minicart-item]').length).toBe(0);
        expect(sr.querySelector('slot[name="loading"]')).not.toBeNull();
        expect(sr.querySelector('[data-hyperion-minicart-empty]')).toBeNull();
        expect(globalThis.fetch).toHaveBeenCalledTimes(2);
        answer();
        await tick();
        await el.updateComplete;
        expect(sr.querySelector('[data-item-id="9"]')).not.toBeNull();
    });

    test('the header state asked while the page stayed visible keeps the body and asks nothing', async () => {
        const el = await openDrawer([7]);
        document.dispatchEvent(new CustomEvent('hyperion:header-state'));
        await tick();
        await el.updateComplete;
        expect(el.shadowRoot.querySelector('[data-item-id="7"]')).not.toBeNull();
        expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });

    test('a session that went leaves the empty state, not the loading state', async () => {
        const el = await openDrawer([7], '0');
        expect(el.shadowRoot.querySelector('[data-item-id="7"]')).not.toBeNull();
        clearCookies();
        hidePage();
        document.dispatchEvent(new CustomEvent('hyperion:header-state'));
        await tick();
        await el.updateComplete;
        const sr = el.shadowRoot;
        expect(sr.querySelector('[data-item-id="7"]')).toBeNull();
        expect(sr.querySelector('slot[name="loading"]')).toBeNull();
        expect(sr.querySelector('[data-hyperion-minicart-empty]')).not.toBeNull();
        expect(globalThis.fetch).toHaveBeenCalledTimes(1);
        // A later open is the empty state too.
        el.close();
        await el.openPanel();
        await el.updateComplete;
        expect(sr.querySelector('[data-hyperion-minicart-empty]')).not.toBeNull();
    });

    test('a page restored from the back / forward cache never paints the body it kept', async () => {
        const el = await openDrawer([7]);
        el.close();
        window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
        let answer;
        globalThis.fetch.mockImplementation(() => new Promise((resolve) => {
            answer = () => resolve(new Response(fragment([9]), { status: 200 }));
        }));
        const opened = el.openPanel();
        await el.updateComplete;
        const sr = el.shadowRoot;
        expect(sr.querySelector('[data-item-id="7"]')).toBeNull();
        expect(sr.querySelector('slot[name="loading"]')).not.toBeNull();
        answer();
        await opened;
        await el.updateComplete;
        expect(sr.querySelector('[data-item-id="9"]')).not.toBeNull();
    });

    test('a drawer that opens after an add shows the loading state, not the cart without the product', async () => {
        vi.spyOn(globalThis, 'fetch').mockImplementation(() => ok(fragment([7])));
        const el = await mount(create({ 'data-open-after-add': '' }));
        await el.openPanel();
        el.close();
        await el.updateComplete;
        let answer;
        globalThis.fetch.mockImplementation(() => new Promise((resolve) => {
            answer = () => resolve(new Response(fragment([7, 9]), { status: 200 }));
        }));
        document.dispatchEvent(new CustomEvent('hyperion:cart-added', { detail: { productId: 9 } }));
        await el.updateComplete;
        const sr = el.shadowRoot;
        expect(el.hasAttribute('open')).toBe(true);
        expect(sr.querySelectorAll('[data-hyperion-minicart-item]').length).toBe(0);
        answer();
        await tick();
        await el.updateComplete;
        expect(sr.querySelectorAll('[data-hyperion-minicart-item]').length).toBe(2);
    });

    test('a stalled fragment request is given up: the error with Try again, and the next request runs', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        let signal;
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => new Promise((_resolve, reject) => {
            signal = init.signal;
            signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }));
        const el = await mount(create({ 'retry-label': 'Retry' }));
        const opened = el.openPanel();
        await vi.advanceTimersByTimeAsync(14000);
        expect(signal.aborted).toBe(false);
        await vi.advanceTimersByTimeAsync(1500);
        await opened;
        await el.updateComplete;
        expect(signal.aborted).toBe(true);
        const sr = el.shadowRoot;
        expect(sr.querySelector('[data-hyperion-minicart-error]')).not.toBeNull();
        fetchSpy.mockImplementation(() => ok(fragment([7])));
        sr.querySelector('[data-hyperion-minicart-retry]').click();
        await vi.advanceTimersByTimeAsync(0);
        await el.updateComplete;
        expect(fetchSpy).toHaveBeenCalledTimes(2);
        expect(sr.querySelector('[data-hyperion-minicart-error]')).toBeNull();
        expect(sr.querySelectorAll('[data-hyperion-minicart-item]').length).toBe(1);
    });

    test('a restore with the drawer open asks for the fragment once', async () => {
        const el = await openDrawer([7]);
        const header = document.createElement('span');
        header.setAttribute('hx-trigger', 'hyperion:header-state');
        document.body.appendChild(header);
        const states = [];
        header.addEventListener('hyperion:header-state', () => states.push(1));
        window.htmx.trigger = (element, name) => element.dispatchEvent(new CustomEvent(name, { bubbles: true }));
        installPageLifecycle(document, new Promise(() => {}));
        globalThis.fetch.mockClear();
        hidePage();
        window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
        await tick();
        await el.updateComplete;
        await tick();
        expect(states).toEqual([1]);
        expect(el.hasAttribute('open')).toBe(false);
        expect(globalThis.fetch).toHaveBeenCalledTimes(1);
        expect(el.shadowRoot.querySelector('[data-item-id="7"]')).not.toBeNull();
    });

    test('the focus moves to the close button while the body is still on its way', async () => {
        vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise(() => {}));
        const el = await mount(create());
        el.openPanel();
        await wait(50);
        await el.updateComplete;
        expect(el.shadowRoot.activeElement).toBe(el.shadowRoot.querySelector('[part="close"]'));
    });
});
