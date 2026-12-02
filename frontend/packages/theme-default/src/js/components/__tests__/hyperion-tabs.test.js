// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-tabs tests.
//
// Active-index semantics: for any <hyperion-tabs> with N children, clicking
// tab i sets activeIndex=i, shows panel i, hides all others, sets
// aria-selected="true" on tab i and "false" on the rest.

import { describe, test, expect, afterEach, vi } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import '../hyperion-tabs.js';
import { mount, spyFetch, FORBIDDEN_PALETTE_REGEX, HEX_COLOR_REGEX } from './helpers.js';

const SOURCE_PATH = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'tabs.js');
const SOURCE = readFileSync(SOURCE_PATH, 'utf8');

async function createTabs(tabLabels) {
    const host = document.createElement('hyperion-tabs');
    host.innerHTML = tabLabels
        .map((label, i) => `<hyperion-tab label="${label}"><p>Panel ${i} body</p></hyperion-tab>`)
        .join('');
    await mount(host);
    for (const child of host.children) {
        if (typeof child.updateComplete?.then === 'function') await child.updateComplete;
    }
    // Force slot-population path. happy-dom does not always fire an initial
    // slotchange, so we kick the same callback the real slot event would.
    host.onSlotChange?.();
    await host.updateComplete;
    return host;
}

describe('hyperion-tabs: no network on initial render', () => {
    afterEach(() => { vi.restoreAllMocks(); });

    test('mounts N tabs without any fetch', async () => {
        await fc.assert(
            fc.asyncProperty(
                fc.array(
                    fc.stringMatching(/^[A-Za-z0-9 ]{1,12}$/),
                    { minLength: 2, maxLength: 5 }
                ),
                async (labels) => {
                    const fetchSpy = spyFetch();
                    const host = await createTabs(labels);
                    expect(fetchSpy).not.toHaveBeenCalled();
                    fetchSpy.mockRestore();
                    host.remove();
                }
            ),
            { numRuns: 15 }
        );
    });
});

describe('hyperion-tabs: degrades gracefully', () => {
    test('slotted <hyperion-tab> children remain in light DOM', async () => {
        const host = await createTabs(['One', 'Two', 'Three']);
        expect(host.querySelectorAll('hyperion-tab').length).toBe(3);
        expect(host.querySelector('hyperion-tab:nth-child(2)')?.getAttribute('label')).toBe('Two');
    });
});

describe('hyperion-tabs: active-index semantics', () => {
    test('clicking tab i sets aria-selected correctly for all tabs', async () => {
        await fc.assert(
            fc.asyncProperty(
                fc.array(
                    fc.stringMatching(/^[A-Za-z0-9]{1,8}$/),
                    { minLength: 2, maxLength: 5 }
                ).chain(labels =>
                    fc.record({
                        labels: fc.constant(labels),
                        targetIndex: fc.integer({ min: 0, max: labels.length - 1 }),
                    })
                ),
                async ({ labels, targetIndex }) => {
                    const host = await createTabs(labels);
                    const buttons = host.shadowRoot.querySelectorAll('[part="tab"]');
                    expect(buttons.length).toBe(labels.length);
                    buttons[targetIndex].click();
                    await host.updateComplete;
                    for (const child of host.children) {
                        if (typeof child.updateComplete?.then === 'function') await child.updateComplete;
                    }
                    // Assert aria-selected + active attribute on children.
                    host.shadowRoot.querySelectorAll('[part="tab"]').forEach((btn, i) => {
                        expect(btn.getAttribute('aria-selected')).toBe(String(i === targetIndex));
                    });
                    [...host.children].forEach((tab, i) => {
                        expect(tab.hasAttribute('active')).toBe(i === targetIndex);
                    });
                    host.remove();
                }
            ),
            { numRuns: 15 }
        );
    });
});

// A media query list whose answer the test changes.
function fakeMedia(matches) {
    const listeners = new Set();
    const list = {
        matches,
        media: '',
        addEventListener: (_type, fn) => listeners.add(fn),
        removeEventListener: (_type, fn) => listeners.delete(fn),
        set(value) {
            list.matches = value;
            listeners.forEach((fn) => fn({ matches: value }));
        },
        listeners,
    };
    return list;
}

async function settle(host) {
    await host.updateComplete;
    for (const child of host.children) {
        if (typeof child.updateComplete?.then === 'function') await child.updateComplete;
    }
}

