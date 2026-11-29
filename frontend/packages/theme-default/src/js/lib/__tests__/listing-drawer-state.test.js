// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { installListing } from '../listing.js';

const page = (open = false) => `
<div id="hyperion-product-grid" data-hyperion-product-grid>
  <div data-hyperion-toolbar><button type="button" data-hyperion-filter-open aria-expanded="false">Filters</button></div>
</div>
<late-drawer id="hyperion-filter-drawer"${open ? ' open' : ''}><button type="button" data-hyperion-filter-close>Show 5 products</button></late-drawer>`;

// Like the dropdown component: the open and close events (detail `{ open }`)
// are dispatched first, the `open` attribute follows at the next render.
class LateDrawer extends HTMLElement {
    show() { this._toggle(true); }

    close() { this._toggle(false); }

    _toggle(open) {
        this.dispatchEvent(new CustomEvent(open ? 'hyperion-dropdown-open' : 'hyperion-dropdown-close', { bubbles: true, composed: true, detail: { open } }));
        queueMicrotask(() => this.toggleAttribute('open', open));
    }
}
customElements.define('late-drawer', LateDrawer);

describe('listing filter drawer state', () => {
    const originalMatchMedia = window.matchMedia;

    beforeAll(() => {
        installListing(document);
    });

    beforeEach(() => {
        // A wide screen: the close leaves the focus alone.
        window.matchMedia = (query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} });
        document.body.innerHTML = page();
    });

    afterEach(() => {
        window.matchMedia = originalMatchMedia;
        document.body.innerHTML = '';
    });

    const button = () => document.querySelector('[data-hyperion-filter-open]');
    const drawer = () => document.getElementById('hyperion-filter-drawer');

    test('the Filters button says expanded right after the open event, before the attribute is reflected', () => {
        button().click();
        expect(drawer().hasAttribute('open')).toBe(false);
        expect(button().getAttribute('aria-expanded')).toBe('true');
    });

    test('the Filters button says collapsed right after the close event', async () => {
        button().click();
        await Promise.resolve();
        drawer().close();
        expect(drawer().hasAttribute('open')).toBe(true);
        expect(button().getAttribute('aria-expanded')).toBe('false');
    });

    test('a grid swap while the drawer is open renders a Filters button that says expanded', async () => {
        button().click();
        const grid = document.getElementById('hyperion-product-grid');
        grid.outerHTML = page().split('<late-drawer')[0];
        document.getElementById('hyperion-product-grid').dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true }));
        expect(button().getAttribute('aria-expanded')).toBe('true');
        await Promise.resolve();
    });

    test('before any event the state the server rendered is read from the attribute', () => {
        document.body.innerHTML = page(true);
        document.getElementById('hyperion-product-grid').dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true }));
        expect(button().getAttribute('aria-expanded')).toBe('true');
    });

    test('the close event of another dropdown changes nothing', () => {
        button().click();
        const other = document.createElement('div');
        document.body.append(other);
        other.dispatchEvent(new CustomEvent('hyperion-dropdown-close', { bubbles: true, detail: { open: false } }));
        expect(button().getAttribute('aria-expanded')).toBe('true');
    });
});
