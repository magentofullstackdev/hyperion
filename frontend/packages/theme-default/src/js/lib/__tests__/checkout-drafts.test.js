// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// checkout-drafts -- the sign-out page removes the checkout's typed data of
// the tab, the destinations the cart's shipping estimator remembered, the
// recent searches, the recently viewed and the recently compared products.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
    CHECKOUT_STORAGE_PREFIX, RECENT_SEARCHES_KEY, RECENTLY_COMPARED_KEY, RECENTLY_VIEWED_KEY, forgetCheckoutDrafts,
    forgetCheckoutDraftsAfterSignOut,
} from '../checkout-drafts.js';
import { installEstimateMemory } from '../estimate-memory.js';
import { STORAGE_KEY, getRecentSearches, recordSearch } from '../search-history.js';
import { COMPARED_KEY, VIEWED_KEY, getHistory, recordCompared, recordViewed } from '../product-history.js';

const here = dirname(fileURLToPath(import.meta.url));
const CHECKOUT_DRAFTS = resolve(here, '../../../../../module-checkout/src/store/drafts.ts');
const LOGOUT_TEMPLATE = resolve(here, '../../../../../../../app/design/frontend/Magentofullstackdev/hyperion/Magento_Customer/templates/logout.phtml');

/** What the checkout leaves in a tab: a draft, the handoff entry of a sign in, an override fingerprint. */
const CHECKOUT_KEYS = [
    'hyperion.checkout.draft.v1:en_us:465',
    'hyperion.checkout.draft.v1:handoff:en_us',
    'hyperion.checkout.override.v2:en_us:465',
];

