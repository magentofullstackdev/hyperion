// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installChunkLoader, reloadAfterStaleChunk } from '../../entry.js';
import { define } from '../registry.js';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const freshDocument = (html = '') => {
    const doc = document.implementation.createHTMLDocument('loader');
    doc.body.innerHTML = html;
    return doc;
};

const settle = (doc, elt) => {
    doc.body.dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: { elt } }));
};

afterEach(() => {
    vi.restoreAllMocks();
});

describe('chunk loader: eager', () => {
    it('loads every eager chunk once the ready promise resolves', async () => {
        const doc = freshDocument();
        let open;
        const ready = new Promise((resolve) => { open = resolve; });
        const load = vi.fn(() => Promise.resolve());
        installChunkLoader({ eager: [load, load] }, { doc, ready });
        await flush();
        expect(load).not.toHaveBeenCalled();
        open();
        await flush();
        expect(load).toHaveBeenCalledTimes(2);
    });
});

describe('chunk loader: presence', () => {
    it('loads a chunk once when its selector is in the document at start', async () => {
        const doc = freshDocument('<hyperion-tabs></hyperion-tabs><hyperion-tabs></hyperion-tabs>');
        const tabs = vi.fn(() => Promise.resolve());
        const gallery = vi.fn(() => Promise.resolve());
        installChunkLoader({ presence: { 'hyperion-tabs': tabs, 'hyperion-gallery': gallery } }, { doc });
        await flush();
        expect(tabs).toHaveBeenCalledTimes(1);
        expect(gallery).not.toHaveBeenCalled();
    });

    it('waits for the ready promise before requesting a present chunk', async () => {
        const doc = freshDocument('<hyperion-tabs></hyperion-tabs>');
        let open;
        const ready = new Promise((resolve) => { open = resolve; });
        const tabs = vi.fn(() => Promise.resolve());
        installChunkLoader({ presence: { 'hyperion-tabs': tabs } }, { doc, ready });
        await flush();
        expect(tabs).not.toHaveBeenCalled();
        open();
        await flush();
        expect(tabs).toHaveBeenCalledTimes(1);
    });

    it('finds an element that an htmx swap brings in, and never loads it a second time', async () => {
        const doc = freshDocument('<div id="grid"></div>');
        const toggle = vi.fn(() => Promise.resolve());
        installChunkLoader({ presence: { 'hyperion-list-toggle': toggle } }, { doc });
        await flush();
        expect(toggle).not.toHaveBeenCalled();

        const grid = doc.getElementById('grid');
        grid.innerHTML = '<hyperion-list-toggle></hyperion-list-toggle>';
        settle(doc, grid);
        settle(doc, grid);
        await flush();
        expect(toggle).toHaveBeenCalledTimes(1);
    });

    it('looks into the swapped subtree even when it is no longer in the document', async () => {
        const doc = freshDocument();
        const gtag = vi.fn(() => Promise.resolve());
        installChunkLoader({ presence: { 'hyperion-gtag': gtag } }, { doc });
        const detached = doc.createElement('div');
        detached.innerHTML = '<hyperion-gtag></hyperion-gtag>';
        settle(doc, detached);
        await flush();
        expect(gtag).toHaveBeenCalledTimes(1);
    });

    it('matches a selector on the swapped element itself', async () => {
        const doc = freshDocument();
        const nav = vi.fn(() => Promise.resolve());
        installChunkLoader({ presence: { '#hyperion-layered-nav': nav } }, { doc });
        const swapped = doc.createElement('div');
        swapped.id = 'hyperion-layered-nav';
        settle(doc, swapped);
        await flush();
        expect(nav).toHaveBeenCalledTimes(1);
    });

    it('finds an element kept inside a template the page moves in later', async () => {
        const doc = freshDocument('<template><hyperion-captcha></hyperion-captcha></template>');
        const captcha = vi.fn(() => Promise.resolve());
        installChunkLoader({ presence: { 'hyperion-captcha': captcha } }, { doc });
        await flush();
        expect(captcha).toHaveBeenCalledTimes(1);
    });

    it('scans a shadow root announced by a hyperion:rendered event', async () => {
        const doc = freshDocument('<div id="host"></div>');
        const slot = vi.fn(() => Promise.resolve());
        installChunkLoader({ presence: { 'hyperion-express-slot': slot } }, { doc });
        await flush();
        expect(slot).not.toHaveBeenCalled();

        const root = doc.getElementById('host').attachShadow({ mode: 'open' });
        root.innerHTML = '<hyperion-express-slot></hyperion-express-slot>';
        expect(doc.querySelector('hyperion-express-slot')).toBeNull();
        doc.getElementById('host').dispatchEvent(new CustomEvent('hyperion:rendered', {
            bubbles: true,
            composed: true,
            detail: { root },
        }));
        await flush();
        expect(slot).toHaveBeenCalledTimes(1);
    });
});

