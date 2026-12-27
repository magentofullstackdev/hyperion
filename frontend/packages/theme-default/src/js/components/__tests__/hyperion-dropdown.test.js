// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-dropdown tests.
//
// Asserts: Lit components render from attributes without network requests,
// degrade gracefully without JavaScript, and surface user-facing text from
// HTML attributes.

import { describe, test, expect, afterEach, beforeEach, vi } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import '../hyperion-dropdown.js';
import { mount, spyFetch, FORBIDDEN_PALETTE_REGEX, HEX_COLOR_REGEX } from './helpers.js';
import { HyperionDropdown } from '../dropdown.js';
import { resetScrollLock } from '../../lib/scroll-lock.js';
import { deepActiveElement } from '../../lib/focus-trap.js';

const SOURCE_PATH = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dropdown.js');
const SOURCE = readFileSync(SOURCE_PATH, 'utf8');

describe('hyperion-dropdown: no network on initial render', () => {
    afterEach(() => { vi.restoreAllMocks(); });

    test('mounts with any valid attribute combination without any fetch', async () => {
        await fc.assert(
            fc.asyncProperty(
                fc.record({
                    label: fc.string({ minLength: 0, maxLength: 40 }),
                    menuLabel: fc.string({ minLength: 0, maxLength: 40 }),
                }),
                async (attrs) => {
                    const fetchSpy = spyFetch();
                    const el = document.createElement('hyperion-dropdown');
                    el.setAttribute('label',      attrs.label);
                    el.setAttribute('menu-label', attrs.menuLabel);
                    el.innerHTML = '<a href="/a">A</a><a href="/b">B</a>';
                    await mount(el);
                    expect(fetchSpy).not.toHaveBeenCalled();
                    fetchSpy.mockRestore();
                }
            ),
            { numRuns: 25 }
        );
    });
});

describe('hyperion-dropdown: degrades gracefully', () => {
    test('slotted server HTML remains in the light DOM after upgrade', async () => {
        const el = document.createElement('hyperion-dropdown');
        el.setAttribute('label', 'Account');
        el.innerHTML = '<a id="a-link" href="/acct/orders">Orders</a><a href="/acct/wishlist">Wishlist</a>';
        await mount(el);
        // Light children are still present -- the shadow DOM just projects them.
        const link = el.querySelector('#a-link');
        expect(link).not.toBeNull();
        expect(link.getAttribute('href')).toBe('/acct/orders');
        // Two links are slotted.
        expect(el.querySelectorAll('a').length).toBe(2);
    });
});