describe('checkout drafts at a sign-out', () => {
    beforeEach(() => {
        window.sessionStorage.clear();
        for (const key of CHECKOUT_KEYS) window.sessionStorage.setItem(key, '{"street":["77 Private Lane"]}');
        window.sessionStorage.setItem('unrelated', 'kept');
        window.localStorage.setItem('hyperion.checkout.local', 'kept');
        document.body.innerHTML = '';
    });

    afterEach(() => {
        vi.restoreAllMocks();
        window.sessionStorage.clear();
        window.localStorage.clear();
    });

    test('the sign-out page removes every checkout entry of the tab and nothing else', () => {
        document.body.innerHTML = '<div data-hyperion-signed-out><h1>You are signed out</h1></div>';

        forgetCheckoutDraftsAfterSignOut(document);

        for (const key of CHECKOUT_KEYS) expect(window.sessionStorage.getItem(key)).toBeNull();
        expect(window.sessionStorage.getItem('unrelated')).toBe('kept');
        expect(window.localStorage.getItem('hyperion.checkout.local')).toBe('kept');
    });

    test('any other page keeps them', () => {
        document.body.innerHTML = '<main><h1>Home</h1></main>';

        forgetCheckoutDraftsAfterSignOut(document);

        for (const key of CHECKOUT_KEYS) expect(window.sessionStorage.getItem(key)).not.toBeNull();
    });

    test('a storage the browser refuses is left alone', () => {
        vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
            throw new DOMException('denied', 'SecurityError');
        });
        expect(() => forgetCheckoutDrafts()).not.toThrow();
    });

    test('the sign-out page removes every destination the shipping estimator remembered, in every store view', () => {
        window.localStorage.setItem('hyperion_estimate_dest:default', '{"country_id":"US","postcode":"96813"}');
        window.localStorage.setItem('hyperion_estimate_dest:it_it', '{"country_id":"IT","postcode":"00100"}');
        document.body.innerHTML = '<div data-hyperion-signed-out><h1>You are signed out</h1></div>';

        forgetCheckoutDraftsAfterSignOut(document);

        expect(window.localStorage.getItem('hyperion_estimate_dest:default')).toBeNull();
        expect(window.localStorage.getItem('hyperion_estimate_dest:it_it')).toBeNull();
        expect(window.localStorage.getItem('hyperion.checkout.local')).toBe('kept');
    });

    test('any other page keeps the remembered destinations', () => {
        window.localStorage.setItem('hyperion_estimate_dest:default', '{"country_id":"US","postcode":"96813"}');
        document.body.innerHTML = '<main><h1>Home</h1></main>';

        forgetCheckoutDraftsAfterSignOut(document);

        expect(window.localStorage.getItem('hyperion_estimate_dest:default')).not.toBeNull();
    });

    test('the destination the estimator stores is one the sign-out page removes', () => {
        document.body.innerHTML = `
            <div id="hyperion-cart-items">
                <details open data-hyperion-cart-estimate data-hyperion-estimate-key="default" data-hyperion-estimate-outcome="rates">
                    <form data-hyperion-cart-estimate-form>
                        <select name="country_id"><option value="US" selected>United States</option></select>
                        <input type="text" name="postcode" value="96813">
                    </form>
                </details>
            </div>`;
        installEstimateMemory(document);
        const form = document.querySelector('[data-hyperion-cart-estimate-form]');
        const xhr = {};
        form.dispatchEvent(new CustomEvent('htmx:beforeRequest', { bubbles: true, detail: { elt: form, xhr, requestConfig: { elt: form } } }));
        const items = document.getElementById('hyperion-cart-items');
        items.dispatchEvent(new CustomEvent('htmx:afterSwap', { bubbles: true, detail: { elt: form, xhr, target: items } }));
        expect(window.localStorage.length).toBe(2);

        document.body.innerHTML = '<div data-hyperion-signed-out></div>';
        forgetCheckoutDraftsAfterSignOut(document);

        expect(window.localStorage.length).toBe(1);
        expect(window.localStorage.getItem('hyperion.checkout.local')).toBe('kept');
    });

    test('a local storage the browser refuses still lets the drafts of the tab go', () => {
        vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
            throw new DOMException('denied', 'SecurityError');
        });
        document.body.innerHTML = '<div data-hyperion-signed-out></div>';

        expect(() => forgetCheckoutDraftsAfterSignOut(document)).not.toThrow();
        for (const key of CHECKOUT_KEYS) expect(window.sessionStorage.getItem(key)).toBeNull();
    });

    test('the sign-out page removes the recent searches, the recently viewed and the recently compared products the storefront recorded', () => {
        recordSearch('Joust Duffle', '/');
        recordSearch('jacket', '/it/');
        recordViewed({ id: 7, name: 'Joust Duffle Bag', url: '/joust-duffle-bag.html', scope: 'default-USD' });
        recordCompared({ id: 9, name: 'Fusion Backpack', url: '/fusion-backpack.html', scope: 'default-USD' });
        expect(getRecentSearches('/')).toEqual(['joust duffle']);
        expect(getHistory(VIEWED_KEY, 'default-USD')).toHaveLength(1);
        expect(getHistory(COMPARED_KEY, 'default-USD')).toHaveLength(1);
        document.body.innerHTML = '<div data-hyperion-signed-out><h1>You are signed out</h1></div>';

        forgetCheckoutDraftsAfterSignOut(document);

        expect(getRecentSearches('/')).toEqual([]);
        expect(getRecentSearches('/it/')).toEqual([]);
        expect(getHistory(VIEWED_KEY, 'default-USD')).toEqual([]);
        expect(getHistory(COMPARED_KEY, 'default-USD')).toEqual([]);
        expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
        expect(window.localStorage.getItem(VIEWED_KEY)).toBeNull();
        expect(window.localStorage.getItem(COMPARED_KEY)).toBeNull();
        expect(window.localStorage.getItem('hyperion.checkout.local')).toBe('kept');
    });

    test('any other page keeps the recent searches, the recently viewed and the recently compared products', () => {
        recordSearch('jacket', '/');
        recordViewed({ id: 7, name: 'Joust Duffle Bag', url: '/joust-duffle-bag.html', scope: 'default-USD' });
        recordCompared({ id: 9, name: 'Fusion Backpack', url: '/fusion-backpack.html', scope: 'default-USD' });
        document.body.innerHTML = '<main><h1>Home</h1></main>';

        forgetCheckoutDraftsAfterSignOut(document);

        expect(getRecentSearches('/')).toEqual(['jacket']);
        expect(getHistory(VIEWED_KEY, 'default-USD')).toHaveLength(1);
        expect(getHistory(COMPARED_KEY, 'default-USD')).toHaveLength(1);
    });

    test('a local storage that refuses to remove an entry does not break the sign-out page', () => {
        // happy-dom's storage is a proxy that hides its own methods from
        // `vi.restoreAllMocks()`: a spy on `removeItem` of the instance would
        // outlive this test, so the storage is replaced through its getter.
        const storage = window.localStorage;
        storage.setItem(RECENT_SEARCHES_KEY, '{"/":["jacket"]}');
        const removeItem = vi.fn(() => {
            throw new DOMException('denied', 'SecurityError');
        });
        vi.spyOn(window, 'localStorage', 'get').mockReturnValue({
            get length() { return storage.length; },
            key: (index) => storage.key(index),
            removeItem,
        });
        document.body.innerHTML = '<div data-hyperion-signed-out></div>';

        expect(() => forgetCheckoutDraftsAfterSignOut(document)).not.toThrow();
        expect(removeItem).toHaveBeenCalled();
        for (const key of CHECKOUT_KEYS) expect(window.sessionStorage.getItem(key)).toBeNull();
    });

    test('the sign-out page keeps a longer key that only starts with the name of a list', () => {
        const lists = [RECENT_SEARCHES_KEY, RECENTLY_VIEWED_KEY, RECENTLY_COMPARED_KEY];
        for (const key of lists) {
            window.localStorage.setItem(key, '{}');
            window.localStorage.setItem(`${key}_archive`, 'kept');
        }
        document.body.innerHTML = '<div data-hyperion-signed-out></div>';

        forgetCheckoutDraftsAfterSignOut(document);

        for (const key of lists) {
            expect(window.localStorage.getItem(key)).toBeNull();
            expect(window.localStorage.getItem(`${key}_archive`)).toBe('kept');
        }
    });

    test('the history keys are the ones the two history libraries write', () => {
        expect(RECENT_SEARCHES_KEY).toBe(STORAGE_KEY);
        expect(RECENTLY_VIEWED_KEY).toBe(VIEWED_KEY);
        expect(RECENTLY_COMPARED_KEY).toBe(COMPARED_KEY);
    });

    test('the sign-out template prints the marker', () => {
        expect(readFileSync(LOGOUT_TEMPLATE, 'utf8')).toMatch(/<div [^>]*\bdata-hyperion-signed-out\b/);
    });

    test('the prefix is the one every key of the checkout starts with', () => {
        const source = readFileSync(CHECKOUT_DRAFTS, 'utf8');
        expect(/export const CHECKOUT_STORAGE_PREFIX = '([^']+)';/.exec(source)?.[1]).toBe(CHECKOUT_STORAGE_PREFIX);
        for (const key of CHECKOUT_KEYS) expect(key.startsWith(CHECKOUT_STORAGE_PREFIX)).toBe(true);
    });
});