describe('chunk loader: intent', () => {
    it('loads on the first matching event; of the next ones only a click is handed over', async () => {
        const doc = freshDocument('<div data-quick><button type="button">Open</button></div><p>other</p>');
        const quick = vi.fn(() => Promise.resolve());
        installChunkLoader({ intent: { '[data-quick]': quick } }, { doc });

        doc.querySelector('p').dispatchEvent(new Event('focusin', { bubbles: true }));
        await flush();
        expect(quick).not.toHaveBeenCalled();

        const button = doc.querySelector('button');
        const hover = new Event('pointerenter');
        const click = new MouseEvent('click', { bubbles: true });
        button.dispatchEvent(hover);
        button.dispatchEvent(new Event('focusin', { bubbles: true }));
        button.dispatchEvent(click);
        await flush();
        // The click came before the request started: it replaces the hover.
        expect(quick.mock.calls.map(([event]) => event)).toEqual([click]);
    });

    it('detaches its document listeners once every intent chunk was requested and has loaded', async () => {
        const doc = freshDocument('<div data-a></div><div data-b></div>');
        const remove = vi.spyOn(doc, 'removeEventListener');
        const a = vi.fn(() => Promise.resolve());
        const b = vi.fn(() => Promise.resolve());
        installChunkLoader({ intent: { '[data-a]': a, '[data-b]': b } }, { doc });

        doc.querySelector('[data-a]').dispatchEvent(new Event('touchstart', { bubbles: true }));
        doc.querySelector('[data-b]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect(remove).not.toHaveBeenCalled();
        await flush();
        const types = remove.mock.calls.map(([type]) => type).sort();
        expect(types).toEqual(['click', 'focusin', 'pointerenter', 'touchstart']);
        expect(a).toHaveBeenCalledTimes(1);
        expect(b).toHaveBeenCalledTimes(1);
    });

    it('passes the event that requested the chunk to its loader', async () => {
        const doc = freshDocument('<button data-guide>Size guide</button>');
        const guide = vi.fn(() => Promise.resolve());
        installChunkLoader({ intent: { '[data-guide]': guide } }, { doc });
        const click = new MouseEvent('click', { bubbles: true });
        doc.querySelector('button').dispatchEvent(click);
        await flush();
        expect(guide).toHaveBeenCalledTimes(1);
        expect(guide).toHaveBeenCalledWith(click);
    });

    it('hands a click that came while the chunk was loading to the loader exactly once, the last one', async () => {
        const doc = freshDocument('<button data-guide>Size guide</button><p>outside</p>');
        let arrive;
        const chunk = new Promise((resolve) => { arrive = resolve; });
        const install = vi.fn();
        const guide = vi.fn((event) => chunk.then(() => install(event)));
        installChunkLoader({ intent: { '[data-guide]': guide } }, { doc });
        const button = doc.querySelector('button');
        const touch = new Event('touchstart', { bubbles: true });
        button.dispatchEvent(touch);
        await flush();
        const first = new MouseEvent('click', { bubbles: true });
        const second = new MouseEvent('click', { bubbles: true });
        button.dispatchEvent(first);
        doc.querySelector('p').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        button.dispatchEvent(second);
        expect(install).not.toHaveBeenCalled();
        arrive();
        await flush();
        expect(install.mock.calls.map(([event]) => event)).toEqual([touch, second]);

        button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await flush();
        expect(install).toHaveBeenCalledTimes(2);
    });

    it('hands a click that came before the request started to the first call, and calls once', async () => {
        const doc = freshDocument('<button data-guide>Size guide</button>');
        let open;
        const ready = new Promise((resolve) => { open = resolve; });
        const guide = vi.fn(() => Promise.resolve());
        installChunkLoader({ intent: { '[data-guide]': guide } }, { doc, ready });
        const button = doc.querySelector('button');
        button.dispatchEvent(new Event('touchstart', { bubbles: true }));
        const tap = new MouseEvent('click', { bubbles: true });
        button.dispatchEvent(tap);
        open();
        await flush();
        expect(guide.mock.calls).toEqual([[tap]]);
    });

    it('holds back a plain click on a link until its chunk performs it', async () => {
        const doc = freshDocument('<a href="/product.html" data-quick>Choose options</a>');
        let arrive;
        const chunk = new Promise((resolve) => { arrive = resolve; });
        const install = vi.fn();
        const navigate = vi.fn();
        installChunkLoader({ intent: { '[data-quick]': (event) => chunk.then(() => install(event)) } }, { doc, navigate });
        const tap = new MouseEvent('click', { bubbles: true, cancelable: true });
        doc.querySelector('a').dispatchEvent(tap);
        expect(tap.defaultPrevented).toBe(true);
        arrive();
        await flush();
        expect(install.mock.calls).toEqual([[tap]]);
        expect(navigate).not.toHaveBeenCalled();
    });

    it('holds back a link click that comes while the chunk is loading', async () => {
        const doc = freshDocument('<a href="/product.html" data-quick>Choose options</a>');
        let arrive;
        const chunk = new Promise((resolve) => { arrive = resolve; });
        const install = vi.fn();
        installChunkLoader({ intent: { '[data-quick]': (event) => chunk.then(() => install(event)) } }, { doc, navigate: vi.fn() });
        const link = doc.querySelector('a');
        const touch = new Event('touchstart', { bubbles: true });
        link.dispatchEvent(touch);
        await flush();
        const tap = new MouseEvent('click', { bubbles: true, cancelable: true });
        link.dispatchEvent(tap);
        expect(tap.defaultPrevented).toBe(true);
        arrive();
        await flush();
        expect(install.mock.calls.map(([event]) => event)).toEqual([touch, tap]);
    });

    it('leaves a modified click on a link and a click on a button to the browser', async () => {
        const doc = freshDocument('<a href="/product.html" data-quick>Choose options</a><button data-guide>Size guide</button>');
        installChunkLoader({ intent: { '[data-quick]': () => new Promise(() => {}), '[data-guide]': () => new Promise(() => {}) } }, { doc, navigate: vi.fn() });
        const newTab = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
        doc.querySelector('a').dispatchEvent(newTab);
        const press = new MouseEvent('click', { bubbles: true, cancelable: true });
        doc.querySelector('button').dispatchEvent(press);
        expect(newTab.defaultPrevented).toBe(false);
        expect(press.defaultPrevented).toBe(false);
    });

    it('keeps a held click when a modified click on the same link follows it', async () => {
        const doc = freshDocument('<a href="https://store.test/product.html" data-quick>Choose options</a>');
        let arrive;
        const chunk = new Promise((resolve) => { arrive = resolve; });
        const install = vi.fn();
        installChunkLoader({ intent: { '[data-quick]': (event) => chunk.then(() => install(event)) } }, { doc, navigate: vi.fn() });
        const link = doc.querySelector('a');
        link.dispatchEvent(new Event('touchstart', { bubbles: true }));
        await flush();
        const tap = new MouseEvent('click', { bubbles: true, cancelable: true });
        link.dispatchEvent(tap);
        const newTab = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
        link.dispatchEvent(newTab);
        expect(newTab.defaultPrevented).toBe(false);
        arrive();
        await flush();
        expect(install.mock.calls.at(-1)[0]).toBe(tap);
    });

    it('follows a held link when the loader reports that nobody performed the click', async () => {
        const doc = freshDocument('<a href="https://store.test/product.html" data-quick>Choose options</a>');
        const navigate = vi.fn();
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const loader = (event) => Promise.resolve().then(() => {
            if (event?.type === 'click' && event.defaultPrevented) throw new Error('not performed');
        });
        installChunkLoader({ intent: { '[data-quick]': loader } }, { doc, navigate });
        doc.querySelector('a').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        await flush();
        expect(navigate).toHaveBeenCalledWith('https://store.test/product.html');
    });

    it('follows a held link when its chunk fails to load', async () => {
        const doc = freshDocument('<a href="https://store.test/product.html" data-quick>Choose options</a>');
        const navigate = vi.fn();
        vi.spyOn(console, 'error').mockImplementation(() => {});
        installChunkLoader({ intent: { '[data-quick]': () => Promise.reject(new Error('chunk')) } }, { doc, navigate });
        doc.querySelector('a').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        await flush();
        expect(navigate).toHaveBeenCalledWith('https://store.test/product.html');
    });

    it('passes no event to a presence loader', async () => {
        const doc = freshDocument('<div data-grid></div>');
        const grid = vi.fn(() => Promise.resolve());
        installChunkLoader({ presence: { '[data-grid]': grid } }, { doc });
        await flush();
        doc.querySelector('[data-grid]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await flush();
        expect(grid).toHaveBeenCalledTimes(1);
        expect(grid).toHaveBeenCalledWith();
    });

    it('adds no document listener when the intent map is empty', () => {
        const doc = freshDocument();
        const add = vi.spyOn(doc, 'addEventListener');
        installChunkLoader({ intent: {} }, { doc });
        const intentTypes = add.mock.calls.map(([type]) => type).filter((type) => type !== 'hyperion:rendered');
        expect(intentTypes).toEqual([]);
    });
});

describe('chunk loader: failures', () => {
    it('catches a rejected import and logs it once, without asking for the chunk again', async () => {
        const doc = freshDocument('<hyperion-tabs></hyperion-tabs>');
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const failing = vi.fn(() => Promise.reject(new Error('chunk missing')));
        const healthy = vi.fn(() => Promise.resolve());
        installChunkLoader({ presence: { 'hyperion-tabs': failing, 'hyperion-gallery': healthy } }, { doc });
        await flush();
        settle(doc, doc.body);
        await flush();
        expect(failing).toHaveBeenCalledTimes(1);
        expect(error).toHaveBeenCalledTimes(1);

        doc.body.insertAdjacentHTML('beforeend', '<hyperion-gallery></hyperion-gallery>');
        settle(doc, doc.body);
        await flush();
        expect(healthy).toHaveBeenCalledTimes(1);
    });

    it('accepts a loader that returns nothing', async () => {
        const doc = freshDocument('<div data-sticky></div>');
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const conditional = vi.fn(() => undefined);
        installChunkLoader({ presence: { '[data-sticky]': conditional } }, { doc });
        await flush();
        expect(conditional).toHaveBeenCalledTimes(1);
        expect(error).not.toHaveBeenCalled();
    });
});

describe('chunk loader: claimed tags', () => {
    it('never requests the eager chunk of a tag claimed before the ready promise resolved', async () => {
        const doc = freshDocument();
        let open;
        const ready = new Promise((resolve) => { open = resolve; });
        const dropdown = vi.fn(() => Promise.resolve());
        const cart = vi.fn(() => Promise.resolve());
        installChunkLoader({ eager: { 'hyperion-loader-dropdown': dropdown, 'hyperion-loader-cart': cart } }, { doc, ready });
        define('hyperion-loader-dropdown', class extends HTMLElement {});
        open();
        await flush();
        expect(dropdown).not.toHaveBeenCalled();
        expect(cart).toHaveBeenCalledTimes(1);
    });

    it('never requests the presence chunk of a claimed tag, at start or after a swap', async () => {
        const doc = freshDocument('<hyperion-loader-gallery></hyperion-loader-gallery>');
        class ChildGallery extends HTMLElement {}
        define('hyperion-loader-gallery', ChildGallery);
        define('hyperion-loader-tabs', null);
        const gallery = vi.fn(() => Promise.resolve());
        const tabs = vi.fn(() => Promise.resolve());
        installChunkLoader({ presence: { 'hyperion-loader-gallery': gallery, 'hyperion-loader-tabs': tabs } }, { doc });
        await flush();
        doc.body.insertAdjacentHTML('beforeend', '<hyperion-loader-tabs></hyperion-loader-tabs>');
        settle(doc, doc.body);
        await flush();
        expect(gallery).not.toHaveBeenCalled();
        expect(tabs).not.toHaveBeenCalled();
        expect(customElements.get('hyperion-loader-gallery')).toBe(ChildGallery);
        expect(customElements.get('hyperion-loader-tabs')).toBeUndefined();
    });

    it('never requests the intent chunk of a claimed tag', async () => {
        const doc = freshDocument('<hyperion-loader-quick><button>Add</button></hyperion-loader-quick>');
        define('hyperion-loader-quick', null);
        const quick = vi.fn(() => Promise.resolve());
        installChunkLoader({ intent: { 'hyperion-loader-quick': quick } }, { doc });
        doc.querySelector('button').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await flush();
        expect(quick).not.toHaveBeenCalled();
    });

    it('keeps loading a library entry: a selector cannot be claimed', async () => {
        const doc = freshDocument('<div data-loader-lib></div>');
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        expect(define('[data-loader-lib]', null)).toBe(false);
        expect(error).toHaveBeenCalledTimes(1);
        const lib = vi.fn(() => Promise.resolve());
        installChunkLoader({ presence: { '[data-loader-lib]': lib } }, { doc });
        await flush();
        expect(lib).toHaveBeenCalledTimes(1);
    });
});

describe('stale chunk recovery', () => {
    const fakeWindow = ({ stored = null, online = true, html = '' } = {}) => {
        const doc = freshDocument(html);
        const storage = new Map(stored ? [['hyperion_reloaded', stored]] : []);
        return {
            document: doc,
            navigator: { onLine: online },
            location: { pathname: '/women/tops-women.html', reload: vi.fn() },
            sessionStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
            storage,
        };
    };
    const preloadError = () => new Event('vite:preloadError', { cancelable: true });

    it('reloads once per pathname and remembers it across the reload', () => {
        const win = fakeWindow();
        const event = preloadError();
        expect(reloadAfterStaleChunk(event, win)).toBe(true);
        expect(event.defaultPrevented).toBe(true);
        expect(win.location.reload).toHaveBeenCalledTimes(1);
        expect(win.storage.get('hyperion_reloaded')).toBe('/women/tops-women.html');

        const again = fakeWindow({ stored: '/women/tops-women.html' });
        const second = preloadError();
        expect(reloadAfterStaleChunk(second, again)).toBe(false);
        expect(second.defaultPrevented).toBe(false);
        expect(again.location.reload).not.toHaveBeenCalled();
    });

    it('reloads a page whose guard names another pathname', () => {
        const win = fakeWindow({ stored: '/gear/bags.html' });
        expect(reloadAfterStaleChunk(preloadError(), win)).toBe(true);
        expect(win.location.reload).toHaveBeenCalledTimes(1);
    });

    it('never reloads while offline', () => {
        const win = fakeWindow({ online: false });
        expect(reloadAfterStaleChunk(preloadError(), win)).toBe(false);
        expect(win.location.reload).not.toHaveBeenCalled();
    });

    it('never reloads over a field the shopper edited', () => {
        const win = fakeWindow({ html: '<form><input name="email" value=""><input type="checkbox" name="news"><input type="hidden" name="form_key" value="k"></form>' });
        win.document.querySelector('[name="email"]').value = 'roni_cost@example.com';
        expect(reloadAfterStaleChunk(preloadError(), win)).toBe(false);
        expect(win.location.reload).not.toHaveBeenCalled();
        expect(win.storage.size).toBe(0);
    });

    it('reloads a page whose fields still hold what the server printed', () => {
        const win = fakeWindow({ html: '<form><input name="q" value="bag"><input type="checkbox" checked><input type="hidden" name="form_key"></form>' });
        win.document.querySelector('[name="form_key"]').value = 'synced';
        expect(reloadAfterStaleChunk(preloadError(), win)).toBe(true);
    });

    it('never reloads over a selection the shopper changed', () => {
        const win = fakeWindow({ html: '<form><select name="country"><option value="IT">Italy</option><option value="US" selected>United States</option></select></form>' });
        win.document.querySelector('[name="country"]').value = 'IT';
        expect(reloadAfterStaleChunk(preloadError(), win)).toBe(false);
        expect(win.location.reload).not.toHaveBeenCalled();

        const multiple = fakeWindow({ html: '<select name="size" multiple><option value="S">S</option><option value="M">M</option></select>' });
        multiple.document.querySelector('option[value="M"]').selected = true;
        expect(reloadAfterStaleChunk(preloadError(), multiple)).toBe(false);
    });

    it('reloads a page whose selects still show what the server printed, the first option when none is marked', () => {
        const win = fakeWindow({ html: '<select name="sort"><option value="position">Position</option><option value="name">Name</option></select><select name="limit"><option>12</option><option selected>24</option></select><select name="tags" multiple><option selected>a</option><option>b</option></select>' });
        expect(reloadAfterStaleChunk(preloadError(), win)).toBe(true);
    });

    it('stays on the page when the session storage is not available', () => {
        const win = fakeWindow();
        win.sessionStorage = { getItem: () => { throw new Error('denied'); }, setItem: () => {} };
        expect(reloadAfterStaleChunk(preloadError(), win)).toBe(false);
        expect(win.location.reload).not.toHaveBeenCalled();
    });
});
