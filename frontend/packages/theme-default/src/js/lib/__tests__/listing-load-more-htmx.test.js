// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// @vitest-environment jsdom

// The automatic Load more after a request of the listing that did not bring
// the next page, with REAL htmx: `intersect once` is spent by the first entry
// into the viewport, also when the link's request is dropped because the grid
// has one in flight. The viewport is a stand-in IntersectionObserver that
// reports, like a browser, the state at `observe()` and every change of it.
// jsdom, because htmx needs XPath.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { installLoadMoreCap, installLoadMoreRetry } from '../listing-load-more.js';

const TILES = '#hyperion-product-grid [data-hyperion-tiles]';
const ERROR_ROW = '<li data-hyperion-listing-error>We cannot load the products right now.</li>';

const foot = (page, { oob = false, trigger = 'intersect once, click' } = {}) => `<div id="hyperion-load-more" data-hyperion-load-more${oob ? ' hx-swap-oob="true"' : ''}>
<a href="/listing?p=${page + 1}" data-hyperion-load-more-button hx-get="/fragment?p=${page + 1}" hx-target="${TILES}" hx-swap="beforeend"
   hx-sync="#hyperion-product-grid:drop" hx-trigger="${trigger}">Load more</a></div>`;
const grid = (options) => `<div id="hyperion-product-grid" data-hyperion-product-grid hx-sync="#hyperion-product-grid:replace">
<a id="sort" href="/listing?sort=price" hx-get="/fragment?sort=price" hx-target="#hyperion-product-grid" hx-swap="outerHTML">Price</a>
<a id="wish" href="/wish" hx-get="/wish" hx-target="#note" hx-sync="this:drop">Wish list</a><span id="note"></span>
<ul data-hyperion-tiles><li>tile</li></ul>${foot(1, options)}</div>`;

/** The requests sent and not answered yet, and the addresses of all of them. */
let open = [];
let sent = [];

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
        open.push(this);
    }
    answer(status, body = '') {
        this.status = status;
        this.responseURL = new URL(this.url, document.baseURI).href;
        this.response = this.responseText = body;
        this.onload();
    }
}

let observers = [];
let inView = true;

class StandInObserver {
    constructor(callback) {
        this.callback = callback;
        this.targets = new Set();
        observers.push(this);
    }
    observe(target) {
        this.targets.add(target);
        this.report(target);
    }
    unobserve(target) { this.targets.delete(target); }
    disconnect() { this.targets.clear(); }
    report(target) { this.callback([{ target, isIntersecting: inView && target.isConnected }], this); }
}

/** Scrolls the foot into or out of the viewport. */
const scroll = (visible) => {
    if (inView === visible) return;
    inView = visible;
    for (const observer of [...observers]) for (const target of [...observer.targets]) observer.report(target);
};
const button = () => document.querySelector('[data-hyperion-load-more-button]');
const pages = () => sent.filter((url) => url.includes('p='));
const show = (options) => {
    document.body.innerHTML = grid(options);
    window.htmx.process(document.body);
};

/** Answers the open request with the page `page`; resolves once htmx has bound the new foot (its settle step). */
const arrive = (page) => new Promise((resolve) => {
    const onSettle = (event) => {
        if (event.target.id !== 'hyperion-load-more') return;
        document.removeEventListener('htmx:afterSettle', onSettle);
        // The tiles of the same answer settle in the same task.
        setTimeout(resolve, 0);
    };
    document.addEventListener('htmx:afterSettle', onSettle);
    open.pop().answer(200, `<li>next tile</li>${foot(page, { oob: true })}`);
});

let uninstall = [];

beforeAll(async () => {
    // htmx asks XPath for an iterator without naming the result type, which
    // jsdom requires.
    const evaluate = XPathExpression.prototype.evaluate;
    XPathExpression.prototype.evaluate = function evaluateAny(node, type = 0, result = null) {
        return evaluate.call(this, node, type, result);
    };
    vi.stubGlobal('XMLHttpRequest', StandInXhr);
    vi.stubGlobal('IntersectionObserver', StandInObserver);
    const { default: htmx } = await import('htmx.org/dist/htmx.esm.js');
    htmx.logger = null;
    window.htmx = htmx;
});

