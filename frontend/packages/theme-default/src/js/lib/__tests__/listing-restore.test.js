// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { installListingRestore, RETURN_KEY } from '../listing-restore.js';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../../..');
const THEME = `${REPO}/app/design/frontend/Magentofullstackdev/hyperion`;
const read = (path) => readFileSync(`${THEME}/${path}`, 'utf8');

const tile = (id) => `<li><article data-hyperion-tile data-product-id="${id}"><a href="/p${id}.html" tabindex="-1">img</a><h2><a href="/p${id}.html" id="name-${id}">P${id}</a></h2><button type="button">Add</button></article></li>`;

const foot = ({ last = 36, total = 96, status, oob = false } = {}) => `<div id="hyperion-load-more" data-hyperion-load-more
 data-hyperion-load-more-last="${last}" data-hyperion-load-more-total="${total}"
 data-hyperion-load-more-text="Showing ${last} of ${total} products"
 data-hyperion-load-more-range="Showing {first} to {last} of {total} products"${oob ? ' hx-swap-oob="true"' : ''}>
 <p role="status" data-hyperion-load-more-status>${status ?? `Showing ${last} of ${total} products`}</p></div>`;

// Inserts nodes at the top of a list in their order, as htmx does for afterbegin.
const insertFirst = (list, html) => {
    const holder = document.createElement('ul');
    holder.innerHTML = html;
    list.prepend(...holder.children);
};

const previous = (page, size = 12) => page > 1
    ? `<div id="hyperion-load-previous" data-hyperion-load-previous data-hyperion-load-previous-first="${(page - 1) * size + 1}"><a href="?p=${page - 1}" data-hyperion-load-previous-button>Load previous products</a></div>`
    : '<div id="hyperion-load-previous" data-hyperion-load-previous data-hyperion-load-previous-first="1" hidden></div>';

const page = (firstPage = 3) => `
<div id="hyperion-product-grid" data-hyperion-product-grid>
  ${previous(firstPage)}
  <ul data-hyperion-tiles>${tile(31)}${tile(32)}${tile(33)}</ul>
  ${foot({ status: firstPage > 1 ? `Showing ${(firstPage - 1) * 12 + 1} to 36 of 96 products` : undefined })}
</div>
<ul id="widget">${tile(99).replace('data-hyperion-tile', 'data-hyperion-tile-widget')}</ul>`;

// happy-dom lays nothing out: every element answers a rect from this map.
let rects;
const rectOf = (el) => {
    const top = rects.get(el) ?? 0;
    return { top, bottom: top + 100, height: 100, left: 0, right: 100, width: 100, x: 0, y: top, toJSON() {} };
};

const setNavigation = (type) => {
    vi.spyOn(performance, 'getEntriesByType').mockImplementation((kind) => (kind === 'navigation' ? [{ type }] : []));
};

const htmx = (type, target, detail = {}) => target.dispatchEvent(new CustomEvent(type, { bubbles: true, cancelable: true, detail }));

