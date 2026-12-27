// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// @vitest-environment jsdom

// The focus after a filter, with REAL htmx: the grid fragment swaps the grid
// and, out of band, the layered navigation. Until its settle htmx keeps the
// OLD element's `class` on a new element with the same id, so the chips
// wrapper (layer/state.phtml) says that it is empty with the `hidden`
// attribute: a class would hide the new chips until the settle and the filter
// list would move up, then down. The DOM library focuses an element under
// `display: none`; a browser does not, so the test models that rule. jsdom,
// because htmx needs XPath.

import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { installListingFilters } from '../listing-filters.js';


const nav = ({ chips = [], cards = [] } = {}) => '<div id="hyperion-layered-nav" data-hyperion-layered-nav'
    + ' hx-target="#hyperion-product-grid" hx-swap="outerHTML"><section>'
    + `<div id="hyperion-active-filters" class="flex"${chips.length ? '' : ' hidden'}>`
    + chips.map((c) => `<a href="/listing?${c}=1" hx-get="/fragment?remove=${c}" data-hyperion-filter="${c}">Remove ${c}</a>`).join('')
    + '</div><hyperion-filter-accordion>'
    // jsdom gives a `summary` no focus of its own: `tabindex` stands in for the browser.
    + cards.map(([key, open]) => `<details data-hyperion-filter="${key}"${open ? ' open' : ''}><summary tabindex="0">${key}</summary>`
        + `<ul><li><a href="/listing?${key}=1" hx-get="/fragment?${key}=1" id="option-${key}">${key} option</a></li></ul></details>`).join('')
    + '</hyperion-filter-accordion></section></div>';
const grid = (count) => `<div id="hyperion-product-grid" data-hyperion-product-grid>${count} products</div>`;
const fragment = (count, state) => grid(count)
    + nav(state).replace('<div id="hyperion-layered-nav"', '<div id="hyperion-layered-nav" hx-swap-oob="outerHTML"');

let answer = '';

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
            this.response = this.responseText = answer;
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
        if (this.closest('.hidden, [hidden]')) return;
        realFocus.call(this, options);
    };
});

afterAll(() => {
    HTMLElement.prototype.focus = realFocus;
    vi.unstubAllGlobals();
});

beforeEach(() => {
    uninstall = installListingFilters(document);
});

afterEach(() => {
    uninstall();
    document.body.innerHTML = '';
});

const page = (count, state) => {
    document.body.innerHTML = grid(count) + nav(state);
    window.htmx.process(document.body);
};

// Resolves once the navigation of the answer has settled (the module acts at
// that settle), never after a fixed delay.
const choose = (link) => new Promise((resolve) => {
    const onSettle = (event) => {
        if (!event.target.matches?.('#hyperion-layered-nav')) return;
        document.removeEventListener('htmx:afterSettle', onSettle);
        // The grid of the same answer settles in the same task.
        setTimeout(resolve, 0);
    };
    document.addEventListener('htmx:afterSettle', onSettle);
    link.focus();
    link.click();
});

const chip = (key) => document.querySelector(`#hyperion-active-filters a[data-hyperion-filter="${key}"]`);

test('the first filter of an unfiltered listing leaves the focus on its chip', async () => {
    page(50, { cards: [['price', true], ['color', false]] });
    answer = fragment(12, { chips: ['price'], cards: [['color', true]] });
    await choose(document.getElementById('option-price'));
    expect(document.getElementById('hyperion-active-filters').hidden).toBe(false);
    expect(document.activeElement).toBe(chip('price'));
});

test('the chips of the first filter show from the swap on, not from its settle', async () => {
    page(50, { cards: [['price', true], ['color', false]] });
    answer = fragment(12, { chips: ['price'], cards: [['color', true]] });
    let hiddenAfterSwap = null;
    const onSwap = (event) => {
        if (event.target.matches?.('#hyperion-layered-nav')) hiddenAfterSwap = document.getElementById('hyperion-active-filters').hidden;
    };
    document.addEventListener('htmx:oobAfterSwap', onSwap);
    await choose(document.getElementById('option-price'));
    document.removeEventListener('htmx:oobAfterSwap', onSwap);
    expect(hiddenAfterSwap).toBe(false);
});

test('a second filter leaves the focus on the chip of the new filter', async () => {
    page(12, { chips: ['price'], cards: [['color', true]] });
    answer = fragment(3, { chips: ['price', 'color'], cards: [] });
    await choose(document.getElementById('option-color'));
    await vi.waitFor(() => expect(document.activeElement).toBe(chip('color')));
});

test('removing the last chip hands the focus to the card of that filter', async () => {
    page(12, { chips: ['price'], cards: [['color', true]] });
    answer = fragment(50, { cards: [['price', false], ['color', true]] });
    await choose(chip('price'));
    expect(document.getElementById('hyperion-active-filters').hidden).toBe(true);
    expect(document.activeElement).toBe(document.querySelector('details[data-hyperion-filter="price"] > summary'));
});

test('an answer without the navigation moves no focus', async () => {
    page(50, { cards: [['price', true]] });
    answer = grid(12);
    const option = document.getElementById('option-price');
    await new Promise((resolve) => {
        const onSettle = () => {
            document.removeEventListener('htmx:afterSettle', onSettle);
            setTimeout(resolve, 0);
        };
        document.addEventListener('htmx:afterSettle', onSettle);
        option.focus();
        option.click();
    });
    expect(document.getElementById('hyperion-product-grid').textContent).toBe('12 products');
    expect(document.activeElement).toBe(option);
});
