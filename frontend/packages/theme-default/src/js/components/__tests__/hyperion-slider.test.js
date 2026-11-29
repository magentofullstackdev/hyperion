// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-slider tests.

import { describe, test, expect, afterEach, vi } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import '../hyperion-slider.js';
import { mount, spyFetch, FORBIDDEN_PALETTE_REGEX, HEX_COLOR_REGEX } from './helpers.js';

const SOURCE_PATH = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'slider.js');
const SOURCE = readFileSync(SOURCE_PATH, 'utf8');
const TWO_SLIDES = '<div class="slide-a"></div><div class="slide-b"></div>';

// The slide count is known only after the first render.
async function settle(el) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await el.updateComplete;
}

describe('hyperion-slider: no network on initial render', () => {
    afterEach(() => { vi.restoreAllMocks(); });

    test('mounts with any attribute combo without any fetch', async () => {
        await fc.assert(
            fc.asyncProperty(
                fc.record({
                    autoplay: fc.boolean(),
                    autoplayInterval: fc.integer({ min: 1000, max: 10000 }),
                    prevLabel: fc.string({ minLength: 0, maxLength: 24 }),
                    nextLabel: fc.string({ minLength: 0, maxLength: 24 }),
                }),
                async (attrs) => {
                    const fetchSpy = spyFetch();
                    const el = document.createElement('hyperion-slider');
                    if (attrs.autoplay) el.setAttribute('autoplay', '');
                    el.setAttribute('autoplay-interval', String(attrs.autoplayInterval));
                    el.setAttribute('prev-label', attrs.prevLabel);
                    el.setAttribute('next-label', attrs.nextLabel);
                    el.innerHTML = '<div><img src="/a.jpg" alt="a"></div><div><img src="/b.jpg" alt="b"></div>';
                    await mount(el);
                    expect(fetchSpy).not.toHaveBeenCalled();
                    fetchSpy.mockRestore();
                    el.remove();
                }
            ),
            { numRuns: 20 }
        );
    });
});

describe('hyperion-slider: degrades gracefully', () => {
    test('slotted slides remain accessible in light DOM after upgrade', async () => {
        const el = document.createElement('hyperion-slider');
        el.innerHTML = '<div class="slide-a"><img src="/a.jpg" alt="A"></div><div class="slide-b"><img src="/b.jpg" alt="B"></div>';
        await mount(el);
        expect(el.children.length).toBe(2);
        expect(el.querySelector('.slide-a img')?.getAttribute('alt')).toBe('A');
    });
});

