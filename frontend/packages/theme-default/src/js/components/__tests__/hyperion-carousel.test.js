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

    test('a slide is sized by its flex basis, so a width class of the page cannot stretch it over the track', () => {
        const cssText = [].concat(HyperionCarousel.styles).map((style) => style.cssText).join('\n');
        const rule = cssText.match(/::slotted\(\*\)\s*\{([^}]*)\}/)[1].replace(/\/\*[\s\S]*?\*\//g, '');
        expect(rule).toMatch(/flex:\s*0 0 calc\(\s*\(100% - var\(--carousel-gap\) \* \(var\(--items-shown\) - 1\)\)\s*\/ var\(--items-shown\)\s*\)/);
        expect(rule).not.toMatch(/(^|[;\s])width\s*:/);
        // Unbreakable wide content (a bare image with a width) cannot raise the slide above its basis.
        expect(rule).toMatch(/min-width:\s*0;/);
    });

    test('continuous mode shows one item fewer per view, never less than one', async () => {
        const cssText = [].concat(HyperionCarousel.styles).map((style) => style.cssText).join('\n');
        expect(cssText).toMatch(/--items-shown:\s*max\(1, var\(--items-per-view\) - var\(--items-peek\)\)/);
        expect(cssText).toMatch(/--items-peek:\s*0;/);
        expect(cssText).toMatch(/:host\(\[data-continuous\]\)\s*\{\s*--items-peek:\s*1;/);

        document.body.innerHTML = `
            <div data-content-type="products" data-carousel-mode="continuous" data-center-padding="90px">
                <hyperion-carousel><div>1</div><div>2</div></hyperion-carousel>
            </div>
            <div data-content-type="products" data-carousel-mode="default">
                <hyperion-carousel><div>1</div><div>2</div></hyperion-carousel>
            </div>`;
        const [continuous, plain] = document.querySelectorAll('hyperion-carousel');
        await continuous.updateComplete;
        await plain.updateComplete;
        expect(continuous.hasAttribute('data-continuous')).toBe(true);
        expect(continuous.style.getPropertyValue('--carousel-center-padding')).toBe('90px');
        expect(plain.hasAttribute('data-continuous')).toBe(false);
    });
});

