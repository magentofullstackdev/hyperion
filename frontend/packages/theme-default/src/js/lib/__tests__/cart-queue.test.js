// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// @vitest-environment jsdom

// Overlapping requests of the cart page, with REAL htmx: a quantity change,
// a removed line, an estimate and a discount code all rewrite the cart
// section or its totals. Whatever the order of the clicks and however long
// one answer takes, the page ends on the state of the server, and what the
// shopper typed meanwhile is neither lost nor overwritten. The server is a
// stand-in: a request changes its state when it is sent, its answer (the
// page as it was at that moment) is delivered when the test releases it.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { installCartQty } from '../cart-qty.js';
import { installEstimateMemory } from '../estimate-memory.js';

const server = { lines: {}, coupon: '', country: 'US', postcode: '' };
let calls = [];
let status = 200;

const totals = (oob = false) => `<div id="hyperion-cart-totals" data-hyperion-cart-totals${oob ? ' hx-swap-oob="true"' : ''}>${Object.values(server.lines).reduce((sum, qty) => sum + qty, 0)} items${server.coupon ? `, code ${server.coupon}` : ''}</div>`;
const coupon = () => `<div id="hyperion-coupon-form"><form id="coupon" hx-post="/checkout/cart/couponPost/" hx-target="#hyperion-coupon-form" hx-swap="outerHTML"><input name="coupon_code" value="${server.coupon}"></form></div>`;
const section = () => `<section id="hyperion-cart-items" data-hyperion-cart-root>
<h1 id="hyperion-cart-title" tabindex="-1">Shopping Cart</h1>
<form id="hyperion-cart-form" hx-post="/checkout/cart/updatePost/" hx-target="#hyperion-cart-items" hx-swap="outerHTML"
 hx-trigger="change delay:40ms from:[data-hyperion-qty], submit" hx-sync="this:replace">
${Object.entries(server.lines).map(([id, qty]) => `<div data-hyperion-cart-item="${id}">
<button type="button" data-hyperion-qty-step="-1">-</button><input type="number" data-hyperion-qty name="cart[${id}][qty]" value="${qty}" min="1"><button type="button" data-hyperion-qty-step="1">+</button>
<button type="button" hx-post="/checkout/cart/delete/id/${id}/" hx-params="none" hx-target="#hyperion-cart-items" hx-swap="outerHTML" data-hyperion-cart-remove>Remove</button></div>`).join('')}
</form>
${coupon()}
<details data-hyperion-cart-estimate data-hyperion-estimate-outcome="none"${server.postcode ? ' open' : ''}><summary>Estimate</summary>
<form data-hyperion-cart-estimate-form hx-post="/hyperion/cart/estimate/" hx-target="#hyperion-cart-items" hx-swap="outerHTML"
 hx-trigger="submit, change from:#estimate_country_id, change changed delay:60ms from:#estimate_postcode" hx-sync="this:replace">
<select name="country_id" id="estimate_country_id">${['US', 'DE'].map((code) => `<option value="${code}"${code === server.country ? ' selected' : ''}>${code}</option>`).join('')}</select>
<input type="text" name="postcode" id="estimate_postcode" value="${server.postcode}">
<div data-hyperion-cart-estimate-rates-slot></div></form></details>
${totals()}
</section>`;

function handle(url, params) {
    const removed = /delete\/id\/(\d+)/.exec(url);
    if (removed) delete server.lines[removed[1]];
    if (/updatePost/.test(url)) {
        for (const id of Object.keys(server.lines)) server.lines[id] = Number(params.get(`cart[${id}][qty]`) ?? server.lines[id]);
    }
    if (/estimate/.test(url)) Object.assign(server, { country: params.get('country_id'), postcode: params.get('postcode') });
    if (/couponPost/.test(url)) {
        server.coupon = params.get('coupon_code');
        return coupon() + totals(true);
    }
    return section();
}

class HeldXhr {
    constructor() {
        this.status = 0;
        this.upload = { addEventListener() {} };
    }
    addEventListener() {}
    open(method, url) { this.url = url; }
    setRequestHeader() {}
    overrideMimeType() {}
    getAllResponseHeaders() { return ''; }
    getResponseHeader() { return null; }
    abort() {
        this.aborted = true;
        this.onabort();
    }
    send(body) {
        this.answer = status === 200 ? handle(this.url, new URLSearchParams(String(body ?? ''))) : '';
        this.code = status;
        calls.push(this);
    }
    release() {
        this.released = true;
        this.status = this.code;
        this.responseURL = new URL(this.url, document.baseURI).href;
        this.response = this.responseText = this.answer;
        this.onload();
    }
}

