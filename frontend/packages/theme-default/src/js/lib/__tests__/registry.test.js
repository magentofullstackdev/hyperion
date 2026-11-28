// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installChunkLoader } from '../../entry.js';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

let counter = 0;
/** A tag no other test of this file defined (the element registry cannot forget one). */
const freshTag = (name) => `hyperion-registry-${name}-${++counter}`;

/** A registry module evaluated again, as on a new page. */
async function loadRegistry() {
    vi.resetModules();
    return import('../registry.js');
}

const freshDocument = (html = '') => {
    const doc = document.implementation.createHTMLDocument('registry');
    doc.body.innerHTML = html;
    return doc;
};

beforeEach(() => {
    delete window.hyperionQueue;
    delete window.hyperion;
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('registry: define', () => {
    it('registers a class when the tag is free and records the claim', async () => {
        const { define, isClaimed } = await loadRegistry();
        const tag = freshTag('free');
        class Element extends HTMLElement {}
        expect(isClaimed(tag)).toBe(false);
        expect(define(tag, Element)).toBe(true);
        expect(customElements.get(tag)).toBe(Element);
        expect(isClaimed(tag)).toBe(true);
    });

    it('claims a tag without defining it when the class is null', async () => {
        const { define, isClaimed } = await loadRegistry();
        const tag = freshTag('removed');
        expect(define(tag, null)).toBe(true);
        expect(isClaimed(tag)).toBe(true);
        expect(customElements.get(tag)).toBeUndefined();
        class Late extends HTMLElement {}
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        expect(define(tag, Late)).toBe(false);
        expect(customElements.get(tag)).toBeUndefined();
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('ignores every later definition of a claimed tag with one console warning', async () => {
        const { define } = await loadRegistry();
        const tag = freshTag('twice');
        class First extends HTMLElement {}
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        define(tag, First);
        expect(define(tag, class extends HTMLElement {})).toBe(false);
        expect(define(tag, class extends HTMLElement {})).toBe(false);
        expect(customElements.get(tag)).toBe(First);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0][0]).toContain(tag);
    });

    it('treats an element defined without the registry as claimed', async () => {
        const { define, isClaimed } = await loadRegistry();
        const tag = freshTag('direct');
        class Direct extends HTMLElement {}
        customElements.define(tag, Direct);
        expect(isClaimed(tag)).toBe(true);
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        expect(define(tag, class extends HTMLElement {})).toBe(false);
        expect(customElements.get(tag)).toBe(Direct);
    });

    it('refuses a name that is not a custom element name, so a library selector is never claimed', async () => {
        const { define, isClaimed } = await loadRegistry();
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        expect(define('[data-hyperion-topmenu]', null)).toBe(false);
        expect(define('gallery', null)).toBe(false);
        expect(isClaimed('[data-hyperion-topmenu]')).toBe(false);
        expect(error).toHaveBeenCalledTimes(2);
    });

    it('registers a subclass of a theme component in place of the theme class', async () => {
        const { define } = await loadRegistry();
        window.hyperion = { define };
        const { HyperionGallery } = await import('../../components/gallery.js');
        class ChildGallery extends HyperionGallery {}
        define('hyperion-gallery', ChildGallery);

        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        await import('../../components/hyperion-gallery.js');
        expect(customElements.get('hyperion-gallery')).toBe(ChildGallery);
        expect(warn).toHaveBeenCalledTimes(1);
        const element = document.createElement('hyperion-gallery');
        expect(element).toBeInstanceOf(HyperionGallery);
    });
});

describe('registry: the confirm dialog', () => {
    it('refuses to remove the dialog with one warning, so the confirmations keep working', async () => {
        const { define } = await loadRegistry();
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        expect(define('hyperion-confirm', null)).toBe(false);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0][0]).toContain('cannot be removed');
    });

    it('refuses a missing class for the dialog as well (a mistyped import is undefined, not null)', async () => {
        const { define } = await loadRegistry();
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        expect(define('hyperion-confirm', undefined)).toBe(false);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0][0]).toContain('cannot be removed');
    });
});

describe('registry: a chunk that defines several elements', () => {
    it('still loads the chunk when only one of its tags is claimed, and the other tag gets the theme class', async () => {
        const { define, isClaimed } = await loadRegistry();
        window.hyperion = { define };
        class ChildTabs extends HTMLElement {}
        define('hyperion-tabs', ChildTabs);
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const load = vi.fn(() => import('../../components/hyperion-tabs.js'));
        installChunkLoader(
            { presence: { 'hyperion-tabs, hyperion-tab': load } },
            { doc: freshDocument('<hyperion-tabs></hyperion-tabs>'), claimed: isClaimed },
        );
        await vi.waitFor(() => expect(customElements.get('hyperion-tab')).toBeDefined());
        const { HyperionTab } = await import('../../components/tabs.js');
        expect(load).toHaveBeenCalledTimes(1);
        expect(customElements.get('hyperion-tab')).toBe(HyperionTab);
        expect(customElements.get('hyperion-tabs')).toBe(ChildTabs);
        expect(warn).not.toHaveBeenCalled();
    });

    it('skips the chunk when every tag it defines is claimed', async () => {
        const { define, isClaimed } = await loadRegistry();
        const outer = freshTag('outer');
        const inner = freshTag('inner');
        define(outer, null);
        define(inner, class extends HTMLElement {});
        const load = vi.fn(() => Promise.resolve());
        installChunkLoader(
            { presence: { [`${outer}, ${inner}`]: load } },
            { doc: freshDocument(`<${outer}></${outer}>`), claimed: isClaimed },
        );
        await flush();
        expect(load).not.toHaveBeenCalled();
    });
});