async function createAccordion(labels, { matches = true } = {}) {
    const media = fakeMedia(matches);
    const spy = vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
        media.media = query;
        return media;
    });
    const host = document.createElement('hyperion-tabs');
    host.setAttribute('accordion-below', 'md');
    host.innerHTML = labels
        .map((label, i) => `<hyperion-tab label="${label}"><p id="body-${i}">Panel ${i} body</p></hyperion-tab>`)
        .join('');
    await mount(host);
    await settle(host);
    return { host, media, spy };
}

const headers = (host) => [...host.shadowRoot.querySelectorAll('[part="accordion-header"]')];
const openFlags = (host) => [...host.querySelectorAll('hyperion-tab')].map((tab) => !tab.hasAttribute('hidden'));

describe('hyperion-tabs: accordion below a breakpoint', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        window.location.hash = '';
    });

    test('below the breakpoint every tab is a disclosure and only the first is open', async () => {
        const { host, media } = await createAccordion(['Details', 'More', 'Reviews']);
        expect(media.media).toBe('(max-width: 767.98px)');
        expect(host.shadowRoot.querySelector('[role="tablist"]')).toBeNull();
        const buttons = headers(host);
        expect(buttons.map((b) => b.textContent.trim())).toEqual(['Details', 'More', 'Reviews']);
        expect(buttons.map((b) => b.getAttribute('aria-expanded'))).toEqual(['true', 'false', 'false']);
        buttons.forEach((button) => {
            expect(button.getAttribute('type')).toBe('button');
            const panel = host.shadowRoot.getElementById(button.getAttribute('aria-controls'));
            expect(panel?.getAttribute('part')).toBe('accordion-panel');
            expect(button.closest('[role="heading"]')?.getAttribute('aria-level')).toBe('2');
        });
        expect(openFlags(host)).toEqual([true, false, false]);
        // Each panel is placed under its own header.
        expect([...host.querySelectorAll('hyperion-tab')].map((tab) => tab.slot)).toEqual(['tab-0', 'tab-1', 'tab-2']);
        expect(host.shadowRoot.querySelectorAll('[part="accordion-panel"] slot[name]').length).toBe(3);
    });

    test('more than one item may be open and an open one closes again', async () => {
        const { host } = await createAccordion(['Details', 'More', 'Reviews']);
        headers(host)[2].click();
        await settle(host);
        expect(openFlags(host)).toEqual([true, false, true]);
        expect(headers(host).map((b) => b.getAttribute('aria-expanded'))).toEqual(['true', 'false', 'true']);
        headers(host)[0].click();
        await settle(host);
        expect(openFlags(host)).toEqual([false, false, true]);
        expect(headers(host)[0].getAttribute('aria-expanded')).toBe('false');
    });

    test('from the breakpoint up the tab strip comes back with the open item selected', async () => {
        const { host, media } = await createAccordion(['Details', 'More', 'Reviews']);
        headers(host)[1].click();
        await settle(host);
        media.set(false);
        await settle(host);
        const tabs = [...host.shadowRoot.querySelectorAll('[role="tab"]')];
        expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false']);
        expect(openFlags(host)).toEqual([false, true, false]);
        media.set(true);
        await settle(host);
        expect(headers(host).map((b) => b.getAttribute('aria-expanded'))).toEqual(['false', 'true', 'false']);
    });

    test('above the breakpoint the strip renders and the media listener goes with the element', async () => {
        const { host, media } = await createAccordion(['Details', 'Reviews'], { matches: false });
        expect(host.shadowRoot.querySelectorAll('[role="tab"]').length).toBe(2);
        expect(headers(host).length).toBe(0);
        expect(media.listeners.size).toBe(1);
        host.remove();
        expect(media.listeners.size).toBe(0);
    });

    test('a closed panel that find in page reveals opens its item', async () => {
        const { host } = await createAccordion(['Details', 'More', 'Reviews']);
        const tab = host.querySelectorAll('hyperion-tab')[2];
        tab.removeAttribute('hidden');
        tab.dispatchEvent(new Event('beforematch', { bubbles: true }));
        await settle(host);
        expect(openFlags(host)).toEqual([true, false, true]);
        expect(headers(host)[2].getAttribute('aria-expanded')).toBe('true');
    });

    test('a hash that targets an element of a closed item opens that item and keeps the first open', async () => {
        window.location.hash = '#body-2';
        const scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
        const { host } = await createAccordion(['Details', 'More', 'Reviews']);
        await settle(host);
        expect(openFlags(host)).toEqual([true, false, true]);
        expect(scroll).toHaveBeenCalled();
    });
});

