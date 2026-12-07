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
 * under keys that start with `ESTIMATE_STORAGE_PREFIX`.
 *
 * The sign-out page (`Magento_Customer::logout.phtml`) prints
 * `data-hyperion-signed-out`; on that page every such entry is removed, so
 * the next person who uses the tab or the browser does not find the
 * signed-out customer's typed address or destination there.
 */

export const CHECKOUT_STORAGE_PREFIX = 'hyperion.checkout.';
export const ESTIMATE_STORAGE_PREFIX = 'hyperion_estimate_dest:';

const SIGNED_OUT_SELECTOR = '[data-hyperion-signed-out]';

/** Remove the entries of a storage whose key starts with a prefix; a storage the browser refuses is left alone. */
function forgetEntries(readStorage, prefix) {
    try {
        const storage = readStorage();
        const keys = [];
        for (let i = 0; i < storage.length; i += 1) {
            const key = storage.key(i);
            if (key !== null && key.startsWith(prefix)) keys.push(key);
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
 * On the sign-out page, remove the checkout entries of the tab and the
 * destinations the shipping estimator remembered.
 */
export function forgetCheckoutDraftsAfterSignOut(root = document) {
    if (!root.querySelector(SIGNED_OUT_SELECTOR)) return;
    forgetCheckoutDrafts();
    forgetEntries(() => window.localStorage, ESTIMATE_STORAGE_PREFIX);
}