describe('registry: the queue of scripts that run before it', () => {
    it('drains the definitions queued before it loaded', async () => {
        const tag = freshTag('queued');
        const removed = freshTag('queued-null');
        class Queued extends HTMLElement {}
        window.hyperionQueue = [[tag, Queued], [removed, null]];
        const { isClaimed } = await loadRegistry();
        expect(customElements.get(tag)).toBe(Queued);
        expect(isClaimed(removed)).toBe(true);
        expect(customElements.get(removed)).toBeUndefined();
    });

    it('defines at once what is pushed to the queue after it loaded', async () => {
        const { isClaimed } = await loadRegistry();
        const tag = freshTag('pushed');
        class Pushed extends HTMLElement {}
        window.hyperionQueue.push([tag, Pushed]);
        expect(customElements.get(tag)).toBe(Pushed);
        expect(isClaimed(tag)).toBe(true);
    });

    it('keeps draining after a queued definition that throws', async () => {
        const broken = freshTag('broken');
        const tag = freshTag('after-broken');
        class After extends HTMLElement {}
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        window.hyperionQueue = [[broken, {}], [tag, After]];
        await loadRegistry();
        expect(error).toHaveBeenCalledTimes(1);
        expect(customElements.get(tag)).toBe(After);
    });
});

/**
 * The parent registers its element from a lazy chunk that the entry's loader
 * requests; a child theme's bundle may run at any point around it.
 */
describe('registry: the order of a child theme bundle and the parent chunk', () => {
    function parentChunk(define, tag, Parent) {
        let arrive;
        const arrived = new Promise((resolve) => { arrive = resolve; });
        const load = vi.fn(() => arrived.then(() => define(tag, Parent)));
        return { load, arrive };
    }

    it('child bundle before the parent entry: the queued class wins and the chunk is never requested', async () => {
        const tag = freshTag('order-queue');
        class Child extends HTMLElement {}
        window.hyperionQueue = [[tag, Child]];
        const { define, isClaimed } = await loadRegistry();
        const { load } = parentChunk(define, tag, class extends HTMLElement {});
        installChunkLoader({ presence: { [tag]: load } }, { doc: freshDocument(`<${tag}></${tag}>`), claimed: isClaimed });
        await flush();
        expect(load).not.toHaveBeenCalled();
        expect(customElements.get(tag)).toBe(Child);
    });

    it('child bundle after the entry, before the chunk is requested: the child wins and the chunk is never requested', async () => {
        const { define, isClaimed } = await loadRegistry();
        const tag = freshTag('order-before-request');
        let open;
        const ready = new Promise((resolve) => { open = resolve; });
        const { load } = parentChunk(define, tag, class extends HTMLElement {});
        installChunkLoader({ eager: { [tag]: load } }, { doc: freshDocument(), ready, claimed: isClaimed });
        class Child extends HTMLElement {}
        define(tag, Child);
        open();
        await flush();
        expect(load).not.toHaveBeenCalled();
        expect(customElements.get(tag)).toBe(Child);
    });

    it('child bundle while the requested chunk is on its way: the child wins, the parent definition is ignored with one warning', async () => {
        const { define, isClaimed } = await loadRegistry();
        const tag = freshTag('order-in-flight');
        class Parent extends HTMLElement {}
        const { load, arrive } = parentChunk(define, tag, Parent);
        installChunkLoader({ presence: { [tag]: load } }, { doc: freshDocument(`<${tag}></${tag}>`), claimed: isClaimed });
        await flush();
        expect(load).toHaveBeenCalledTimes(1);

        class Child extends HTMLElement {}
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        expect(define(tag, Child)).toBe(true);
        arrive();
        await flush();
        expect(customElements.get(tag)).toBe(Child);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('child bundle after the parent registered: the parent class stays, the child definition is ignored with one warning', async () => {
        const { define, isClaimed } = await loadRegistry();
        const tag = freshTag('order-late');
        class Parent extends HTMLElement {}
        const { load, arrive } = parentChunk(define, tag, Parent);
        installChunkLoader({ presence: { [tag]: load } }, { doc: freshDocument(`<${tag}></${tag}>`), claimed: isClaimed });
        arrive();
        await flush();
        expect(customElements.get(tag)).toBe(Parent);

        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        expect(define(tag, class extends HTMLElement {})).toBe(false);
        expect(customElements.get(tag)).toBe(Parent);
        expect(warn).toHaveBeenCalledTimes(1);
    });
});
