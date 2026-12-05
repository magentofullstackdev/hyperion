// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The keyboard focus after a wish list item is removed.
//
// The Remove button of a wish list card (`[data-hyperion-wishlist-remove]`,
// Magento_Wishlist::item/column/remove.phtml) drops its card with an htmx
// `delete` swap of `closest article`. The focused button goes with the card,
// so the focus would fall to the body and the next Tab would start over at
// the top of the page. The after-swap and settle events of a `delete` swap
// are dispatched on the removed card and never reach the document, so this
// works with two others:
//
//   * `htmx:beforeSwap` (on the card, still in the page): the cards next to
//     it are remembered;
//   * `htmx:afterRequest`, which htmx dispatches again on the closest
//     ancestor still in the page once the asking button is gone: when the
//     card really left, the Remove button of the next card takes the focus,
//     else the one of the previous card, else the page heading
//     (`h1#hyperion-account-heading`).
//
// A refused removal leaves the card, and the focus where the confirmation
// dialog gave it back. A shopper who moved the focus elsewhere keeps it.
// Delegated on the document, installed once.

import { restoreLostFocus } from './focus-trap.js';

const REMOVE = '[data-hyperion-wishlist-remove]';
const HEADING = '#hyperion-account-heading';

const installed = new WeakSet();

// The nearest card before or after `card` among its siblings.
function sibling(card, direction) {
    let next = direction === 'next' ? card.nextElementSibling : card.previousElementSibling;
    while (next && next.localName !== card.localName) {
        next = direction === 'next' ? next.nextElementSibling : next.previousElementSibling;
    }
    return next;
}

/**
 * @param {Document} [root]
 * @returns {() => void} removes the listeners
 */
export function installWishlistFocus(root = document) {
    if (installed.has(root)) return () => {};
    installed.add(root);

    // The removal whose answer is being swapped: its answer, its card and
    // the cards next to it.
    let pending = null;

    const onBeforeSwap = (event) => {
        const detail = event.detail ?? {};
        const asker = detail.requestConfig?.elt;
        if (!(asker instanceof Element) || !asker.matches(REMOVE)) return;
        const card = detail.target instanceof Element ? detail.target : asker.closest('article');
        if (!card) return;
        pending = { xhr: detail.xhr, card, next: sibling(card, 'next'), previous: sibling(card, 'previous') };
    };

    const onAfterRequest = (event) => {
        if (!pending || (event.detail?.xhr ?? null) !== (pending.xhr ?? null)) return;
        const { card, next, previous } = pending;
        pending = null;
        if (card.isConnected) return;
        restoreLostFocus([
            () => next?.querySelector(REMOVE),
            () => previous?.querySelector(REMOVE),
            () => root.querySelector(HEADING),
        ]);
    };

    root.addEventListener('htmx:beforeSwap', onBeforeSwap);
    root.addEventListener('htmx:afterRequest', onAfterRequest);
    return () => {
        root.removeEventListener('htmx:beforeSwap', onBeforeSwap);
        root.removeEventListener('htmx:afterRequest', onAfterRequest);
        installed.delete(root);
    };
}
