// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The drawer body is styled by the theme stylesheet adopted into the shadow
// root. Parsing 100 KB of CSS is main thread work, so it happens once, at
// upgrade (a later adoption would move the header trigger for a frame), and
// the parsed sheet is cached module wide.
// Own file: the cache lives in the module and the other mini-cart tests open
// the drawer without a theme stylesheet on the page.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import '../hyperion-mini-cart.js';
import { mount, spyFetch } from './helpers.js';
import { resetScrollLock } from '../../lib/scroll-lock.js';

const SOURCE = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '..', 'mini-cart.js'), 'utf8');

describe('<hyperion-mini-cart> panel sizing', () => {
    // 100vw includes the vertical scrollbar: with the root's stable
    // scrollbar gutter a fixed panel sized that way overflows the page by
    // the scrollbar width (horizontal scroll on every page that renders it).
    test('the drawer panel is never sized with viewport units', () => {
        expect(SOURCE).not.toMatch(/\b100d?vw\b/);
        expect(SOURCE).toMatch(/\[part="panel"\]\s*\{[^}]*width:\s*100%;/);
    });
});

describe('<hyperion-mini-cart> theme stylesheet adoption', () => {
    let link;
    let fetchSpy;

    beforeEach(() => {
        resetScrollLock();
        document.body.innerHTML = '';
        // happy-dom would load the stylesheet itself on insertion.
        if (window.happyDOM?.settings) window.happyDOM.settings.disableCSSFileLoading = true;
        fetchSpy = spyFetch('.text-muted{color:red}');
        link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = '/static/frontend/assets/entry.test.css';
        link.setAttribute('data-hyperion-theme-css', '');
        document.head.appendChild(link);
    });

    afterEach(() => {
        fetchSpy.mockRestore();
        link.remove();
    });

    test('adopts the theme stylesheet once at upgrade and never fetches it again', async () => {
        const el = document.createElement('hyperion-mini-cart');
        el.innerHTML = '<a slot="trigger" href="/checkout/cart/">Cart</a>';
        await mount(el);
        await el.updateComplete;
        await new Promise((r) => setTimeout(r, 0));
        expect(fetchSpy).toHaveBeenCalledTimes(1);

        await el.openPanel();
        await el.updateComplete;
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(String(fetchSpy.mock.calls[0][0])).toContain('/static/frontend/assets/entry.test.css');
        expect(el.shadowRoot.adoptedStyleSheets.length).toBeGreaterThan(0);

        el.close();
        await el.updateComplete;
        await el.openPanel();
        await el.updateComplete;
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        el.close();
    });
});

// A closed panel parked off-screen is still a box: once an ancestor becomes
// its containing block (the header translated away on scroll), the page
// gains its width and a phone zooms the layout viewport out.
describe('<hyperion-mini-cart> closed panel takes no box', () => {
    const ruleBody = (selector) => {
        const start = SOURCE.indexOf(`        ${selector} {`);
        expect(start, selector).toBeGreaterThanOrEqual(0);
        const open = SOURCE.indexOf('{', start);
        return SOURCE.slice(open + 1, SOURCE.indexOf('}', open)).replace(/\/\*[\s\S]*?\*\//g, '');
    };

    test('the panel is display none until the host is open, with the slide kept', () => {
        const closed = ruleBody('[part="panel"]');
        expect(closed).toMatch(/display:\s*none;/);
        expect(closed).not.toMatch(/visibility:\s*hidden/);
        expect(closed).toMatch(/transition:[^;]*display var\(--transition-exit-duration\) allow-discrete/);
        const open = ruleBody(':host([open]) [part="panel"]');
        expect(open).toMatch(/display:\s*flex;/);
        expect(open).toMatch(/transition:[^;]*display var\(--transition-duration\) allow-discrete/);
        expect(SOURCE).toMatch(/@starting-style \{\s*:host\(\[open\]\) \[part="panel"\]\[data-entering\] \{\s*transform: translateX\(100%\);/);
    });

    // WebKit applies @starting-style again when a slotted child is added or replaced.
    test('the off-screen first frame is given to the entering panel only, never to one already open', async () => {
        resetScrollLock();
        document.body.innerHTML = '';
        const el = document.createElement('hyperion-mini-cart');
        el.innerHTML = '<a slot="trigger" href="/checkout/cart/">Cart</a>';
        await mount(el);
        const panel = el.shadowRoot.querySelector('[part="panel"]');
        expect(panel.hasAttribute('data-entering')).toBe(false);
        const opened = el.openPanel();
        await el.updateComplete;
        expect(panel.hasAttribute('data-entering')).toBe(true);
        await opened;
        await vi.waitFor(() => expect(panel.hasAttribute('data-entering')).toBe(false));
        el.close();
        await el.updateComplete;
        expect(panel.hasAttribute('data-entering')).toBe(false);
    });

    test('the host carries open only while the drawer is open', async () => {
        resetScrollLock();
        document.body.innerHTML = '';
        const el = document.createElement('hyperion-mini-cart');
        el.innerHTML = '<a slot="trigger" href="/checkout/cart/">Cart</a>';
        await mount(el);
        expect(el.hasAttribute('open')).toBe(false);
        await el.openPanel();
        await el.updateComplete;
        expect(el.hasAttribute('open')).toBe(true);
        el.close();
        await el.updateComplete;
        expect(el.hasAttribute('open')).toBe(false);
    });
});
