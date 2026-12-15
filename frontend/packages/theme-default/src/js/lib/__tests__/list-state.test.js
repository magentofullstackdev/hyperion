// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';

// The module keeps its state and its wiring at module level: every test
// imports a fresh copy.
async function load() {
    vi.resetModules();
    return import('../list-state.js');
}

function header({ wishlist = null, summary = null, compare = null, compareItems = null } = {}) {
    const root = document.createElement('div');
    root.id = 'header-actions';
    const wishlistAnchor = document.createElement('a');
    wishlistAnchor.id = 'hyperion-wishlist-count';
    if (wishlist !== null) wishlistAnchor.setAttribute('data-hyperion-wishlist-items', wishlist);
    if (summary !== null) wishlistAnchor.setAttribute('data-hyperion-wishlist-summary', summary);
    const compareAnchor = document.createElement('a');
    compareAnchor.id = 'hyperion-compare-count';
    if (compare !== null) compareAnchor.setAttribute('data-hyperion-compare-ids', compare);
    if (compareItems !== null) compareAnchor.setAttribute('data-hyperion-compare-items', compareItems);
    root.append(wishlistAnchor, compareAnchor);
    document.body.append(root);
    return { root, wishlistAnchor, compareAnchor };
}

const swap = (target, type = 'htmx:oobAfterSwap', detail = {}) => target.dispatchEvent(
    new CustomEvent(type, { bubbles: true, detail }),
);