afterAll(() => vi.unstubAllGlobals());

beforeEach(() => {
    open = [];
    sent = [];
    observers = [];
    inView = false;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    uninstall = [installLoadMoreCap(document), installLoadMoreRetry(document)];
});

afterEach(() => {
    uninstall.forEach((stop) => stop());
    document.body.innerHTML = '';
    vi.restoreAllMocks();
});

describe('an automatic Load more that brought no page', () => {
    test('asks again when the link comes back into view, not while it stays in view', () => {
        show();
        scroll(true);
        expect(pages()).toHaveLength(1);
        open.pop().answer(503);
        expect(pages()).toHaveLength(1);
        scroll(false);
        expect(pages()).toHaveLength(1);
        scroll(true);
        expect(pages()).toHaveLength(2);
    });

    test('sends one request for each entry on a server that keeps failing', () => {
        show();
        for (let entry = 1; entry <= 4; entry += 1) {
            scroll(true);
            expect(pages()).toHaveLength(entry);
            open.pop().answer(500);
            expect(pages()).toHaveLength(entry);
            scroll(false);
            expect(pages()).toHaveLength(entry);
        }
        expect(open).toHaveLength(0);
    });

    test('is armed at once when the link left the viewport before the failure', () => {
        show();
        scroll(true);
        scroll(false);
        open.pop().answer(503);
        expect(pages()).toHaveLength(1);
        scroll(true);
        expect(pages()).toHaveLength(2);
    });

    test('dropped behind a grid request that then fails, it asks again at the next entry', () => {
        show();
        document.getElementById('sort').click();
        scroll(true);
        expect(pages()).toHaveLength(0);
        open.pop().answer(500);
        expect(pages()).toHaveLength(0);
        scroll(false);
        scroll(true);
        expect(pages()).toHaveLength(1);
    });

    test('a degraded answer (an error row in place of the tiles) counts as no page, and its row is there once', async () => {
        show();
        for (let entry = 1; entry <= 3; entry += 1) {
            scroll(true);
            open.pop().answer(200, ERROR_ROW);
            scroll(false);
            expect(pages()).toHaveLength(entry);
            expect(document.querySelectorAll('[data-hyperion-listing-error]')).toHaveLength(1);
        }
        scroll(true);
        await arrive(2);
        expect(document.querySelectorAll('[data-hyperion-listing-error]')).toHaveLength(0);
        expect(document.querySelectorAll(`${TILES} > li`)).toHaveLength(2);
    });

    test('the click still works once the link is armed again', () => {
        show();
        scroll(true);
        open.pop().answer(503);
        scroll(false);
        button().click();
        expect(pages()).toHaveLength(2);
    });
});

describe('the automatic Load more is left as the server printed it', () => {
    test('after a page that arrived', async () => {
        show();
        scroll(true);
        await arrive(2);
        scroll(false);
        expect(button().getAttribute('href')).toBe('/listing?p=3');
        expect(button().getAttribute('hx-trigger')).toBe('intersect once, click');
    });

    test('in the button mode: a click that failed arms nothing', () => {
        show({ trigger: 'click' });
        button().click();
        open.pop().answer(503);
        scroll(true);
        scroll(false);
        scroll(true);
        expect(pages()).toHaveLength(1);
        expect(button().getAttribute('hx-trigger')).toBe('click');
    });

    test('after a request of the grid that is not one of the listing', () => {
        show();
        scroll(true);
        document.getElementById('wish').click();
        open.find((xhr) => xhr.url === '/wish').answer(500);
        scroll(false);
        expect(button().getAttribute('hx-trigger')).toBe('intersect once, click');
    });

    test('once uninstalled', () => {
        show();
        uninstall.pop()();
        scroll(true);
        open.pop().answer(503);
        scroll(false);
        scroll(true);
        expect(pages()).toHaveLength(1);
    });
});
