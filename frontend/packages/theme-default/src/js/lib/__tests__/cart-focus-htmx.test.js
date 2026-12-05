// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// @vitest-environment jsdom

// The focus after a request that replaces the cart section, with REAL htmx:
// a line removed, the cart emptied, a gift message saved. The focused
// control leaves with the old section; the module gives the focus to a
// control of the new one at its settle. jsdom, because htmx needs XPath; the
// server is a stand-in XMLHttpRequest that answers with the next section.

import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { installCartQty } from '../cart-qty.js';

const line = ({ id, gift = false }) => `<li data-hyperion-cart-item="${id}" data-item-id="${id}">
<input type="number" data-hyperion-qty name="cart[${id}][qty]" value="1" min="1">
<button type="button" hx-post="/checkout/cart/delete/id/${id}/" hx-target="#hyperion-cart-items" hx-swap="outerHTML" data-hyperion-cart-remove>Remove</button>
${gift ? `<details data-hyperion-gift-message="${id}" open><summary tabindex="0">Gift message for this item</summary>
<textarea name="gift[message]" form="hyperion-gift-form-item-${id}"></textarea>
<button type="submit" form="hyperion-gift-form-item-${id}" data-gift-save>Save Gift Message</button></details>` : ''}
</li>`;

const section = (lines) => `<section id="hyperion-cart-items" data-hyperion-cart-root>
<h1 id="hyperion-cart-title">Shopping Cart</h1>
${lines.length ? `<form id="hyperion-cart-form" hx-post="/checkout/cart/updatePost/" hx-target="#hyperion-cart-items" hx-swap="outerHTML">
<ul>${lines.map(line).join('')}</ul></form>
${lines.filter((item) => item.gift).map((item) => `<form id="hyperion-gift-form-item-${item.id}" hx-post="/hyperion/cart/giftMessage/" hx-target="#hyperion-cart-items" hx-swap="outerHTML" hidden></form>`).join('')}`
        : '<p>Your cart is empty.</p>'}
</section>`;

let next = '';

class StandInXhr {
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
    abort() {}
    send() {
        setTimeout(() => {
            this.status = 200;
            this.responseURL = new URL(this.url, document.baseURI).href;
            this.response = this.responseText = next;
            this.onload();
        }, 0);
    }
}

let realFocus;
let uninstall;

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
    // A browser refuses the focus to an element under `display: none`.
    realFocus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function focusUnlessHidden(options) {
        if (this.closest('[hidden]')) return;
        realFocus.call(this, options);
    };
});

afterAll(() => {
    HTMLElement.prototype.focus = realFocus;
    vi.unstubAllGlobals();
});

beforeEach(() => {
    uninstall = installCartQty(document);
});

afterEach(() => {
    uninstall();
    document.body.innerHTML = '';
});

const render = (lines) => {
    document.body.innerHTML = section(lines);
    window.htmx.process(document.body);
};

// Resolves once the new section has settled (the module acts at that
// settle), never after a fixed delay.
const press = (button, answer) => new Promise((resolve) => {
    next = section(answer);
    const onSettle = (event) => {
        if (!event.target.matches?.('[data-hyperion-cart-root]')) return;
        document.removeEventListener('htmx:afterSettle', onSettle);
        setTimeout(resolve, 0);
    };
    document.addEventListener('htmx:afterSettle', onSettle);
    button.focus();
    button.click();
});

const removeOf = (id) => document.querySelector(`[data-hyperion-cart-item="${id}"] [data-hyperion-cart-remove]`);

test('a removed line hands the focus to the Remove button of the line now in its place', async () => {
    render([{ id: 5 }, { id: 7 }, { id: 9 }]);
    await press(removeOf(7), [{ id: 5 }, { id: 9 }]);
    await vi.waitFor(() => expect(document.activeElement).toBe(removeOf(9)));
});

test('the last line removed hands the focus to the line before it', async () => {
    render([{ id: 5 }, { id: 7 }]);
    await press(removeOf(7), [{ id: 5 }]);
    await vi.waitFor(() => expect(document.activeElement).toBe(removeOf(5)));
});

test('the cart emptied hands the focus to the cart heading', async () => {
    render([{ id: 7 }]);
    await press(removeOf(7), []);
    await vi.waitFor(() => expect(document.activeElement).toBe(document.getElementById('hyperion-cart-title')));
});

test('a saved gift message hands the focus to the summary of its editor', async () => {
    render([{ id: 5 }, { id: 7, gift: true }]);
    await press(document.querySelector('[data-gift-save]'), [{ id: 5 }, { id: 7, gift: true }]);
    await vi.waitFor(() => expect(document.activeElement).toBe(document.querySelector('[data-hyperion-gift-message="7"] > summary')));
});
