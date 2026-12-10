// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// @vitest-environment jsdom

// hyperion-quick-add with real htmx and the page's own listeners (entry.js):
// a refusal of an add made in the dialog still applies the out of band parts
// of its answer (the header badge), writes the alert line and leaves the page
// toast alone; the same answer for a form outside the dialog swaps the toast.
// jsdom, because htmx needs XPath; the server is a stand-in XMLHttpRequest.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('../hyperion-notification.js', () => ({}));
vi.mock('../hyperion-dropdown.js', () => ({}));
vi.mock('../hyperion-mini-cart.js', () => ({}));

const PAGE = `<div id="hyperion-notification" data-hyperion-notification data-error-generic="Something went wrong." data-error-network="Check your connection." data-error-status="Request failed (%1)." data-error-rate-limit="Wait %1 seconds." hidden></div>
<span id="hyperion-mini-cart-count">1</span>
<button id="opener" type="button" data-hyperion-quick-add="42">Quick add</button>
<form id="outside" hx-post="/checkout/cart/add/" hx-target="#hyperion-notification" hx-swap="outerHTML" hx-select="#hyperion-notification" hx-sync="this:drop"><button type="submit" data-hyperion-atc>Add to Cart</button></form>
<hyperion-quick-add fragment-url="/hyperion/product/quickadd/"><dialog id="hyperion-quick-add"><button id="close" data-hyperion-quick-add-close>x</button><div data-hyperion-quick-add-body></div></dialog></hyperion-quick-add>`;

const CONTENT = `<div data-hyperion-quick-add-content="42"><h3 id="hyperion-quick-add-name-42" data-hyperion-quick-add-name>Hoodie</h3>
<form id="inside" hx-post="/checkout/cart/add/" hx-target="#hyperion-notification" hx-swap="outerHTML" hx-select="#hyperion-notification" hx-sync="this:drop"><button type="submit" data-hyperion-atc>Add to Cart</button></form></div>`;

// What the add answers when the product went in but the quote holds an
// error: 422, the red toast and the new badge count out of band.
const WARNED = '<div id="hyperion-notification" data-hyperion-notification data-tone="error"><p>Some of the products are out of stock.</p></div>'
    + '<span id="hyperion-mini-cart-count" hx-swap-oob="true">2</span>';

// The answer of the next add: a status and a body, or 'network'.
let nextAdd;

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
            const add = this.method === 'POST';
            if (add && nextAdd === 'network') {
                this.onerror();
                return;
            }
            this.status = add ? nextAdd.status : 200;
            this.responseURL = new URL(this.url, document.baseURI).href;
            this.response = this.responseText = add ? nextAdd.body : CONTENT;
            this.onload();
        }, 0);
    }
}

// The dialog content and the answers arrive through timers (the stand-in
// request, htmx's swap and settle steps): wait for the state itself, a fixed
// delay is too short on a busy machine.
const until = (assertion) => vi.waitFor(assertion, { timeout: 4000, interval: 10 });
// htmx binds a swapped form in its settle step, a moment after the form is in
// the document: a submit before that goes nowhere.
const openDialog = async () => {
    const settled = new Promise((resolve) => {
        const onSettle = (event) => {
            if (!el.contains(event.target)) return;
            document.removeEventListener('htmx:afterSettle', onSettle);
            resolve();
        };
        document.addEventListener('htmx:afterSettle', onSettle);
    });
    el.open(42, '', $('opener'));
    await settled;
    expect($('inside')).not.toBeNull();
};
const $ = (id) => document.getElementById(id);
let el;
let notices;

beforeAll(async () => {
    // htmx asks XPath for an iterator without naming the result type, which
    // jsdom requires.
    const evaluate = XPathExpression.prototype.evaluate;
    XPathExpression.prototype.evaluate = function evaluateAny(node, type = 0, result = null) {
        return evaluate.call(this, node, type, result);
    };
    // jsdom has no modal dialogs: an open attribute stands in.
    HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close = function close() {
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
    };
    vi.stubGlobal('XMLHttpRequest', StandInXhr);
    document.body.innerHTML = PAGE;
    const { default: htmx } = await import('htmx.org/dist/htmx.esm.js');
    window.htmx = htmx;
    await import('../../entry.js');
    const { HyperionQuickAdd } = await import('../quick-add.js');
    if (!customElements.get('hyperion-quick-add')) customElements.define('hyperion-quick-add', HyperionQuickAdd);
    document.addEventListener('hyperion:notify', (event) => notices.push(event.detail));
});

afterAll(() => {
    vi.unstubAllGlobals();
});

describe('hyperion-quick-add with htmx', () => {
    // The setup file empties the body after each test.
    beforeEach(async () => {
        notices = [];
        nextAdd = { status: 422, body: WARNED };
        document.body.innerHTML = PAGE;
        el = document.querySelector('hyperion-quick-add');
        await el.updateComplete;
        window.htmx.process(document.body);
    });

    // htmx settles a swap in a timer of its own, after the state a test waits
    // for. A test ends only once nothing is settling: a settle left behind
    // runs when the DOM globals of this file are gone and fails the whole run.
    afterEach(() => until(() => expect(document.querySelectorAll('.htmx-settling')).toHaveLength(0)));

    test('a 422 that carries the count still updates the badge and writes the line, and no toast is swapped in', async () => {
        await openDialog();
        $('inside').requestSubmit();
        await until(() => {
            expect($('hyperion-mini-cart-count').textContent).toBe('2');
            expect(el.querySelector('[data-hyperion-quick-add-alert]').textContent).toBe('Some of the products are out of stock.');
            expect($('inside').classList.contains('htmx-request')).toBe(false);
        });
        expect($('hyperion-notification').hidden).toBe(true);
        expect($('hyperion-notification').textContent).toBe('');
        expect(document.querySelectorAll('[data-hyperion-notification]')).toHaveLength(1);
        expect(notices).toEqual([]);
        expect($('hyperion-quick-add').open).toBe(true);
        $('hyperion-quick-add').close();
    });

    test('a 500 and a network error say the page\'s phrase in the line, and the page shows no toast', async () => {
        await openDialog();
        const alert = el.querySelector('[data-hyperion-quick-add-alert]');
        nextAdd = { status: 500, body: 'Server error' };
        $('inside').requestSubmit();
        await until(() => {
            expect(alert.textContent).toBe('Request failed (500).');
            expect($('inside').classList.contains('htmx-request')).toBe(false);
        });
        nextAdd = 'network';
        $('inside').requestSubmit();
        await until(() => {
            expect(alert.textContent).toBe('Check your connection.');
            expect($('inside').classList.contains('htmx-request')).toBe(false);
        });
        expect(notices).toEqual([]);
        expect($('hyperion-notification').hidden).toBe(true);
        expect($('hyperion-mini-cart-count').textContent).toBe('1');
        expect($('inside').classList.contains('htmx-request')).toBe(false);
        $('hyperion-quick-add').close();
    });

    test('the same answer for a form outside the dialog swaps the page toast', async () => {
        $('outside').requestSubmit();
        await until(() => expect($('hyperion-notification').getAttribute('data-tone')).toBe('error'));
        const toast = $('hyperion-notification');
        expect(toast.textContent).toContain('Some of the products are out of stock.');
        expect($('hyperion-mini-cart-count').textContent).toBe('2');
    });
});
