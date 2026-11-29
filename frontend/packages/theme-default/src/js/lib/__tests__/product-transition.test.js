// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const NAME = 'hyperion-product-image';

const tile = (id) => `
<li><article data-hyperion-tile data-product-id="${id}">
  <a href="/product-${id}.html" data-link="image-${id}"><img data-tile-image data-id="${id}" src="/i${id}.jpg" width="400" height="500" alt=""></a>
  <h3><a href="/product-${id}.html" data-link="name-${id}">Product ${id}</a></h3>
</article></li>`;

const markup = `<ul data-hyperion-tiles>${tile(1)}${tile(2)}</ul><a href="/elsewhere.html" id="elsewhere">x</a>`;

const image = (id) => document.querySelector(`img[data-id="${id}"]`);
const link = (name) => document.querySelector(`[data-link="${name}"]`);
const named = () => Array.from(document.querySelectorAll('*')).filter((el) => el.style?.getPropertyValue('view-transition-name') === NAME);

const click = (element, init = {}) => element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init }));

const transition = () => {
    let settle;
    const finished = new Promise((resolve) => { settle = resolve; });
    return { finished, settle };
};

const pageswap = (url, viewTransition = transition()) => {
    const event = new Event('pageswap');
    Object.assign(event, {
        viewTransition,
        activation: url === null ? null : { entry: { url: new URL(url, location.href).href } },
    });
    window.dispatchEvent(event);
    return viewTransition;
};

const inViewport = (element, top = 100) => {
    element.getBoundingClientRect = () => ({ top, bottom: top + 300, left: 0, right: 240, width: 240, height: 300 });
};

// Every test gets a fresh module, so the once-per-document guard of the
// install starts empty.
const load = async () => (await import('../product-transition.js')).installProductTransition;

let listeners = [];
const realAdd = window.addEventListener.bind(window);
// The test document does not follow the links it clicks.
const stay = (event) => event.preventDefault();

