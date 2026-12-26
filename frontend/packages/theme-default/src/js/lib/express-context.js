// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The `context` an express button element receives from
 * `<hyperion-express-slot>` (the `ExpressContext` of the extension API).
 *
 *   t(source, params)          the entry's phrases (English source =>
 *                              translation, rendered by the server), else
 *                              the source; `{name}` placeholders
 *   storefront(path, init)     a same-origin storefront controller, path
 *                              relative to the store base URL: GET (the
 *                              default) without a body, or POST (any other
 *                              method value) with a JSON body, `{}` when
 *                              none, and the form key as the `form_key`
 *                              query parameter; `X-Requested-With`; a JSON
 *                              answer; the same contract and time limits
 *                              as the checkout's (15 s for a GET, 20 s for a
 *                              POST, body included: kind `timeout`)
 *   addCurrentProductToCart()  product placement: posts the page's add to
 *                              cart form like its own button, marked as an
 *                              express add (`X-Hyperion-Express: 1`)
 *   getCart()                  GET hyperion/cart/summary: the visitor's cart
 *                              on demand, so cached pages stay session free
 *   notify(message, tone)      the page toast
 *   whenWanted() / whenEngaged() / whenPageIdle()
 *                              the loading policy of lib/engagement.js: a
 *                              button loads no SDK before one resolves
 *   loadScript(url, attrs)     one classic script per URL, CSP nonce aware
 *   redirect(url)              same origin, or a host of the entry's
 *                              `redirectHosts` over https
 *
 * The context is frozen and never carries Lit, signals or Tailwind classes.
 * `createStorefrontContext()` builds the same context without the cart and
 * loading members, for elements outside a cart flow (the vault host).
 */

import { htmlToText } from '@magentofullstackdev/hyperion-shared/html';
import { whenWanted as wantedElement, whenEngaged, whenPageIdle } from './engagement.js';
import { loadScript, cspNonce, notify, readCookie } from './paypal-sdk.js';
import { EXTENSION_API } from './extension-loader.js';

const SUPER_ATTRIBUTE_SELECTOR = '[data-hyperion-super]';
const DEFAULT_FORM = '#product_addtocart_form';
const SUMMARY_PATH = 'hyperion/cart/summary';
const NOTIFY_TONES = ['success', 'error', 'warning', 'info'];
const MAX_MESSAGE_LENGTH = 500;
const DEFAULT_OPTIONS_MESSAGE = 'You need to choose options for your item.';
const DEFAULT_ERROR_MESSAGE = 'Something went wrong with your request. Please try again later.';
/** The time limits of the checkout's requests (api/client.ts of the checkout): a read, a write. */
export const READ_TIMEOUT_MS = 15000;
export const WRITE_TIMEOUT_MS = 20000;

/**
 * The event an express press dispatches on the product form before it posts
 * it (see productFormProblem()). The name is repeated as a literal in the
 * modules that answer it, which must not import this file.
 */
export const PRODUCT_FORM_CHECK = 'hyperion:product-form-check';

/** Ends the waits and observers of a context (called by the express slot when it is removed). */
export const DISPOSE = Symbol('hyperion-express-dispose');

/**
 * The add to cart request of an express button carries this header: the server never
 * answers it with the redirect to the cart ("After Adding a Product Redirect to Shopping
 * Cart"), which would leave the page while the button goes on with its own flow.
 */
export const EXPRESS_ADD_HEADERS = Object.freeze({ 'X-Hyperion-Express': '1' });

/** An error of `storefront()`, a `CheckoutError` of the extension API: `kind`, `status` and a message safe to show. */
function storefrontError(kind, status, message) {
    const error = new Error(message);
    error.name = 'CheckoutError';
    error.kind = kind;
    error.status = status;
    return error;
}

/** Plain text, capped: messages from extensions are untrusted. */
export function plainMessage(value) {
    if (typeof value !== 'string') return '';
    return htmlToText(value).trim().slice(0, MAX_MESSAGE_LENGTH);
}