describe('list-state', () => {
    let errorSpy;

    beforeEach(() => {
        document.body.innerHTML = '';
        errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        errorSpy.mockRestore();
    });

    test('calls a new subscriber at once with the state of the header anchors', async () => {
        header({
            wishlist: '{"12":"301","7":302}',
            summary: '[{"id":12,"name":"Bag","item":301,"qty":1},{"id":7,"item":302}]',
            compare: '5, 9',
            compareItems: '[{"id":5,"name":"Tee","url":"/tee.html"},{"id":9,"name":"Cap","url":"/cap.html"}]',
        });
        const { subscribe, getListState } = await load();
        const listener = vi.fn();

        subscribe(listener);

        expect(listener).toHaveBeenCalledTimes(1);
        const state = listener.mock.calls[0][0];
        expect(state).toBe(getListState());
        expect([...state.wishlist]).toEqual([[7, 302], [12, 301]]);
        expect([...state.compare]).toEqual([5, 9]);
        expect(state.wishlistItems.map((item) => item.id)).toEqual([12, 7]);
        expect(state.compareItems.map((item) => item.name)).toEqual(['Tee', 'Cap']);
    });

    test('reads an empty state when the header carries no anchors', async () => {
        const { subscribe } = await load();
        const listener = vi.fn();

        subscribe(listener);

        const state = listener.mock.calls[0][0];
        expect(state.wishlist.size).toBe(0);
        expect(state.compare.size).toBe(0);
        expect(state.wishlistItems).toEqual([]);
        expect(state.compareItems).toEqual([]);
    });

    test('drops malformed values instead of throwing during a swap', async () => {
        header({
            wishlist: '{"12": 301',
            summary: '{"id": 12}',
            compare: '3, x, -4, 0, , 3, 8.5e0',
            compareItems: '[null, {"name":"no id"}, {"id":"0"}, {"id":"6","name":"Kept"}]',
        });
        const { subscribe } = await load();
        const listener = vi.fn();

        subscribe(listener);

        const state = listener.mock.calls[0][0];
        expect(state.wishlist.size).toBe(0);
        expect(state.wishlistItems).toEqual([]);
        expect([...state.compare]).toEqual([3, 8.5]);
        expect(state.compareItems).toEqual([{ id: '6', name: 'Kept' }]);
    });

    test('keeps a wish list product whose item id is not a number, with item id 0', async () => {
        header({ wishlist: '{"12":"abc","x":5,"-3":4,"0":1}' });
        const { subscribe } = await load();
        const listener = vi.fn();

        subscribe(listener);

        expect([...listener.mock.calls[0][0].wishlist]).toEqual([[12, 0]]);
    });

    test('notifies after an out of band swap of an anchor with the new state', async () => {
        const { wishlistAnchor } = header({ wishlist: '{}' });
        const { subscribe } = await load();
        const listener = vi.fn();
        subscribe(listener);

        wishlistAnchor.setAttribute('data-hyperion-wishlist-items', '{"42":"900"}');
        swap(wishlistAnchor);

        expect(listener).toHaveBeenCalledTimes(2);
        expect(listener.mock.calls[1][0].wishlist.get(42)).toBe(900);
    });

    test('notifies after a swap of an element that holds an anchor', async () => {
        const { root, compareAnchor } = header({ compare: '1' });
        const { subscribe } = await load();
        const listener = vi.fn();
        subscribe(listener);

        compareAnchor.setAttribute('data-hyperion-compare-ids', '1,2');
        swap(root, 'htmx:afterSwap');

        expect(listener).toHaveBeenCalledTimes(2);
        expect([...listener.mock.calls[1][0].compare]).toEqual([1, 2]);
    });

    test('notifies when only the swap target of the event detail holds an anchor', async () => {
        const { root, compareAnchor } = header({ compare: '1' });
        const elsewhere = document.createElement('section');
        document.body.append(elsewhere);
        const { subscribe } = await load();
        const listener = vi.fn();
        subscribe(listener);

        compareAnchor.setAttribute('data-hyperion-compare-ids', '4');
        swap(elsewhere, 'htmx:afterSwap', { target: root });

        expect(listener).toHaveBeenCalledTimes(2);
        expect([...listener.mock.calls[1][0].compare]).toEqual([4]);
    });

    test('ignores a swap that touches no anchor, and keeps the state it had', async () => {
        const { compareAnchor } = header({ compare: '1' });
        const grid = document.createElement('div');
        document.body.append(grid);
        const { subscribe, getListState } = await load();
        const listener = vi.fn();
        subscribe(listener);

        compareAnchor.setAttribute('data-hyperion-compare-ids', '1,2,3');
        swap(grid, 'htmx:afterSwap');
        swap(grid, 'htmx:afterSwap', { target: null });

        expect(listener).toHaveBeenCalledTimes(1);
        expect([...getListState().compare]).toEqual([1]);
    });

    test('wires the swap listeners once for any number of subscribers', async () => {
        const { wishlistAnchor } = header({ wishlist: '{}' });
        const { subscribe } = await load();
        const first = vi.fn();
        const second = vi.fn();
        subscribe(first);
        subscribe(second);

        swap(wishlistAnchor);

        expect(first).toHaveBeenCalledTimes(2);
        expect(second).toHaveBeenCalledTimes(2);
    });

    test('stops notifying a subscriber once it unsubscribes', async () => {
        const { wishlistAnchor } = header({ wishlist: '{}' });
        const { subscribe } = await load();
        const listener = vi.fn();
        const unsubscribe = subscribe(listener);

        expect(unsubscribe()).toBe(true);
        swap(wishlistAnchor);

        expect(listener).toHaveBeenCalledTimes(1);
    });

    test('a subscriber that throws does not keep the others from the update', async () => {
        const { wishlistAnchor } = header({ wishlist: '{}' });
        const { subscribe } = await load();
        let armed = false;
        const failing = vi.fn(() => {
            if (armed) throw new Error('broken subscriber');
        });
        const healthy = vi.fn();
        subscribe(failing);
        subscribe(healthy);

        armed = true;
        swap(wishlistAnchor);

        expect(healthy).toHaveBeenCalledTimes(2);
        expect(errorSpy).toHaveBeenCalledWith('[hyperion] list-state subscriber failed', expect.any(Error));
    });

    test('waits for DOMContentLoaded to wire when the body does not exist yet', async () => {
        const { wishlistAnchor } = header({ wishlist: '{"3":"30"}' });
        const { subscribe, getListState } = await load();
        Object.defineProperty(document, 'body', { configurable: true, get: () => null });
        const listener = vi.fn();
        try {
            subscribe(listener);
        } finally {
            delete document.body;
        }
        expect(document.body).not.toBeNull();

        // Called at once with the empty state: nothing was read yet.
        expect(listener.mock.calls[0][0].wishlist.size).toBe(0);
        swap(wishlistAnchor);
        expect(listener).toHaveBeenCalledTimes(1);

        // Wiring reads the anchors and notifies nobody.
        document.dispatchEvent(new Event('DOMContentLoaded'));
        expect(getListState().wishlist.get(3)).toBe(30);
        expect(listener).toHaveBeenCalledTimes(1);
        wishlistAnchor.setAttribute('data-hyperion-wishlist-items', '{"3":"31"}');
        swap(wishlistAnchor);

        expect(listener).toHaveBeenCalledTimes(2);
        expect(listener.mock.calls[1][0].wishlist.get(3)).toBe(31);
    });
});
