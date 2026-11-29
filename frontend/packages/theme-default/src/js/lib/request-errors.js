// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * What a failed htmx request says to the shopper, shared by the page toast
 * (`entry.js`) and the components that show the failure of their own
 * requests in place (`<hyperion-quick-add>`), so both always say the same.
 *
 * The phrases are the `data-error-*` attributes the template prints on the
 * toast placeholder (`%1`: the HTTP status, or the seconds to wait).
 * `readErrorPhrases()` takes them when the page starts: an answer may swap
 * the placeholder for a toast without them. A phrase asked before that call
 * reads the placeholder once.
 */

const NOTIFICATION_SELECTOR = '[data-hyperion-notification]';
const NOTIFICATION_MARKER = 'data-hyperion-notification';
const FULL_PAGE_RESPONSE_PATTERN = /^\s*(?:<!doctype\s+html|<html[\s>])/i;

/** @type {Record<string, string | undefined> | null} */
let phrases = null;

/**
 * Takes the phrases from the toast placeholder of a document.
 *
 * @param {Document} [doc]
 */
export function readErrorPhrases(doc = document) {
    phrases = { ...doc.querySelector(NOTIFICATION_SELECTOR)?.dataset };
}

/**
 * One phrase by its dataset name (`errorGeneric`, `errorNetwork`,
 * `errorStatus`, `errorRateLimit`), '' when the page printed none.
 *
 * @param {string} name
 * @param {string | number} [value] what replaces `%1`
 * @returns {string}
 */
export function errorPhrase(name, value = '') {
    if (!phrases) readErrorPhrases();
    return (phrases?.[name] || '').replace('%1', String(value));
}

/**
 * The phrase of a request that got no usable answer: the wait of a 429
 * that names it in `Retry-After`, the status of any other answer, the
 * network phrase without an answer (send error, timeout).
 *
 * @param {{ xhr?: { status?: number, getResponseHeader?: (name: string) => string | null } } | undefined} detail
 *     the detail of an htmx event
 * @returns {string}
 */
export function requestErrorText(detail) {
    const xhr = detail?.xhr;
    const status = xhr?.status || 0;
    const wait = status === 429 ? parseInt(xhr?.getResponseHeader?.('Retry-After') ?? '', 10) : 0;
    if (wait > 0) return errorPhrase('errorRateLimit', wait);
    return status ? errorPhrase('errorStatus', status) : errorPhrase('errorNetwork');
}

/**
 * A refusal the server explains with a toast: a 422 whose body carries the
 * notification markup (a missing option, a quantity not in stock, ...).
 *
 * @param {{ status?: number, responseText?: unknown } | undefined} xhr
 * @returns {boolean}
 */
export function isToastRefusal(xhr) {
    const body = xhr?.responseText;
    return xhr?.status === 422 && typeof body === 'string' && body.includes(NOTIFICATION_MARKER);
}

/**
 * An answer that is a whole HTML document for a request that did not ask
 * to narrow it (no `hx-select` on the requester, no resolved select): the
 * page refuses to swap it into a fragment target.
 *
 * At `htmx:beforeSwap` `detail.elt` is the swap target; the requester is
 * `detail.requestConfig.elt`.
 *
 * @param {{ xhr?: { responseText?: unknown }, select?: string, requestConfig?: { elt?: Element } } | undefined} detail
 * @returns {boolean}
 */
export function isUnselectedFullPage(detail) {
    const body = detail?.xhr?.responseText;
    if (typeof body !== 'string' || !body || !FULL_PAGE_RESPONSE_PATTERN.test(body)) return false;
    const requester = detail?.requestConfig?.elt;
    return !(detail?.select || (requester && typeof requester.getAttribute === 'function' && requester.getAttribute('hx-select')));
}