describe('hyperion-carousel -- autoplay control', () => {
    afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

    const cssOf = () => [].concat(HyperionCarousel.styles).map((style) => style.cssText).join('\n');
    /** The declarations of the first rule whose selector list is exactly `selector`, comments removed. */
    const ruleOf = (cssText, selector) => {
        const escaped = selector.replace(/[[\]().*+?^$|\\]/g, '\\$&');
        const match = cssText.match(new RegExp(`(?:^|[}/])\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm'));
        return match ? match[1].replace(/\/\*[\s\S]*?\*\//g, '') : null;
    };
    const PHYSICAL = /(^|[\s;])(left|right|top|bottom|margin-left|margin-right|padding-left|padding-right|float|text-align)\s*:/;

    /** An autoplay carousel whose track was measured (three pages). */
    async function autoplayCarousel(attrs = {}) {
        const made = await carouselWithTrack({ attrs: { autoplay: '', 'autoplay-interval': '1000', ...attrs } });
        made.el._measure();
        await made.el.updateComplete;
        return made;
    }

    /** The boundary events a browser fires on every flat tree ancestor the pointer enters or leaves. */
    const pointer = (type, ...targets) => targets.forEach((target) => target.dispatchEvent(new Event(type)));
    const focusIn = (target) => target.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    const focusOut = (target, relatedTarget) => target.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget }));

    test('autoplay shows a pause button that stops and restarts it', async () => {
        vi.useFakeTimers();
        stubMatchMedia(false);
        const { el } = await autoplayCarousel({ 'pause-label': 'Pausa', 'play-label': 'Avvia' });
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
        const { el } = await autoplayCarousel();
        const viewport = el.shadowRoot.querySelector('[part="viewport"]');
        el.firstElementChild.innerHTML = '<a href="/a.html">A</a>';
        const link = el.firstElementChild.firstElementChild;
        pointer('pointerenter', el, viewport);
        expect(el._autoplayTimer).toBeNull();
        focusIn(link);
        pointer('pointerleave', viewport, el);
        expect(el._autoplayTimer).toBeNull();
        focusOut(link, document.body);
        expect(el._autoplayTimer).not.toBeNull();
    });

    test('a carousel moved in the page while one of its slides had the focus rotates again', async () => {
        vi.useFakeTimers();
        stubMatchMedia(false);
        const { el } = await autoplayCarousel();
        el.firstElementChild.innerHTML = '<a href="/a.html">A</a>';
        focusIn(el.firstElementChild.firstElementChild);
        expect(el._autoplayTimer).toBeNull();
        // The move takes the focus away without a focusout.
        const place = document.createElement('section');
        document.body.appendChild(place);
        place.appendChild(el);
        el._measure();
        await el.updateComplete;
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

    test('the pause button has a row of its own above the track, at the inline end, never over a slide', async () => {
        stubMatchMedia(false);
        const { el } = await autoplayCarousel();
        const root = el.shadowRoot;
        const toggle = root.querySelector('[part="autoplay-toggle"]');
        const row = root.querySelector('[part="controls"]');
        expect(toggle.parentElement).toBe(row);
        expect([...row.children]).toEqual([toggle]);
        expect([...root.children].map((node) => node.getAttribute('part'))).toEqual(['controls', 'viewport', 'dots']);

        const cssText = cssOf();
        const rowRule = ruleOf(cssText, '[part="controls"]');
        expect(rowRule).toMatch(/display:\s*flex;/);
        expect(rowRule).toMatch(/justify-content:\s*flex-end;/);
        expect(rowRule).toMatch(/padding-block-end:\s*0\.5rem;/);
        const button = ruleOf(cssText, '[part="autoplay-toggle"]');
        expect(button).not.toMatch(/position:\s*absolute/);
        expect(button).not.toMatch(/(^|[\s;])(inset[\w-]*|z-index)\s*:/);
        // A 44 px target, the size of the arrows.
        expect(button).toMatch(/inline-size:\s*var\(--carousel-arrow-size\)/);
        expect(button).toMatch(/block-size:\s*var\(--carousel-arrow-size\)/);
        expect(cssText).toMatch(/--carousel-arrow-size:\s*2\.75rem/);
    });

    test.each([
        // [autoplay, reduce, dots, pages, button shown]
        [true, false, false, 3, true],
        [true, false, true, 3, true],
        [false, false, true, 3, false],
        [false, false, false, 3, false],
        [true, true, false, 3, false],
        [true, true, true, 3, false],
        [true, false, true, 1, false],
    ])('autoplay=%s reduce=%s dots=%s pages=%s: the pause button and its row are shown=%s', async (autoplay, reduce, dots, pages, shown) => {
        stubMatchMedia(reduce);
        const { el } = await carouselWithTrack({ attrs: autoplay ? { autoplay: '' } : {} });
        el.showDots = dots;
        el._pageCount = pages;
        await el.updateComplete;
        const root = el.shadowRoot;
        const row = root.querySelector('[part="controls"]');
        expect(Boolean(row)).toBe(shown);
        expect(Boolean(root.querySelector('[part="autoplay-toggle"]'))).toBe(shown);
        expect(root.firstElementChild.getAttribute('part')).toBe(shown ? 'controls' : 'viewport');
        // The dots keep their own host-wide row under the track, wrapping when they do not fit.
        const dotsRow = root.querySelector('[part="dots"]');
        expect(dotsRow.parentNode).toBe(root);
        expect(dotsRow.previousElementSibling.getAttribute('part')).toBe('viewport');
        expect(dotsRow.hidden).toBe(!(dots && pages > 1));
        expect(dotsRow.querySelectorAll('[part="dot"]')).toHaveLength(dots && pages > 1 ? pages : 0);
        const dotsRule = ruleOf(cssOf(), '[part="dots"]');
        expect(dotsRule).toMatch(/flex-wrap:\s*wrap;/);
        expect(dotsRule).toMatch(/justify-content:\s*center;/);
        expect(dotsRule).toMatch(/padding:\s*15px 0;/);
    });

    test('the row appears and leaves with the measured page count', async () => {
        stubMatchMedia(false);
        const { el, track } = await carouselWithTrack({ attrs: { autoplay: '' } });
        expect(el.shadowRoot.querySelector('[part="controls"]')).toBeNull();
        el._measure();
        await el.updateComplete;
        expect(el._pageCount).toBe(3);
        expect(el.shadowRoot.firstElementChild.getAttribute('part')).toBe('controls');
        // The track grows until everything fits in one view: nothing to rotate, no button.
        Object.defineProperty(track, 'clientWidth', { value: 600, configurable: true });
        track.getBoundingClientRect = () => rect(0, 600);
        el._measure();
        await el.updateComplete;
        expect(el._pageCount).toBe(1);
        expect(el.shadowRoot.querySelector('[part="controls"]')).toBeNull();
    });

    test('Tab order: the pause button in its row, the slides, the arrows, the dots', async () => {
        stubMatchMedia(false);
        const { el } = await autoplayCarousel();
        el.showDots = true;
        await el.updateComplete;
        const order = [...el.shadowRoot.querySelectorAll('slot, button')].map((node) => (node.localName === 'slot'
            ? 'slides'
            : `${node.parentElement?.getAttribute('part') ?? 'root'} > ${node.getAttribute('part')}`));
        expect(order).toEqual([
            'controls > autoplay-toggle',
            'slides',
            'viewport > prev-button',
            'viewport > next-button',
            'dots > dot', 'dots > dot', 'dots > dot',
        ]);
    });

    test('right to left: the row and the button are placed on the inline axis only', async () => {
        stubMatchMedia(false);
        const { el } = await autoplayCarousel({ dir: 'rtl' });
        expect(el.getAttribute('dir')).toBe('rtl');
        expect(el.shadowRoot.firstElementChild.getAttribute('part')).toBe('controls');
        const cssText = cssOf();
        const rowRule = ruleOf(cssText, '[part="controls"]');
        const button = ruleOf(cssText, '[part="autoplay-toggle"]');
        // flex-end of a row is the inline end: the right in LTR, the left in RTL.
        expect(rowRule).toMatch(/justify-content:\s*flex-end;/);
        expect(rowRule).not.toMatch(/flex-direction|row-reverse/);
        expect(rowRule).toMatch(/padding-block-end/);
        expect(rowRule).not.toMatch(PHYSICAL);
        expect(rowRule).not.toMatch(/padding-bottom|margin-bottom/);
        expect(button).not.toMatch(PHYSICAL);
        expect(button).not.toMatch(/(^|[\s;])(width|height)\s*:/);
    });

    test('forced colors: boundaries, visible dots, Highlight for the current dot and for every focus ring', () => {
        const cssText = cssOf();
        const start = cssText.indexOf('@media (forced-colors: active)');
        expect(start).toBeGreaterThan(-1);
        const block = cssText.slice(start);
        expect(block).toMatch(/\[part="autoplay-toggle"\]\s*\{[^}]*outline:\s*1px solid ButtonText/);
        expect(block).toMatch(/\[part="dot"\]\s*\{[^}]*forced-color-adjust:\s*none/);
        const current = block.match(/\[part="dot"\]\[aria-current="true"\]\s*\{([^}]*)\}/)[1];
        expect(current).toMatch(/background:\s*Highlight/);
        expect(current).toMatch(/outline:\s*1px solid Highlight/);
        const focus = block.match(/((?:\[part="[\w-]+"\]:focus-visible,?\s*)+)\{([^}]*)\}/);
        for (const part of ['prev-button', 'next-button', 'autoplay-toggle', 'dot']) {
            expect(focus[1]).toContain(`[part="${part}"]:focus-visible`);
        }
        expect(focus[2]).toMatch(/outline:\s*2px solid Highlight/);
        // Same specificity as the base focus rule and the boundary rule, and later than both.
        expect(block.indexOf(focus[0])).toBeGreaterThan(block.indexOf('outline: 1px solid ButtonText'));
        expect(block.indexOf(focus[0])).toBeGreaterThan(block.indexOf('[part="dot"][aria-current="true"]'));
    });

    test('the pointer holds autoplay over the slides and the arrows, not over the pause button row', async () => {
        vi.useFakeTimers();
        stubMatchMedia(false);
        const { el } = await autoplayCarousel();
        const root = el.shadowRoot;
        const row = root.querySelector('[part="controls"]');
        const viewport = root.querySelector('[part="viewport"]');
        pointer('pointerenter', el, row);
        expect(el._autoplayTimer).not.toBeNull();
        pointer('pointerleave', row);
        pointer('pointerenter', viewport);
        expect(el._autoplayTimer).toBeNull();
        pointer('pointerleave', viewport, el);
        expect(el._autoplayTimer).not.toBeNull();
    });

    test('after a press of play the rotation runs while the button keeps the focus; a slide or an arrow still holds it', async () => {
        vi.useFakeTimers();
        stubMatchMedia(false);
        const { el, track } = await autoplayCarousel();
        const root = el.shadowRoot;
        const toggle = root.querySelector('[part="autoplay-toggle"]');
        el.firstElementChild.innerHTML = '<button type="button">Add to Wish List</button>';
        const slideControl = el.firstElementChild.firstElementChild;

        pointer('pointerenter', el, root.querySelector('[part="controls"]'));
        focusIn(toggle);
        expect(el._autoplayTimer).not.toBeNull();
        // Pause still stops.
        toggle.click();
        await el.updateComplete;
        expect(el._autoplayTimer).toBeNull();
        // Play runs at once, with the pointer and the focus still on the button.
        toggle.click();
        await el.updateComplete;
        expect(el._autoplayTimer).not.toBeNull();
        vi.advanceTimersByTime(1000);
        expect(track.scrollBy).toHaveBeenCalledTimes(1);

        focusOut(toggle, slideControl);
        focusIn(slideControl);
        expect(el._autoplayTimer).toBeNull();
        focusOut(slideControl, root.querySelector('[part="next-button"]'));
        focusIn(root.querySelector('[part="next-button"]'));
        expect(el._autoplayTimer).toBeNull();
        focusIn(toggle);
        expect(el._autoplayTimer).not.toBeNull();
    });

    test('play starts the rotation when the focus came to the button from an arrow of the same shadow tree', async () => {
        vi.useFakeTimers();
        stubMatchMedia(false);
        const { el, track } = await autoplayCarousel();
        const root = el.shadowRoot;
        const toggle = root.querySelector('[part="autoplay-toggle"]');
        const next = root.querySelector('[part="next-button"]');
        // A browser reports a move of the focus between two controls of one
        // shadow tree to that tree only: the event never reaches the host.
        const focusInsideTree = (target) => target.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: false }));

        focusIn(next);
        next.click();
        await el.updateComplete;
        expect(el._autoplayTimer).toBeNull();
        expect(toggle.getAttribute('aria-label')).toBe('Start automatic slide show');

        track.scrollBy.mockClear();
        focusInsideTree(toggle);
        toggle.click();
        await el.updateComplete;
        expect(el._autoplayTimer).not.toBeNull();
        vi.advanceTimersByTime(1000);
        expect(track.scrollBy).toHaveBeenCalledTimes(1);

        // The other way round still holds: from the button back to an arrow.
        focusInsideTree(root.querySelector('[part="prev-button"]'));
        expect(el._autoplayTimer).toBeNull();
    });

    test('the first use of an arrow stops autoplay for good', async () => {
        vi.useFakeTimers();
        stubMatchMedia(false);
        const { el } = await autoplayCarousel();
        el.shadowRoot.querySelector('[part="next-button"]').click();
        await el.updateComplete;
        expect(el._autoplayTimer).toBeNull();
        pointer('pointerleave', el.shadowRoot.querySelector('[part="viewport"]'), el);
        expect(el._autoplayTimer).toBeNull();
        expect(el.shadowRoot.querySelector('[part="autoplay-toggle"]').getAttribute('aria-label')).toBe('Start automatic slide show');
    });
});

describe('hyperion-carousel -- pages and continuous mode', () => {
    afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); trackStyles.clear(); });

    /** The computed style of each track: happy-dom resolves neither the gap nor the paddings of a shadow sheet. */
    const realComputedStyle = globalThis.getComputedStyle;
    const trackStyles = new Map();
    function stubTrackStyle(track, { gap, padding }) {
        trackStyles.set(track, { 'column-gap': `${gap}px`, 'padding-inline-start': `${padding}px`, 'padding-inline-end': `${padding}px` });
        vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((node, pseudo) => (trackStyles.has(node)
            ? { getPropertyValue: (name) => trackStyles.get(node)[name] ?? '' }
            : realComputedStyle.call(globalThis, node, pseudo)));
    }

    /**
     * A measured carousel of `items` slides, `perView` whole slides in a view
     * of `view` px between two center paddings of `padding` px, laid out from
     * the scroll position as a browser would.
     */
    async function pagedCarousel({ items = 8, perView = 4, view = 1000, gap = 16, padding = 0, attrs = {}, wrapper = null } = {}) {
        const el = document.createElement('hyperion-carousel');
        Object.entries(attrs).forEach(([name, value]) => el.setAttribute(name, value));
        el.innerHTML = Array.from({ length: items }, (_, index) => `<div>${index}</div>`).join('');
        if (wrapper) {
            wrapper.append(el);
            await mount(wrapper);
            await el.updateComplete;
        } else {
            await mount(el);
        }
        const width = (view - gap * (perView - 1)) / perView;
        const track = el.shadowRoot.querySelector('[part="track"]');
        let scrollLeft = 0;
        Object.defineProperty(track, 'scrollLeft', { get: () => scrollLeft, set: (value) => { scrollLeft = value; }, configurable: true });
        // A browser reports both widths as integers; the rects keep the fraction.
        Object.defineProperty(track, 'clientWidth', { value: Math.round(view + 2 * padding), configurable: true });
        Object.defineProperty(track, 'scrollWidth', { value: Math.round(items * width + (items - 1) * gap + 2 * padding), configurable: true });
        track.getBoundingClientRect = () => rect(0, view + 2 * padding);
        [...el.children].forEach((item, index) => {
            item.getBoundingClientRect = () => rect(padding + index * (width + gap) - scrollLeft, width);
        });
        track.scrollTo = vi.fn();
        track.scrollBy = vi.fn();
        stubTrackStyle(track, { gap, padding });
        el._measure();
        await el.updateComplete;
        const scrollTo = async (value) => {
            scrollLeft = value;
            el._onScroll();
            await el.updateComplete;
        };
        return { el, track, width, scrollTo, maxScroll: track.scrollWidth - track.clientWidth };
    }

    const marks = (el, name) => [...el.children].map((item) => item.hasAttribute(name));

    test('the page count counts the gaps: full views are never one page too many, a last partial view still counts', async () => {
        const cases = [
            // [items, per view, pages]
            [8, 5, 2], [8, 4, 2], [8, 3, 3], [8, 2, 4],
            [9, 4, 3],
            [4, 4, 1], [3, 4, 1],
        ];
        const counted = [];
        for (const [items, perView] of cases) {
            const { el } = await pagedCarousel({ items, perView });
            counted.push(el._pageCount);
            el.remove();
        }
        expect(counted).toEqual(cases.map(([, , pages]) => pages));
    });

    test('a track with a fractional width counts its pages from the unrounded widths', async () => {
        // A phone that lays the page out at 411.43 px: the track reports 379 and
        // 1566 px for 379.43 and 1565.72 px, and over four pages the two
        // roundings add up to more than the tolerance of the count.
        const phone = await pagedCarousel({ items: 8, perView: 2, view: 379.43, attrs: { 'show-dots': 'true' } });
        expect(phone.track.clientWidth).toBe(379);
        expect(phone.track.scrollWidth).toBe(1566);
        expect(phone.el._pageCount).toBe(4);
        expect(phone.el.shadowRoot.querySelectorAll('[part="dot"]')).toHaveLength(4);
        phone.el.remove();

        // Continuous mode, one whole slide per view between the center paddings.
        const continuous = await pagedCarousel({ items: 8, perView: 1, view: 199.43, padding: 90, attrs: { 'data-continuous': '' } });
        expect(continuous.el._pageCount).toBe(8);
        continuous.el.remove();

        const counted = [];
        for (const view of [330.46, 357.42, 384.38, 394.49]) {
            const { el } = await pagedCarousel({ items: 8, perView: 2, view });
            counted.push(el._pageCount);
            el.remove();
        }
        expect(counted).toEqual([4, 4, 4, 4]);
    });

    test('a last view that is not full lights the last dot at the end of the track', async () => {
        // Nine slides at four per view: the third page holds one slide, so the
        // track ends less than half a page after the second stop.
        const { el, scrollTo, maxScroll } = await pagedCarousel({ items: 9, perView: 4, attrs: { 'show-dots': 'true' } });
        const current = () => [...el.shadowRoot.querySelectorAll('[part="dot"]')]
            .findIndex((dot) => dot.getAttribute('aria-current') === 'true');
        expect(el._pageCount).toBe(3);
        expect(maxScroll).toBe(1270);
        const seen = [];
        for (const position of [0, 1016, maxScroll]) {
            await scrollTo(position);
            seen.push(current());
        }
        expect(seen).toEqual([0, 1, 2]);
    });

    test('default mode: one page is the view plus one gap for the arrows and the dots, and the last page lights the last dot', async () => {
        const { el, track, maxScroll } = await pagedCarousel({ items: 12, perView: 4, attrs: { 'show-dots': 'true' } });
        expect(el._pageCount).toBe(3);
        el.shadowRoot.querySelector('[part="next-button"]').click();
        expect(track.scrollBy).toHaveBeenLastCalledWith({ left: 1016, behavior: 'smooth' });
        const dots = () => [...el.shadowRoot.querySelectorAll('[part="dot"]')];
        expect(dots()).toHaveLength(3);
        dots()[2].click();
        expect(track.scrollTo).toHaveBeenLastCalledWith({ left: 2032, behavior: 'smooth' });
        expect(maxScroll).toBe(2032);
    });

    test('continuous mode pages by the content box of the track, without the center paddings', async () => {
        const { el, track, scrollTo, maxScroll } = await pagedCarousel({
            items: 12, perView: 4, padding: 90, attrs: { 'data-continuous': '', 'show-dots': 'true' },
        });
        expect(el._pageCount).toBe(3);
        await scrollTo(1016);
        el.shadowRoot.querySelector('[part="next-button"]').click();
        expect(track.scrollBy).toHaveBeenLastCalledWith({ left: 1016, behavior: 'smooth' });
        el.shadowRoot.querySelector('[part="prev-button"]').click();
        expect(track.scrollBy).toHaveBeenLastCalledWith({ left: -1016, behavior: 'smooth' });
        el.shadowRoot.querySelectorAll('[part="dot"]')[1].click();
        expect(track.scrollTo).toHaveBeenLastCalledWith({ left: 1016, behavior: 'smooth' });

        // The current dot follows the same page at every stop and at the end of the track.
        const current = () => [...el.shadowRoot.querySelectorAll('[part="dot"]')]
            .findIndex((dot) => dot.getAttribute('aria-current') === 'true');
        const seen = [];
        for (const position of [0, 1016, maxScroll]) {
            await scrollTo(position);
            seen.push(current());
        }
        expect(seen).toEqual([0, 1, 2]);
    });

    test('continuous mode: a peeking neighbor stays reachable by keyboard and is out of the pointer\'s reach; the default mode keeps it inert', async () => {
        // One whole slide per view (a phone) between two peeking neighbors.
        const geometry = { items: 4, perView: 1, view: 200, padding: 90 };
        const continuous = await pagedCarousel({ ...geometry, attrs: { 'data-continuous': '' } });
        await continuous.scrollTo(216);
        expect(marks(continuous.el, 'inert')).toEqual([false, false, false, false]);
        expect(marks(continuous.el, 'data-peeking')).toEqual([true, false, true, false]);
        // A move that makes a neighbor whole takes the mark away from it.
        await continuous.scrollTo(432);
        expect(marks(continuous.el, 'inert')).toEqual([false, false, false, false]);
        expect(marks(continuous.el, 'data-peeking')).toEqual([false, true, false, true]);
        continuous.el.remove();

        const plain = await pagedCarousel(geometry);
        await plain.scrollTo(216);
        expect(marks(plain.el, 'inert')).toEqual([true, false, true, false]);
        expect(marks(plain.el, 'data-peeking')).toEqual([false, false, false, false]);
    });

    test('continuous mode leaves the slide holding the focus alone', async () => {
        const { el, scrollTo } = await pagedCarousel({ items: 4, perView: 1, view: 200, padding: 90, attrs: { 'data-continuous': '' } });
        el.children[0].innerHTML = '<button type="button">Add to Wish List</button>';
        el.children[0].firstElementChild.focus();
        await scrollTo(216);
        expect(marks(el, 'data-peeking')).toEqual([false, false, true, false]);
    });

    test('a slide never keeps the inert mark of a mode read before: a moved carousel measures again', async () => {
        // The browser reports an observed element once, right after observe().
        vi.stubGlobal('ResizeObserver', class {
            constructor(callback) { this.callback = callback; }
            observe() { queueMicrotask(() => this.callback([])); }
            disconnect() {}
        });
        const wrapper = document.createElement('div');
        wrapper.dataset.contentType = 'products';
        wrapper.dataset.carouselMode = 'default';
        const { el, scrollTo } = await pagedCarousel({ items: 4, perView: 1, view: 200, padding: 90, wrapper });
        await scrollTo(216);
        expect(marks(el, 'inert')).toEqual([true, false, true, false]);

        wrapper.dataset.carouselMode = 'continuous';
        wrapper.remove();
        document.body.append(wrapper);
        await Promise.resolve();
        await el.updateComplete;
        expect(el.hasAttribute('data-continuous')).toBe(true);
        expect(marks(el, 'inert')).toEqual([false, false, false, false]);
        expect(marks(el, 'data-peeking')).toEqual([true, false, true, false]);
    });

    test('the sheet takes a peeking slide out of the pointer\'s reach only', () => {
        const cssText = [].concat(HyperionCarousel.styles).map((style) => style.cssText).join('\n');
        const rule = cssText.match(/::slotted\(\[data-peeking\]\)\s*\{([^}]*)\}/);
        expect(rule).not.toBeNull();
        expect(rule[1].trim()).toBe('pointer-events: none;');
    });
});
