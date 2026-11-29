// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { installHeaderScroll, OPEN_PANELS } from '../header-scroll.js';

const HEADER_CSS = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'css', 'source', '_header.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');

const FLAG = 'data-hyperion-header-hidden';
const hidden = () => document.documentElement.hasAttribute(FLAG);

let y = 0;
const scrollTo = (value) => {
    y = value;
    window.dispatchEvent(new Event('scroll'));
};

function stubMedia({ narrow = true, reduce = false } = {}) {
    const lists = {};
    vi.spyOn(window, 'matchMedia').mockImplementation((media) => {
        if (!lists[media]) {
            const listeners = new Set();
            lists[media] = {
                media,
                matches: media.includes('reduced-motion') ? reduce : narrow,
                addEventListener: (_type, fn) => listeners.add(fn),
                removeEventListener: (_type, fn) => listeners.delete(fn),
                set(value) { this.matches = value; listeners.forEach((fn) => fn({ matches: value })); },
            };
        }
        return lists[media];
    });
    return lists;
}

describe('header-scroll', () => {
    let uninstall = () => {};

    beforeEach(() => {
        y = 0;
        Object.defineProperty(window, 'scrollY', { configurable: true, get: () => y });
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 1; });
        document.body.innerHTML = `
            <div class="page-header"><header data-hyperion-header data-hyperion-header-autohide><button id="burger">Menu</button>
                <hyperion-mini-cart id="cart"></hyperion-mini-cart>
                <hyperion-dropdown id="drawer" placement="drawer"></hyperion-dropdown>
                <div id="search" data-hyperion-search-panel hidden></div></header></div>
            <main><a id="content" href="#">Content</a><dialog id="dialog"></dialog></main>`;
        vi.spyOn(document.querySelector('.page-header'), 'offsetHeight', 'get').mockReturnValue(65);
    });
    afterEach(() => {
        uninstall();
        vi.restoreAllMocks();
        document.body.innerHTML = '';
        document.body.removeAttribute('data-hyperion-scroll-locked');
        document.documentElement.removeAttribute(FLAG);
    });

    test('hides after more than 64 px down past the header and returns on 8 px up', () => {
        stubMedia();
        uninstall = installHeaderScroll(document);
        scrollTo(50);
        scrollTo(40);
        scrollTo(100);
        expect(hidden()).toBe(false);
        scrollTo(106);
        expect(hidden()).toBe(true);
        scrollTo(103);
        expect(hidden()).toBe(true);
        scrollTo(98);
        expect(hidden()).toBe(false);
    });

    test('stays while the page is at the top', () => {
        stubMedia();
        uninstall = installHeaderScroll(document);
        scrollTo(60);
        expect(hidden()).toBe(false);
    });

    test('never hides while a drawer holds the scroll lock, and comes back when one opens', async () => {
        stubMedia();
        uninstall = installHeaderScroll(document);
        scrollTo(300);
        expect(hidden()).toBe(true);
        document.body.setAttribute('data-hyperion-scroll-locked', '');
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(hidden()).toBe(false);
        scrollTo(600);
        expect(hidden()).toBe(false);
    });

    test('never hides while a dialog is open or the focus is in the header', () => {
        stubMedia();
        uninstall = installHeaderScroll(document);
        document.getElementById('dialog').setAttribute('open', '');
        scrollTo(300);
        expect(hidden()).toBe(false);
        document.getElementById('dialog').removeAttribute('open');
        document.getElementById('burger').focus();
        scrollTo(600);
        expect(hidden()).toBe(false);
    });

    test('focus entering the header shows it', () => {
        stubMedia();
        uninstall = installHeaderScroll(document);
        scrollTo(300);
        expect(hidden()).toBe(true);
        document.getElementById('burger').focus();
        expect(hidden()).toBe(false);
    });

    test('does nothing from lg up, under reduced motion, or without the store setting', () => {
        const lists = stubMedia({ narrow: false });
        uninstall = installHeaderScroll(document);
        scrollTo(300);
        expect(hidden()).toBe(false);
        uninstall();

        lists['(max-width: 1023.98px)'].set(true);
        lists['(prefers-reduced-motion: reduce)'].set(true);
        uninstall = installHeaderScroll(document);
        scrollTo(600);
        expect(hidden()).toBe(false);
        uninstall();

        lists['(prefers-reduced-motion: reduce)'].set(false);
        document.querySelector('header').removeAttribute('data-hyperion-header-autohide');
        uninstall = installHeaderScroll(document);
        scrollTo(900);
        expect(hidden()).toBe(false);
    });

    test('a resize to lg while hidden shows the header', () => {
        const lists = stubMedia();
        uninstall = installHeaderScroll(document);
        scrollTo(300);
        expect(hidden()).toBe(true);
        lists['(max-width: 1023.98px)'].set(false);
        expect(hidden()).toBe(false);
    });

    test('a second install returns the same teardown, which shows the header', () => {
        stubMedia();
        uninstall = installHeaderScroll(document);
        expect(installHeaderScroll(document)).toBe(uninstall);
        scrollTo(300);
        expect(hidden()).toBe(true);
        uninstall();
        expect(hidden()).toBe(false);
        uninstall = () => {};
    });

    test.each([
        ['the mini-cart', (el) => el.setAttribute('open', ''), 'cart'],
        ['the menu drawer', (el) => el.setAttribute('open', ''), 'drawer'],
        ['the search sheet', (el) => { el.hidden = false; }, 'search'],
    ])('%s opening inside the hidden header shows it at once, and the header never hides while it is open', async (_name, open, id) => {
        stubMedia();
        uninstall = installHeaderScroll(document);
        scrollTo(300);
        expect(hidden()).toBe(true);
        open(document.getElementById(id));
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(hidden()).toBe(false);
        scrollTo(600);
        scrollTo(900);
        expect(hidden()).toBe(false);
    });

    test('an inline dropdown opening in the header does not count as a drawer', async () => {
        stubMedia();
        document.getElementById('drawer').setAttribute('placement', 'bottom-end');
        uninstall = installHeaderScroll(document);
        scrollTo(300);
        document.getElementById('drawer').setAttribute('open', '');
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(hidden()).toBe(true);
    });
});

