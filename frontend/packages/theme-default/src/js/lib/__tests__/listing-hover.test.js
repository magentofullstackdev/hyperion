// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { installListing } from '../listing.js';

const tile = ({ hover = true, picture = true } = {}) => `
<ul data-hyperion-tiles><li>
<article data-hyperion-tile data-product-id="5">
  <div class="relative"><a href="/p5.html" tabindex="-1" aria-hidden="true">
    ${picture ? '<picture><source type="image/avif" srcset="/a-240.avif 240w, /a-400.avif 400w"><source type="image/webp" srcset="/a-240.webp 240w, /a-400.webp 400w">' : ''}
    <img src="/a-400.jpg" srcset="/a-240.jpg 240w, /a-400.jpg 400w" sizes="45vw" data-tile-image alt="P5"
      ${hover ? 'data-hover-src="/b-400.jpg" data-hover-srcset="/b-240.jpg 240w, /b-400.jpg 400w"' : ''}>
    ${picture ? '</picture>' : ''}
  </a></div>
  <div class="body"><h2><a href="/p5.html" id="name">P5</a></h2>
    <ul><li><a href="/p5.html#93=50" data-hyperion-tile-color data-image="/red-400.jpg" id="red">red</a></li>
        <li><a href="/p5.html#93=51" data-hyperion-tile-color id="plain">plain</a></li></ul>
  </div>
</article></li></ul>
<p id="outside">outside</p>`;

// An Image whose load the test completes by hand.
const images = [];
class FakeImage {
    constructor() {
        this.onload = null;
        this.onerror = null;
        images.push(this);
    }

    set src(value) { this._src = value; }

    get src() { return this._src; }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const loadAll = async () => {
    images.forEach((image) => image.onload?.());
    await flush();
};

const pointer = (type, target, relatedTarget = null, pointerType = 'mouse') =>
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType, relatedTarget }));
const enter = (target, from) => pointer('pointerover', target, from);
const leave = (from, to) => pointer('pointerout', from, to);

const setFinePointer = (fine) => {
    window.matchMedia = (query) => ({
        matches: query.includes('pointer: fine') ? fine : false,
        media: query,
        addEventListener() {},
        removeEventListener() {},
    });
};

describe('listing tile hover', () => {
    const originalMatchMedia = window.matchMedia;
    const originalImage = window.Image;

    beforeAll(() => {
        installListing(document);
    });

    beforeEach(() => {
        images.length = 0;
        window.Image = FakeImage;
        setFinePointer(true);
        document.body.innerHTML = tile();
    });

    afterEach(() => {
        window.Image = originalImage;
        window.matchMedia = originalMatchMedia;
        document.body.innerHTML = '';
    });

    const img = () => document.querySelector('[data-tile-image]');
    const sources = () => document.querySelectorAll('picture source');
    const name = () => document.getElementById('name');
    const outside = () => document.getElementById('outside');

    test('no image is requested before a hover', () => {
        expect(images).toHaveLength(0);
    });

    test('the second image shows once loaded, with its srcset, and the sources step aside', async () => {
        enter(name(), outside());
        expect(images).toHaveLength(1);
        expect(images[0].src).toBe('/b-400.jpg');
        expect(images[0].srcset).toBe('/b-240.jpg 240w, /b-400.jpg 400w');
        expect(img().getAttribute('src')).toBe('/a-400.jpg');
        await loadAll();
        expect(img().getAttribute('src')).toBe('/b-400.jpg');
        expect(img().getAttribute('srcset')).toBe('/b-240.jpg 240w, /b-400.jpg 400w');
        expect(sources()).toHaveLength(0);
    });

    test('leaving the tile brings back the default image and its sources', async () => {
        enter(name(), outside());
        await loadAll();
        leave(name(), outside());
        expect(img().getAttribute('src')).toBe('/a-400.jpg');
        expect(img().getAttribute('srcset')).toBe('/a-240.jpg 240w, /a-400.jpg 400w');
        expect(Array.from(sources(), (s) => s.getAttribute('type'))).toEqual(['image/avif', 'image/webp']);
        expect(sources()[1].nextElementSibling).toBe(img());
    });

    test('an image that loads after the pointer left is not shown', async () => {
        enter(name(), outside());
        leave(name(), outside());
        await loadAll();
        expect(img().getAttribute('src')).toBe('/a-400.jpg');
        expect(sources()).toHaveLength(2);
    });

    test('a second hover asks for the image once', async () => {
        // A URL no earlier test loaded: the loaded images are kept for the document.
        img().setAttribute('data-hover-src', '/c-400.jpg');
        img().setAttribute('data-hover-srcset', '/c-240.jpg 240w, /c-400.jpg 400w');
        enter(name(), outside());
        await loadAll();
        leave(name(), outside());
        enter(name(), outside());
        await flush();
        expect(images).toHaveLength(1);
        expect(img().getAttribute('src')).toBe('/c-400.jpg');
    });

    test('a color dot shows its variant image and the tile image comes back when the pointer leaves it', async () => {
        enter(name(), outside());
        await loadAll();
        const red = document.getElementById('red');
        enter(red, name());
        await loadAll();
        expect(img().getAttribute('src')).toBe('/red-400.jpg');
        expect(img().hasAttribute('srcset')).toBe(false);
        expect(sources()).toHaveLength(0);
        enter(name(), red);
        await flush();
        expect(img().getAttribute('src')).toBe('/b-400.jpg');
        leave(name(), outside());
        expect(img().getAttribute('src')).toBe('/a-400.jpg');
        expect(sources()).toHaveLength(2);
    });

    test('a dot without a variant image keeps the image the tile shows', async () => {
        enter(name(), outside());
        await loadAll();
        enter(document.getElementById('plain'), name());
        await flush();
        expect(img().getAttribute('src')).toBe('/b-400.jpg');
    });

    test('a tile without a second image only swaps for its dots', async () => {
        document.body.innerHTML = tile({ hover: false, picture: false });
        enter(name(), outside());
        expect(images).toHaveLength(0);
        enter(document.getElementById('red'), name());
        await loadAll();
        expect(img().getAttribute('src')).toBe('/red-400.jpg');
        leave(document.getElementById('red'), outside());
        expect(img().getAttribute('src')).toBe('/a-400.jpg');
        expect(img().getAttribute('srcset')).toBe('/a-240.jpg 240w, /a-400.jpg 400w');
    });

    test('a touch or a coarse pointer never swaps', async () => {
        pointer('pointerover', name(), outside(), 'touch');
        setFinePointer(false);
        enter(name(), outside());
        await loadAll();
        expect(images).toHaveLength(0);
        expect(img().getAttribute('src')).toBe('/a-400.jpg');
    });

    test('an image another script changed meanwhile is left as it is', async () => {
        enter(name(), outside());
        await loadAll();
        img().setAttribute('src', '/variant.jpg');
        leave(name(), outside());
        expect(img().getAttribute('src')).toBe('/variant.jpg');
    });
});
