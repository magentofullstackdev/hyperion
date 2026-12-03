// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// @vitest-environment jsdom

// The cart page tells the mini-cart that the cart changed: one
// `hyperion:cart-changed` per answer that swaps in a new cart section or a
// new totals card, none for the other swaps of the page. Real htmx (jsdom,
// because htmx needs XPath); the server is a stand-in XMLHttpRequest.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { installCartChangeSignal, installCartQty } from '../cart-qty.js';

const TOTALS = (total) => `<aside id="hyperion-cart-totals" data-hyperion-cart-totals>
<form id="estimate" hx-post="/hyperion/cart/estimate" hx-target="#hyperion-cart-items" hx-swap="outerHTML"><button type="submit">Estimate</button></form>
<div id="rates" hx-get="/hyperion/cart/estimate?prefill=1" hx-trigger="load-rates" hx-target="this" hx-select="[data-rates-slot] > *" hx-swap="innerHTML"></div>
<p data-total>${total}</p>
</aside>`;

const SECTION = (total) => `<section id="hyperion-cart-items" data-hyperion-cart-root>
<form id="hyperion-cart-form" hx-post="/checkout/cart/updatePost/" hx-target="#hyperion-cart-items" hx-swap="outerHTML"><input name="qty" value="1"></form>
<div id="hyperion-coupon-form"><form id="coupon" hx-post="/checkout/cart/couponPost/" hx-target="#hyperion-coupon-form" hx-swap="outerHTML"><button type="submit">Apply</button></form></div>
${TOTALS(total)}
</section>`;

const PAGE = `<span id="hyperion-mini-cart-count">1</span>
<div id="hyperion-notification" hidden></div>
<div id="header-state" hx-get="/hyperion/header/state" hx-trigger="hyperion:header-state" hx-swap="none"></div>
<form id="wishlist" hx-post="/wishlist/index/add/" hx-target="#hyperion-notification" hx-swap="outerHTML"><button type="submit">Add to Wish List</button></form>
${SECTION('$10.00')}`;

const TOAST = '<div id="hyperion-notification" hx-swap-oob="true"><p>Done.</p></div>';
const ANSWERS = {
    // A quantity change: the whole section, the badge and the toast out of band.
    'POST /checkout/cart/updatePost/': () => SECTION('$20.00')
        + '<span id="hyperion-mini-cart-count" hx-swap-oob="true">2</span>' + TOAST,
    // An estimate or a rate choice: the whole section.
    'POST /hyperion/cart/estimate': () => SECTION('$25.00'),
    // A coupon: its own form, the totals card out of band, the toast.
    'POST /checkout/cart/couponPost/': () => '<div id="hyperion-coupon-form"><p>Applied</p></div>'
        + TOTALS('$18.00').replace('<aside ', '<aside hx-swap-oob="outerHTML" ') + TOAST,
    // The header state: out of band fragments only.
    'GET /hyperion/header/state': () => '<span id="hyperion-mini-cart-count" hx-swap-oob="true">2</span>'
        + '<div id="hyperion-notification" hx-swap-oob="true" hidden></div>',
    // A toast answer of another form of the page.
    'POST /wishlist/index/add/': () => '<div id="hyperion-notification"><p>Added to your wish list.</p></div>',
    // The rate list of the estimator, filled inside the card.
    'GET /hyperion/cart/estimate?prefill=1': () => '<div data-rates-slot><label><input type="radio" name="estimate_method" value="flatrate_flatrate"> Flat Rate</label></div>',
};

// The answer that removes the last line: the section of an empty cart, no totals card.
let emptyCart = false;

class StandInXhr {
    constructor() {
        this.status = 0;
        this.upload = { addEventListener() {} };
    }
    addEventListener() {}
    open(method, url) {
        this.method = method;
        this.url = url;
    }
    setRequestHeader() {}
    overrideMimeType() {}
    getAllResponseHeaders() { return ''; }
    getResponseHeader() { return null; }
    abort() {}
    send() {
        setTimeout(() => {
            const path = new URL(this.url, document.baseURI);
            const key = `${this.method} ${path.pathname}${path.search}`;
            this.status = 200;
            this.responseURL = path.href;
            this.response = this.responseText = key === 'POST /checkout/cart/updatePost/' && emptyCart
                ? '<section id="hyperion-cart-items" data-hyperion-cart-root><p>Your cart is empty.</p></section>'
                    + '<span id="hyperion-mini-cart-count" hx-swap-oob="true"></span>'
                : (ANSWERS[key]?.() ?? '');
            this.onload();
        }, 0);
    }
}