// A translated header is the containing block of the fixed panels inside it:
// an open drawer would be laid out against the header box, not the viewport.
describe('header styles around the fixed panels', () => {
    const ruleBody = (selector) => {
        const start = HEADER_CSS.indexOf(`${selector} {`);
        expect(start, selector).toBeGreaterThanOrEqual(0);
        const open = HEADER_CSS.indexOf('{', start);
        return HEADER_CSS.slice(open + 1, HEADER_CSS.indexOf('}', open));
    };
    const neutral = (body) => {
        for (const declaration of ['translate: none;', 'transform: none;', 'filter: none;', 'backdrop-filter: none;', 'will-change: auto;', 'transition: none;']) {
            expect(body).toContain(declaration);
        }
    };

    test('the scroll lock alone, hidden flag or not, takes every containing block property off the header at once', () => {
        neutral(ruleBody('body[data-hyperion-scroll-locked] .page-header,\n    body[data-hyperion-scroll-locked] [data-hyperion-listing-bar]'));
        // Later than the hidden rule of the same specificity.
        expect(HEADER_CSS.indexOf('body[data-hyperion-scroll-locked] .page-header')).toBeGreaterThan(HEADER_CSS.indexOf('html[data-hyperion-header-hidden] .page-header {'));
    });

    test('an open panel of the header neutralizes it without waiting for the lock, in a rule of its own', () => {
        neutral(ruleBody(`.page-header:has(${OPEN_PANELS})`));
    });

    test('the shown header computes translate none: no rule sets another resting translate', () => {
        const translates = [...HEADER_CSS.matchAll(/([^{}]+)\{[^}]*\btranslate:\s*([^;]+);/g)]
            .filter((m) => /\.page-header/.test(m[1]))
            .map((m) => [m[1].trim(), m[2].trim()]);
        for (const [selector, value] of translates) {
            if (value !== 'none') expect(selector).toMatch(/html\[data-hyperion-header-hidden\] \.page-header/);
        }
        expect(translates.some(([, value]) => value === '0 0')).toBe(false);
    });
});
