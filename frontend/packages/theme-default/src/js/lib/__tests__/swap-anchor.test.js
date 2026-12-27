// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// @vitest-environment jsdom

// With REAL htmx: a layout between the insertion of the new markup and the
// removal of the old one must not find the scroll anchor in the old element.

import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { installSwapAnchor } from '../swap-anchor.js';

const anchoring = (element) => element.style.getPropertyValue('overflow-anchor');
let answer = '';
let inserted = [];

class AnsweringXhr {
    constructor() { this.upload = { addEventListener() {} }; }
    addEventListener() {}
    open(method, url) { this.url = url; }
    setRequestHeader() {}
    overrideMimeType() {}
    getAllResponseHeaders() { return ''; }
    getResponseHeader() { return null; }
    send() {
        this.status = 200;
        this.responseURL = new URL(this.url, document.baseURI).href;
        this.response = this.responseText = answer;
        this.onload();
    }
}

beforeAll(async () => {
    // htmx asks XPath for an iterator without naming the result type, which jsdom requires.
    const evaluate = XPathExpression.prototype.evaluate;
    XPathExpression.prototype.evaluate = function evaluateAny(node, type = 0, result = null) {
        return evaluate.call(this, node, type, result);
    };
    vi.stubGlobal('XMLHttpRequest', AnsweringXhr);
    window.htmx = (await import('htmx.org/dist/htmx.esm.js')).default;
    installSwapAnchor(document);
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
    inserted = [];
    const insertBefore = Node.prototype.insertBefore;
    vi.spyOn(Node.prototype, 'insertBefore').mockImplementation(function record(node, next) {
        const result = insertBefore.call(this, node, next);
        // Old and new are both in the page: the moment a layout would pick the anchor.
        if (next?.isConnected && next.id) inserted.push([next.id, anchoring(next)]);
        return result;
    });
});
afterEach(() => { vi.mocked(Node.prototype.insertBefore).mockRestore(); });

const swap = (style) => window.htmx.ajax('GET', '/part/', { target: '#part', swap: style });

test('an element that is replaced is no scroll anchor while its successor is inserted', async () => {
    document.body.innerHTML = '<section id="part">old</section><div id="totals">old</div>';
    answer = '<section id="part">new</section><div id="totals" hx-swap-oob="outerHTML">new</div>';
    await swap('outerHTML');

    expect(inserted).toContainEqual(['part', 'none']);
    expect(inserted).toContainEqual(['totals', 'none']);
    expect(document.getElementById('part').textContent).toBe('new');
    expect(document.getElementById('totals').textContent).toBe('new');
    // htmx lends the new element the inline style of the old one until it settles.
    await vi.waitFor(() => {
        expect(anchoring(document.getElementById('part'))).toBe('');
        expect(anchoring(document.getElementById('totals'))).toBe('');
    });
});

test('an element that keeps its place and gets new content can be the anchor again after the swap', async () => {
    document.body.innerHTML = '<section id="part"><p>old</p></section>';
    answer = '<p>new</p>';
    await swap('innerHTML');

    expect(document.getElementById('part').textContent).toBe('new');
    expect(anchoring(document.getElementById('part'))).toBe('');
});
