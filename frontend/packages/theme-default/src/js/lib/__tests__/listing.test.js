// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { installListing } from '../listing.js';

const toolbar = (label = 'Filters') => `
<div data-hyperion-toolbar>
  <div data-hyperion-listing-bar>
    <button type="button" data-hyperion-filter-open aria-expanded="false">${label}</button>
  </div>
</div>`;

const page = () => `
<p data-hyperion-listing-status role="status"></p>
<div id="hyperion-product-grid" data-hyperion-product-grid data-hyperion-listing-count-text="50 products">${toolbar()}</div>
<drawer-stub id="hyperion-filter-drawer">
  <div id="hyperion-layered-nav"><a href="#" id="option">option</a><button type="button" data-hyperion-filter-close>Show 50 products</button></div>
</drawer-stub>`;

// The dropdown contract the glue relies on: show(), close(), the open
// attribute, the open and close events bubbling from the host.
class DrawerStub extends HTMLElement {
    show() {
        this.setAttribute('open', '');
        this.dispatchEvent(new CustomEvent('hyperion-dropdown-open', { bubbles: true, composed: true, detail: { open: true } }));
    }

    close() {
        this.removeAttribute('open');
        this.dispatchEvent(new CustomEvent('hyperion-dropdown-close', { bubbles: true, composed: true, detail: { open: false } }));
    }
}
customElements.define('drawer-stub', DrawerStub);

const swapGrid = (count, label) => {
    const old = document.getElementById('hyperion-product-grid');
    old.outerHTML = `<div id="hyperion-product-grid" data-hyperion-product-grid data-hyperion-listing-count-text="${count}">${toolbar(label)}</div>`;
    const next = document.getElementById('hyperion-product-grid');
    next.scrollIntoView = vi.fn();
    next.dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: { elt: next } }));
    return next;
};

const setPhone = (phone) => {
    window.matchMedia = (query) => ({
        matches: query.includes('max-width: 767.98px') ? phone : false,
        media: query,
        addEventListener() {},
        removeEventListener() {},
    });
};

describe('listing', () => {
    const originalMatchMedia = window.matchMedia;

    beforeAll(() => {
        installListing(document);
        // A second install of the same document adds no second set of listeners.
        installListing(document);
    });

    beforeEach(() => {
        document.body.innerHTML = page();
        document.getElementById('hyperion-product-grid').scrollIntoView = vi.fn();
        setPhone(true);
    });

    afterEach(() => {
        vi.useRealTimers();
        window.matchMedia = originalMatchMedia;
        document.body.innerHTML = '';
    });

    const drawer = () => document.getElementById('hyperion-filter-drawer');
    const filtersButton = () => document.querySelector('[data-hyperion-filter-open]');

    test('the Filters button opens the filter drawer and reports it expanded', () => {
        const show = vi.spyOn(drawer(), 'show');
        filtersButton().click();
        expect(show).toHaveBeenCalledTimes(1);
        expect(drawer().hasAttribute('open')).toBe(true);
        expect(filtersButton().getAttribute('aria-expanded')).toBe('true');
    });

    test('a grid swap while the drawer is open keeps the new Filters button expanded and the drawer open', () => {
        filtersButton().click();
        swapGrid('12 products', 'Filters (1)');
        expect(drawer().hasAttribute('open')).toBe(true);
        expect(filtersButton().getAttribute('aria-expanded')).toBe('true');
    });

    test('the footer button closes the drawer; the focus goes to the current Filters button and the grid scrolls into view', async () => {
        filtersButton().click();
        document.getElementById('option').focus();
        const grid = swapGrid('12 products', 'Filters (1)');
        document.querySelector('[data-hyperion-filter-close]').click();
        await Promise.resolve();
        expect(drawer().hasAttribute('open')).toBe(false);
        expect(document.activeElement).toBe(filtersButton());
        expect(filtersButton().getAttribute('aria-expanded')).toBe('false');
        expect(grid.scrollIntoView).toHaveBeenCalledTimes(1);
        expect(grid.scrollIntoView.mock.calls[0][0].block).toBe('start');
    });

    test('a drawer closed by Escape or the backdrop (the component closes itself) is handled the same way', async () => {
        filtersButton().click();
        drawer().close();
        await Promise.resolve();
        expect(document.activeElement).toBe(filtersButton());
    });

    test('a drawer closed by a resize past the breakpoint leaves the focus and the scroll alone', async () => {
        filtersButton().click();
        document.getElementById('option').focus();
        setPhone(false);
        drawer().close();
        await Promise.resolve();
        expect(document.activeElement).toBe(document.getElementById('option'));
        expect(document.getElementById('hyperion-product-grid').scrollIntoView).not.toHaveBeenCalled();
    });

    test('a new grid writes its product count into the status line', () => {
        vi.useFakeTimers();
        const status = document.querySelector('[data-hyperion-listing-status]');
        swapGrid('12 products');
        expect(status.textContent).toBe('');
        vi.advanceTimersByTime(150);
        expect(status.textContent).toBe('12 products');
    });

    test('a settle that did not replace the grid announces nothing', () => {
        vi.useFakeTimers();
        swapGrid('12 products');
        vi.advanceTimersByTime(150);
        const status = document.querySelector('[data-hyperion-listing-status]');
        status.textContent = 'untouched';
        document.getElementById('hyperion-product-grid').dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: {} }));
        vi.advanceTimersByTime(150);
        expect(status.textContent).toBe('untouched');
    });
});