const $ = (id) => document.getElementById(id);
// The answers arrive through timers (the stand-in request, htmx's swap and
// settle steps): wait for the settle of the answer itself, a fixed delay is
// too short on a busy machine.
const answered = (send) => new Promise((resolve) => {
    const onSettle = () => {
        document.body.removeEventListener('htmx:afterSettle', onSettle);
        // Every element of the answer settles in the same task.
        setTimeout(resolve, 0);
    };
    document.body.addEventListener('htmx:afterSettle', onSettle);
    send();
});

let changes;
let uninstall;
const onChanged = () => { changes += 1; };

beforeAll(async () => {
    // htmx asks XPath for an iterator without naming the result type, which
    // jsdom requires.
    const evaluate = XPathExpression.prototype.evaluate;
    XPathExpression.prototype.evaluate = function evaluateAny(node, type = 0, result = null) {
        return evaluate.call(this, node, type, result);
    };
    vi.stubGlobal('XMLHttpRequest', StandInXhr);
    const { default: htmx } = await import('htmx.org/dist/htmx.esm.js');
    window.htmx = htmx;
});

afterAll(() => {
    vi.unstubAllGlobals();
});

describe('the cart change signal of the cart page', () => {
    beforeEach(() => {
        emptyCart = false;
        changes = 0;
        document.body.innerHTML = PAGE;
        window.htmx.process(document.body);
        document.addEventListener('hyperion:cart-changed', onChanged);
        uninstall = installCartChangeSignal(document);
    });

    afterEach(() => {
        uninstall();
        document.removeEventListener('hyperion:cart-changed', onChanged);
    });

    test('a quantity answer that replaces the cart section dispatches the event once', async () => {
        await answered(() => $('hyperion-cart-form').requestSubmit());
        expect(document.querySelector('[data-total]').textContent).toBe('$20.00');
        expect($('hyperion-mini-cart-count').textContent).toBe('2');
        expect(changes).toBe(1);
    });

    test('an estimate and then a rate choice dispatch the event once each', async () => {
        await answered(() => $('estimate').requestSubmit());
        expect(document.querySelector('[data-total]').textContent).toBe('$25.00');
        expect(changes).toBe(1);
        await answered(() => $('estimate').requestSubmit());
        expect(changes).toBe(2);
    });

    test('a coupon answer that swaps the totals card out of band dispatches the event once', async () => {
        await answered(() => $('coupon').requestSubmit());
        expect(document.querySelector('[data-total]').textContent).toBe('$18.00');
        expect($('hyperion-coupon-form').textContent).toBe('Applied');
        expect(changes).toBe(1);
    });

    test('the answer that removes the last line dispatches the event once', async () => {
        emptyCart = true;
        await answered(() => $('hyperion-cart-form').requestSubmit());
        expect(document.querySelector('[data-hyperion-cart-totals]')).toBeNull();
        expect(changes).toBe(1);
    });

    test('the header state, a toast and the rate list inside the card dispatch nothing', async () => {
        await answered(() => window.htmx.trigger($('header-state'), 'hyperion:header-state'));
        expect($('hyperion-mini-cart-count').textContent).toBe('2');
        await answered(() => $('wishlist').requestSubmit());
        expect($('hyperion-notification').textContent).toBe('Added to your wish list.');
        await answered(() => window.htmx.trigger($('rates'), 'load-rates'));
        expect($('rates').querySelector('input[type="radio"]')).not.toBeNull();
        expect(changes).toBe(0);
    });

    test('the signal is installed once per document, also by a second install of the cart page script', async () => {
        const again = installCartChangeSignal(document);
        const removeQty = installCartQty(document);
        await answered(() => $('hyperion-cart-form').requestSubmit());
        expect(changes).toBe(1);
        again();
        removeQty();
        await answered(() => $('estimate').requestSubmit());
        expect(changes).toBe(2);
    });

    test('an answer that swaps in both a cart section and a totals card counts once', () => {
        const xhr = {};
        const afterSwap = (elt, detail) => elt.dispatchEvent(new CustomEvent('htmx:afterSwap', { bubbles: true, detail }));
        afterSwap(document.querySelector('[data-hyperion-cart-root]'), { xhr });
        afterSwap(document.querySelector('[data-hyperion-cart-totals]'), { xhr });
        expect(changes).toBe(1);
        afterSwap(document.querySelector('[data-hyperion-cart-totals]'), { xhr: {} });
        expect(changes).toBe(2);
    });

    test('nothing is dispatched once the signal is removed', async () => {
        uninstall();
        await answered(() => $('estimate').requestSubmit());
        expect(changes).toBe(0);
        uninstall = installCartChangeSignal(document);
    });
});