describe('hyperion-tabs: hidden panels and the address', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        window.location.hash = '';
    });

    test('the inactive tabs are hidden through the hidden attribute, not removed', async () => {
        const host = await createTabs(['One', 'Two', 'Three']);
        const tabs = [...host.querySelectorAll('hyperion-tab')];
        expect(tabs.map((tab) => tab.hasAttribute('hidden'))).toEqual([false, true, true]);
        const value = tabs[1].getAttribute('hidden');
        expect(['', 'until-found']).toContain(value);
    });

    test('find in page in an inactive tab selects that tab', async () => {
        const host = await createTabs(['One', 'Two', 'Three']);
        const tab = host.querySelectorAll('hyperion-tab')[1];
        tab.dispatchEvent(new Event('beforematch', { bubbles: true }));
        await settle(host);
        const selected = [...host.shadowRoot.querySelectorAll('[role="tab"]')].map((t) => t.getAttribute('aria-selected'));
        expect(selected).toEqual(['false', 'true', 'false']);
        expect(tab.hasAttribute('hidden')).toBe(false);
    });

    test('a malformed hash neither throws nor changes the tab', async () => {
        window.location.hash = '#%E0%A4%A';
        const errors = [];
        const onError = (event) => errors.push(event.error ?? event.message);
        window.addEventListener('error', onError);
        const host = await createTabs(['One', 'Two']);
        window.dispatchEvent(new HashChangeEvent('hashchange'));
        await settle(host);
        window.removeEventListener('error', onError);
        expect(errors).toEqual([]);
        expect(host.querySelectorAll('hyperion-tab')[0].hasAttribute('hidden')).toBe(false);
    });

    test('without the accordion attribute no media query is asked', async () => {
        const spy = vi.spyOn(window, 'matchMedia');
        await createTabs(['One', 'Two']);
        expect(spy).not.toHaveBeenCalled();
    });
});

describe('hyperion-tabs: keyboard', () => {
    afterEach(() => { vi.restoreAllMocks(); });

    const press = (host, name, init = {}) => {
        const event = new KeyboardEvent('keydown', { key: name, bubbles: true, composed: true, cancelable: true, ...init });
        host.shadowRoot.querySelector('[part="tab"]').dispatchEvent(event);
        return event;
    };
    const selectedTab = (host) => [...host.shadowRoot.querySelectorAll('[part="tab"]')]
        .findIndex((tab) => tab.getAttribute('aria-selected') === 'true');

    test('an arrow, Home or End with Alt, Ctrl or Meta stays the browser\'s', async () => {
        const host = await createTabs(['One', 'Two', 'Three']);
        for (const modifier of ['altKey', 'ctrlKey', 'metaKey']) {
            for (const name of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) {
                expect(press(host, name, { [modifier]: true }).defaultPrevented).toBe(false);
            }
        }
        await settle(host);
        expect(selectedTab(host)).toBe(0);
        host.remove();
    });

    test('in a right to left page ArrowLeft moves to the next tab and ArrowRight back', async () => {
        const host = await createTabs(['One', 'Two', 'Three']);
        const real = window.getComputedStyle;
        vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => (el === host ? { direction: 'rtl' } : real.call(window, el, pseudo)));
        expect(press(host, 'ArrowLeft').defaultPrevented).toBe(true);
        await settle(host);
        expect(selectedTab(host)).toBe(1);
        press(host, 'ArrowRight');
        await settle(host);
        expect(selectedTab(host)).toBe(0);
        host.remove();
    });

    test('in a left to right page ArrowRight moves to the next tab', async () => {
        const host = await createTabs(['One', 'Two', 'Three']);
        press(host, 'ArrowRight');
        await settle(host);
        expect(selectedTab(host)).toBe(1);
        host.remove();
    });
});

describe('hyperion-tabs -- source invariants', () => {
    test('no forbidden absolute Tailwind palette classes', () => {
        expect(SOURCE).not.toMatch(FORBIDDEN_PALETTE_REGEX);
    });
    test('no hex color literals', () => {
        expect(SOURCE).not.toMatch(HEX_COLOR_REGEX);
    });
});
