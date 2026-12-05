// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// @vitest-environment jsdom

// The focus after a wish list item is removed, with REAL htmx: the Remove
// button drops its card with a `delete` swap, whose after-swap and settle
// events never reach the document. jsdom, because htmx needs XPath; the
// server is a stand-in XMLHttpRequest.

import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { installWishlistFocus } from '../wishlist-focus.js';

const card = (id) => `<article data-hyperion-wishlist-item id="wishlist-item-${id}">
<a href="/product-${id}.html">Product ${id}</a>
<button type="submit" hx-post="/wishlist/index/remove/item/${id}/" hx-target="closest article" hx-swap="delete"
    hx-select-oob="#hyperion-notification" data-hyperion-wishlist-remove>Remove</button>
</article>`;

const page = (ids) => `<div id="hyperion-notification"></div>
<section aria-labelledby="hyperion-account-heading">
<h1 id="hyperion-account-heading">My Wish List</h1>
<a id="elsewhere" href="#">Share</a>
<form id="wishlist-view-form"><div class="grid">${ids.map(card).join('')}</div></form>
</section>`;

let status = 200;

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
            this.status = status;
            this.responseURL = new URL(this.url, document.baseURI).href;
            this.response = this.responseText = '<div id="hyperion-notification">Removed.</div>';
            this.onload();
        }, 0);
    }
}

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
});

afterAll(() => {
    vi.unstubAllGlobals();
});

beforeEach(() => {
    status = 200;
    uninstall = installWishlistFocus(document);
});

afterEach(() => {
    uninstall();
    document.body.innerHTML = '';
});

const render = (ids) => {
    document.body.innerHTML = page(ids);
    window.htmx.process(document.body);
};
const removeOf = (id) => document.querySelector(`#wishlist-item-${id} [data-hyperion-wishlist-remove]`);

// Resolves once the request is over (htmx dispatches its end again on a
// surviving ancestor when the button left the page), never after a fixed delay.
const press = (button, { moveFocusTo = null } = {}) => new Promise((resolve) => {
    const onEnd = () => {
        document.removeEventListener('htmx:afterRequest', onEnd);
        setTimeout(resolve, 0);
    };
    document.addEventListener('htmx:afterRequest', onEnd);
    button.focus();
    button.click();
    moveFocusTo?.focus();
});

test('a removed item hands the focus to the Remove button of the next item', async () => {
    render([1, 2, 3]);
    await press(removeOf(2));
    await vi.waitFor(() => expect(document.getElementById('wishlist-item-2')).toBeNull());
    expect(document.activeElement).toBe(removeOf(3));
});

test('the last item removed hands the focus to the Remove button of the previous one', async () => {
    render([1, 2, 3]);
    await press(removeOf(3));
    await vi.waitFor(() => expect(document.getElementById('wishlist-item-3')).toBeNull());
    expect(document.activeElement).toBe(removeOf(2));
});

test('the only item removed hands the focus to the page heading', async () => {
    render([1]);
    await press(removeOf(1));
    await vi.waitFor(() => expect(document.getElementById('wishlist-item-1')).toBeNull());
    const heading = document.getElementById('hyperion-account-heading');
    expect(heading.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(heading);
});

test('a refused removal keeps the item and the focus on its button', async () => {
    render([1, 2]);
    status = 500;
    const button = removeOf(1);
    await press(button);
    expect(document.getElementById('wishlist-item-1')).not.toBeNull();
    expect(document.activeElement).toBe(button);
});

test('a focus moved elsewhere while the removal runs stays there', async () => {
    render([1, 2]);
    const elsewhere = document.getElementById('elsewhere');
    await press(removeOf(1), { moveFocusTo: elsewhere });
    await vi.waitFor(() => expect(document.getElementById('wishlist-item-1')).toBeNull());
    expect(document.activeElement).toBe(elsewhere);
});

test('installed once per document', async () => {
    const again = installWishlistFocus(document);
    render([1, 2]);
    await press(removeOf(1));
    await vi.waitFor(() => expect(document.getElementById('wishlist-item-1')).toBeNull());
    expect(document.activeElement).toBe(removeOf(2));
    again();
});
