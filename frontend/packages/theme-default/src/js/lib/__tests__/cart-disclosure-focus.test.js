// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// @vitest-environment jsdom

// A disclosure of the cart section (the shipping estimate, a gift message
// editor, the coupon form) keeps the keyboard focus when a cart answer
// replaces the section while its summary has the focus: htmx gives the focus
// back to the element of the same `id` in the new markup, so every such
// summary carries a stable id, one per cart line where the editor repeats.
// The coupon form renders its summary after the swap and carries the focus
// itself (see its component test). jsdom, because htmx needs XPath; the
// server is a stand-in XMLHttpRequest that answers with the next section.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';

const THEME = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../../../app/design/frontend/Magentofullstackdev/hyperion');
const read = (path) => readFileSync(resolve(THEME, path), 'utf8');
// The open tag of each summary, a PHP echo inside it included.
const summaries = (source) => source.match(/<summary\b(?:\?>|[^>])*>/g) ?? [];

describe('the summaries of the cart disclosures carry a stable id', () => {
    test('the shipping estimate', () => {
        const tags = summaries(read('Magento_Checkout/templates/cart/estimate.phtml'));
        expect(tags).toHaveLength(1);
        expect(tags[0]).toMatch(/\bid="hyperion-cart-estimate-toggle"/);
    });

    test('a gift message editor, built from the item id (order level without one)', () => {
        const source = read('Magentofullstackdev_HyperionCheckout/templates/cart/gift-message.phtml');
        const tags = summaries(source);
        expect(tags).toHaveLength(1);
        expect(tags[0]).toMatch(/\bid="<\?= \/\* @noEscape \*\/ \$fieldPrefix \?>-toggle"/);
        expect(source).toContain(`$fieldPrefix = 'hyperion-gift-' . ($itemId > 0 ? 'item-' . $itemId : 'order');`);
    });

    test('the coupon form skeleton', () => {
        const tags = summaries(read('Magento_Checkout/templates/cart/coupon.phtml'));
        expect(tags).toHaveLength(1);
        expect(tags[0]).toMatch(/\bid="hyperion-coupon-toggle"/);
    });
});

const section = (label) => `<section id="hyperion-cart-items" data-hyperion-cart-root>
<form id="hyperion-cart-form" hx-post="/checkout/cart/updatePost/" hx-target="#hyperion-cart-items" hx-swap="outerHTML">
<button type="submit" data-update>${label}</button></form>
<details data-hyperion-cart-estimate><summary id="hyperion-cart-estimate-toggle">Estimate Shipping and Tax</summary></details>
</section>`;

let next = '';
let hold = Promise.resolve();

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
        const answer = next;
        hold.then(() => setTimeout(() => {
            this.status = 200;
            this.responseURL = new URL(this.url, document.baseURI).href;
            this.response = this.responseText = answer;
            this.onload();
        }, 0));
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
    document.body.innerHTML = '';
});

test('a summary focused while a cart request runs has the focus again after the section is replaced', async () => {
    document.body.innerHTML = section('Update');
    window.htmx.process(document.body);
    next = section('Update again');
    let release;
    hold = new Promise((resolve) => { release = resolve; });
    const settled = new Promise((resolve) => {
        const onSettle = (event) => {
            if (!event.target.matches?.('[data-hyperion-cart-root]')) return;
            document.removeEventListener('htmx:afterSettle', onSettle);
            resolve();
        };
        document.addEventListener('htmx:afterSettle', onSettle);
    });
    document.querySelector('[data-update]').click();
    const before = document.getElementById('hyperion-cart-estimate-toggle');
    before.focus();
    release();
    await settled;
    const after = document.getElementById('hyperion-cart-estimate-toggle');
    expect(after).not.toBe(before);
    expect(document.querySelector('[data-update]').textContent).toBe('Update again');
    expect(document.activeElement).toBe(after);
});
