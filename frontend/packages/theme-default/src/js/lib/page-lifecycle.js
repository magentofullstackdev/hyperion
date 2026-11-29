// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The life of a page after its first load: activation of a prerendered page,
// the session marker cookies, the header state request they gate, and the
// return of a page from the back / forward cache.
//
// Edge-cached pages carry the guest state of the header. The session state
// (account menu, counters, mini-cart badge) arrives in ONE request, issued by
// the header's `hx-trigger="hyperion:header-state"` element when this module
// dispatches that event, and only when a cookie says the visitor has state on
// the server: a visitor without one is answered by the cached page alone and
// never receives a session cookie.

import { ensureFormKey } from './form-key.js';

export const HEADER_STATE_SELECTOR = '[hx-trigger="hyperion:header-state"]';
export const HEADER_STATE_EVENT = 'hyperion:header-state';
export const HEADER_STATE_REFRESH_EVENT = 'hyperion:header-state-refresh';
export const HEADER_STATE_RETRY_MS = 2000;

// Core writes `private_content_version` on every storefront POST,
// `persistent_shopping_cart` for a remembered customer and `mage-messages`
// for a message the next page shows; the server writes `hyperion_state` at
// sign in and at the first quote, and removes it at sign out. The form key
// cookie is no marker: every visitor gets one.
const MARKERS = ['private_content_version', 'persistent_shopping_cart', 'mage-messages', 'hyperion_state'];
const EMPTY_VALUES = ['', '[]', '%5B%5D'];

/**
 * Run `fn` once the page is shown to the visitor: at once, or when a
 * prerendered page is activated (nothing of a prerender that is never shown
 * should reach the server or the analytics).
 *
 * @param {() => void} fn
 */
export function whenActivated(fn) {
    if (document.prerendering) document.addEventListener('prerenderingchange', () => fn(), { once: true });
    else fn();
}

// The marker cookies with their values, sorted: equal strings mean that no
// session action happened in between.
function markers(doc) {
    return doc.cookie.split(';').map((piece) => piece.trim()).filter((piece) => {
        const at = piece.indexOf('=');
        return at > 0 && MARKERS.includes(piece.slice(0, at)) && !EMPTY_VALUES.includes(piece.slice(at + 1));
    }).sort().join(';');
}

/**
 * Whether a cookie says this visitor has session state on the server.
 *
 * @param {Document} [doc]
 * @returns {boolean}
 */
export function hasSessionMarker(doc = document) {
    return markers(doc) !== '';
}

let asked = false;
let seen = null;
let retried = false;
let installed = false;

/**
 * Ask for the header state when a marker exists. `again` is a re-run (a
 * restored page, another tab's change): it asks as well when this page asked
 * before, so state shown earlier is replaced even after the markers went.
 *
 * @param {Document} [doc]
 * @param {boolean} [again]
 * @returns {boolean} whether the request was issued
 */
export function requestHeaderState(doc = document, again = false) {
    seen = markers(doc);
    const element = doc.querySelector(HEADER_STATE_SELECTOR);
    const htmx = window.htmx;
    if (!element || typeof htmx?.trigger !== 'function' || !(seen || (again && asked))) return false;
    asked = true;
    htmx.trigger(element, HEADER_STATE_EVENT);
    return true;
}

/**
 * Whether an htmx event detail belongs to the header state request.
 *
 * @param {{elt?: Element, pathInfo?: {requestPath?: string}}} [detail]
 * @returns {boolean}
 */
export function isHeaderStateRequest(detail) {
    return !!detail?.elt?.matches?.(HEADER_STATE_SELECTOR)
        || String(detail?.pathInfo?.requestPath || '').includes('hyperion/header/state');
}

/**
 * A failed header state request is asked once more, quietly; the page keeps
 * the guest state if that fails too.
 *
 * @param {Document} [doc]
 */
export function retryHeaderState(doc = document) {
    if (retried) return;
    retried = true;
    setTimeout(() => requestHeaderState(doc, true), HEADER_STATE_RETRY_MS);
}

// A page shown again from the back / forward cache kept the DOM of the moment
// it was left: the form key, the header state, the mini-cart body, toasts,
// open drawers and the "Added" state of the buttons may all be stale.
function restored(doc) {
    ensureFormKey();
    requestHeaderState(doc, true);
    doc.dispatchEvent(new CustomEvent('hyperion:cart-changed'));
    doc.querySelectorAll('[data-hyperion-added]').forEach((el) => el.removeAttribute('data-hyperion-added'));
    doc.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
    // The drawers close only when open: their close() moves the focus.
    doc.querySelectorAll('hyperion-mini-cart, hyperion-dropdown').forEach((drawer) => {
        if (drawer._open) drawer.close();
    });
    return import('./scroll-lock.js').then((m) => m.dismissAllNotifications(doc));
}

/**
 * Start the header state gate and the restore handling. Idempotent.
 *
 * - at activation, once `ready` resolved (the entry passes the end of the
 *   deferred scripts: htmx has then processed the document): one request
 *   when a marker exists, none otherwise;
 * - `hyperion:header-state-refresh` on the document (another tab changed the
 *   cart): asked again;
 * - the tab becomes visible and the markers changed meanwhile (a sign in or
 *   out in another tab): asked again;
 * - `pageshow` of a page restored from the back / forward cache: asked again,
 *   plus the reset of what a restored page keeps.
 *
 * @param {Document} [doc]
 * @param {Promise<unknown>} [ready]
 */
export function installPageLifecycle(doc = document, ready = Promise.resolve()) {
    if (installed) return;
    installed = true;
    whenActivated(() => ready.then(() => requestHeaderState(doc)));
    doc.addEventListener(HEADER_STATE_REFRESH_EVENT, () => requestHeaderState(doc, true));
    doc.addEventListener('visibilitychange', () => {
        if (doc.visibilityState === 'visible' && seen !== null && markers(doc) !== seen) requestHeaderState(doc, true);
    });
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) restored(doc);
    });
}
