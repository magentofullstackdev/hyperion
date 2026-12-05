// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// @vitest-environment jsdom

// The express add of the product form with REAL htmx: a request a check
// cancels at htmx:configRequest fires no htmx:afterRequest, and the add must
// end all the same. jsdom, because htmx needs XPath; the server is a
// stand-in XMLHttpRequest.

import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { createExpressContext } from '../express-context.js';

const sent = [];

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
        sent.push(this.url);
        setTimeout(() => {
            this.status = 200;
            this.responseURL = new URL(this.url, document.baseURI).href;
            this.response = this.responseText = '<p>Added</p>';
            this.onload();
        }, 0);
    }
}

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
    delete window.htmx;
});

afterEach(() => {
    document.body.innerHTML = '';
    sent.length = 0;
});

test('an express add canceled at configRequest ends as a refusal, and the next one is counted once', async () => {
    document.body.innerHTML = `<div id="toast"></div>
<form id="product_addtocart_form" action="/checkout/cart/add/product/1/" hx-post="/checkout/cart/add/product/1/"
    hx-target="#toast" hx-sync="this:drop" novalidate>
<input type="hidden" name="product" value="1"><input type="number" name="qty" value="1">
<button type="submit">Add to Cart</button></form>`;
    window.htmx.process(document.body);
    const form = document.getElementById('product_addtocart_form');
    const refuse = (event) => event.preventDefault();
    form.addEventListener('htmx:configRequest', refuse);
    const changed = vi.fn();
    document.addEventListener('hyperion:cart-changed', changed);
    const slot = document.createElement('div');
    slot.setAttribute('placement', 'product');
    document.body.append(slot);
    const context = createExpressContext(slot, { id: 'vendor_express' });

    let refused = null;
    context.addCurrentProductToCart().then((result) => { refused = result; });
    await vi.waitFor(() => expect(refused).toEqual({ ok: false }));
    expect(sent).toEqual([]);

    form.removeEventListener('htmx:configRequest', refuse);
    await expect(context.addCurrentProductToCart()).resolves.toEqual({ ok: true });
    expect(sent).toHaveLength(1);
    document.removeEventListener('hyperion:cart-changed', changed);
    expect(changed).toHaveBeenCalledTimes(1);
});
