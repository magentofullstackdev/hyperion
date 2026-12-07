// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The checkout keeps what a shopper typed (addresses, the handoff entry of
 * a sign in, the override fingerprints) in the tab's `sessionStorage`, under
 * keys that start with `CHECKOUT_STORAGE_PREFIX`. The value is the one of
 * the checkout package (`CHECKOUT_STORAGE_PREFIX` of its
 * `src/store/drafts.ts`): the theme never imports that package, so a test on
 * each side compares the two.
 *
 * The cart's shipping estimator (`lib/estimate-memory.js`) remembers the
 * last destination in the browser's `localStorage`, one entry per store view
 * under keys that start with `ESTIMATE_STORAGE_PREFIX`. The recent searches
 * (`STORAGE_KEY` of `lib/search-history.js`), the recently viewed and the
 * recently compared products (`VIEWED_KEY` and `COMPARED_KEY` of
 * `lib/product-history.js`) are one `localStorage` entry each, removed by
 * their exact key. The entry script runs this module on every page, so it
 * holds those names itself instead of importing the two libraries (they stay
 * chunks of their own); a test compares them.
 *
 * The sign-out page (`Magento_Customer::logout.phtml`) prints
 * `data-hyperion-signed-out`; on that page every such entry is removed, so
 * the next person who uses the tab or the browser does not find the
 * signed-out customer's typed address, destination, recent searches,
 * recently viewed or recently compared products there. The removal runs in
 * the entry's `init()`, before the entry requests any component chunk. A
 * class that a child theme defines or queues before the parent entry runs is
 * upgraded earlier and can still read the three lists first.
 */

export const CHECKOUT_STORAGE_PREFIX = 'hyperion.checkout.';
export const ESTIMATE_STORAGE_PREFIX = 'hyperion_estimate_dest:';
export const RECENT_SEARCHES_KEY = 'hyperion_recent_searches';
export const RECENTLY_VIEWED_KEY = 'hyperion_recently_viewed';
export const RECENTLY_COMPARED_KEY = 'hyperion_recently_compared';

const SIGNED_OUT_SELECTOR = '[data-hyperion-signed-out]';

/**
 * Remove the entries of a storage whose key starts with the prefix, and the
 * entries of the exact keys; a storage the browser refuses is left alone.
 */
function forgetEntries(readStorage, prefix, ...keys) {
    try {
        const storage = readStorage();
        for (let i = 0; i < storage.length; i += 1) {
            const key = storage.key(i);
            if (key?.startsWith(prefix)) keys.push(key);
        }
        keys.forEach((key) => storage.removeItem(key));
    } catch {
        // No storage, no entry to remove.
    }
}

/** Remove every checkout entry of the tab's session storage. */
export function forgetCheckoutDrafts() {
    forgetEntries(() => window.sessionStorage, CHECKOUT_STORAGE_PREFIX);
}

/**
 * On the sign-out page, remove the checkout entries of the tab, the
 * destinations the shipping estimator remembered, the recent searches, the
 * recently viewed and the recently compared products.
 */
export function forgetCheckoutDraftsAfterSignOut(root = document) {
    if (!root.querySelector(SIGNED_OUT_SELECTOR)) return;
    forgetCheckoutDrafts();
    forgetEntries(
        () => window.localStorage,
        ESTIMATE_STORAGE_PREFIX,
        RECENT_SEARCHES_KEY,
        RECENTLY_VIEWED_KEY,
        RECENTLY_COMPARED_KEY,
    );
}