let uninstall;
// In steps of 10 ms: a machine that stands still for a moment delays the steps
// as much as the timers of the page (settle, then the debounce) they wait for.
const pause = async (ms) => {
    for (let waited = 0; waited < ms; waited += 10) await new Promise((resolve) => setTimeout(resolve, 10));
};
const SETTLED = 90;
const open = () => calls.filter((call) => !call.released && !call.aborted);
const sentTo = (part) => calls.filter((call) => call.url.includes(part));
const qty = (id) => document.querySelector(`[data-hyperion-cart-item="${id}"] [data-hyperion-qty]`);
const plus = (id) => document.querySelector(`[data-hyperion-cart-item="${id}"] [data-hyperion-qty-step="1"]`);
const byId = (id) => document.getElementById(id);
const apply = (code) => {
    byId('coupon').querySelector('input').value = code;
    byId('coupon').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
};
const choose = (id, value) => {
    byId(id).value = value;
    byId(id).dispatchEvent(new Event('change', { bubbles: true }));
};
/** Delivers every answer, the latest request first, until nothing is under way. */
const drain = async () => {
    await pause(SETTLED);
    while (open().length) {
        open().at(-1).release();
        await pause(SETTLED);
    }
};
const page = () => ({
    lines: Object.fromEntries([...document.querySelectorAll('[data-hyperion-cart-item]')].map((line) => [line.getAttribute('data-hyperion-cart-item'), Number(line.querySelector('[data-hyperion-qty]').value)])),
    totals: byId('hyperion-cart-totals').textContent,
    coupon: byId('coupon').querySelector('input').value,
});
const truth = () => ({ lines: { ...server.lines }, totals: new DOMParser().parseFromString(totals(), 'text/html').body.textContent, coupon: server.coupon });

beforeAll(async () => {
    const evaluate = XPathExpression.prototype.evaluate;
    XPathExpression.prototype.evaluate = function evaluateAny(node, type = 0, result = null) {
        return evaluate.call(this, node, type, result);
    };
    vi.stubGlobal('XMLHttpRequest', HeldXhr);
    const { default: htmx } = await import('htmx.org/dist/htmx.esm.js');
    window.htmx = htmx;
});
afterAll(() => vi.unstubAllGlobals());

beforeEach(() => {
    localStorage.clear();
    Object.assign(server, { lines: { 5: 1, 7: 1 }, coupon: '', country: 'US', postcode: '' });
    calls = [];
    status = 200;
    document.body.innerHTML = section();
    window.htmx.process(document.body);
    uninstall = installCartQty(document);
    installEstimateMemory(document);
});
afterEach(async () => {
    await drain();
    uninstall();
    document.body.innerHTML = '';
});

describe('one request of the cart at a time', () => {
    test('a discount code sent during a quantity change does not lose its discount to the late quantity answer', async () => {
        plus(5).click();
        await pause(60);
        apply('H20');
        await drain();
        expect(server).toMatchObject({ lines: { 5: 2, 7: 1 }, coupon: 'H20' });
        expect(page()).toEqual(truth());
    });

    test('a quantity changed during a discount code request is not hidden by the totals of the late code answer', async () => {
        apply('H20');
        plus(5).click();
        await drain();
        expect(server).toMatchObject({ lines: { 5: 2, 7: 1 }, coupon: 'H20' });
        expect(page()).toEqual(truth());
    });

    test('a request waits for the answer before it, and leaves with what was asked', async () => {
        document.querySelector('[data-hyperion-cart-item="7"] [data-hyperion-cart-remove]').click();
        apply('H20');
        choose('estimate_country_id', 'DE');
        await pause(20);
        expect(calls.map((call) => call.url)).toEqual(['/checkout/cart/delete/id/7/']);
        calls[0].release();
        expect(calls.map((call) => call.url)).toEqual(['/checkout/cart/delete/id/7/', '/checkout/cart/couponPost/']);
        await drain();
        expect(calls).toHaveLength(3);
        expect(server).toEqual({ lines: { 5: 1 }, coupon: 'H20', country: 'DE', postcode: '' });
        expect(page()).toEqual(truth());
        expect(byId('estimate_country_id').value).toBe('DE');
    });

    test('the answer of an estimate reaches the section a quantity answer brought meanwhile', async () => {
        plus(5).click();
        await pause(60);
        choose('estimate_country_id', 'DE');
        calls[0].release();
        await drain();
        expect(server).toMatchObject({ lines: { 5: 2, 7: 1 }, country: 'DE' });
        expect(document.querySelectorAll('#hyperion-cart-items')).toHaveLength(1);
        expect(byId('estimate_country_id').value).toBe('DE');
        expect(page()).toEqual(truth());
    });

    test('a refused request lets the next one leave', async () => {
        status = 422;
        apply('H20');
        document.querySelector('[data-hyperion-cart-item="7"] [data-hyperion-cart-remove]').click();
        status = 200;
        calls[0].release();
        await drain();
        expect(server.lines).toEqual({ 5: 1 });
        expect(page()).toEqual(truth());
    });

    test('a newer quantity replaces the request in flight, also behind another request', async () => {
        choose('estimate_country_id', 'DE');
        qty(5).value = '3';
        qty(5).dispatchEvent(new Event('change', { bubbles: true }));
        await pause(60);
        qty(5).value = '4';
        qty(5).dispatchEvent(new Event('change', { bubbles: true }));
        await pause(60);
        calls[0].release();
        await drain();
        expect(sentTo('updatePost')).toHaveLength(1);
        expect(server.lines).toEqual({ 5: 4, 7: 1 });
        expect(page()).toEqual(truth());
    });
});