describe('hyperion-slider: a11y labels from attributes', () => {
    test('prev-label and next-label attributes appear as aria-label on buttons', async () => {
        await fc.assert(
            fc.asyncProperty(
                fc.stringMatching(/^[A-Za-z0-9 '-]{1,20}$/),
                fc.stringMatching(/^[A-Za-z0-9 '-]{1,20}$/),
                async (prev, next) => {
                    const el = document.createElement('hyperion-slider');
                    el.setAttribute('prev-label', prev);
                    el.setAttribute('next-label', next);
                    el.innerHTML = TWO_SLIDES;
                    await mount(el);
                    await settle(el);
                    expect(el.shadowRoot?.querySelector('[part="prev-button"]')?.getAttribute('aria-label')).toBe(prev);
                    expect(el.shadowRoot?.querySelector('[part="next-button"]')?.getAttribute('aria-label')).toBe(next);
                }
            ),
            { numRuns: 20 }
        );
    });
});

describe('hyperion-slider -- PageBuilder settings', () => {
    async function mountSlider(data) {
        const el = document.createElement('hyperion-slider');
        Object.entries(data).forEach(([name, value]) => el.setAttribute(`data-${name}`, value));
        el.innerHTML = TWO_SLIDES;
        await mount(el);
        await settle(el);
        return el;
    }

    test('data-show-arrows="false" and data-show-dots="true" are honored', async () => {
        const el = await mountSlider({ 'show-arrows': 'false', 'show-dots': 'true' });
        expect(el.shadowRoot.querySelector('[part="prev-button"]')).toBeNull();
        expect(el.shadowRoot.querySelectorAll('[part="dot"]').length).toBe(2);
    });

    test('arrows show and dots stay off by default', async () => {
        const el = await mountSlider({});
        expect(el.shadowRoot.querySelector('[part="next-button"]')).not.toBeNull();
        expect(el.shadowRoot.querySelector('[part="dots"]').hidden).toBe(true);
        expect(el.shadowRoot.querySelector('[part="dot"]')).toBeNull();
    });

    test('data-autoplay and data-autoplay-speed drive the autoplay', async () => {
        const el = await mountSlider({ autoplay: 'true', 'autoplay-speed': '4000' });
        expect(el.autoplay).toBe(true);
        expect(el.autoplayInterval).toBe(4000);
        const off = await mountSlider({ autoplay: 'false', 'autoplay-speed': '4000' });
        expect(off.autoplay).toBe(false);
    });

    test('without infinite loop the slider stops at both ends', async () => {
        const el = await mountSlider({ 'infinite-loop': 'false' });
        el.prev();
        expect(el._currentIndex).toBe(0);
        el.next();
        el.next();
        expect(el._currentIndex).toBe(1);
        await settle(el);
        expect(el.shadowRoot.querySelector('[part="next-button"]').disabled).toBe(true);
    });

    test('with infinite loop the slider wraps around', async () => {
        const el = await mountSlider({ 'infinite-loop': 'true' });
        el.prev();
        expect(el._currentIndex).toBe(1);
    });

    test('data-fade reflects to the fade attribute and only the active slide is interactive', async () => {
        const el = await mountSlider({ fade: 'true' });
        expect(el.hasAttribute('fade')).toBe(true);
        expect(el.children[0].hasAttribute('data-hyperion-active')).toBe(true);
        expect(el.children[1].hasAttribute('inert')).toBe(true);
        el.next();
        expect(el.children[1].hasAttribute('data-hyperion-active')).toBe(true);
        expect(el.children[0].hasAttribute('inert')).toBe(true);
    });
});

describe('hyperion-slider: autoplay control', () => {
    let observers;

    function installObserver() {
        const created = [];
        const Original = globalThis.IntersectionObserver;
        globalThis.IntersectionObserver = class {
            constructor(callback) {
                this.callback = callback;
                this.disconnected = false;
                created.push(this);
            }
            observe() {}
            disconnect() { this.disconnected = true; }
        };
        return {
            created,
            report: (isIntersecting) => created.forEach((o) => o.callback([{ isIntersecting }])),
            restore: () => { globalThis.IntersectionObserver = Original; },
        };
    }

    async function autoplaying(attrs = {}) {
        const el = document.createElement('hyperion-slider');
        el.setAttribute('data-autoplay', 'true');
        el.setAttribute('data-autoplay-speed', '1000');
        Object.entries(attrs).forEach(([name, value]) => el.setAttribute(name, value));
        el.innerHTML = TWO_SLIDES;
        await mount(el);
        await settle(el);
        return el;
    }

    const toggle = (el) => el.shadowRoot.querySelector('[part="autoplay-toggle"]');

    afterEach(() => {
        observers?.restore();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    test('with autoplay on a pause button is shown, named from its attributes, and stops the rotation', async () => {
        observers = installObserver();
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
        const el = await autoplaying({ 'pause-label': 'Stop it', 'play-label': 'Start it' });
        expect(toggle(el).getAttribute('aria-label')).toBe('Stop it');
        vi.advanceTimersByTime(1000);
        expect(el._currentIndex).toBe(1);

        toggle(el).click();
        await el.updateComplete;
        expect(toggle(el).getAttribute('aria-label')).toBe('Start it');
        vi.advanceTimersByTime(3000);
        expect(el._currentIndex).toBe(1);

        toggle(el).click();
        await el.updateComplete;
        vi.advanceTimersByTime(1000);
        expect(el._currentIndex).toBe(0);
    });

    test('without autoplay there is no pause button', async () => {
        const el = document.createElement('hyperion-slider');
        el.innerHTML = TWO_SLIDES;
        await mount(el);
        await settle(el);
        expect(toggle(el)).toBeNull();
    });

    test('the first touch, key or focus inside stops autoplay for good', async () => {
        observers = installObserver();
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
        for (const event of [new PointerEvent('pointerdown', { bubbles: true }), new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }), new FocusEvent('focusin', { bubbles: true })]) {
            const el = await autoplaying();
            el.children[0].dispatchEvent(event);
            await el.updateComplete;
            expect(el._paused).toBe(true);
            el.dispatchEvent(new PointerEvent('pointerleave'));
            el.dispatchEvent(new FocusEvent('focusout'));
            vi.advanceTimersByTime(5000);
            expect(el._currentIndex).toBe(0);
            expect(toggle(el).getAttribute('aria-label')).toBe('Start automatic slide show');
            el.remove();
        }
    });

    test('autoplay waits while the slider is off screen or the tab is hidden', async () => {
        observers = installObserver();
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
        const el = await autoplaying();
        observers.report(false);
        vi.advanceTimersByTime(3000);
        expect(el._currentIndex).toBe(0);
        observers.report(true);
        vi.advanceTimersByTime(1000);
        expect(el._currentIndex).toBe(1);

        const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
        document.dispatchEvent(new Event('visibilitychange'));
        vi.advanceTimersByTime(3000);
        expect(el._currentIndex).toBe(1);
        state.mockReturnValue('visible');
        document.dispatchEvent(new Event('visibilitychange'));
        vi.advanceTimersByTime(1000);
        expect(el._currentIndex).toBe(0);
    });

    test('every listener added on connect is removed on disconnect', async () => {
        observers = installObserver();
        const el = document.createElement('hyperion-slider');
        el.setAttribute('data-autoplay', 'true');
        el.innerHTML = TWO_SLIDES;
        const added = [];
        const removed = [];
        const docAdded = [];
        const docRemoved = [];
        vi.spyOn(el, 'addEventListener').mockImplementation(function (type, fn, options) {
            added.push([type, fn]);
            return HTMLElement.prototype.addEventListener.call(this, type, fn, options);
        });
        vi.spyOn(el, 'removeEventListener').mockImplementation(function (type, fn, options) {
            removed.push([type, fn]);
            return HTMLElement.prototype.removeEventListener.call(this, type, fn, options);
        });
        const addDoc = document.addEventListener.bind(document);
        const removeDoc = document.removeEventListener.bind(document);
        vi.spyOn(document, 'addEventListener').mockImplementation((type, fn, options) => { docAdded.push([type, fn]); addDoc(type, fn, options); });
        vi.spyOn(document, 'removeEventListener').mockImplementation((type, fn, options) => { docRemoved.push([type, fn]); removeDoc(type, fn, options); });
        await mount(el);
        await settle(el);
        el.remove();
        expect(added.length).toBeGreaterThan(0);
        expect(removed).toEqual(added);
        expect(docRemoved).toEqual(docAdded);
        expect(observers.created.every((o) => o.disconnected)).toBe(true);
    });

    test('the host is a named carousel region and each slide is named by its position', async () => {
        const el = document.createElement('hyperion-slider');
        el.setAttribute('label', 'Spring offers');
        el.setAttribute('roledescription-label', 'carosello');
        el.setAttribute('slide-label', '%1 di %2');
        el.innerHTML = TWO_SLIDES;
        await mount(el);
        await settle(el);
        expect(el.getAttribute('role')).toBe('region');
        expect(el.getAttribute('aria-roledescription')).toBe('carosello');
        expect(el.getAttribute('aria-label')).toBe('Spring offers');
        expect([...el.children].map((s) => [s.getAttribute('role'), s.getAttribute('aria-label')])).toEqual([
            ['group', '1 di 2'],
            ['group', '2 di 2'],
        ]);
    });
});

describe('hyperion-slider: swipe', () => {
    async function slider() {
        const el = document.createElement('hyperion-slider');
        el.innerHTML = '<a class="slide-a" href="/a">A</a><a class="slide-b" href="/b">B</a>';
        await mount(el);
        await settle(el);
        return el;
    }

    const track = (el) => el.shadowRoot.querySelector('[part="track"]');
    const pointer = (type, clientX) => new PointerEvent(type, { bubbles: true, composed: true, clientX, button: 0, pointerId: 1 });

    test('the track leaves vertical pans to the page and captures the swiping pointer', async () => {
        const el = await slider();
        expect(SOURCE).toMatch(/\[part="track"\][^}]*touch-action: pan-y/);
        const capture = vi.fn();
        track(el).setPointerCapture = capture;
        track(el).dispatchEvent(pointer('pointerdown', 200));
        expect(capture).toHaveBeenCalledWith(1);
    });

    test('a swipe changes the slide and the click it ends with does not follow the link', async () => {
        const el = await slider();
        track(el).dispatchEvent(pointer('pointerdown', 200));
        track(el).dispatchEvent(pointer('pointerup', 100));
        expect(el._currentIndex).toBe(1);
        const click = new MouseEvent('click', { bubbles: true, composed: true, cancelable: true });
        el.children[1].dispatchEvent(click);
        expect(click.defaultPrevented).toBe(true);
    });

    test('the tap after a swipe that ended without a click is not swallowed', async () => {
        const el = await slider();
        track(el).dispatchEvent(pointer('pointerdown', 200));
        track(el).dispatchEvent(pointer('pointerup', 100));
        track(el).dispatchEvent(pointer('pointerdown', 150));
        track(el).dispatchEvent(pointer('pointerup', 150));
        const click = new MouseEvent('click', { bubbles: true, composed: true, cancelable: true });
        el.children[1].dispatchEvent(click);
        expect(click.defaultPrevented).toBe(false);
    });
});

describe('hyperion-slider -- source invariants', () => {
    test('no forbidden absolute Tailwind palette classes', () => {
        expect(SOURCE).not.toMatch(FORBIDDEN_PALETTE_REGEX);
    });
    test('no hex color literals', () => {
        expect(SOURCE).not.toMatch(HEX_COLOR_REGEX);
    });
});
