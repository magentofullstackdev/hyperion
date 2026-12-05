// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The popularity request of the search results page.
//
// A results page served from the cache never runs the code that counts its
// query on the server, so the page carries a marker when the count is left
// to the browser:
//
//     <span hidden data-hyperion-search-beacon data-url="..." data-q="..."></span>
//
// and this module posts `q` and `form_key` to `data-url` once per page view,
// in an idle slot, by `navigator.sendBeacon` (a `keepalive` fetch where the
// browser has none or refuses to queue it). The answer is not read.
//
// What does not send:
//   - a second call on the same document: the grid swaps of the listing
//     (filters, sort, pages, Load more) never post again, whatever they
//     bring into the page;
//   - a page restored from the back / forward cache (`pageshow` with
//     `persisted`): the request of the view that ended is dropped when it
//     was still waiting;
//   - a prerendered page, until it is shown (`prerenderingchange`);
//   - an automated browser (`navigator.webdriver`), unless the document
//     element or the marker carries `data-hyperion-beacon-test`.

import { ensureFormKey, readFormKeyCookie } from './form-key.js';

export const BEACON_SELECTOR = '[data-hyperion-search-beacon]';
export const TEST_ATTRIBUTE = 'data-hyperion-beacon-test';
export const IDLE_TIMEOUT_MS = 2000;

// The documents whose marker was read: one request per page view.
const handled = new WeakSet();

/**
 * Post the popularity request of the results page once, at idle, when the
 * page carries the marker.
 *
 * @param {Document} [doc]
 */
export function installSearchBeacon(doc = document) {
    if (handled.has(doc)) return;
    const marker = doc.querySelector(BEACON_SELECTOR);
    if (!marker) return;
    handled.add(doc);

    const view = doc.defaultView || window;
    const url = marker.getAttribute('data-url') || '';
    const query = marker.getAttribute('data-q') || '';
    if (!url || !query.trim()) return;
    if (view.navigator?.webdriver === true
        && !doc.documentElement.hasAttribute(TEST_ATTRIBUTE)
        && !marker.hasAttribute(TEST_ATTRIBUTE)) return;

    // A page that enters the back / forward cache before its idle slot, or
    // comes back from it, drops the waiting request.
    let dropped = false;
    const onCached = (event) => {
        if (event.persisted) dropped = true;
    };
    view.addEventListener('pagehide', onCached);
    view.addEventListener('pageshow', onCached);

    const fire = () => {
        view.removeEventListener('pagehide', onCached);
        view.removeEventListener('pageshow', onCached);
        if (!dropped) send(view, url, query);
    };
    const idle = () => {
        if (typeof view.requestIdleCallback === 'function') view.requestIdleCallback(fire, { timeout: IDLE_TIMEOUT_MS });
        else view.setTimeout(fire, 1);
    };
    if (doc.prerendering) doc.addEventListener('prerenderingchange', idle, { once: true });
    else idle();
}

function send(view, url, query) {
    const body = new view.FormData();
    body.append('q', query);
    body.append('form_key', readFormKeyCookie() || ensureFormKey());
    try {
        if (view.navigator.sendBeacon?.(url, body)) return;
    } catch (error) {
        console.warn('[hyperion] the search popularity beacon was refused, sending it with fetch', error);
    }
    if (typeof view.fetch !== 'function') return;
    view.fetch(url, { method: 'POST', body, keepalive: true, credentials: 'same-origin' })
        .catch((error) => console.warn('[hyperion] the search popularity request failed', error));
}
