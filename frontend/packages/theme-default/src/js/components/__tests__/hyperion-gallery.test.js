// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// @vitest-environment jsdom
//
// jsdom, not happy-dom: the video slide mounts an <iframe>, which happy-dom
// tries to load.
import { describe, test, expect, beforeEach, afterEach, onTestFinished, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../hyperion-gallery.js';
import '../hyperion-swatches.js';
import { HyperionGallery, lightboxDuration } from '../gallery.js';
import { reducedMotion } from '../../lib/motion-styles.js';
import { mount } from './helpers.js';

const lightboxes = vi.hoisted(() => []);

vi.mock('photoswipe/lightbox', () => ({
    default: class FakeLightbox {
        constructor(options) {
            this.options = options;
            this.listeners = {};
            lightboxes.push(this);
        }

        on(name, fn) {
            (this.listeners[name] ||= []).push(fn);
        }

        emit(name, payload) {
            (this.listeners[name] || []).forEach((fn) => fn(payload));
        }

        init() {}

        loadAndOpen(index) {
            this.openedAt = index;
            this.pswp = {
                close: () => {
                    this.emit('close');
                    this.pswp = undefined;
                    this.emit('destroy');
                },
            };
            this.emit('beforeOpen');
            return true;
        }

        destroy() {
            this.destroyed = true;
        }
    },
}));
vi.mock('photoswipe', () => ({ default: class FakePhotoSwipe {} }));
vi.mock('photoswipe/style.css', () => ({}));

const sources = (name, { avif = true, webp = true } = {}) => [400, 600, 800, 1200].map((w) => ({
    w,
    url: `/${name}-${w}.jpg`,
    webp: webp ? `/${name}-${w}.webp` : '',
    avif: avif && w !== 400 ? `/${name}-${w}.avif` : '',
}));

const images = [
    { thumb: '/t1.jpg', img: '/i1.jpg', full: '/f1.jpg', label: 'Front', isMain: true, position: 1, sources: sources('a'), fullW: 1200, fullH: 1500 },
    { thumb: '/t2.jpg', img: '/i2.jpg', full: '/f2.jpg', label: 'Video poster', position: 2, type: 'video', videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', videoTitle: 'How it works', sources: [] },
    { thumb: '/t3.jpg', img: '/i3.jpg', full: '/f3.jpg', label: 'Back', position: 3, sources: sources('c'), fullW: null, fullH: null },
];
const stills = [images[0], images[2]];

const SIZES = '(min-width: 1024px) 40vw, 100vw';

/** The server markup of the product template: the picture of the first image and the skeleton. */
function serverMarkup(el, { picture = true } = {}) {
    const img = document.createElement('img');
    img.setAttribute('src', '/a-800.jpg');
    img.setAttribute('srcset', '/a-400.jpg 400w, /a-800.jpg 800w');
    img.setAttribute('sizes', SIZES);
    img.setAttribute('width', '800');
    img.setAttribute('height', '1000');
    img.setAttribute('slot', 'main');
    img.setAttribute('data-hyperion-gallery-main', '');
    let main = img;
    if (picture) {
        main = document.createElement('picture');
        const source = document.createElement('source');
        source.setAttribute('type', 'image/avif');
        source.setAttribute('srcset', '/a-800.avif 800w');
        main.append(source, img);
    }
    const skeleton = document.createElement('div');
    skeleton.setAttribute('data-hyperion-gallery-skeleton', '');
    el.append(main, skeleton);
    return { main, img, skeleton };
}

function gallery(list = images, { productId = '42', server = true, picture = true } = {}) {
    const el = document.createElement('hyperion-gallery');
    el.setAttribute('alt', 'Joust Duffle Bag');
    if (productId) el.setAttribute('product-id', productId);
    el.setAttribute('images', JSON.stringify(list));
    const markup = server ? serverMarkup(el, { picture }) : {};
    return { el, ...markup };
}

const sr = (el) => el.shadowRoot;
const slides = (el) => sr(el).querySelectorAll('[part="slide"]');
const thumbs = (el) => sr(el).querySelectorAll('[part="thumb"]');
const stage = (el) => sr(el).querySelector('[part="main"]');
const track = (el) => sr(el).querySelector('[part="track"]');
const status = (el) => sr(el).querySelector('[part="status"]')?.textContent.trim();
const selected = (el) => [...thumbs(el)].findIndex((thumb) => thumb.getAttribute('aria-selected') === 'true');
const key = (target, name) => target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, composed: true, cancelable: true }));
const flush = async (rounds = 6) => {
    for (let i = 0; i < rounds; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};
const update = (detail) => document.dispatchEvent(new CustomEvent('hyperion:gallery-update', { bubbles: true, composed: true, detail }));
const pointer = (type, x, y, pointerType = 'mouse') => {
    const event = new MouseEvent(type, { clientX: x, clientY: y, bubbles: false, cancelable: true });
    Object.assign(event, { pointerType });
    return event;
};

beforeEach(() => {
    document.body.innerHTML = '';
    lightboxes.length = 0;
});

afterEach(() => {
    // A lightbox a test left open closes, and the history step it removes is
    // consumed, so its listener does not take the next test's events.
    const back = vi.spyOn(history, 'back').mockImplementation(() => {});
    for (const lightbox of lightboxes) {
        if (!lightbox.pswp) continue;
        lightbox.pswp.close();
        if (back.mock.calls.length) window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
        back.mockClear();
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('<hyperion-gallery> adopts the server image', () => {
    test('the first slide renders the main slot and the server picture is slotted, not replaced', async () => {
        const { el, main, img } = gallery();
        await mount(el);
        expect(main.getAttribute('slot')).toBe('main');
        const first = slides(el)[0];
        const slot = first.querySelector('slot[name="main"]');
        expect(slot).not.toBeNull();
        expect(slot.assignedElements()).toEqual([main]);
        expect(first.querySelector('[part="main-image"]')).toBeNull();
        expect(el.querySelector('[data-hyperion-gallery-main]')).toBe(img);
        expect(img.getAttribute('src')).toBe('/a-800.jpg');
    });

    test('a bare server image keeps its own slot', async () => {
        const { el, img } = gallery(images, { picture: false });
        await mount(el);
        expect(slides(el)[0].querySelector('slot[name="main"]').assignedElements()).toEqual([img]);
    });

    test('the stage ratio comes from the server image size and the slides reuse its sizes', async () => {
        const { el } = gallery();
        await mount(el);
        expect(el.style.getPropertyValue('--hg-ratio')).toBe('800 / 1000');
        // The third slide gets its sources once it is a neighbor of the active one.
        key(track(el), 'ArrowRight');
        await el.updateComplete;
        const third = slides(el)[2].querySelector('[part="main-image"]');
        expect(third.getAttribute('sizes')).toBe(SIZES);
        expect(third.getAttribute('srcset')).toBe('/c-400.jpg 400w, /c-600.jpg 600w, /c-800.jpg 800w, /c-1200.jpg 1200w');
        expect(third.getAttribute('src')).toBe('/c-800.jpg');
        expect(third.getAttribute('loading')).toBe('lazy');
        const avif = slides(el)[2].querySelector('source[type="image/avif"]');
        expect(avif.getAttribute('srcset')).toBe('/c-600.avif 600w, /c-800.avif 800w, /c-1200.avif 1200w');
        expect(avif.getAttribute('sizes')).toBe(SIZES);
    });

    test('without a server image the first slide is a shadow picture loaded eagerly', async () => {
        const { el } = gallery(stills, { server: false });
        await mount(el);
        const first = slides(el)[0];
        expect(first.querySelector('slot')).toBeNull();
        const img = first.querySelector('[part="main-image"]');
        expect(img.getAttribute('loading')).toBe('eager');
        expect(img.getAttribute('srcset')).toContain('/a-1200.jpg 1200w');
    });

    test('an entry without stage candidates renders its medium image with its companions', async () => {
        const { el } = gallery([images[0], { thumb: '/t9.jpg', img: '/i9.jpg', full: '/f9.jpg', imgWebp: '/i9.webp' }]);
        await mount(el);
        const second = slides(el)[1];
        const img = second.querySelector('[part="main-image"]');
        expect(img.getAttribute('src')).toBe('/i9.jpg');
        expect(img.hasAttribute('srcset')).toBe(false);
        expect(second.querySelector('source[type="image/webp"]').getAttribute('srcset')).toBe('/i9.webp');
        expect(second.querySelector('source[type="image/avif"]')).toBeNull();
    });

    test('without images the server markup stays as it is', async () => {
        const { el, main } = gallery([]);
        await mount(el);
        expect(sr(el).querySelector('slot[name="main"]').assignedElements()).toEqual([main]);
        expect(sr(el).querySelector('[part="main"]')).toBeNull();
    });
});

describe('<hyperion-gallery> variant images', () => {
    const variant = [{ thumb: '/vt.jpg', img: '/vi.jpg', full: '/vf.jpg', caption: 'Red' }, { thumb: '/vt2.jpg', img: '/vi2.jpg', full: '/vf2.jpg' }];

    test('an update for its product replaces the slides; the first one is then a shadow picture', async () => {
        const { el } = gallery(stills);
        await mount(el);
        update({ productId: 42, images: variant });
        await el.updateComplete;
        expect(slides(el)).toHaveLength(2);
        expect(slides(el)[0].querySelector('slot')).toBeNull();
        expect(slides(el)[0].querySelector('[part="main-image"]').getAttribute('src')).toBe('/vi.jpg');
        update({ productId: 42, images: [] });
        await el.updateComplete;
        expect(slides(el)[0].querySelector('slot[name="main"]')).not.toBeNull();
    });

    test('an update for another product id is ignored', async () => {
        const { el } = gallery(stills);
        await mount(el);
        update({ productId: 7, images: variant });
        update({ productId: null, images: variant });
        await el.updateComplete;
        expect(slides(el)[0].querySelector('slot[name="main"]')).not.toBeNull();
        expect(thumbs(el)[0].getAttribute('aria-label')).toBe('Front');
    });

    test('a gallery without a product id accepts every update', async () => {
        const { el } = gallery(stills, { productId: '' });
        await mount(el);
        update({ productId: 7, images: variant });
        await el.updateComplete;
        expect(slides(el)[0].querySelector('[part="main-image"]').getAttribute('src')).toBe('/vi.jpg');
    });

    test('a variant change closes an open lightbox first', async () => {
        const { el } = gallery(stills);
        await mount(el);
        stage(el).querySelector('[part="expand-button"]').click();
        await flush();
        expect(lightboxes[0].pswp).toBeDefined();
        const back = vi.spyOn(history, 'back').mockImplementation(() => {});
        update({ productId: 42, images: variant });
        expect(lightboxes[0].pswp).toBeUndefined();
        expect(back).toHaveBeenCalledTimes(1);
        // The step our history.back() removes.
        window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    });

    test('an update that resolves to the base set while it is shown keeps the active slide and the track', async () => {
        const scroll = vi.fn();
        Element.prototype.scrollTo = scroll;
        onTestFinished(() => {
            delete Element.prototype.scrollTo;
        });
        const { el } = gallery();
        await mount(el);
        key(track(el), 'End');
        await el.updateComplete;
        scroll.mockClear();
        // A pick of a variant without images of its own, then the base list sent as such.
        update({ productId: 42, images: [] });
        update({ productId: 42, images: JSON.parse(JSON.stringify(images)) });
        await el.updateComplete;
        expect(selected(el)).toBe(2);
        expect(status(el)).toBe('Image 3 of 3');
        expect(scroll).not.toHaveBeenCalled();
        expect(slides(el)[0].querySelector('slot[name="main"]')).not.toBeNull();
    });

    test('another option of the same variant images keeps the photo the shopper looks at', async () => {
        const { el } = gallery(stills);
        await mount(el);
        update({ productId: 42, images: variant });
        await el.updateComplete;
        key(track(el), 'ArrowRight');
        await el.updateComplete;
        expect(selected(el)).toBe(1);
        update({ productId: 42, images: variant.map((image) => ({ ...image })) });
        await el.updateComplete;
        expect(selected(el)).toBe(1);
        expect(slides(el)[1].querySelector('[part="main-image"]').getAttribute('src')).toBe('/vi2.jpg');
    });

    test('a different set starts from its first slide and scrolls the track there at once', async () => {
        const scroll = vi.fn();
        Element.prototype.scrollTo = scroll;
        onTestFinished(() => {
            delete Element.prototype.scrollTo;
        });
        const { el } = gallery(stills);
        await mount(el);
        update({ productId: 42, images: variant });
        await el.updateComplete;
        key(track(el), 'ArrowRight');
        await el.updateComplete;
        scroll.mockClear();
        update({ productId: 42, images: [] });
        await el.updateComplete;
        expect(selected(el)).toBe(0);
        expect(scroll).toHaveBeenCalledTimes(1);
        expect(scroll.mock.contexts[0]).toBe(track(el));
        expect(scroll.mock.calls[0][0]).toMatchObject({ behavior: 'auto' });
    });
});

describe('<hyperion-gallery> selection made before it connects', () => {
    const variant = [{ thumb: '/vt.jpg', img: '/vi.jpg', full: '/vf.jpg' }, { thumb: '/vt2.jpg', img: '/vi2.jpg', full: '/vf2.jpg' }];

    /** Swatches defined first: they answer the request of the gallery with their update. */
    const answer = (images) => {
        const requests = [];
        const listener = (event) => {
            requests.push(event.detail);
            update({ productId: 42, images });
        };
        document.addEventListener('hyperion:gallery-request', listener);
        onTestFinished(() => document.removeEventListener('hyperion:gallery-request', listener));
        return requests;
    };

    test('it asks at connect and shows the variant set it is answered with', async () => {
        const requests = answer(variant);
        const { el } = gallery(stills);
        await mount(el);
        expect(requests).toEqual([{ productId: 42 }]);
        expect(slides(el)).toHaveLength(2);
        expect(slides(el)[0].querySelector('slot')).toBeNull();
        expect(slides(el)[0].querySelector('[part="main-image"]').getAttribute('src')).toBe('/vi.jpg');
        expect(selected(el)).toBe(0);
    });

    test('swatches that preselected a variant before the gallery connected hand it their images', async () => {
        const swatches = document.createElement('hyperion-swatches');
        swatches.setAttribute('config', JSON.stringify({
            productId: '42',
            attributes: { 93: { id: '93', code: 'color', label: 'Color', options: [{ id: '1', label: 'Red', products: ['51'] }, { id: '2', label: 'Blue', products: ['52'] }] } },
            optionPrices: { 51: { finalPrice: { amount: 10 } }, 52: { finalPrice: { amount: 10 } } },
            images: { 52: [{ img: '/blue.jpg', full: '/blue-full.jpg', isMain: true }, { img: '/blue-back.jpg' }] },
            defaultValues: { 93: '2' },
        }));
        await mount(swatches);
        const { el } = gallery(stills);
        await mount(el);
        expect([...slides(el)].map((slide) => slide.querySelector('[part="main-image"]')?.getAttribute('src'))).toEqual(['/blue.jpg', '/blue-back.jpg']);
    });

    test('an answer that is the base set keeps the server image', async () => {
        answer(JSON.parse(JSON.stringify(stills)));
        const { el, main } = gallery(stills);
        await mount(el);
        expect(slides(el)[0].querySelector('slot[name="main"]').assignedElements()).toEqual([main]);
    });

    test('a gallery moved in the page keeps the slide the shopper chose', async () => {
        const { el } = gallery(stills);
        await mount(el);
        update({ productId: 42, images: variant });
        await el.updateComplete;
        key(track(el), 'ArrowRight');
        await el.updateComplete;
        answer(variant);
        document.body.append(document.createElement('div'), el);
        await el.updateComplete;
        expect(selected(el)).toBe(1);
    });
});

describe('<hyperion-gallery> navigation', () => {
    test('the scroll track is the one named tab stop of the slides', async () => {
        const { el } = gallery();
        el.setAttribute('roledescription-label', 'carosello');
        await mount(el);
        expect(track(el).getAttribute('tabindex')).toBe('0');
        expect(track(el).getAttribute('role')).toBe('group');
        expect(track(el).getAttribute('aria-roledescription')).toBe('carosello');
        expect(track(el).getAttribute('aria-label')).toBe('Product image gallery');
        // The stage around it is no second stop and no second group.
        expect(stage(el).hasAttribute('tabindex')).toBe(false);
        expect(stage(el).hasAttribute('role')).toBe(false);
        expect(stage(el).hasAttribute('aria-label')).toBe(false);
        // Arrows on the expand button leave the slide alone.
        key(stage(el).querySelector('[part="expand-button"]'), 'ArrowRight');
        await el.updateComplete;
        expect(selected(el)).toBe(0);
    });

    test('two images: the track is reachable by keyboard and its arrows move it', async () => {
        const { el } = gallery(stills);
        await mount(el);
        expect(track(el).getAttribute('tabindex')).toBe('0');
        track(el).focus();
        expect(sr(el).activeElement).toBe(track(el));
        const right = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, composed: true, cancelable: true });
        track(el).dispatchEvent(right);
        expect(right.defaultPrevented).toBe(true);
        await el.updateComplete;
        expect(selected(el)).toBe(1);
        expect(status(el)).toBe('Image 2 of 2');
    });

    test('arrows on the track change the slide and the position text, Home and End jump', async () => {
        const { el } = gallery();
        await mount(el);
        expect(status(el)).toBe('Image 1 of 3');
        key(track(el), 'ArrowRight');
        await el.updateComplete;
        expect(selected(el)).toBe(1);
        expect(status(el)).toBe('Image 2 of 3');
        key(track(el), 'End');
        await el.updateComplete;
        expect(selected(el)).toBe(2);
        key(track(el), 'ArrowRight');
        await el.updateComplete;
        expect(selected(el)).toBe(2);
        key(track(el), 'Home');
        await el.updateComplete;
        expect(selected(el)).toBe(0);
        key(track(el), 'ArrowLeft');
        await el.updateComplete;
        expect(selected(el)).toBe(0);
    });

    test('the thumbnails are tabs with a roving tabindex; arrows move the focus and the selection once', async () => {
        const { el } = gallery();
        await mount(el);
        expect(sr(el).querySelector('[part="thumbs"]').getAttribute('role')).toBe('tablist');
        expect([...thumbs(el)].map((thumb) => thumb.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
        thumbs(el)[0].focus();
        key(thumbs(el)[0], 'ArrowRight');
        await el.updateComplete;
        await el.updateComplete;
        expect(selected(el)).toBe(1);
        expect([...thumbs(el)].map((thumb) => thumb.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
        expect(sr(el).activeElement).toBe(thumbs(el)[1]);
        expect(thumbs(el)[1].getAttribute('aria-controls')).toBe(slides(el)[1].id);
    });

    test('a thumbnail click scrolls the track to its slide, never the page', async () => {
        const scroll = vi.fn();
        const intoView = vi.fn();
        Element.prototype.scrollIntoView = intoView;
        Element.prototype.scrollTo = scroll;
        try {
            const { el } = gallery();
            await mount(el);
            vi.spyOn(track(el), 'getBoundingClientRect').mockReturnValue({ left: 16 });
            track(el).scrollLeft = 350;
            vi.spyOn(slides(el)[2], 'getBoundingClientRect').mockReturnValue({ left: 366 });
            thumbs(el)[2].click();
            await el.updateComplete;
            expect(scroll.mock.contexts[0]).toBe(track(el));
            expect(scroll.mock.calls[0][0]).toMatchObject({ left: 700 });
            expect(scroll.mock.calls[0][0]).not.toHaveProperty('top');
            expect(intoView).not.toHaveBeenCalled();
        } finally {
            delete Element.prototype.scrollIntoView;
            delete Element.prototype.scrollTo;
        }
    });

    test('an active thumbnail outside the strip scrolls the strip to it, never the page', async () => {
        const scroll = vi.fn();
        const intoView = vi.fn();
        Element.prototype.scrollBy = scroll;
        Element.prototype.scrollIntoView = intoView;
        onTestFinished(() => {
            delete Element.prototype.scrollBy;
            delete Element.prototype.scrollIntoView;
        });
        const { el } = gallery();
        await mount(el);
        const strip = sr(el).querySelector('[part="thumbs"]');
        vi.spyOn(strip, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 100 });
        const place = (index, left) => vi.spyOn(thumbs(el)[index], 'getBoundingClientRect').mockReturnValue({ left, right: left + 60 });
        place(2, 140);
        key(track(el), 'End');
        await el.updateComplete;
        const ofStrip = () => scroll.mock.calls.filter((_call, i) => scroll.mock.contexts[i] === strip).map(([options]) => options.left);
        expect(ofStrip()).toEqual([100]);
        place(1, 20);
        key(track(el), 'ArrowLeft');
        await el.updateComplete;
        expect(ofStrip()).toEqual([100]);
        place(0, -30);
        key(track(el), 'Home');
        await el.updateComplete;
        expect(ofStrip()).toEqual([100, -30]);
        expect(intoView).not.toHaveBeenCalled();
    });

    test('a swipe selects the slide the track settles on; a programmatic scroll waits for its target', async () => {
        let observer;
        vi.stubGlobal('IntersectionObserver', class {
            constructor(callback, options) {
                this.callback = callback;
                this.options = options;
                this.targets = [];
                observer = this;
            }

            observe(target) {
                this.targets.push(target);
            }

            disconnect() {}
        });
        Element.prototype.scrollTo = () => {};
        onTestFinished(() => {
            delete Element.prototype.scrollTo;
        });
        const { el } = gallery();
        await mount(el);
        expect(observer.options).toEqual({ root: sr(el).querySelector('[part="track"]'), threshold: 0.6 });
        expect(observer.targets).toHaveLength(3);
        const seen = (index) => observer.callback([{ target: slides(el)[index], isIntersecting: true, intersectionRatio: 0.8 }]);
        seen(2);
        await el.updateComplete;
        expect(selected(el)).toBe(2);
        // A swipe onto a video shows its poster: it plays on a tap.
        seen(1);
        await el.updateComplete;
        expect(selected(el)).toBe(1);
        expect(sr(el).querySelector('[part="video-frame"]')).toBeNull();
        key(track(el), 'Home');
        await el.updateComplete;
        seen(1);
        await el.updateComplete;
        expect(selected(el)).toBe(0);
    });

    test('without the translated role description the track carries none', async () => {
        const { el } = gallery();
        await mount(el);
        expect(track(el).hasAttribute('aria-roledescription')).toBe(false);
        expect(track(el).getAttribute('role')).toBe('group');
    });

    test('one image shows no strip, no dots and no carousel semantics', async () => {
        const { el } = gallery([images[0]]);
        await mount(el);
        expect(sr(el).querySelector('[part="thumbs"]')).toBeNull();
        expect(sr(el).querySelector('[part="status"]')).toBeNull();
        expect(track(el).hasAttribute('aria-roledescription')).toBe(false);
        expect(track(el).hasAttribute('tabindex')).toBe(false);
        expect(stage(el).hasAttribute('tabindex')).toBe(false);
        expect(sr(el).querySelectorAll('[tabindex="0"]')).toHaveLength(0);
        expect(slides(el)).toHaveLength(1);
    });
});

describe('<hyperion-gallery> deferred slides', () => {
    const five = ['a', 'b', 'c', 'd', 'e'].map((name, i) => ({
        thumb: `/t-${name}.jpg`, img: `/i-${name}.jpg`, full: `/f-${name}.jpg`, label: `Image ${name}`, position: i + 1, sources: sources(name), fullW: 1200, fullH: 1500,
    }));

    /** Indexes of the slides that hold any fetchable source (an `src`, an `srcset` on the image or a `<source>`). */
    const fetchable = (el) => [...slides(el)].map((slide, index) => {
        const img = slide.querySelector('img');
        const own = img && (img.hasAttribute('src') || img.hasAttribute('srcset'));
        const source = [...slide.querySelectorAll('source')].some((node) => node.hasAttribute('srcset'));
        return own || source || slide.querySelector('slot[name="main"]') ? index : null;
    }).filter((index) => index !== null);

    test('at upgrade only the active slide and the next one can request an image', async () => {
        const { el } = gallery(five);
        await mount(el);
        expect(fetchable(el)).toEqual([0, 1]);
        for (const index of [2, 3, 4]) {
            const slide = slides(el)[index];
            const img = slide.querySelector('[part="main-image"]');
            expect(img.hasAttribute('data-deferred')).toBe(true);
            expect(img.getAttribute('alt')).toBe(`Image ${['a', 'b', 'c', 'd', 'e'][index]}`);
            expect(slide.querySelectorAll('source')).toHaveLength(0);
        }
        // The thumbnails are not deferred.
        expect([...thumbs(el)].map((thumb) => thumb.querySelector('img').getAttribute('src'))).toEqual(five.map((image) => image.thumb));
    });

    test('moving to the second slide gives the third its sources, and a loaded slide keeps them', async () => {
        const { el } = gallery(five);
        await mount(el);
        key(track(el), 'ArrowRight');
        await el.updateComplete;
        expect(fetchable(el)).toEqual([0, 1, 2]);
        const third = slides(el)[2].querySelector('[part="main-image"]');
        expect(third.getAttribute('srcset')).toContain('/c-800.jpg 800w');
        expect(slides(el)[2].querySelector('source[type="image/webp"]').getAttribute('srcset')).toContain('/c-800.webp 800w');
        key(track(el), 'Home');
        await el.updateComplete;
        expect(fetchable(el)).toEqual([0, 1, 2]);
    });

    test('a thumbnail jump arms the target slide and both of its neighbors', async () => {
        Element.prototype.scrollTo = () => {};
        onTestFinished(() => {
            delete Element.prototype.scrollTo;
        });
        const { el } = gallery(five);
        await mount(el);
        thumbs(el)[3].click();
        await el.updateComplete;
        expect(fetchable(el)).toEqual([0, 1, 2, 3, 4]);
    });

    test('the lightbox opened at the fourth slide has its image and the inline slide is loaded', async () => {
        const { el } = gallery(five);
        await mount(el);
        key(track(el), 'End');
        await el.updateComplete;
        expect(fetchable(el)).toEqual([0, 1, 3, 4]);
        key(track(el), 'ArrowLeft');
        await el.updateComplete;
        expect(fetchable(el)).toEqual([0, 1, 2, 3, 4]);
        stage(el).querySelector('[part="expand-button"]').click();
        await flush();
        const lightbox = lightboxes[0];
        expect(lightbox.openedAt).toBe(3);
        expect(lightbox.options.dataSource[3]).toMatchObject({ src: '/f-d.jpg', width: 1200, height: 1500 });
        expect(slides(el)[3].querySelector('[part="main-image"]').getAttribute('srcset')).toContain('/d-800.jpg 800w');
    });

    test('a variant image set starts again from the active slide and its neighbor', async () => {
        const { el } = gallery(five);
        await mount(el);
        key(track(el), 'End');
        await el.updateComplete;
        update({ productId: 42, images: five.map((image) => ({ ...image, sources: sources(`v${image.position}`) })) });
        await el.updateComplete;
        expect(fetchable(el)).toEqual([0, 1]);
        expect(slides(el)[0].querySelector('[part="main-image"]').getAttribute('srcset')).toContain('/v1-800.jpg 800w');
        expect(slides(el)[4].querySelector('[part="main-image"]').hasAttribute('data-deferred')).toBe(true);
    });

    test('a video poster farther than a neighbor waits for its turn too', async () => {
        const list = [five[0], five[1], images[1]];
        const { el } = gallery(list);
        await mount(el);
        const poster = slides(el)[2].querySelector('[data-poster] img');
        expect(poster.hasAttribute('src')).toBe(false);
        key(track(el), 'ArrowRight');
        await el.updateComplete;
        expect(slides(el)[2].querySelector('[data-poster] img').getAttribute('src')).toBe('/i2.jpg');
    });
});

describe('<hyperion-gallery> hover zoom', () => {
    test('no zoom image is set before the first hover; a hover sets the full image', async () => {
        const { el } = gallery();
        await mount(el);
        const overlay = sr(el).querySelector('[part="zoom-overlay"]');
        expect(overlay.style.getPropertyValue('background-image')).toBe('');
        stage(el).dispatchEvent(pointer('pointerenter', 10, 10, 'touch'));
        await flush();
        expect(overlay.style.getPropertyValue('background-image')).toBe('');
        stage(el).dispatchEvent(pointer('pointerenter', 10, 10));
        await flush();
        expect(overlay.style.getPropertyValue('background-image')).toContain('/f1.jpg');
        expect(overlay.getAttribute('data-active')).toBe('true');
    });

    test('pointer moves write the origin once per frame without rendering', async () => {
        const frames = [];
        vi.stubGlobal('requestAnimationFrame', (callback) => frames.push(callback));
        const { el } = gallery();
        await mount(el);
        const box = { left: 0, top: 0, width: 200, height: 250, right: 200, bottom: 250 };
        vi.spyOn(stage(el), 'getBoundingClientRect').mockReturnValue(box);
        stage(el).dispatchEvent(pointer('pointerenter', 10, 10));
        await el.updateComplete;
        const render = vi.spyOn(el, 'requestUpdate');
        stage(el).dispatchEvent(pointer('pointermove', 50, 50));
        stage(el).dispatchEvent(pointer('pointermove', 100, 125));
        expect(render).not.toHaveBeenCalled();
        expect(frames).toHaveLength(1);
        frames[0]();
        const overlay = sr(el).querySelector('[part="zoom-overlay"]');
        expect(overlay.style.getPropertyValue('--origin-x')).toBe('50%');
        expect(overlay.style.getPropertyValue('--origin-y')).toBe('50%');
    });
});

describe('<hyperion-gallery> lightbox', () => {
    test('it opens on the payload sizes without probing the other slides', async () => {
        const { el } = gallery(stills);
        await mount(el);
        const probe = vi.spyOn(el, '_probeImage');
        slides(el)[0].click();
        await flush();
        expect(probe).not.toHaveBeenCalled();
        const lightbox = lightboxes[0];
        expect(lightbox.openedAt).toBe(0);
        expect(lightbox.options.dataSource.map(({ src, width, height }) => [src, width, height])).toEqual([
            ['/f1.jpg', 1200, 1500],
            ['/f3.jpg', 1200, 1500],
        ]);
        // The slide without a size takes the one of its loaded file.
        const slide = { resize: vi.fn() };
        lightbox.emit('loadComplete', { content: { index: 1, element: { naturalWidth: 1000, naturalHeight: 1600 } }, slide });
        expect(lightbox.options.dataSource[1]).toMatchObject({ width: 1000, height: 1600 });
        expect(slide).toMatchObject({ width: 1000, height: 1600 });
        expect(slide.resize).toHaveBeenCalledTimes(1);
    });

    test('only the active slide is probed when its size is missing', async () => {
        const { el } = gallery(stills);
        await mount(el);
        const probe = vi.spyOn(el, '_probeImage').mockResolvedValue({ w: 900, h: 1100 });
        key(track(el), 'ArrowRight');
        await el.updateComplete;
        stage(el).querySelector('[part="expand-button"]').click();
        await flush();
        expect(probe).toHaveBeenCalledTimes(1);
        expect(probe).toHaveBeenCalledWith('/f3.jpg');
        expect(lightboxes[0].openedAt).toBe(1);
        expect(lightboxes[0].options.dataSource[1]).toMatchObject({ width: 900, height: 1100 });
    });

    test('the expand button shows its busy state while the lightbox loads', async () => {
        const { el } = gallery(stills);
        await mount(el);
        const button = () => stage(el).querySelector('[part="expand-button"]');
        expect(button().getAttribute('aria-busy')).toBe('false');
        button().click();
        await el.updateComplete;
        expect(button().getAttribute('aria-busy')).toBe('true');
        expect(button().querySelector('[part="spinner"]')).not.toBeNull();
        await flush();
        expect(button().getAttribute('aria-busy')).toBe('false');
    });

    test('the button titles come from the attributes and no extra button is registered', async () => {
        const { el } = gallery(stills);
        el.setAttribute('close-label', 'Chiudi');
        el.setAttribute('zoom-label', 'Ingrandisci');
        el.setAttribute('previous-label', 'Immagine precedente');
        el.setAttribute('next-label', 'Immagine successiva');
        await mount(el);
        slides(el)[0].click();
        await flush();
        expect(lightboxes[0].options).toMatchObject({
            closeTitle: 'Chiudi',
            zoomTitle: 'Ingrandisci',
            arrowPrevTitle: 'Immagine precedente',
            arrowNextTitle: 'Immagine successiva',
        });
        expect(lightboxes[0].listeners.uiRegister).toBeUndefined();
    });

    test('the lightbox dialog is modal, named by the gallery label and has no English role descriptions', async () => {
        const { el } = gallery(stills);
        el.setAttribute('gallery-label', 'Galleria immagini');
        el.setAttribute('roledescription-label', 'carosello');
        await mount(el);
        slides(el)[0].click();
        await flush();
        const lightbox = lightboxes[0];
        const element = document.createElement('div');
        element.setAttribute('role', 'dialog');
        const scrollWrap = document.createElement('section');
        scrollWrap.setAttribute('aria-roledescription', 'carousel');
        const holder = document.createElement('div');
        holder.setAttribute('aria-roledescription', 'slide');
        Object.assign(lightbox.pswp, { element, scrollWrap, mainScroll: { itemHolders: [{ el: holder }] } });
        lightbox.emit('afterInit');
        expect(element.getAttribute('aria-modal')).toBe('true');
        expect(element.getAttribute('aria-label')).toBe('Galleria immagini');
        expect(scrollWrap.getAttribute('aria-roledescription')).toBe('carosello');
        expect(holder.hasAttribute('aria-roledescription')).toBe(false);
    });

    test('the lightbox says the position of the image once per change, in a status of its own', async () => {
        const { el } = gallery(stills);
        el.setAttribute('position-label', 'Immagine %1 di %2');
        await mount(el);
        slides(el)[0].click();
        await flush();
        const lightbox = lightboxes[0];
        const element = document.createElement('div');
        element.setAttribute('role', 'dialog');
        const container = document.createElement('div');
        container.setAttribute('aria-live', 'off');
        element.append(container);
        Object.assign(lightbox.pswp, { element, scrollWrap: null, mainScroll: { itemHolders: [] }, currIndex: 0 });
        lightbox.emit('afterInit');
        const status = element.querySelector('[role="status"]');
        expect(status).not.toBeNull();
        expect(container.contains(status)).toBe(false);
        expect(container.getAttribute('aria-live')).toBe('off');
        // Nothing on open: the dialog is announced by its name.
        lightbox.emit('change');
        expect(status.textContent).toBe('');
        const writes = [];
        const observer = new MutationObserver((records) => writes.push(...records));
        observer.observe(status, { childList: true, characterData: true, subtree: true });
        lightbox.pswp.currIndex = 1;
        lightbox.emit('change');
        expect(status.textContent).toBe(`Immagine 2 di ${stills.length}`);
        // The same image again (a resize, a zoom): no second message.
        lightbox.emit('change');
        await flush();
        expect(writes.length).toBe(1);
        lightbox.pswp.currIndex = 0;
        lightbox.emit('change');
        expect(status.textContent).toBe(`Immagine 1 di ${stills.length}`);
        observer.disconnect();
    });

    describe('Tab inside the open lightbox', () => {
        /** An open lightbox whose dialog holds three buttons, the middle one optionally hidden by CSS. */
        async function openDialog({ hidden = [] } = {}) {
            const { el } = gallery(stills);
            await mount(el);
            slides(el)[0].click();
            await flush();
            const lightbox = lightboxes[0];
            const element = document.createElement('div');
            element.setAttribute('role', 'dialog');
            element.setAttribute('tabindex', '-1');
            const buttons = ['zoom', 'close', 'next'].map((name) => {
                const button = document.createElement('button');
                button.dataset.name = name;
                if (hidden.includes(name)) button.checkVisibility = () => false;
                element.append(button);
                return button;
            });
            document.body.append(element);
            Object.assign(lightbox.pswp, { element, scrollWrap: null, mainScroll: { itemHolders: [] } });
            lightbox.emit('afterInit');
            return { element, buttons };
        }

        const press = (target, shiftKey = false) => {
            const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true });
            target.dispatchEvent(event);
            return event;
        };

        test('Tab on the last control goes to the first one and never leaves the dialog', async () => {
            const { element, buttons } = await openDialog();
            buttons[2].focus();
            const event = press(buttons[2]);
            expect(event.defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(buttons[0]);
            element.remove();
        });

        test('Shift+Tab on the first control, or on the dialog itself, goes to the last one', async () => {
            const { element, buttons } = await openDialog();
            buttons[0].focus();
            expect(press(buttons[0], true).defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(buttons[2]);
            element.focus();
            expect(press(element, true).defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(buttons[2]);
            element.remove();
        });

        test('Tab between two controls, and from the dialog itself, is left to the browser', async () => {
            const { element, buttons } = await openDialog();
            buttons[0].focus();
            expect(press(buttons[0]).defaultPrevented).toBe(false);
            buttons[1].focus();
            expect(press(buttons[1], true).defaultPrevented).toBe(false);
            element.focus();
            expect(press(element).defaultPrevented).toBe(false);
            element.remove();
        });

        test('a control hidden with CSS is no stop: the ends are the rendered controls', async () => {
            const { element, buttons } = await openDialog({ hidden: ['zoom', 'next'] });
            buttons[1].focus();
            expect(press(buttons[1]).defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(buttons[1]);
            expect(press(buttons[1], true).defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(buttons[1]);
            element.remove();
        });

        test('with no rendered control the focus stays on the dialog', async () => {
            const { element } = await openDialog({ hidden: ['zoom', 'close', 'next'] });
            element.focus();
            expect(press(element).defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(element);
            element.remove();
        });

        test('another key is not touched', async () => {
            const { element, buttons } = await openDialog();
            buttons[2].focus();
            const event = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
            buttons[2].dispatchEvent(event);
            expect(event.defaultPrevented).toBe(false);
            element.remove();
        });
    });

    test('the open and close durations are the slow motion token, 0 under reduced motion', () => {
        vi.spyOn(window, 'getComputedStyle').mockReturnValue({ getPropertyValue: () => ' 320ms' });
        expect(lightboxDuration()).toBe(320);
        vi.stubGlobal('matchMedia', (query) => ({ matches: query === '(prefers-reduced-motion: reduce)' }));
        expect(lightboxDuration()).toBe(0);
    });

    test('Back closes the lightbox and htmx never sees that history step', async () => {
        const { el } = gallery(stills);
        await mount(el);
        const push = vi.spyOn(history, 'pushState');
        slides(el)[0].click();
        await flush();
        expect(push).toHaveBeenCalledTimes(1);
        expect(Object.keys(push.mock.calls[0][0])).toEqual(['hyperionLightbox']);
        const htmxHandler = vi.fn();
        window.addEventListener('popstate', htmxHandler);
        const back = vi.spyOn(history, 'back');
        window.dispatchEvent(new PopStateEvent('popstate', { state: { htmx: true } }));
        expect(lightboxes[0].pswp).toBeUndefined();
        expect(htmxHandler).not.toHaveBeenCalled();
        expect(back).not.toHaveBeenCalled();
        window.removeEventListener('popstate', htmxHandler);
    });

    /** PhotoSwipe moves the focus to its own root while it is open. */
    const focusLightboxRoot = () => {
        const root = document.createElement('div');
        root.tabIndex = -1;
        document.body.append(root);
        root.focus();
        return root;
    };

    test('focus returns to the expand button without a scroll when the lightbox closes', async () => {
        const { el } = gallery(stills);
        await mount(el);
        const button = stage(el).querySelector('[part="expand-button"]');
        button.focus();
        button.click();
        await flush();
        expect(lightboxes[0].options.returnFocus).toBe(false);
        const root = focusLightboxRoot();
        const focus = vi.spyOn(button, 'focus');
        vi.spyOn(history, 'back').mockImplementation(() => {});
        // The close button and Escape both end in pswp.close().
        lightboxes[0].pswp.close();
        root.remove();
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(sr(el).activeElement).toBe(button);
        window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    });

    test('focus returns to the expand button when a variant update closes the lightbox', async () => {
        const { el } = gallery(stills);
        await mount(el);
        const button = stage(el).querySelector('[part="expand-button"]');
        button.focus();
        button.click();
        await flush();
        focusLightboxRoot();
        vi.spyOn(history, 'back').mockImplementation(() => {});
        update({ productId: 42, images: [{ thumb: '/vt.jpg', img: '/vi.jpg', full: '/vf.jpg' }, { thumb: '/vt2.jpg', img: '/vi2.jpg', full: '/vf2.jpg' }] });
        await el.updateComplete;
        expect(lightboxes[0].pswp).toBeUndefined();
        expect(sr(el).activeElement).toBe(stage(el).querySelector('[part="expand-button"]'));
        window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    });

    test('a variant update or a disconnect while the lightbox chunk loads cancels that open', async () => {
        const first = gallery(stills);
        await mount(first.el);
        stage(first.el).querySelector('[part="expand-button"]').click();
        update({ productId: 42, images: [{ thumb: '/vt.jpg', img: '/vi.jpg', full: '/vf.jpg' }] });
        await flush();
        expect(lightboxes).toHaveLength(0);
        expect(stage(first.el).querySelector('[part="expand-button"]').getAttribute('aria-busy')).toBe('false');

        const second = gallery(stills);
        await mount(second.el);
        stage(second.el).querySelector('[part="expand-button"]').click();
        second.el.remove();
        await flush();
        expect(lightboxes).toHaveLength(0);
    });

    test('a close through the lightbox UI removes the history entry it pushed', async () => {
        const { el } = gallery(stills);
        await mount(el);
        slides(el)[0].click();
        await flush();
        const back = vi.spyOn(history, 'back').mockImplementation(() => {});
        lightboxes[0].pswp.close();
        expect(back).toHaveBeenCalledTimes(1);
        const htmxHandler = vi.fn();
        window.addEventListener('popstate', htmxHandler);
        window.dispatchEvent(new PopStateEvent('popstate', { state: { htmx: true } }));
        expect(htmxHandler).not.toHaveBeenCalled();
        window.dispatchEvent(new PopStateEvent('popstate', { state: { htmx: true } }));
        expect(htmxHandler).toHaveBeenCalledTimes(1);
        window.removeEventListener('popstate', htmxHandler);
    });
});

describe('<hyperion-gallery> video slides', () => {
    test('video thumbnails carry a play overlay and a video name', async () => {
        const { el } = gallery();
        await mount(el);
        expect(thumbs(el)).toHaveLength(3);
        expect(thumbs(el)[1].getAttribute('data-type')).toBe('video');
        expect(thumbs(el)[1].querySelector('[part="thumb-play"]')).not.toBeNull();
        expect(thumbs(el)[1].getAttribute('aria-label')).toBe('How it works');
        expect(thumbs(el)[0].querySelector('[part="thumb-play"]')).toBeNull();
        expect(slides(el)[1].querySelector('[part="video"][data-poster]')).not.toBeNull();
        expect(sr(el).querySelector('[part="video-frame"]')).toBeNull();
    });

    test('clicking the video thumbnail mounts a nocookie iframe; another slide unmounts it', async () => {
        const { el } = gallery();
        await mount(el);
        thumbs(el)[1].click();
        await el.updateComplete;
        const frame = sr(el).querySelector('[part="video-frame"]');
        expect(frame).not.toBeNull();
        expect(frame.getAttribute('src')).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
        expect(frame.getAttribute('src')).toContain('autoplay=1');
        expect(frame.getAttribute('title')).toBe('How it works');
        expect(stage(el).querySelector('[part="expand-button"]')).toBeNull();
        thumbs(el)[2].click();
        await el.updateComplete;
        expect(sr(el).querySelector('[part="video-frame"]')).toBeNull();
    });

    test('a video that is the first slide shows its poster until the play button is pressed', async () => {
        const { el } = gallery([images[1], images[0]], { server: false });
        await mount(el);
        expect(slides(el)[0].querySelector('[part="video"][data-poster]')).not.toBeNull();
        slides(el)[0].querySelector('[part="play-button"]').click();
        await el.updateComplete;
        expect(sr(el).querySelector('[part="video-frame"]')).not.toBeNull();
    });

    test('a video without a title is named from the video label', async () => {
        const { el } = gallery([images[0], { ...images[1], videoTitle: '', label: '' }]);
        el.setAttribute('alt', '');
        el.setAttribute('video-label', 'Video %1');
        await mount(el);
        thumbs(el)[1].click();
        await el.updateComplete;
        expect(sr(el).querySelector('[part="video-frame"]').getAttribute('title')).toBe('Video 2');
    });
});

describe('<hyperion-gallery> labels', () => {
    test('the shadow labels come from the attributes, with the position filled in', async () => {
        const { el } = gallery([
            { ...images[0], label: '' },
            { ...images[1], label: '', videoTitle: '' },
            images[2],
        ]);
        el.setAttribute('gallery-label', 'Galleria immagini del prodotto');
        el.setAttribute('expand-label', 'Apri a schermo intero');
        el.setAttribute('image-label', 'Immagine %1');
        el.setAttribute('video-label', 'Video %1');
        await mount(el);
        expect(sr(el).querySelector('[part="thumbs"]').getAttribute('aria-label')).toBe('Galleria immagini del prodotto');
        expect(track(el).getAttribute('aria-label')).toBe('Galleria immagini del prodotto');
        expect(stage(el).querySelector('[part="expand-button"]').getAttribute('aria-label')).toBe('Apri a schermo intero');
        expect([...thumbs(el)].map((thumb) => thumb.getAttribute('aria-label'))).toEqual(['Immagine 1', 'Video 2', 'Back']);
        // Without a position label the translated image label carries the position.
        expect(status(el)).toBe('Immagine 1 / 3');
        el.setAttribute('position-label', 'Immagine %1 di %2');
        await el.updateComplete;
        expect(status(el)).toBe('Immagine 1 di 3');
    });

    test('without attributes the English defaults stay', async () => {
        const { el } = gallery();
        await mount(el);
        expect(sr(el).querySelector('[part="thumbs"]').getAttribute('aria-label')).toBe('Product image gallery');
        expect(stage(el).querySelector('[part="expand-button"]').getAttribute('aria-label')).toBe('Open fullscreen');
    });
});

describe('<hyperion-gallery> stylesheet', () => {
    const cssText = () => [].concat(HyperionGallery.styles).map((style) => style.cssText).join('\n');
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../gallery.js'), 'utf8');

    test('the sheet ends with the shared reduced motion fragment', () => {
        const styles = [].concat(HyperionGallery.styles);
        expect(styles.at(-1)).toBe(reducedMotion);
        expect(cssText()).toMatch(/\[part="thumbs"\]\s*\{[^}]*scroll-behavior:\s*smooth/);
        expect(cssText().match(/@media \(prefers-reduced-motion/g)).toHaveLength(1);
        expect(cssText()).not.toMatch(/transform:\s*none/);
    });

    test('the track is a scroll snap scroller with one slide per view', () => {
        const css = cssText();
        expect(css).toMatch(/\[part="track"\]\s*\{[^}]*overflow-x:\s*auto;[^}]*scroll-snap-type:\s*x mandatory;[^}]*scrollbar-width:\s*none;[^}]*overscroll-behavior-x:\s*contain/);
        expect(css).toMatch(/\[part="slide"\]\s*\{[^}]*flex:\s*0 0 100%;[^}]*scroll-snap-align:\s*start;[^}]*scroll-snap-stop:\s*always/);
        expect(css).toMatch(/\[part="main"\]\s*\{[^}]*aspect-ratio:\s*var\(--hg-ratio\)/);
    });

    test('focus rings are visible and the hover zoom needs a fine hovering pointer', () => {
        const css = cssText();
        expect(css).not.toMatch(/outline:\s*(none|0)\b/);
        expect(css).not.toMatch(/rgba\(var\(/);
        expect(css).toMatch(/border-color:\s*rgb\(var\(--color-primary\) \/ 0\.4\)/);
        for (const part of ['track', 'thumb', 'expand-button']) {
            expect(css).toMatch(new RegExp(`\\[part="${part}"\\]:focus-visible\\s*\\{[^}]*outline:\\s*2px solid rgb\\(var\\(--color-primary\\)\\)`));
        }
        // The focused track rings the whole stage where :has() exists, and in forced colors.
        expect(css).toMatch(/@supports selector\(:has\(\*\)\)\s*\{[^@]*\[part="track"\]:focus-visible\s*\{\s*outline-style:\s*none;[^@]*\[part="main"\]:has\(> \[part="track"\]:focus-visible\)\s*\{[^}]*outline:\s*2px solid rgb\(var\(--color-primary\)\)/);
        expect(css).toMatch(/@media \(forced-colors: active\)\s*\{[^@]*\[part="main"\]:has\(> \[part="track"\]:focus-visible\)\s*\{\s*outline-color:\s*Highlight/);
        expect(css).toMatch(/@media \(hover: hover\) and \(pointer: fine\)/);
        expect(css).not.toMatch(/any-pointer/);
        expect(css).toMatch(/\[part="expand-button"\]\s*\{[^}]*width:\s*2\.75rem;[^}]*height:\s*2\.75rem/);
    });

    test('below md a row of dots wider than the stage scrolls inside its box, its first dot reachable', () => {
        const css = cssText();
        const phone = css.slice(0, css.indexOf('@media (min-width: 768px)'));
        expect(phone).toMatch(/\[part="thumbs"\]\s*\{[^}]*overflow-x:\s*auto;/);
        expect(phone).not.toMatch(/\[part="thumbs"\]\s*\{[^}]*justify-content:\s*center/);
        expect(phone).toMatch(/\[part="thumb"\]:first-child\s*\{\s*margin-inline-start:\s*auto;/);
        expect(phone).toMatch(/\[part="thumb"\]:last-child\s*\{\s*margin-inline-end:\s*auto;/);
        const strip = css.slice(css.indexOf('@media (min-width: 768px)'));
        expect(strip).toMatch(/\[part="thumb"\]:last-child\s*\{\s*margin-inline:\s*0;/);
    });

    test('no inline style binding, runtime style element or offset arithmetic in the source', () => {
        expect(source).not.toMatch(/\sstyle="/);
        expect(source).not.toMatch(/createElement\(['"]style['"]\)/);
        // The track goes to the box of a slide, never to an index times a width (wrong in a right to left page).
        expect(source).not.toMatch(/offsetLeft|offsetWidth|translateX/);
        expect(source).not.toMatch(/_swiped|_onSwipe/);
    });
});