describe('hyperion-dropdown: text from HTML attributes', () => {
    test('label attribute appears in the rendered shadow DOM', async () => {
        await fc.assert(
            fc.asyncProperty(
                // Use printable ASCII that can survive HTML attribute-set round-trip.
                fc.stringMatching(/^[A-Za-z0-9 ,.'-]{1,24}$/),
                async (label) => {
                    const el = document.createElement('hyperion-dropdown');
                    el.setAttribute('label', label);
                    await mount(el);
                    const triggerText = el.shadowRoot?.querySelector('[part="trigger"] span')?.textContent ?? '';
                    expect(triggerText).toBe(label);
                }
            ),
            { numRuns: 20 }
        );
    });

    test('menu-label attribute drives the dialog name of a drawer', async () => {
        await fc.assert(
            fc.asyncProperty(
                fc.stringMatching(/^[A-Za-z0-9 '-]{1,24}$/),
                async (menuLabel) => {
                    const el = document.createElement('hyperion-dropdown');
                    el.setAttribute('label', 'X');
                    el.setAttribute('placement', 'drawer');
                    el.setAttribute('menu-label', menuLabel);
                    await mount(el);
                    const panel = el.shadowRoot?.querySelector('[part="panel"]');
                    expect(panel?.getAttribute('role')).toBe('dialog');
                    expect(panel?.getAttribute('aria-label')).toBe(menuLabel);
                }
            ),
            { numRuns: 15 }
        );
    });

    // Deep active element: the drawer panel lives in the shadow root, its
    // slotted content in the light DOM.
    const activeElement = () => document.activeElement?.shadowRoot?.activeElement ?? document.activeElement;
    const openDrawer = async (innerHtml) => {
        const el = document.createElement('hyperion-dropdown');
        el.setAttribute('label', 'Menu');
        el.setAttribute('placement', 'drawer');
        el.setAttribute('menu-label', 'Mobile navigation');
        el.innerHTML = innerHtml;
        await mount(el);
        el.shadowRoot.querySelector('[part="trigger"]').click();
        await el.updateComplete;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return el;
    };

    test('a drawer opens with the focus on its first control that is not a text field', async () => {
        const el = await openDrawer('<form role="search"><input id="q" type="search" name="q"></form><a id="first-link" href="/women">Women</a><a href="/men">Men</a>');
        expect(activeElement()?.id).toBe('first-link');
        el.remove();
    });

    test('a drawer whose only control is a text field still focuses it', async () => {
        const el = await openDrawer('<form role="search"><input id="only" type="search" name="q"></form>');
        expect(activeElement()?.id).toBe('only');
        el.remove();
    });

    test('Enter on the trigger of an inline dropdown opens it and focuses the first item', async () => {
        const el = document.createElement('hyperion-dropdown');
        el.setAttribute('label', 'Account');
        el.innerHTML = '<a id="sign-in" href="/customer/account/login">Sign In</a><a href="/customer/account/create">Create an Account</a>';
        await mount(el);
        const trigger = el.shadowRoot.querySelector('[part="trigger"]');
        trigger.focus();
        trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        await el.updateComplete;
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(el.hasAttribute('open')).toBe(true);
        expect(activeElement()?.id).toBe('sign-in');
        trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        await el.updateComplete;
        expect(el.hasAttribute('open')).toBe(false);
        expect(activeElement()).toBe(trigger);
    });

    test('a click on the trigger opens the dropdown without moving the focus', async () => {
        const el = document.createElement('hyperion-dropdown');
        el.setAttribute('label', 'Account');
        el.innerHTML = '<a id="sign-in" href="/customer/account/login">Sign In</a>';
        await mount(el);
        const trigger = el.shadowRoot.querySelector('[part="trigger"]');
        trigger.focus();
        trigger.click();
        await el.updateComplete;
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(el.hasAttribute('open')).toBe(true);
        expect(activeElement()).toBe(trigger);
    });

    test('an inline dropdown is a disclosure: no menu role, no popup type, no stray label', async () => {
        const el = document.createElement('hyperion-dropdown');
        el.setAttribute('label', 'Account');
        el.setAttribute('menu-label', 'Account');
        el.innerHTML = '<a href="/a">A</a><a href="/b">B</a>';
        await mount(el);
        const panel = el.shadowRoot?.querySelector('[part="panel"]');
        const trigger = el.shadowRoot?.querySelector('[part="trigger"]');
        expect(panel?.hasAttribute('role')).toBe(false);
        expect(panel?.hasAttribute('aria-label')).toBe(false);
        expect(trigger?.hasAttribute('aria-haspopup')).toBe(false);
        expect(trigger?.getAttribute('aria-expanded')).toBe('false');
    });
});

describe('hyperion-dropdown -- source invariants', () => {
    test('no forbidden absolute Tailwind palette classes', () => {
        expect(SOURCE).not.toMatch(FORBIDDEN_PALETTE_REGEX);
    });
    test('no hex color literals', () => {
        expect(SOURCE).not.toMatch(HEX_COLOR_REGEX);
    });
    // 100vw includes the vertical scrollbar: with the root's stable
    // scrollbar gutter a fixed panel sized that way overflows the page by
    // the scrollbar width (horizontal scroll on every page that renders it).
    test('the drawer panel is never sized with viewport units', () => {
        expect(SOURCE).not.toMatch(/\b100d?vw\b/);
    });
});

const frames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

/** A controllable `matchMedia` answer for the breakpoint of `drawer-below`. */
function stubMedia(matches) {
    const listeners = new Set();
    const media = {
        matches,
        media: '',
        addEventListener: (_type, fn) => listeners.add(fn),
        removeEventListener: (_type, fn) => listeners.delete(fn),
        set(value) { media.matches = value; listeners.forEach((fn) => fn({ matches: value })); },
    };
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => Object.assign(media, { media: query }));
    return media;
}

describe('hyperion-dropdown drawer header', () => {
    beforeEach(() => {
        resetScrollLock();
        document.body.innerHTML = '';
    });
    afterEach(() => vi.restoreAllMocks());

    test('the drawer shows its title and a named close button that closes it and refocuses the opener', async () => {
        const el = document.createElement('hyperion-dropdown');
        el.setAttribute('placement', 'drawer');
        el.setAttribute('menu-label', 'Menu');
        el.setAttribute('close-label', 'Chiudi');
        el.innerHTML = '<button slot="trigger" id="opener" type="button">Open</button><a href="/a">A</a>';
        await mount(el);
        el.shadowRoot.querySelector('[part="trigger"]').click();
        await el.updateComplete;
        expect(el.shadowRoot.querySelector('[part="title"]').textContent.trim()).toBe('Menu');
        const close = el.shadowRoot.querySelector('[part="close"]');
        expect(close.getAttribute('aria-label')).toBe('Chiudi');
        close.click();
        await el.updateComplete;
        expect(el.hasAttribute('open')).toBe(false);
        expect(deepActiveElement()?.id).toBe('opener');
    });

    test('the close button is named in English when the template gives no label, and an inline dropdown has no header', async () => {
        const drawer = document.createElement('hyperion-dropdown');
        drawer.setAttribute('placement', 'drawer');
        await mount(drawer);
        expect(drawer.shadowRoot.querySelector('[part="close"]').getAttribute('aria-label')).toBe('Close');
        const inline = document.createElement('hyperion-dropdown');
        await mount(inline);
        expect(inline.shadowRoot.querySelector('[part="header"]')).toBeNull();
    });

    test('the close button is a 44 px target and a narrow phone gets the full width', () => {
        const css = [].concat(HyperionDropdown.styles).map((style) => style.cssText).join('\n');
        const close = css.slice(css.indexOf('[part="close"] {'));
        expect(close.slice(0, close.indexOf('}'))).toMatch(/width: 2\.75rem;[\s\S]*height: 2\.75rem;/);
        expect(css).toMatch(/@media \(max-width: 359\.98px\) \{\s*:host\(\[placement="drawer"\]\) \[part="panel"\] \{\s*max-width: 100%;/);
    });

    test('under reduced motion the open drawer panel moves in 0.01ms or less: the shared fragment comes last', () => {
        const styles = [].concat(HyperionDropdown.styles);
        const last = styles[styles.length - 1].cssText;
        expect(last).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
        const duration = last.match(/transition-duration: ([\d.]+)ms !important/);
        expect(duration).not.toBeNull();
        expect(parseFloat(duration[1])).toBeLessThanOrEqual(0.01);
    });
});

// A closed drawer panel parked off-screen is still a box: once an ancestor
// becomes its containing block (the header translated away on scroll), the
// page gains its width and a phone zooms the layout viewport out. Closed, the
// panel must take no box at all, in either writing direction.
describe('hyperion-dropdown closed drawer takes no box', () => {
    const css = () => [].concat(HyperionDropdown.styles).map((style) => style.cssText).join('\n');
    const ruleBody = (sheet, selector) => {
        const start = sheet.indexOf(`${selector} {`);
        expect(start, selector).toBeGreaterThanOrEqual(0);
        const open = sheet.indexOf('{', start);
        return sheet.slice(open + 1, sheet.indexOf('}', open));
    };

    beforeEach(() => {
        resetScrollLock();
        document.body.innerHTML = '';
    });
    afterEach(() => vi.restoreAllMocks());

    test('the closed drawer panel is display none and is never only hidden or parked', () => {
        const sheet = css();
        expect(ruleBody(sheet, ':host([placement="drawer"]) [part="panel"][hidden]')).toMatch(/display:\s*none;/);
        const base = ruleBody(sheet, ':host([placement="drawer"]) [part="panel"]');
        expect(base).not.toMatch(/visibility:\s*hidden/);
        expect(base).toMatch(/transition:[^;]*display var\(--transition-exit-duration\) allow-discrete/);
        expect(ruleBody(sheet, ':host([placement="drawer"][open]) [part="panel"]')).toMatch(/transition:[^;]*display var\(--transition-duration\) allow-discrete/);
        expect(sheet).toMatch(/@starting-style \{\s*:host\(\[placement="drawer"\]\[open\]\) \[part="panel"\]\[data-entering\] \{\s*transform: translateX\(100%\);/);
        // A later rule must not give the hidden panel a box again.
        const hiddenDisplays = [...sheet.matchAll(/\[part="panel"\]\[hidden\] \{\s*display:\s*([a-z-]+);/g)].map((m) => m[1]);
        expect(hiddenDisplays.length).toBeGreaterThan(0);
        expect(hiddenDisplays.every((value) => value === 'none')).toBe(true);
    });

    // WebKit applies @starting-style again when a slotted child is replaced: an open
    // drawer whose content is swapped would leave the screen and slide in again.
    test('the off-screen first frame is given to the entering panel only, never to one already open', async () => {
        const el = document.createElement('hyperion-dropdown');
        el.setAttribute('placement', 'drawer');
        el.innerHTML = '<button slot="trigger" type="button">Open</button><div id="content"><a href="/a">A</a></div>';
        await mount(el);
        const panel = el.shadowRoot.querySelector('[part="panel"]');
        expect(panel.hasAttribute('data-entering')).toBe(false);
        el.show();
        await el.updateComplete;
        expect(panel.hasAttribute('data-entering')).toBe(true);
        await vi.waitFor(() => expect(panel.hasAttribute('data-entering')).toBe(false));
        el.querySelector('#content').replaceWith(document.createElement('div'));
        el.requestUpdate();
        await el.updateComplete;
        expect(panel.hasAttribute('data-entering')).toBe(false);
        el.close();
        await el.updateComplete;
        el.show();
        await el.updateComplete;
        expect(panel.hasAttribute('data-entering')).toBe(true);
        el.close();
        await el.updateComplete;
        expect(panel.hasAttribute('data-entering')).toBe(false);
    });

    test.each(['ltr', 'rtl'])('the panel carries hidden while the drawer is closed, before and after an open (%s)', async (dir) => {
        document.documentElement.setAttribute('dir', dir);
        try {
            const el = document.createElement('hyperion-dropdown');
            el.setAttribute('placement', 'drawer');
            el.innerHTML = '<button slot="trigger" type="button">Open</button><a href="/a">A</a>';
            await mount(el);
            const panel = el.shadowRoot.querySelector('[part="panel"]');
            expect(panel.hasAttribute('hidden')).toBe(true);
            el.show();
            await el.updateComplete;
            expect(panel.hasAttribute('hidden')).toBe(false);
            el.close();
            await el.updateComplete;
            expect(panel.hasAttribute('hidden')).toBe(true);
        } finally {
            document.documentElement.removeAttribute('dir');
        }
    });
});

describe('hyperion-dropdown drawer-below', () => {
    const create = () => {
        const el = document.createElement('hyperion-dropdown');
        el.id = 'hyperion-filter-drawer';
        el.setAttribute('placement', 'drawer');
        el.setAttribute('drawer-below', 'md');
        el.setAttribute('menu-label', 'Filters');
        el.setAttribute('close-label', 'Close');
        el.innerHTML = '<div id="layered"><a id="f1" href="/f1">Color</a><a id="f2" href="/f2">Size</a></div>';
        return el;
    };
    const page = () => {
        document.body.innerHTML = '<div id="page"><button id="open-filters" type="button">Filters</button><main id="main"></main></div>';
    };

    beforeEach(() => {
        resetScrollLock();
        page();
    });
    afterEach(() => {
        vi.restoreAllMocks();
        resetScrollLock();
        document.body.innerHTML = '';
    });

    test('above the breakpoint it is plain content: no panel, no backdrop, no trigger, show() does nothing', async () => {
        stubMedia(false);
        const el = create();
        const opened = vi.fn();
        el.addEventListener('hyperion-dropdown-open', opened);
        document.getElementById('main').append(el);
        await el.updateComplete;
        expect(el.shadowRoot.querySelector('[part="panel"]')).toBeNull();
        expect(el.shadowRoot.querySelector('[part="backdrop"]')).toBeNull();
        expect(el.shadowRoot.querySelector('[part="trigger"]')).toBeNull();
        expect(el.shadowRoot.querySelector('slot:not([name])')).not.toBeNull();
        el.show();
        await el.updateComplete;
        expect(el.hasAttribute('open')).toBe(false);
        expect(opened).not.toHaveBeenCalled();
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(false);
    });

    test('below the breakpoint show() opens a modal dialog over an inert page and close() gives the focus back', async () => {
        stubMedia(true);
        const el = create();
        const events = [];
        el.addEventListener('hyperion-dropdown-open', (e) => events.push(['open', e.detail.open, e.composed]));
        el.addEventListener('hyperion-dropdown-close', (e) => events.push(['close', e.detail.open, e.composed]));
        document.getElementById('main').append(el);
        await el.updateComplete;
        const opener = document.getElementById('open-filters');
        opener.focus();
        el.show();
        await el.updateComplete;
        await frames();
        const panel = el.shadowRoot.querySelector('[part="panel"]');
        expect(panel.getAttribute('role')).toBe('dialog');
        expect(panel.getAttribute('aria-modal')).toBe('true');
        expect(panel.getAttribute('aria-label')).toBe('Filters');
        expect(el.shadowRoot.querySelector('[part="trigger"]').hidden).toBe(true);
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(true);
        expect(opener.hasAttribute('inert')).toBe(true);
        expect(deepActiveElement()?.id).toBe('f1');
        el.close();
        await el.updateComplete;
        expect(el.hasAttribute('open')).toBe(false);
        expect(opener.hasAttribute('inert')).toBe(false);
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(false);
        expect(document.activeElement).toBe(opener);
        expect(events).toEqual([['open', true, true], ['close', false, true]]);
    });

    test('the click that opened the drawer from outside does not close it', async () => {
        stubMedia(true);
        const el = create();
        document.getElementById('main').append(el);
        await el.updateComplete;
        const opener = document.getElementById('open-filters');
        opener.addEventListener('click', () => el.show());
        opener.click();
        await el.updateComplete;
        expect(el.hasAttribute('open')).toBe(true);
    });

    test('a resize across the breakpoint while open closes the drawer and releases the scroll lock', async () => {
        const media = stubMedia(true);
        const el = create();
        const closed = vi.fn();
        el.addEventListener('hyperion-dropdown-close', closed);
        document.getElementById('main').append(el);
        await el.updateComplete;
        el.show();
        await el.updateComplete;
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(true);
        media.set(false);
        await el.updateComplete;
        expect(el.hasAttribute('open')).toBe(false);
        expect(closed).toHaveBeenCalledTimes(1);
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(false);
        expect(document.getElementById('open-filters').hasAttribute('inert')).toBe(false);
        expect(el.shadowRoot.querySelector('[part="panel"]')).toBeNull();
    });

    test('a drawer moved in the DOM while open comes back closed with its lock released', async () => {
        stubMedia(true);
        const el = create();
        document.getElementById('main').append(el);
        await el.updateComplete;
        el.show();
        await el.updateComplete;
        el.remove();
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(false);
        expect(document.getElementById('open-filters').hasAttribute('inert')).toBe(false);
        document.getElementById('page').append(el);
        await el.updateComplete;
        expect(el.hasAttribute('open')).toBe(false);
        el.show();
        await el.updateComplete;
        expect(el.hasAttribute('open')).toBe(true);
    });
});

describe('hyperion-dropdown inline focus', () => {
    beforeEach(() => {
        document.body.innerHTML = '<button id="outside" type="button">Outside</button>';
    });

    test('an inline dropdown closes when the focus leaves it and stays open while it moves inside', async () => {
        const el = document.createElement('hyperion-dropdown');
        el.setAttribute('label', 'Account');
        el.innerHTML = '<a id="one" href="/one">One</a><a id="two" href="/two">Two</a>';
        await mount(el);
        el.shadowRoot.querySelector('[part="trigger"]').click();
        await el.updateComplete;
        el.querySelector('#one').dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: el.querySelector('#two') }));
        await el.updateComplete;
        expect(el.hasAttribute('open')).toBe(true);
        el.querySelector('#two').dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: document.getElementById('outside') }));
        await el.updateComplete;
        expect(el.hasAttribute('open')).toBe(false);
    });
});
