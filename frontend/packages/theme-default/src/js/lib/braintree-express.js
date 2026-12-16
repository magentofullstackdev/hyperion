// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * What the Braintree express buttons (`<hyperion-braintree-paypal-express>`,
 * `<hyperion-braintree-googlepay-express>`) share.
 *
 *   braintreeClientToken(options)  the client token, asked on engagement with
 *                                  the GraphQL mutation `createBraintreeClientToken`
 *                                  at `options.graphqlUrl`: the cached HTML never
 *                                  carries one. One request per page for every
 *                                  button; a failure is forgotten, so a later
 *                                  button asks again. Sent without cookies (below).
 *   rest(options, path, init)      a Magento web API call below `options.restUrl`
 *                                  (`<base>/rest/<store code>/`, same origin only)
 *   cartPath(cart, uri)            `V1/guest-carts/<masked id>/<uri>` for a guest,
 *                                  `V1/carts/mine/<uri>` for a customer
 *   regionIdOf(options, country, region)
 *                                  the directory id of a region, by code or name
 *   submitReviewForm(url, result)  the hidden form PayPal_Braintree posts to its
 *                                  review page (`result` as JSON) plus the form key
 *   productFormEntries(form)       the add to cart form as `[{ name, value }]`
 *                                  (jQuery's `serializeArray()`: no file inputs)
 *   oneClickLosesChoice(form, entries)
 *                                  whether `V1/paypal/oneClick` would drop a choice
 *                                  of the form (see below)
 */

import { READ_TIMEOUT_MS, WRITE_TIMEOUT_MS } from './express-context.js';
import { readCookie } from './paypal-sdk.js';

export const PAYPAL_METHOD = 'braintree_paypal';
export const GOOGLE_PAY_METHOD = 'braintree_googlepay';

/** The query of PayPal_Braintree's `helper/create-client-token.js`. */
export const CLIENT_TOKEN_QUERY = 'mutation { createBraintreeClientToken }';

/** How long a repeated sentence stays away from a status line, so a reader speaks it again. */
export const REPEAT_GAP_MS = 100;

let tokenRequest = null;
const regions = new Map();

/** An error whose message the shopper has already been shown (or that needs none). */
export class HandledError extends Error {
    constructor(message = 'handled') {
        super(message);
        this.name = 'HandledError';
        this.handled = true;
    }
}

/** A failed web API call: `status` and the server's own sentence, when it gave one. */
export class RestError extends Error {
    constructor(message, status, serverMessage) {
        super(message);
        this.name = 'RestError';
        this.status = status;
        this.serverMessage = serverMessage;
    }
}

/**
 * Ask for a client token without cookies, the store view named by the `Store` header.
 * The answer to a visitor without a session opens one, and its cookie would replace the
 * session an Add to Cart sent at the same moment has just opened: the cart would be gone.
 * The token depends on the store view only, so no cookie is needed. A store behind HTTP
 * authentication refuses a request without credentials: that one is sent again with them.
 */
async function requestClientToken(options) {
    const url = sameOriginUrl(options?.graphqlUrl);
    if (url === null) throw new RestError('the GraphQL URL is not on the page origin', 0, '');
    const init = {
        method: 'POST',
        body: { query: CLIENT_TOKEN_QUERY },
        headers: text(options.storeCode) !== '' ? { Store: options.storeCode } : {},
    };
    try {
        return await send(url, 'graphql', { ...init, credentials: 'omit' });
    } catch (error) {
        if (error?.status !== 401) throw error;
        return send(url, 'graphql', init);
    }
}

/**
 * The Braintree client token of the page, one request for every button.
 *
 * @param {{ graphqlUrl?: string, storeCode?: string }} options
 * @returns {Promise<string>}
 */
export function braintreeClientToken(options) {
    if (tokenRequest) return tokenRequest;
    const request = requestClientToken(options)
        .then((answer) => {
            const token = answer?.data?.createBraintreeClientToken;
            if (typeof token !== 'string' || token === '') {
                throw new Error('the GraphQL answer holds no Braintree client token');
            }
            return token;
        });
    tokenRequest = request;
    request.catch(() => {
        if (tokenRequest === request) tokenRequest = null;
    });
    return request;
}

/** Forget the token and the regions (tests only). */
export function resetBraintreeExpressForTests() {
    tokenRequest = null;
    regions.clear();
}

/** The absolute URL of `value` when it is on the page's origin, null otherwise. */
export function sameOriginUrl(value) {
    if (typeof value !== 'string' || value === '') return null;
    try {
        const url = new URL(value, window.location.href);
        return url.origin === window.location.origin ? url : null;
    } catch {
        return null;
    }
}

/** A REST message with its `%1` / `%name` placeholders filled from `parameters`. */
function restMessage(body) {
    if (!body || typeof body.message !== 'string') return '';
    const parameters = body.parameters;
    return body.message.replace(/%(\w+)/g, (match, key) => {
        if (Array.isArray(parameters)) {
            const value = parameters[Number(key) - 1];
            return value === undefined ? match : String(value);
        }
        if (parameters && typeof parameters === 'object' && parameters[key] !== undefined) return String(parameters[key]);
        return match;
    });
}

/**
 * A web API call below `options.restUrl` (see `send()`).
 *
 * @param {{ restUrl?: string }} options
 * @param {string} path relative to the REST root, e.g. `V1/paypal/lineItems`
 * @param {{ method?: string, body?: unknown, signal?: AbortSignal }} [init]
 */
export async function rest(options, path, init = {}) {
    const root = sameOriginUrl(options?.restUrl);
    if (root === null) throw new RestError('the REST root is not on the page origin', 0, '');
    const base = root.pathname.endsWith('/') ? root : new URL(`${root.pathname}/`, root);
    return send(new URL(String(path).replace(/^\/+/, ''), base), path, init);
}

/**
 * A JSON request: `X-Requested-With: XMLHttpRequest` (the web API honors the
 * session cookie only then), the time limits of the storefront requests.
 * Resolves with the parsed answer (null when empty); rejects with a
 * `RestError`, or with the caller's own abort as it is.
 *
 * @param {URL} url
 * @param {string} path the name of the request in an error
 * @param {{ method?: string, body?: unknown, signal?: AbortSignal, credentials?: RequestCredentials, headers?: Object<string, string> }} init
 */
async function send(url, path, init) {
    const post = String(init.method ?? 'GET').toUpperCase() !== 'GET';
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
    let raw;
    try {
        response = await fetch(url.href, {
            method: post ? 'POST' : 'GET',
            credentials: init.credentials ?? 'same-origin',
            headers: {
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
                ...(post ? { 'Content-Type': 'application/json' } : {}),
                ...(init.headers ?? {}),
            },
            body: post ? JSON.stringify(init.body ?? {}) : undefined,
            signal: controller.signal,
        });
        raw = await response.text();
    } catch (error) {
        if (!timedOut && (error?.name === 'AbortError' || caller?.aborted)) throw error;
        throw new RestError(timedOut ? `${path} timed out` : `${path} failed`, 0, '');
    } finally {
        clearTimeout(timer);
        caller?.removeEventListener?.('abort', forward);
    }
    let body;
    try {
        body = raw === '' ? null : JSON.parse(raw);
    } catch {
        throw new RestError(`${path} answered ${response.status} without JSON`, response.status, '');
    }
    if (!response.ok) throw new RestError(`${path} answered ${response.status}`, response.status, restMessage(body));
    return body;
}

/** PayPal_Braintree's `oneClick` and `lineItems` answer a JSON string of an object: parse it again. */
export function parseLineItemsAnswer(answer) {
    let value = answer;
    if (typeof value === 'string') {
        try {
            value = JSON.parse(value);
        } catch {
            value = null;
        }
    }
    if (!value || typeof value !== 'object' || typeof value.cartId !== 'string' || value.cartId === '') {
        throw new RestError('the line items answer is not usable', 200, '');
    }
    return value;
}

/** Tell the page the visitor's cart changed (the header state follows `hyperion:cart-changed`). */
export function cartChanged() {
    document.dispatchEvent(new CustomEvent('hyperion:cart-changed'));
}

/** The id gateway endpoints take for a cart: the masked id, else the cart id. */
export function cartIdOf(cart) {
    if (typeof cart?.maskedId === 'string' && cart.maskedId !== '') return cart.maskedId;
    return String(cart?.cartId ?? '');
}

/** The REST path of a cart endpoint (PayPal_Braintree `helper/get-api-url.js`). */
export function cartPath(cart, uri) {
    return cart?.isGuest
        ? `V1/guest-carts/${encodeURIComponent(cartIdOf(cart))}/${uri}`
        : `V1/carts/mine/${uri}`;
}

function regionKey(name) {
    return String(name ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * The directory id of a region of `country`, found by code first and then
 * by name (PayPal_Braintree reads the same directory); 0 when the country
 * has no such region, null for no region at all. One request per country.
 */
export async function regionIdOf(options, country, region) {
    if (typeof region !== 'string' || region === '' || typeof country !== 'string' || country === '') return null;
    let known = regions.get(country);
    if (!known) {
        known = rest(options, `V1/directory/countries/${encodeURIComponent(country)}`).then((answer) => {
            const list = Array.isArray(answer?.available_regions) ? answer.available_regions : [];
            return list.filter((item) => item && item.id !== undefined);
        });
        regions.set(country, known);
        known.catch(() => regions.delete(country));
    }
    let list;
    try {
        list = await known;
    } catch {
        return 0;
    }
    const byCode = list.find((item) => item.code === region);
    const byName = byCode ?? list.find((item) => regionKey(item.name) === regionKey(region));
    return byName ? Number(byName.id) : 0;
}

/**
 * Post `result` to a PayPal_Braintree review page, a real navigation: the
 * hidden form of `helper/submit-review-page.js` (`result` as JSON), plus
 * the form key of the page.
 *
 * @returns {HTMLFormElement}
 */
export function submitReviewForm(url, result) {
    const action = sameOriginUrl(url);
    if (action === null) throw new Error('the review URL is not on the page origin');
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = action.href;
    form.hidden = true;
    form.setAttribute('data-hyperion-braintree-review', '');
    for (const [name, value] of [['result', JSON.stringify(result)], ['form_key', readCookie('form_key')]]) {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = name;
        input.value = value;
        form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
    return form;
}

/**
 * The add to cart form as jQuery's `serializeArray()` gives it: every
 * successful control in order, a select with several values once per
 * value, no file input.
 *
 * @param {HTMLFormElement} form
 * @returns {Array<{ name: string, value: string }>}
 */
export function productFormEntries(form) {
    const entries = [];
    for (const [name, value] of new FormData(form)) {
        if (typeof value === 'string') entries.push({ name, value });
    }
    return entries;
}

/** The digits of a field name, the key `PayPalOneClick::transformFormData()` files a value under. */
function digitsOf(name) {
    return name.replace(/[^0-9+-]/g, '');
}

/**
 * Whether `V1/paypal/oneClick` would lose a choice of the form. Its
 * `transformFormData()` (PayPal_Braintree `Model/PayPalOneClick.php`) keeps
 * one value per bundle option (keyed by the digits of the field name), drops
 * every bundle option when the form sends no bundle quantity, keeps a custom
 * option as a flat key the cart never reads, and receives no file. Such a
 * form goes through the add to cart request instead.
 *
 * @param {HTMLFormElement} form
 * @param {Array<{ name: string, value: string }>} entries
 */
export function oneClickLosesChoice(form, entries) {
    const fileChosen = [...form.querySelectorAll('input[type="file"]')]
        .some((input) => !input.disabled && input.files && input.files.length > 0);
    if (fileChosen) return true;
    const bundleKeys = new Set();
    let bundleValues = 0;
    let bundleQuantities = 0;
    for (const { name, value } of entries) {
        if (name.startsWith('options[') && value !== '') return true;
        if (name.includes('bundle_option_qty')) {
            bundleQuantities++;
        } else if (name.includes('bundle_option')) {
            const key = digitsOf(name);
            if (bundleKeys.has(key)) return true;
            bundleKeys.add(key);
            bundleValues++;
        }
    }
    return bundleValues > 0 && bundleQuantities === 0;
}

/** Core helper `replace-single-quote-character.js` without the entity: a string, or empty. */
export function text(value) {
    return typeof value === 'string' ? value : '';
}

/** Core helper `remove-non-digit-characters.js`. */
export function digits(value) {
    return typeof value === 'string' ? value.replace(/\D/g, '') : '';
}

/** `first rest...` of a full name. */
export function splitName(name) {
    const [first = '', ...rest] = text(name).trim().split(' ').filter((part) => part !== '');
    return { first, last: rest.join(' ') };
}