/**
 * The add to cart form the express slot names (its `form` attribute), null when the
 * page has none.
 *
 * @param {Element} slot
 * @returns {HTMLFormElement|null}
 */
export function productForm(slot) {
    const selector = slot?.getAttribute?.('form') || DEFAULT_FORM;
    try {
        const form = document.querySelector(selector);
        return form instanceof HTMLFormElement ? form : null;
    } catch {
        return null;
    }
}

/**
 * Why the form cannot be posted yet, checked in the browser only: an option
 * not chosen, a check of the product page that refuses the form, or a field
 * the browser rejects.
 *
 * The checks that stop the form's own request at `htmx:configRequest` (the
 * grouped quantities of lib/qty-stepper.js, the required custom and bundle
 * options of lib/required-options.js) answer the cancelable `PRODUCT_FORM_CHECK`
 * event dispatched on the form: a check that refuses calls `preventDefault()`
 * after showing its inline message, and it gives the focus to its first
 * control only while the event is not canceled yet. An event instead of an
 * import: those modules live in other chunks (the product bar group, the
 * custom options chunk with Lit), and a static import from here would make
 * the express chunk fetch them on every page that shows an express button.
 * A module that has not loaded yet does not stop the form's request either.
 * Without such a refusal the browser's own validity check runs and reveals
 * the browser's message.
 *
 * @param {HTMLFormElement|null} form
 * @returns {'missing-form'|'options'|null}
 */
export function productFormProblem(form) {
    if (!form) return 'missing-form';
    if ([...form.querySelectorAll(SUPER_ATTRIBUTE_SELECTOR)].some((input) => !input.value)) return 'options';
    const check = new CustomEvent(PRODUCT_FORM_CHECK, { bubbles: true, cancelable: true });
    if (!form.dispatchEvent(check)) return 'options';
    if (!form.checkValidity()) {
        form.reportValidity();
        return 'options';
    }
    return null;
}

/**
 * HTTP status of the add to cart request, posted the way the form's own button posts it
 * (the answer is handled as for that button: htmx swaps the toast), plus the express mark.
 *
 * Through htmx the status comes from the form's `htmx:afterRequest`, which htmx fires
 * before it resolves the promise of `htmx.ajax()`. A request htmx never sends (a check
 * canceled it at `htmx:configRequest`, or a request of the form is still in flight and
 * `hx-sync` drops this one) fires no `htmx:afterRequest` and resolves the promise all
 * the same: that ends the add like a 422, a refusal whose reason is on screen already.
 */
function submitProductForm(form, errorMessage) {
    const url = form.getAttribute('action') || '';
    const htmx = window.htmx;
    if (htmx && typeof htmx.ajax === 'function') {
        return new Promise((resolve) => {
            let settled = false;
            const settle = (status) => {
                if (settled) return;
                settled = true;
                form.removeEventListener('htmx:afterRequest', onAfterRequest);
                resolve(status);
            };
            const onAfterRequest = (event) => {
                if (event.detail?.elt !== form) return;
                settle(event.detail?.xhr?.status ?? 0);
            };
            form.addEventListener('htmx:afterRequest', onAfterRequest);
            Promise.resolve(htmx.ajax('POST', url, { source: form, headers: { ...EXPRESS_ADD_HEADERS } })).then(
                () => settle(422),
                () => settle(0)
            );
        });
    }
    const data = new FormData(form);
    data.set('form_key', readCookie('form_key') || String(data.get('form_key') ?? ''));
    return fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'XMLHttpRequest', 'HX-Request': 'true', ...EXPRESS_ADD_HEADERS },
        body: data,
    }).then(async (response) => {
        if (response.status === 422) {
            // The refusal carries its reason in the toast markup of the response.
            const body = new DOMParser().parseFromString(await response.text(), 'text/html');
            notify(body.querySelector('[data-hyperion-notification]')?.textContent?.trim() || errorMessage);
        }
        return response.status;
    }).catch(() => 0);
}

function waitForLoad() {
    if (document.readyState === 'complete') return Promise.resolve();
    return new Promise((resolve) => window.addEventListener('load', () => resolve(), { once: true }));
}

