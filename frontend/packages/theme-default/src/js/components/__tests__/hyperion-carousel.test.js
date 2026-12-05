// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-carousel tests.

import { describe, test, expect, afterEach, vi } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import '../hyperion-carousel.js';
import { HyperionCarousel } from '../carousel.js';
import { reducedMotion } from '../../lib/motion-styles.js';
import { mount, spyFetch, FORBIDDEN_PALETTE_REGEX, HEX_COLOR_REGEX } from './helpers.js';

const SOURCE_PATH = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'carousel.js');
const SOURCE = readFileSync(SOURCE_PATH, 'utf8');

describe('hyperion-carousel: no network on initial render', () => {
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
                    const el = document.createElement('hyperion-carousel');
                    if (attrs.autoplay) el.setAttribute('autoplay', '');
                    el.setAttribute('autoplay-interval', String(attrs.autoplayInterval));
                    el.setAttribute('prev-label', attrs.prevLabel);
                    el.setAttribute('next-label', attrs.nextLabel);
                    el.innerHTML = '<div>A</div><div>B</div><div>C</div>';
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

describe('hyperion-carousel: degrades gracefully', () => {
    test('slotted items remain in light DOM after upgrade', async () => {
        const el = document.createElement('hyperion-carousel');
        el.innerHTML = '<div class="it-0">Item 0</div><div class="it-1">Item 1</div>';
        await mount(el);
        expect(el.querySelector('.it-0')?.textContent).toBe('Item 0');
        expect(el.children.length).toBe(2);
    });
});

describe('hyperion-carousel: a11y labels from attributes', () => {
    test('prev-label and next-label propagate to button aria-labels', async () => {
        await fc.assert(
            fc.asyncProperty(
                fc.stringMatching(/^[A-Za-z0-9 '-]{1,20}$/),
                fc.stringMatching(/^[A-Za-z0-9 '-]{1,20}$/),
                async (prev, next) => {
                    const el = document.createElement('hyperion-carousel');
                    el.setAttribute('prev-label', prev);
                    el.setAttribute('next-label', next);
                    await mount(el);
                    expect(el.shadowRoot?.querySelector('[part="prev-button"]')?.getAttribute('aria-label')).toBe(prev);
                    expect(el.shadowRoot?.querySelector('[part="next-button"]')?.getAttribute('aria-label')).toBe(next);
                }
            ),
            { numRuns: 20 }
        );
    });
});

describe('hyperion-carousel -- source invariants', () => {
    test('no forbidden absolute Tailwind palette classes', () => {
        expect(SOURCE).not.toMatch(FORBIDDEN_PALETTE_REGEX);
    });
    test('no hex color literals', () => {
        expect(SOURCE).not.toMatch(HEX_COLOR_REGEX);
    });
});

// Reduced motion. The document's `_motion.css` never reaches
// the shadow root and the `behavior` option of a scroll call overrides the
// CSS property, so the component reads the preference itself.
const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';
const stubMatchMedia = (reduce) => vi.stubGlobal('matchMedia', vi.fn((query) => ({
    matches: reduce && query === REDUCE_QUERY,
    media: query,
})));

// happy-dom lays nothing out: the track geometry is faked (three 200 px items
// in a 200 px track, placed from `scrollLeft`) so the arrows take their
// scrollBy branch and the edges their scrollTo branch.
function rect(left, width) {
    return { left, right: left + width, width, top: 0, bottom: 100, height: 100, x: left, y: 0 };
}

async function carouselWithTrack({ scrollLeft = 200, clientWidth = 200, scrollWidth = 600, attrs = {} } = {}) {
    const el = document.createElement('hyperion-carousel');
    Object.entries(attrs).forEach(([name, value]) => el.setAttribute(name, value));
    el.innerHTML = '<div>A</div><div>B</div><div>C</div>';
    await mount(el);
    const track = el.shadowRoot.querySelector('[part="track"]');
    Object.defineProperty(track, 'scrollLeft', { value: scrollLeft, configurable: true, writable: true });
    Object.defineProperty(track, 'clientWidth', { value: clientWidth, configurable: true });
    Object.defineProperty(track, 'scrollWidth', { value: scrollWidth, configurable: true });
    track.getBoundingClientRect = () => rect(0, clientWidth);
    [...el.children].forEach((item, index) => {
        item.getBoundingClientRect = () => rect(index * 200 - track.scrollLeft, 200);
    });
    track.scrollTo = vi.fn();
    track.scrollBy = vi.fn();
    return { el, track };
}

describe('hyperion-carousel -- reduced motion', () => {
    afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

    test.each([
        [true, 'auto'],
        [false, 'smooth'],
    ])('reduce=%s: arrows, dots and the loop edges scroll with behavior %s', async (reduce, behavior) => {
        stubMatchMedia(reduce);
        const { el, track } = await carouselWithTrack();

        el.shadowRoot.querySelector('[part="prev-button"]').click();
        expect(track.scrollBy).toHaveBeenLastCalledWith({ left: -200, behavior });
        el.shadowRoot.querySelector('[part="next-button"]').click();
        expect(track.scrollBy).toHaveBeenLastCalledWith({ left: 200, behavior });

        el.showDots = true;
        el._pageCount = 3;
        el.requestUpdate();
        await el.updateComplete;
        el.shadowRoot.querySelectorAll('[part="dot"]')[2].click();
        expect(track.scrollTo).toHaveBeenLastCalledWith({ left: 400, behavior });

        // At the first item the previous arrow wraps to the end (loop on).
        track.scrollLeft = 0;
        el.shadowRoot.querySelector('[part="prev-button"]').click();
        expect(track.scrollTo).toHaveBeenLastCalledWith({ left: 600, behavior });
        // At the last page the next arrow wraps to the start.
        track.scrollLeft = 400;
        el.shadowRoot.querySelector('[part="next-button"]').click();
        expect(track.scrollTo).toHaveBeenLastCalledWith({ left: 0, behavior });

        expect(track.scrollBy).toHaveBeenCalledTimes(2);
        expect(track.scrollTo).toHaveBeenCalledTimes(3);
    });

    test('autoplay never starts under reduce and scrolls smoothly otherwise', async () => {
        vi.useFakeTimers();
        stubMatchMedia(true);
        const reduced = await carouselWithTrack({ attrs: { autoplay: '', 'autoplay-interval': '1000' } });
        expect(reduced.el._autoplayTimer).toBeNull();
        vi.advanceTimersByTime(3000);
        expect(reduced.track.scrollBy).not.toHaveBeenCalled();
        expect(reduced.track.scrollTo).not.toHaveBeenCalled();
        reduced.el.remove();

        stubMatchMedia(false);
        const moving = await carouselWithTrack({ attrs: { autoplay: '', 'autoplay-interval': '1000' } });
        expect(moving.el._autoplayTimer).not.toBeNull();
        vi.advanceTimersByTime(1000);
        expect(moving.track.scrollBy).toHaveBeenCalledTimes(1);
        expect(moving.track.scrollBy.mock.calls[0][0].behavior).toBe('smooth');
        moving.el.remove();
        expect(moving.el._autoplayTimer).toBeNull();
    });

    test('the shadow stylesheet ends with the shared fragment that turns smooth scrolling off under reduce', () => {
        const styles = [].concat(HyperionCarousel.styles);
        const cssText = styles.map((style) => style.cssText).join('\n');
        expect(cssText).toMatch(/\[part="track"\]\s*\{[^}]*scroll-behavior:\s*smooth/);
        expect(styles.at(-1)).toBe(reducedMotion);
        expect(reducedMotion.cssText).toMatch(/scroll-behavior:\s*auto !important/);
        expect(cssText).not.toMatch(/transform:\s*none/);
    });
});

describe('hyperion-carousel -- semantics and ends', () => {
    afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

    test('the host is a named carousel region', async () => {
        const el = document.createElement('hyperion-carousel');
        el.setAttribute('label', 'You may also like');
        el.setAttribute('roledescription-label', 'carosello');
        await mount(el);
        expect(el.getAttribute('role')).toBe('region');
        expect(el.getAttribute('aria-roledescription')).toBe('carosello');
        expect(el.getAttribute('aria-label')).toBe('You may also like');
    });

    test('without a label the region keeps the English role description and no empty name', async () => {
        const el = await mount(document.createElement('hyperion-carousel'));
        expect(el.getAttribute('aria-roledescription')).toBe('carousel');
        expect(el.hasAttribute('aria-label')).toBe(false);
    });

    test('without loop the arrow of a reached end is disabled and hidden, the other stays', async () => {
        const { el, track } = await carouselWithTrack({ scrollLeft: 0, attrs: { loop: 'false' } });
        el._measure();
        await el.updateComplete;
        const prev = () => el.shadowRoot.querySelector('[part="prev-button"]');
        const next = () => el.shadowRoot.querySelector('[part="next-button"]');
        expect(prev().disabled).toBe(true);
        expect(prev().getAttribute('aria-hidden')).toBe('true');
        expect(next().disabled).toBe(false);
        expect(next().hasAttribute('aria-hidden')).toBe(false);
        track.scrollLeft = 400;
        el._onScroll();
        await el.updateComplete;
        expect(prev().disabled).toBe(false);
        expect(next().disabled).toBe(true);
    });

    test('the ends come from the item rects, also when scrollLeft runs negative', async () => {
        const { el, track } = await carouselWithTrack({ scrollLeft: -400, attrs: { loop: 'false' } });
        // A right-to-left track: the items run leftwards from the right edge.
        [...el.children].forEach((item, index) => {
            item.getBoundingClientRect = () => rect(-index * 200 - track.scrollLeft, 200);
        });
        el._onScroll();
        await el.updateComplete;
        expect(el._atLeft).toBe(true);
        expect(el._atRight).toBe(false);
    });

    test('the track fades the edge that has items behind it', async () => {
        const { el, track } = await carouselWithTrack({ scrollLeft: 0 });
        const fade = () => el.shadowRoot.querySelector('[part="track"]').getAttribute('data-fade');
        el._onScroll();
        await el.updateComplete;
        expect(fade()).toBe('right');
        track.scrollLeft = 200;
        el._onScroll();
        await el.updateComplete;
        expect(fade()).toBe('both');
        track.scrollLeft = 400;
        el._onScroll();
        await el.updateComplete;
        expect(fade()).toBe('left');
    });

    test('a disabled arrow hands the focus to the other one', async () => {
        const { el, track } = await carouselWithTrack({ scrollLeft: 200, attrs: { loop: 'false' } });
        el._onScroll();
        await el.updateComplete;
        const next = el.shadowRoot.querySelector('[part="next-button"]');
        const prev = el.shadowRoot.querySelector('[part="prev-button"]');
        next.focus();
        track.scrollLeft = 400;
        el._onScroll();
        await el.updateComplete;
        expect(next.disabled).toBe(true);
        expect(el.shadowRoot.activeElement).toBe(prev);
    });

    test('a slide cut by the edge of the track is inert, updated after every move', async () => {
        // A 300 px track over 200 px items: the second one is cut in half.
        const { el, track } = await carouselWithTrack({ scrollLeft: 0, clientWidth: 300 });
        const items = [...el.children];
        el._onScroll();
        expect(items.map((item) => item.hasAttribute('inert'))).toEqual([false, true, false]);
        track.scrollLeft = 200;
        el._onScroll();
        expect(items.map((item) => item.hasAttribute('inert'))).toEqual([false, false, true]);
    });

    test('a slide entirely out of view keeps its controls reachable', async () => {
        // With a coarse pointer the arrows are hidden and the dots are off:
        // the Tab key and a screen reader reach the next slides through their controls.
        const { el, track } = await carouselWithTrack({ scrollLeft: 0, clientWidth: 200 });
        const items = [...el.children];
        items[2].innerHTML = '<a href="/product-c.html">C</a>';
        el._onScroll();
        expect(items.map((item) => item.hasAttribute('inert'))).toEqual([false, false, false]);
        track.scrollLeft = 400;
        el._onScroll();
        expect(items.map((item) => item.hasAttribute('inert'))).toEqual([false, false, false]);
        track.scrollLeft = 300;
        el._onScroll();
        expect(items.map((item) => item.hasAttribute('inert'))).toEqual([false, true, true]);
    });

    test('the slide holding the focus is never made inert under it', async () => {
        const { el, track } = await carouselWithTrack({ scrollLeft: 0, clientWidth: 300 });
        const items = [...el.children];
        items[0].innerHTML = '<button type="button">Add to Wish List</button>';
        el._onScroll();
        items[0].querySelector('button').focus();
        track.scrollLeft = 100;
        el._onScroll();
        expect(items[0].hasAttribute('inert')).toBe(false);
        expect(document.activeElement).toBe(items[0].querySelector('button'));
        // Once the focus leaves, the cut slide becomes inert.
        items[0].querySelector('button').blur();
        el.dispatchEvent(new FocusEvent('focusout', { relatedTarget: null }));
        expect(items[0].hasAttribute('inert')).toBe(true);
    });

    test('the shadow sheet hides the arrows for a coarse pointer and snaps without stopping', () => {
        const cssText = [].concat(HyperionCarousel.styles).map((style) => style.cssText).join('\n');
        expect(cssText).toMatch(/@media \(pointer: coarse\)\s*\{[^}]*\[part="prev-button"\]/);
        expect(cssText).toMatch(/scroll-snap-stop:\s*normal/);
    });
});

describe('hyperion-carousel -- autoplay control', () => {
    afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

    test('autoplay shows a pause button that stops and restarts it', async () => {
        vi.useFakeTimers();
        stubMatchMedia(false);
        const { el } = await carouselWithTrack({ attrs: { autoplay: '', 'autoplay-interval': '1000', 'pause-label': 'Pausa', 'play-label': 'Avvia' } });
        const toggle = () => el.shadowRoot.querySelector('[part="autoplay-toggle"]');
        expect(toggle().getAttribute('aria-label')).toBe('Pausa');
        toggle().click();
        await el.updateComplete;
        expect(el._autoplayTimer).toBeNull();
        expect(toggle().getAttribute('aria-label')).toBe('Avvia');
        toggle().click();
        await el.updateComplete;
        expect(el._autoplayTimer).not.toBeNull();
    });

    test('no pause button without autoplay or under reduced motion', async () => {
        stubMatchMedia(true);
        const reduced = await carouselWithTrack({ attrs: { autoplay: '' } });
        expect(reduced.el.shadowRoot.querySelector('[part="autoplay-toggle"]')).toBeNull();
        stubMatchMedia(false);
        const still = await carouselWithTrack();
        expect(still.el.shadowRoot.querySelector('[part="autoplay-toggle"]')).toBeNull();
    });

    test('pointer and focus hold autoplay and release it symmetrically', async () => {
        vi.useFakeTimers();
        stubMatchMedia(false);
        const { el } = await carouselWithTrack({ attrs: { autoplay: '', 'autoplay-interval': '1000' } });
        el.dispatchEvent(new Event('pointerenter'));
        expect(el._autoplayTimer).toBeNull();
        el.dispatchEvent(new FocusEvent('focusin'));
        el.dispatchEvent(new Event('pointerleave'));
        expect(el._autoplayTimer).toBeNull();
        el.dispatchEvent(new FocusEvent('focusout', { relatedTarget: document.body }));
        expect(el._autoplayTimer).not.toBeNull();
    });

    test('a hidden tab holds autoplay', async () => {
        vi.useFakeTimers();
        stubMatchMedia(false);
        const { el } = await carouselWithTrack({ attrs: { autoplay: '', 'autoplay-interval': '1000' } });
        const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
        document.dispatchEvent(new Event('visibilitychange'));
        expect(el._autoplayTimer).toBeNull();
        state.mockReturnValue('visible');
        document.dispatchEvent(new Event('visibilitychange'));
        expect(el._autoplayTimer).not.toBeNull();
        state.mockRestore();
    });

    test('the first use of an arrow stops autoplay for good', async () => {
        vi.useFakeTimers();
        stubMatchMedia(false);
        const { el } = await carouselWithTrack({ attrs: { autoplay: '', 'autoplay-interval': '1000' } });
        el.shadowRoot.querySelector('[part="next-button"]').click();
        await el.updateComplete;
        expect(el._autoplayTimer).toBeNull();
        el.dispatchEvent(new Event('pointerleave'));
        expect(el._autoplayTimer).toBeNull();
        expect(el.shadowRoot.querySelector('[part="autoplay-toggle"]').getAttribute('aria-label')).toBe('Start automatic slide show');
    });
});
