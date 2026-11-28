// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installChunkLoader } from '../../entry.js';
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
    it('loads on the first matching event and ignores the next ones', async () => {
        const doc = freshDocument('<div data-quick><button type="button">Open</button></div><p>other</p>');
        const quick = vi.fn(() => Promise.resolve());
        installChunkLoader({ intent: { '[data-quick]': quick } }, { doc });

        doc.querySelector('p').dispatchEvent(new Event('focusin', { bubbles: true }));
        await flush();
        expect(quick).not.toHaveBeenCalled();

        const button = doc.querySelector('button');
        button.dispatchEvent(new Event('pointerenter'));
        button.dispatchEvent(new Event('focusin', { bubbles: true }));
        button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await flush();
        expect(quick).toHaveBeenCalledTimes(1);
    });

    it('detaches its document listeners once every intent chunk was requested', async () => {
        const doc = freshDocument('<div data-a></div><div data-b></div>');
        const remove = vi.spyOn(doc, 'removeEventListener');
        const a = vi.fn(() => Promise.resolve());
        const b = vi.fn(() => Promise.resolve());
        installChunkLoader({ intent: { '[data-a]': a, '[data-b]': b } }, { doc });

        doc.querySelector('[data-a]').dispatchEvent(new Event('touchstart', { bubbles: true }));
        expect(remove).not.toHaveBeenCalled();
        doc.querySelector('[data-b]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        const types = remove.mock.calls.map(([type]) => type).sort();
        expect(types).toEqual(['click', 'focusin', 'pointerenter', 'touchstart']);
        await flush();
        expect(a).toHaveBeenCalledTimes(1);
        expect(b).toHaveBeenCalledTimes(1);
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
