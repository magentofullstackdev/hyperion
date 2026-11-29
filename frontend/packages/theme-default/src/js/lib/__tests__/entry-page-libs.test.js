// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// The libraries that only some pages need are loaded by the entry's chunk
// maps: requested when their markup is in the document (at start or after
// a swap) or, for the header search, on the first intent towards it. Each
// one is installed once per page.
const libs = vi.hoisted(() => ({
    installCartQty: vi.fn(),
    installCollapsibleNav: vi.fn(),
    installPrint: vi.fn(),
    initCookieNotice: vi.fn(),
    recordCurrentProductView: vi.fn(),
    initSearchHistory: vi.fn(),
    installSearchCombobox: vi.fn(),
}));

vi.mock('../cart-qty.js', () => ({ installCartQty: libs.installCartQty }));
vi.mock('../collapsible-nav.js', () => ({ installCollapsibleNav: libs.installCollapsibleNav }));
vi.mock('../print.js', () => ({ installPrint: libs.installPrint }));
vi.mock('../cookie-notice.js', () => ({ initCookieNotice: libs.initCookieNotice }));
vi.mock('../product-history.js', () => ({ recordCurrentProductView: libs.recordCurrentProductView }));
vi.mock('../search-history.js', () => ({ initSearchHistory: libs.initSearchHistory }));
vi.mock('../search-combobox.js', () => ({ installSearchCombobox: libs.installSearchCombobox }));

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

const settle = (elt) => document.body.dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: { elt } }));

const swapIn = (html) => {
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    settle(host);
    return host;
};

const HEADER = `
    <button type="button" data-hyperion-search-toggle aria-expanded="false">Search</button>
    <div data-hyperion-search-panel hidden><form role="search"><input type="search" name="q"></form></div>`;

// The body is emptied after every test (components/__tests__/setup.js).
beforeAll(() => {
    document.body.innerHTML = HEADER + '<div data-hyperion-print="invoice"><p>Printed document</p></div>';
});

afterAll(() => {
    document.body.innerHTML = '';
    document.body.className = '';
});

describe('entry: libraries of some pages', () => {
    it('requests none of them on a page without their markup', async () => {
        await import('../../entry.js');
        await flush();
        Object.values(libs).forEach((fn) => expect(fn).not.toHaveBeenCalled());
    });

    it('installs each library once when its markup arrives, also after a later swap', async () => {
        swapIn(`
            <form id="hyperion-cart-form"></form>
            <div class="block-collapsible-nav"><div class="title">Menu</div></div>
            <button type="button" data-hyperion-print>Print This Page</button>
            <div data-hyperion-cookie-notice hidden></div>
            <section data-hyperion-product-view data-hyperion-product-meta="{}"></section>`);
        await vi.waitFor(() => expect(libs.recordCurrentProductView).toHaveBeenCalledTimes(1));
        expect(libs.installCartQty).toHaveBeenCalledWith(document);
        expect(libs.installCollapsibleNav).toHaveBeenCalledWith(document);
        expect(libs.installPrint).toHaveBeenCalledWith(document);
        expect(libs.initCookieNotice).toHaveBeenCalledWith(document);
        expect(libs.recordCurrentProductView).toHaveBeenCalledWith(document);

        swapIn('<form id="hyperion-cart-form"></form><button type="button" data-hyperion-print>Print</button>');
        await flush();
        expect(libs.installCartQty).toHaveBeenCalledTimes(1);
        expect(libs.installPrint).toHaveBeenCalledTimes(1);
        expect(libs.initSearchHistory).not.toHaveBeenCalled();
        expect(libs.installSearchCombobox).not.toHaveBeenCalled();
    });

    it('installs the search combobox on the first intent towards the header search, with that event', async () => {
        document.body.innerHTML = HEADER;
        const hover = new Event('pointerenter', { bubbles: false });
        document.querySelector('[data-hyperion-search-toggle]').dispatchEvent(hover);
        await vi.waitFor(() => expect(libs.installSearchCombobox).toHaveBeenCalledTimes(1));
        expect(libs.installSearchCombobox).toHaveBeenCalledWith(document, hover);

        document.querySelector('input[name="q"]').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        await flush();
        expect(libs.installSearchCombobox).toHaveBeenCalledTimes(1);
        expect(libs.initSearchHistory).not.toHaveBeenCalled();
    });

    it('records the landing of the results page through the search history, once', async () => {
        document.body.classList.add('catalogsearch-result-index');
        settle(document.body);
        settle(document.body);
        await vi.waitFor(() => expect(libs.initSearchHistory).toHaveBeenCalledTimes(1));
        expect(libs.initSearchHistory).toHaveBeenCalledWith(document);
    });
});