describe('listing-restore', () => {
    let uninstall;
    let scrollTo;
    let afterTest;

    beforeEach(() => {
        document.body.innerHTML = page();
        sessionStorage.clear();
        rects = new Map();
        vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function () { return rectOf(this); });
        scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        history.scrollRestoration = 'auto';
        setNavigation('navigate');
    });

    afterEach(() => {
        uninstall?.();
        uninstall = undefined;
        afterTest?.();
        afterTest = undefined;
        vi.restoreAllMocks();
        sessionStorage.clear();
        document.body.innerHTML = '';
        document.documentElement.style.removeProperty('overflow-anchor');
    });

    const product = (id) => document.querySelector(`[data-product-id="${id}"]`);

    describe('the position after Back from a product', () => {
        test('a click on a tile link records the listing, the product and the tile offset', () => {
            uninstall = installListingRestore(document);
            rects.set(product(32), 140);
            const link = document.getElementById('name-32');
            // The window sees the click after the document: no navigation in the test.
            window.addEventListener('click', (event) => event.preventDefault(), { once: true });
            link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
            const record = JSON.parse(sessionStorage.getItem(RETURN_KEY));
            expect(record).toEqual({ url: location.href, productId: '32', offset: 140 });
            expect(history.scrollRestoration).toBe('manual');
        });

        test('a click with a modifier key or outside the tiles list records nothing', () => {
            uninstall = installListingRestore(document);
            const stop = (event) => event.preventDefault();
            window.addEventListener('click', stop);
            afterTest = () => window.removeEventListener('click', stop);
            document.getElementById('name-31').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
            document.querySelector('#widget a').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            document.querySelector('[data-product-id="31"] button').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            expect(sessionStorage.getItem(RETURN_KEY)).toBeNull();
            expect(history.scrollRestoration).toBe('auto');
        });

        test('Back to the same listing puts the tile at its recorded offset and clears the record', () => {
            sessionStorage.setItem(RETURN_KEY, JSON.stringify({ url: location.href, productId: '33', offset: 140 }));
            history.scrollRestoration = 'manual';
            setNavigation('back_forward');
            vi.spyOn(window, 'scrollY', 'get').mockReturnValue(0);
            rects.set(product(33), 1840);
            uninstall = installListingRestore(document);
            expect(scrollTo).toHaveBeenCalledTimes(1);
            expect(scrollTo.mock.calls[0][0]).toMatchObject({ top: 1700, left: 0 });
            expect(sessionStorage.getItem(RETURN_KEY)).toBeNull();
            expect(history.scrollRestoration).toBe('auto');
        });

        test('Back to the listing without the recorded tile leaves the scroll alone and clears the record', () => {
            sessionStorage.setItem(RETURN_KEY, JSON.stringify({ url: location.href, productId: '7', offset: 140 }));
            setNavigation('back_forward');
            uninstall = installListingRestore(document);
            expect(scrollTo).not.toHaveBeenCalled();
            expect(sessionStorage.getItem(RETURN_KEY)).toBeNull();
        });

        test('a normal navigation to the same listing clears the record and gives the scroll back to the browser', () => {
            sessionStorage.setItem(RETURN_KEY, JSON.stringify({ url: location.href, productId: '33', offset: 140 }));
            history.scrollRestoration = 'manual';
            setNavigation('navigate');
            uninstall = installListingRestore(document);
            expect(scrollTo).not.toHaveBeenCalled();
            expect(sessionStorage.getItem(RETURN_KEY)).toBeNull();
            expect(history.scrollRestoration).toBe('auto');
        });

        test('Back to another listing keeps the record of the first one', () => {
            const stored = JSON.stringify({ url: 'https://example.test/other.html', productId: '33', offset: 140 });
            sessionStorage.setItem(RETURN_KEY, stored);
            setNavigation('back_forward');
            uninstall = installListingRestore(document);
            expect(scrollTo).not.toHaveBeenCalled();
            expect(sessionStorage.getItem(RETURN_KEY)).toBe(stored);
        });

        test('a page restored from the back forward cache is not scrolled', () => {
            uninstall = installListingRestore(document);
            sessionStorage.setItem(RETURN_KEY, JSON.stringify({ url: location.href, productId: '33', offset: 140 }));
            const event = new Event('pageshow');
            Object.defineProperty(event, 'persisted', { value: true });
            window.dispatchEvent(event);
            expect(scrollTo).not.toHaveBeenCalled();
        });

        test('a tile link click another listener of the document prevented records nothing', () => {
            uninstall = installListingRestore(document);
            // Installed after the listing, as the quick add dialog is: it opens and keeps the page.
            const open = (event) => event.preventDefault();
            document.addEventListener('click', open);
            afterTest = () => document.removeEventListener('click', open);
            document.getElementById('name-32').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
            expect(sessionStorage.getItem(RETURN_KEY)).toBeNull();
            expect(history.scrollRestoration).toBe('auto');
        });

        test('a listing whose record another listing took gives the scroll back to the browser', () => {
            const stored = JSON.stringify({ url: 'https://example.test/other.html', productId: '33', offset: 140 });
            sessionStorage.setItem(RETURN_KEY, stored);
            history.scrollRestoration = 'manual';
            setNavigation('back_forward');
            uninstall = installListingRestore(document);
            expect(history.scrollRestoration).toBe('auto');
            expect(sessionStorage.getItem(RETURN_KEY)).toBe(stored);
        });

        test('a page restored from the back forward cache drops its record and gives the scroll back', () => {
            uninstall = installListingRestore(document);
            sessionStorage.setItem(RETURN_KEY, JSON.stringify({ url: location.href, productId: '33', offset: 140 }));
            history.scrollRestoration = 'manual';
            const event = new Event('pageshow');
            Object.defineProperty(event, 'persisted', { value: true });
            window.dispatchEvent(event);
            expect(sessionStorage.getItem(RETURN_KEY)).toBeNull();
            expect(history.scrollRestoration).toBe('auto');
        });

        test('a second install of the same document adds no second set of listeners', () => {
            uninstall = installListingRestore(document);
            expect(installListingRestore(document)).toBe(uninstall);
        });
    });

    describe('Load previous', () => {
        const tiles = () => document.querySelector('[data-hyperion-tiles]');
        const button = () => document.querySelector('[data-hyperion-load-previous-button]');
        // The answer for page 2: its tiles at the top of the list, the block above it out of band.
        const prepend = () => {
            document.getElementById('hyperion-load-previous').outerHTML = previous(2);
            insertFirst(tiles(), tile(13) + tile(14));
        };

        test('without browser anchoring the page scrolls by the distance the visible tile moved, once', () => {
            uninstall = installListingRestore(document);
            vi.spyOn(window, 'scrollY', 'get').mockReturnValue(900);
            rects.set(product(31), -150);
            rects.set(product(32), 40);
            const detail = { elt: button(), target: tiles(), shouldSwap: true, requestConfig: { path: '/hyperion/category/filter?id=3&p=2&append=prev' } };
            htmx('htmx:beforeSwap', tiles(), detail);
            prepend();
            // The inserted page pushed the tile down by its height.
            rects.set(product(32), 640);
            htmx('htmx:afterSwap', tiles(), detail);
            htmx('htmx:afterSwap', product(13), detail);
            expect(scrollTo).toHaveBeenCalledTimes(1);
            expect(scrollTo.mock.calls[0][0]).toMatchObject({ top: 1500, left: 0 });
        });

        // The shape htmx gives a swap event: `elt` is the element it is
        // dispatched on, the link that asked is in the request configuration.
        const swapDetail = (link) => ({ elt: tiles(), target: tiles(), shouldSwap: true, requestConfig: { elt: link, path: '/hyperion/category/filter?id=3&p=2&append=prev' } });

        test('the correction happens inside htmx:afterSwap, in the frame of the insertion, and counts the Load previous block too', () => {
            uninstall = installListingRestore(document);
            vi.spyOn(window, 'scrollY', 'get').mockReturnValue(40);
            rects.set(product(31), 300);
            const detail = swapDetail(button());
            htmx('htmx:beforeSwap', tiles(), detail);
            prepend();
            // 1200 px of tiles plus 8 px more of the out of band block above them.
            rects.set(product(31), 1508);
            const raf = vi.spyOn(window, 'requestAnimationFrame');
            htmx('htmx:afterSwap', document.getElementById('hyperion-load-previous'), detail);
            expect(scrollTo).toHaveBeenCalledTimes(1);
            expect(scrollTo.mock.calls[0][0]).toMatchObject({ top: 1248, left: 0, behavior: 'instant' });
            // Nothing of the correction waits for a frame: only the native anchoring comes back later.
            expect(raf).toHaveBeenCalledTimes(1);
        });

        test('native scroll anchoring is off from before the swap until the frame of the insertion is painted', () => {
            uninstall = installListingRestore(document);
            const frames = [];
            vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => { frames.push(callback); return frames.length; });
            const detail = swapDetail(button());
            htmx('htmx:beforeSwap', tiles(), detail);
            expect(document.documentElement.style.getPropertyValue('overflow-anchor')).toBe('none');
            prepend();
            htmx('htmx:afterSwap', tiles(), detail);
            expect(document.documentElement.style.getPropertyValue('overflow-anchor')).toBe('none');
            frames.shift()();
            expect(document.documentElement.style.getPropertyValue('overflow-anchor')).toBe('none');
            frames.shift()();
            expect(document.documentElement.style.getPropertyValue('overflow-anchor')).toBe('');
        });

        test('a prepend that is not swapped gives the anchoring back at the end of the request', () => {
            uninstall = installListingRestore(document);
            htmx('htmx:beforeSwap', tiles(), swapDetail(button()));
            htmx('htmx:afterRequest', button(), { elt: button() });
            expect(document.documentElement.style.getPropertyValue('overflow-anchor')).toBe('');
            htmx('htmx:afterSwap', tiles(), {});
            expect(scrollTo).not.toHaveBeenCalled();
        });

        test('when the browser anchored the scroll nothing more happens', () => {
            uninstall = installListingRestore(document);
            rects.set(product(31), 40);
            const detail = { elt: button(), target: tiles(), shouldSwap: true };
            htmx('htmx:beforeSwap', tiles(), detail);
            prepend();
            htmx('htmx:afterSwap', tiles(), detail);
            expect(scrollTo).not.toHaveBeenCalled();
        });

        test('a Load more answer is not anchored', () => {
            uninstall = installListingRestore(document);
            rects.set(product(31), 40);
            const detail = { elt: document.body, target: tiles(), shouldSwap: true, requestConfig: { path: '/f?p=4&append=1' } };
            htmx('htmx:beforeSwap', tiles(), detail);
            rects.set(product(31), 640);
            htmx('htmx:afterSwap', tiles(), detail);
            expect(scrollTo).not.toHaveBeenCalled();
        });

        test('after a Load previous the status line names the new range', () => {
            uninstall = installListingRestore(document);
            const detail = { elt: button(), target: tiles(), shouldSwap: true };
            htmx('htmx:beforeSwap', tiles(), detail);
            prepend();
            htmx('htmx:afterSwap', tiles(), detail);
            expect(document.querySelector('[data-hyperion-load-more-status]').textContent).toBe('Showing 13 to 36 of 96 products');
        });

        test('once page 1 is in the status line names the products from the start again', () => {
            document.body.innerHTML = page(2);
            uninstall = installListingRestore(document);
            const detail = { elt: button(), target: tiles(), shouldSwap: true };
            htmx('htmx:beforeSwap', tiles(), detail);
            document.getElementById('hyperion-load-previous').outerHTML = previous(1);
            insertFirst(tiles(), tile(1));
            htmx('htmx:afterSwap', tiles(), detail);
            expect(document.querySelector('[data-hyperion-load-more-status]').textContent).toBe('Showing 36 of 96 products');
        });

        test('a keyboard activation moves the focus to the next Load previous link', () => {
            uninstall = installListingRestore(document);
            const old = button();
            old.focus();
            old.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            htmx('htmx:beforeRequest', old, { elt: old });
            const detail = { elt: old, target: tiles(), shouldSwap: true };
            htmx('htmx:beforeSwap', tiles(), detail);
            prepend();
            htmx('htmx:afterSwap', tiles(), detail);
            expect(document.activeElement).toBe(button());
            expect(button()).not.toBe(old);
        });

        test('a keyboard activation that brings page 1 in moves the focus to its first product', () => {
            document.body.innerHTML = page(2);
            uninstall = installListingRestore(document);
            const old = button();
            old.focus();
            old.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            htmx('htmx:beforeRequest', old, { elt: old });
            const detail = { elt: old, target: tiles(), shouldSwap: true };
            htmx('htmx:beforeSwap', tiles(), detail);
            document.getElementById('hyperion-load-previous').outerHTML = previous(1);
            insertFirst(tiles(), tile(1) + tile(2));
            htmx('htmx:afterSwap', tiles(), detail);
            expect(document.activeElement).toBe(document.getElementById('name-1'));
        });

        test('a pointer activation leaves the focus alone', () => {
            uninstall = installListingRestore(document);
            const old = button();
            old.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
            old.focus();
            htmx('htmx:beforeRequest', old, { elt: old });
            const detail = { elt: old, target: tiles(), shouldSwap: true };
            htmx('htmx:beforeSwap', tiles(), detail);
            prepend();
            htmx('htmx:afterSwap', tiles(), detail);
            expect(document.activeElement).not.toBe(button());
        });
    });

    describe('the status line of a Load more answer', () => {
        const oob = (target) => {
            const fragment = document.createDocumentFragment();
            const holder = document.createElement('div');
            holder.innerHTML = foot({ last: 48, oob: true });
            fragment.append(...holder.childNodes);
            htmx('htmx:oobBeforeSwap', target, { target, fragment, shouldSwap: true });
            return fragment.querySelector('[data-hyperion-load-more-status]').textContent;
        };

        test('names the range before it is inserted when earlier pages are missing', () => {
            uninstall = installListingRestore(document);
            expect(oob(document.getElementById('hyperion-load-more'))).toBe('Showing 25 to 48 of 96 products');
        });

        test('keeps the server text when the grid starts at page 1', () => {
            document.body.innerHTML = page(1);
            uninstall = installListingRestore(document);
            expect(oob(document.getElementById('hyperion-load-more'))).toBe('Showing 48 of 96 products');
        });
    });

    describe('templates', () => {
        const loadMore = read('Magento_Catalog/templates/product/list/load-more.phtml');
        const list = read('Magento_Catalog/templates/product/list.phtml');
        const previousPart = loadMore.slice(loadMore.indexOf('id="hyperion-load-previous"'), loadMore.indexOf('id="hyperion-load-more"'));

        test('the Load previous link reacts to a click only and inserts before the tiles', () => {
            expect(previousPart).toContain('hx-trigger="click"');
            expect(previousPart).not.toContain('intersect');
            expect(previousPart).toContain('hx-swap="afterbegin"');
            expect(loadMore).toContain('$listing->getPrependFragmentUrl($list, $previous)');
            expect(previousPart).toContain("__('Load previous products')");
            expect(previousPart).not.toContain('hx-push-url');
        });

        test('the busy label of Load previous keeps the size and place of the link', () => {
            expect(previousPart).toContain('inline-grid place-items-center');
            expect(previousPart).toContain('[grid-area:1/1] group-[.htmx-request]:invisible');
            expect(previousPart).toContain('invisible [grid-area:1/1] group-[.htmx-request]:visible');
            expect(previousPart).not.toMatch(/group-\[\.htmx-request\]:(?:hidden|inline)\b/);
        });

        test('the list prints the Load previous block before the tiles list', () => {
            const before = list.indexOf("$loadPart('previous')");
            expect(before).toBeGreaterThan(-1);
            expect(before).toBeLessThan(list.indexOf('data-hyperion-tiles'));
        });

        test('the foot carries what the status line needs to name a range', () => {
            for (const attr of ['data-hyperion-load-more-last', 'data-hyperion-load-more-total', 'data-hyperion-load-more-text', 'data-hyperion-load-more-range']) {
                expect(loadMore).toContain(attr);
            }
        });
    });
});