describe('what the shopper changed while an answer was on its way', () => {
    test('a second line changed just before the answer of the first keeps its quantity and is sent', async () => {
        plus(5).click();
        await pause(60);
        plus(7).click();
        calls[0].release();
        expect(qty(7).value).toBe('2');
        await drain();
        expect(server.lines).toEqual({ 5: 2, 7: 2 });
        expect(page()).toEqual(truth());
    });

    test('a quantity waiting behind another request stays on the page, busy, until its own answer', async () => {
        choose('estimate_country_id', 'DE');
        plus(5).click();
        await pause(60);
        calls[0].release();
        expect(qty(5).value).toBe('2');
        expect(qty(5).closest('[data-hyperion-cart-item]').getAttribute('aria-busy')).toBe('true');
        expect(qty(7).closest('[data-hyperion-cart-item]').hasAttribute('aria-busy')).toBe(false);
        await drain();
        expect(sentTo('updatePost')).toHaveLength(1);
        expect(document.querySelector('[aria-busy]')).toBeNull();
        expect(page()).toEqual(truth());
    });

    test('a refused quantity goes back to the server\'s, also in a section another answer brought', async () => {
        choose('estimate_country_id', 'DE');
        plus(5).click();
        await pause(60);
        status = 422;
        calls[0].release();
        await drain();
        expect(sentTo('updatePost')).toHaveLength(1);
        expect(document.querySelector('[aria-busy]')).toBeNull();
        expect(page()).toEqual(truth());
        expect(server.lines).toEqual({ 5: 1, 7: 1 });
    });

    test('a postcode typed while a country answer is on its way survives it, and is sent when the field is left', async () => {
        choose('estimate_country_id', 'DE');
        const field = byId('estimate_postcode');
        field.focus();
        field.value = '10115';
        field.setSelectionRange(3, 3);
        field.dispatchEvent(new Event('input', { bubbles: true }));
        calls[0].release();
        await pause(SETTLED);
        expect(byId('estimate_postcode')).not.toBe(field);
        expect(byId('estimate_postcode').value).toBe('10115');
        expect(document.activeElement).toBe(byId('estimate_postcode'));
        expect(byId('estimate_postcode').selectionStart).toBe(3);
        expect(calls).toHaveLength(1);
        byId('estimate_postcode').blur();
        await drain();
        expect(server).toMatchObject({ country: 'DE', postcode: '10115' });
        expect(byId('estimate_postcode').value).toBe('10115');
    });

    test('a postcode already left when the country answer lands is sent, not dropped with the old form', async () => {
        choose('estimate_country_id', 'DE');
        byId('estimate_postcode').value = '10115';
        byId('estimate_postcode').dispatchEvent(new Event('input', { bubbles: true }));
        byId('estimate_postcode').dispatchEvent(new Event('change', { bubbles: true }));
        calls[0].release();
        expect(byId('estimate_postcode').value).toBe('10115');
        await drain();
        expect(server).toMatchObject({ country: 'DE', postcode: '10115' });
        expect(sentTo('estimate')).toHaveLength(2);
    });

    test('a destination typed before a quantity answer stays in the open estimator', async () => {
        plus(5).click();
        await pause(60);
        document.querySelector('[data-hyperion-cart-estimate]').open = true;
        byId('estimate_postcode').focus();
        byId('estimate_postcode').value = '9021';
        byId('estimate_postcode').dispatchEvent(new Event('input', { bubbles: true }));
        calls[0].release();
        await pause(SETTLED);
        expect(byId('estimate_postcode').value).toBe('9021');
        expect(document.querySelector('[data-hyperion-cart-estimate]').open).toBe(true);
        expect(sentTo('estimate')).toHaveLength(0);
    });

    test('an answer nobody typed over shows what the server printed', async () => {
        choose('estimate_country_id', 'DE');
        await drain();
        expect(byId('estimate_postcode').value).toBe('');
        plus(5).click();
        await drain();
        expect(sentTo('estimate')).toHaveLength(1);
        expect(sentTo('updatePost')).toHaveLength(1);
        expect(page()).toEqual(truth());
    });
});