describe('product-transition', () => {
    beforeEach(() => {
        vi.resetModules();
        listeners = [];
        window.addEventListener = (type, listener, options) => {
            listeners.push([type, listener, options]);
            realAdd(type, listener, options);
        };
        window.onpageswap = null;
        document.body.className = 'hyperion-vt-product';
        document.body.innerHTML = markup;
        inViewport(image(1));
        inViewport(image(2), 500);
        window.matchMedia = vi.fn(() => ({ matches: false }));
        realAdd('click', stay);
    });

    afterEach(() => {
        for (const [type, listener, options] of listeners) window.removeEventListener(type, listener, options);
        window.addEventListener = realAdd;
        window.removeEventListener('click', stay);
        delete window.onpageswap;
        vi.useRealTimers();
        document.body.className = '';
        document.body.innerHTML = '';
    });

    test('names only the image of the activated tile for its navigation and clears it when the transition finishes', async () => {
        (await load())(document);
        click(link('name-1'));
        const vt = pageswap('/product-1.html');
        expect(named()).toEqual([image(1)]);
        vt.settle();
        await vt.finished;
        await Promise.resolve();
        expect(named()).toEqual([]);
    });

    test('a navigation to another URL than the activated tile names nothing', async () => {
        (await load())(document);
        click(link('image-1'));
        pageswap('/product-2.html');
        expect(named()).toEqual([]);
    });

    test('a navigation without a transition or without an activation entry names nothing', async () => {
        (await load())(document);
        click(link('image-1'));
        pageswap('/product-1.html', null);
        expect(named()).toEqual([]);
        click(link('image-1'));
        pageswap(null);
        expect(named()).toEqual([]);
    });

    test('a click older than two seconds is forgotten', async () => {
        vi.useFakeTimers();
        (await load())(document);
        click(link('image-1'));
        vi.advanceTimersByTime(2001);
        pageswap('/product-1.html');
        expect(named()).toEqual([]);
    });

    test('a click with a modifier, or a link that opens elsewhere, is not recorded', async () => {
        (await load())(document);
        click(link('image-1'), { ctrlKey: true });
        pageswap('/product-1.html');
        expect(named()).toEqual([]);
        link('image-1').target = '_blank';
        click(link('image-1'));
        pageswap('/product-1.html');
        expect(named()).toEqual([]);
    });

    test('a link outside the tiles is not recorded', async () => {
        (await load())(document);
        click(document.getElementById('elsewhere'));
        pageswap('/elsewhere.html');
        expect(named()).toEqual([]);
    });

    test('a tile image outside the viewport is not named', async () => {
        (await load())(document);
        inViewport(image(1), -400);
        click(link('name-1'));
        pageswap('/product-1.html');
        expect(named()).toEqual([]);
    });

    test('an open modal dialog (the quick add) leaves the tile unnamed', async () => {
        (await load())(document);
        const dialog = document.createElement('dialog');
        document.body.append(dialog);
        const query = document.querySelector.bind(document);
        document.querySelector = (selector) => (selector === 'dialog:modal' ? dialog : query(selector));
        try {
            click(link('name-1'));
            pageswap('/product-1.html');
            expect(named()).toEqual([]);
        } finally {
            delete document.querySelector;
        }
    });

    test('pagehide removes the name', async () => {
        (await load())(document);
        click(link('name-1'));
        pageswap('/product-1.html');
        expect(named()).toEqual([image(1)]);
        window.dispatchEvent(new Event('pagehide'));
        expect(named()).toEqual([]);
    });

    test('a page restored from the back/forward cache carries no named tile and no remembered click', async () => {
        (await load())(document);
        click(link('name-1'));
        pageswap('/product-1.html');
        const shown = new Event('pageshow');
        Object.assign(shown, { persisted: true });
        window.dispatchEvent(shown);
        expect(named()).toEqual([]);
        pageswap('/product-1.html');
        expect(named()).toEqual([]);
    });

    test('a second navigation names the new tile only', async () => {
        (await load())(document);
        click(link('name-1'));
        pageswap('/product-1.html');
        inViewport(image(2), 200);
        click(link('name-2'));
        pageswap('/product-2.html');
        expect(named()).toEqual([image(2)]);
    });

    test('a product main image named by the style sheet gives the name up while a tile carries it', async () => {
        const main = document.createElement('img');
        main.setAttribute('data-hyperion-gallery-main', '');
        document.body.prepend(main);
        (await load())(document);
        click(link('name-1'));
        pageswap('/product-1.html');
        expect(main.style.getPropertyValue('view-transition-name')).toBe('none');
        window.dispatchEvent(new Event('pagehide'));
        expect(main.style.getPropertyValue('view-transition-name')).toBe('');
    });

    test('with the setting off nothing is installed', async () => {
        document.body.className = '';
        (await load())(document);
        expect(listeners).toEqual([]);
        click(link('name-1'));
        pageswap('/product-1.html');
        expect(named()).toEqual([]);
    });

    test('under reduced motion nothing is installed', async () => {
        window.matchMedia = vi.fn(() => ({ matches: true }));
        (await load())(document);
        expect(listeners).toEqual([]);
    });

    test('a browser without cross-document view transitions installs nothing', async () => {
        delete window.onpageswap;
        (await load())(document);
        expect(listeners).toEqual([]);
    });

    test('reduced motion asked after the install skips the name', async () => {
        (await load())(document);
        click(link('name-1'));
        window.matchMedia = vi.fn(() => ({ matches: true }));
        pageswap('/product-1.html');
        expect(named()).toEqual([]);
    });

    test('installing twice listens once', async () => {
        const install = await load();
        install(document);
        install(document);
        expect(listeners.filter(([type]) => type === 'pageswap')).toHaveLength(1);
    });
});

describe('the product image rule of the motion sheet', () => {
    const css = readFileSync(resolve(here, '../../../css/source/_motion.css'), 'utf8');
    const noPreference = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference)'), css.indexOf('@media (prefers-reduced-motion: reduce)'));

    test('the main image is named only under the body class and without reduced motion', () => {
        expect(noPreference).toMatch(/\.hyperion-vt-product img\[data-hyperion-gallery-main\]\s*\{\s*view-transition-name: hyperion-product-image;/);
        expect(css.match(/view-transition-name: hyperion-product-image/g)).toHaveLength(1);
    });

    test('the shared image runs on the slow token and covers its box', () => {
        expect(noPreference).toMatch(/::view-transition-group\(hyperion-product-image\)\s*\{\s*animation-duration: var\(--hyperion-motion-slow\);\s*animation-timing-function: var\(--hyperion-ease-out\);/);
        expect(noPreference).toMatch(/::view-transition-old\(hyperion-product-image\),\s*::view-transition-new\(hyperion-product-image\)\s*\{\s*height: 100%;\s*object-fit: cover;/);
    });

    test('no tile is named by the style sheet', () => {
        expect(css).not.toMatch(/data-tile-image[^{]*\{[^}]*view-transition-name/);
    });
});