function relativePath(path) {
    if (typeof path !== 'string' || path === '' || /^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith('//')
        || path.split(/[/?#]/).includes('..')) {
        return null;
    }
    return path.replace(/^\/+/, '');
}

function storeBase(slot) {
    try {
        const base = new URL(slot?.getAttribute?.('base-url') || '/', window.location.href);
        if (base.origin !== window.location.origin) return new URL('/', window.location.href);
        return base.pathname.endsWith('/') ? base : new URL(`${base.pathname}/`, base);
    } catch {
        return new URL('/', window.location.href);
    }
}

/**
 * The members every storefront context shares (express buttons, the vault
 * host): `t`, `storefront`, `notify`, `loadScript`, `cspNonce`, `redirect`,
 * read from the host element's `base-url` and `error-message` attributes and
 * the entry's `phrases` and `redirectHosts`.
 *
 * @param {Element} host the element that hosts the extension element
 * @param {{ phrases?: Object<string, string>, redirectHosts?: string[] }} entry
 */
function storefrontMembers(host, entry) {
    const phrases = entry?.phrases && typeof entry.phrases === 'object' ? entry.phrases : {};
    const redirectHosts = Array.isArray(entry?.redirectHosts)
        ? entry.redirectHosts.filter((name) => typeof name === 'string' && name !== '')
        : [];

    const t = (source, params) => {
        let text = typeof phrases[source] === 'string' && phrases[source] !== '' ? phrases[source] : String(source ?? '');
        if (params && typeof params === 'object') {
            text = text.replace(/\{(\w+)\}/g, (match, name) => (params[name] === undefined ? match : String(params[name])));
        }
        return text;
    };
    const errorMessage = () => host?.getAttribute?.('error-message') || t(DEFAULT_ERROR_MESSAGE);

    const storefront = async (path, init = {}) => {
        const relative = relativePath(path);
        if (relative === null) throw storefrontError('validation', null, errorMessage());
        const url = new URL(relative, storeBase(host));
        // GET (the default) without a body; any other method value is a POST with a JSON
        // body and the form key as a parameter (core's validator reads getParam(), a JSON
        // body is not parsed into params). The checkout's contexts send the same.
        const post = String(init.method ?? 'GET').toUpperCase() !== 'GET';
        const formKey = readCookie('form_key');
        if (post && formKey) url.searchParams.set('form_key', formKey);
        // The time limit of the checkout's requests, body included; the caller's own
        // signal still cancels, and its abort is rethrown as it is.
        const controller = new AbortController();
        const caller = init.signal;
        let timedOut = false;
        const timer = setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, post ? WRITE_TIMEOUT_MS : READ_TIMEOUT_MS);
        const forward = () => controller.abort(caller.reason);
        if (caller?.aborted) forward();
        else caller?.addEventListener?.('abort', forward, { once: true });
        let response;
        let text;
        try {
            try {
                response = await fetch(url.href, {
                    method: post ? 'POST' : 'GET',
                    credentials: 'same-origin',
                    headers: {
                        Accept: 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                        ...(post ? { 'Content-Type': 'application/json' } : {}),
                    },
                    body: post ? JSON.stringify(init.body ?? {}) : undefined,
                    signal: controller.signal,
                });
                if (response.ok) text = await response.text();
            } catch (error) {
                if (timedOut) throw storefrontError('timeout', null, errorMessage());
                if (error?.name === 'AbortError' || caller?.aborted) throw error;
                throw storefrontError('network', null, errorMessage());
            }
        } finally {
            clearTimeout(timer);
            caller?.removeEventListener?.('abort', forward);
        }
        if (!response.ok) {
            const kind = response.status === 401 || response.status === 403 ? 'unauthorized'
                : response.status === 404 ? 'not-found'
                    : response.status === 429 ? 'rate-limited'
                        : response.status >= 500 ? 'server' : 'validation';
            throw storefrontError(kind, response.status, errorMessage());
        }
        try {
            return text === '' ? null : JSON.parse(text);
        } catch {
            throw storefrontError('server', response.status, errorMessage());
        }
    };

    const members = {
        t,
        storefront,
        notify(message, tone = 'success') {
            const plain = plainMessage(message);
            if (plain !== '') notify(plain, NOTIFY_TONES.includes(tone) ? tone : 'error');
        },
        loadScript(url, attributes) {
            return loadScript(url, attributes);
        },
        get cspNonce() {
            return cspNonce();
        },
        redirect(url) {
            let target;
            try {
                target = new URL(String(url), window.location.href);
            } catch {
                throw new Error('The redirect URL is not valid');
            }
            const allowed = target.origin === window.location.origin
                || (target.protocol === 'https:' && redirectHosts.includes(target.hostname));
            if (!allowed) throw new Error(`The redirect to ${target.origin} is not allowed`);
            window.location.assign(target.href);
        },
    };
    return { members, t, storefront, errorMessage };
}

/**
 * A storefront context without cart members: `apiVersion`, `t`,
 * `storefront`, `notify`, `loadScript`, `cspNonce`, `redirect` (the
 * `StorefrontContext` of the extension API). The vault host hands it to its
 * element.
 *
 * @param {Element} host the element that hosts the extension element
 * @param {{ phrases?: Object<string, string>, redirectHosts?: string[] }} entry
 * @returns {Readonly<object>}
 */
export function createStorefrontContext(host, entry) {
    const { members } = storefrontMembers(host, entry);
    return Object.freeze(Object.defineProperties({ apiVersion: EXTENSION_API }, Object.getOwnPropertyDescriptors(members)));
}

/**
 * The context of one express button entry.
 *
 * @param {Element} slot the `<hyperion-express-slot>`
 * @param {{ id: string, phrases?: Object<string, string>, redirectHosts?: string[] }} entry
 * @param {Element} [box] the button's box (default: the express slot)
 * @returns {Readonly<object>}
 */
export function createExpressContext(slot, entry, box = slot) {
    const { members, t, storefront, errorMessage } = storefrontMembers(slot, entry);
    const placement = String(slot?.getAttribute?.('placement') || '');
    const waits = new Set();
    let disposed = false;
    const optionsMessage = () => slot?.getAttribute?.('options-message') || t(DEFAULT_OPTIONS_MESSAGE);

    const track = (promise, cancel) => {
        if (disposed) return new Promise(() => {});
        const entryOfWait = { cancel };
        waits.add(entryOfWait);
        return promise.finally(() => waits.delete(entryOfWait));
    };

    const context = Object.defineProperties({
        apiVersion: EXTENSION_API,
        placement,
        async addCurrentProductToCart() {
            if (placement !== 'product') return { ok: false, message: errorMessage() };
            const form = productForm(slot);
            const problem = productFormProblem(form);
            if (problem === 'missing-form') return { ok: false, message: errorMessage() };
            if (problem === 'options') return { ok: false, message: optionsMessage() };
            const status = await submitProductForm(form, errorMessage());
            if (status >= 200 && status < 300) {
                document.dispatchEvent(new CustomEvent('hyperion:cart-changed'));
                return { ok: true };
            }
            // 422: the refusal is on screen already.
            return status === 422 ? { ok: false } : { ok: false, message: errorMessage() };
        },
        async getCart() {
            const summary = await storefront(SUMMARY_PATH);
            return summary && typeof summary === 'object' ? summary : null;
        },
        whenWanted() {
            const wanted = wantedElement(box);
            return track(wanted.then(waitForLoad), wanted.cancel);
        },
        whenEngaged() {
            return track(whenEngaged(), () => {});
        },
        whenPageIdle() {
            return track(whenPageIdle(), () => {});
        },
    }, Object.getOwnPropertyDescriptors(members));
    Object.defineProperty(context, DISPOSE, {
        value() {
            disposed = true;
            waits.forEach((wait) => wait.cancel());
            waits.clear();
        },
    });

    return Object.freeze(context);
}
