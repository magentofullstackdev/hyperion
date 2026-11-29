// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Every theme stylesheet of the page reaches the drawer: the readable ones
// are adopted in document order, one on another origin or one whose fetch
// fails is linked again inside the shadow root. Own file: the parsed sheets
// are cached module wide.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import '../hyperion-mini-cart.js';
import { mount } from './helpers.js';
import { resetScrollLock } from '../../lib/scroll-lock.js';

describe('<hyperion-mini-cart> theme stylesheets', () => {
    const links = [];

    const addLink = (href) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.setAttribute('data-hyperion-theme-css', '');
        document.head.appendChild(link);
        links.push(link);
    };

    beforeEach(() => {
        resetScrollLock();
        // happy-dom would load the stylesheets itself on insertion.
        if (window.happyDOM?.settings) {
            window.happyDOM.settings.disableCSSFileLoading = true;
            window.happyDOM.settings.handleDisabledFileLoadingAsSuccess = true;
        }
    });

    afterEach(() => {
        vi.restoreAllMocks();
        links.splice(0).forEach((link) => link.remove());
    });

    test('adopts every readable sheet in order and links the others inside the shadow root', async () => {
        const origin = window.location.origin;
        addLink(`${origin}/static/assets/entry.one.css`);
        addLink('https://static.example.com/static/assets/entry.two.css');
        addLink(`${origin}/static/assets/entry.three.css`);
        addLink(`${origin}/static/assets/entry.four.css`);
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
            const href = String(url);
            if (href.endsWith('three.css')) return Promise.reject(new TypeError('blocked'));
            const rule = href.endsWith('one.css') ? '.one{color:red}' : '.four{color:blue}';
            return Promise.resolve(new Response(rule, { status: 200, headers: { 'Content-Type': 'text/css' } }));
        });

        const el = document.createElement('hyperion-mini-cart');
        el.innerHTML = '<a slot="trigger" href="/checkout/cart/">Cart</a>';
        await mount(el);
        await el._adoptSharedTailwind();

        // The other origin is never fetched (no CORS needed).
        expect(fetchSpy.mock.calls.map(([url]) => String(url).split('/').pop()))
            .toEqual(['entry.one.css', 'entry.three.css', 'entry.four.css']);
        const adopted = el.shadowRoot.adoptedStyleSheets
            .map((sheet) => Array.from(sheet.cssRules).map((rule) => rule.cssText).join(''))
            .filter((text) => text.includes('.one') || text.includes('.four'));
        expect(adopted.length).toBe(2);
        expect(adopted[0]).toContain('.one');
        expect(adopted[1]).toContain('.four');
        const copies = Array.from(el.shadowRoot.querySelectorAll('link[rel="stylesheet"][data-hyperion-theme-copy]'))
            .map((link) => link.getAttribute('href'));
        expect(copies).toEqual([
            'https://static.example.com/static/assets/entry.two.css',
            `${origin}/static/assets/entry.three.css`,
        ]);
        expect(warn).toHaveBeenCalledTimes(2);

        // A second instance reuses the cache: no fetch, the same copies.
        const second = document.createElement('hyperion-mini-cart');
        await mount(second);
        await second._adoptSharedTailwind();
        expect(fetchSpy).toHaveBeenCalledTimes(3);
        expect(second.shadowRoot.querySelectorAll('link[data-hyperion-theme-copy]').length).toBe(2);
    });
});
