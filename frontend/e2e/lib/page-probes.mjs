// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Small probes shared by the layout, polish and journey scripts: a request
// counter, the session marker the header state request waits for, the
// horizontal overflow facts of a phone layout and the closed state of the
// drawer panels. Selectors of the storefront that several scripts read are
// kept here once; everything else stays in the scripts.

/**
 * The custom elements whose chunk loads on the first interaction with their trigger (the `ON_INTENT` map of
 * `src/js/entry.js`), tag -> trigger selector. They are undefined after the load by design and defined once
 * their trigger was used. The other intent entries of the map are libraries, not elements.
 */
export const ON_INTENT_ELEMENTS = { 'hyperion-quick-add': '[data-hyperion-quick-add]' };

/**
 * The `hyperion-*` elements of the page: `undefined` lists the tags that should be defined and are not (the
 * intent elements left out), `intentDefined` the intent elements that are already defined.
 *
 * @param {import('@playwright/test').Page} page
 */
export function componentState(page) {
    return page.evaluate((intent) => {
        const tags = [...new Set([...document.querySelectorAll('*')].map((el) => el.localName).filter((n) => n.startsWith('hyperion-')))];
        return {
            undefined: tags.filter((n) => !intent.includes(n) && !customElements.get(n)),
            intentDefined: tags.filter((n) => intent.includes(n) && !!customElements.get(n)),
        };
    }, Object.keys(ON_INTENT_ELEMENTS));
}

/**
 * Resolves true once every `hyperion-*` element of the page that does not load on intent is defined.
 *
 * @param {import('@playwright/test').Page} page
 * @param {number} timeout
 */
export function waitForEagerComponents(page, timeout = 20000) {
    return page.waitForFunction((intent) => [...document.querySelectorAll('*')]
        .filter((el) => el.localName.startsWith('hyperion-') && !intent.includes(el.localName))
        .every((el) => customElements.get(el.localName)), Object.keys(ON_INTENT_ELEMENTS), { timeout }).then(() => true).catch(() => false);
}

/**
 * The value of the `X-Magento-Vary` cookie a response sets, `null` when it sets none ('deleted' for a deletion).
 * Await it: the header list of a response is read asynchronously.
 *
 * @param {import('@playwright/test').Response} response
 * @returns {Promise<string|null>}
 */
export async function varyCookieSet(response) {
    const headers = await response.headersArray();
    for (const h of headers) {
        if (h.name.toLowerCase() !== 'set-cookie') continue;
        for (const line of h.value.split('\n')) {
            const m = line.match(/^\s*X-Magento-Vary=([^;]*)/i);
            if (m) return m[1];
        }
    }
    return null;
}

/**
 * The value of the `X-Magento-Vary` cookie the request of a response carried, '' when none.
 *
 * @param {import('@playwright/test').Response} response
 * @returns {Promise<string>}
 */
export async function varyCookieSent(response) {
    const cookie = (await response.request().allHeaders()).cookie ?? '';
    return cookie.match(/(?:^|;\s*)X-Magento-Vary=([^;]*)/)?.[1] ?? '';
}

/** The header state request of the storefront. */
export const HEADER_STATE = /\/hyperion\/header\/state(\/|\?|$)/;

/** The cookies that tell the storefront a visitor has session state (an empty value does not count). */
export const SESSION_MARKERS = ['private_content_version', 'persistent_shopping_cart', 'mage-messages', 'hyperion_state'];

/**
 * Counts the requests of a page whose URL (and request) pass `test`. `count` and `urls` grow as they arrive; `reset()`
 * starts over, `stop()` removes the listener.
 *
 * @param {import('@playwright/test').Page} page
 * @param {(url: string, request: import('@playwright/test').Request) => boolean} test
 */
export function countRequests(page, test) {
    const urls = [];
    const listener = (request) => { if (test(request.url(), request)) urls.push(request.url()); };
    page.on('request', listener);
    return {
        get count() { return urls.length; },
        urls,
        reset() { urls.length = 0; },
        stop() { page.off('request', listener); },
    };
}

/**
 * Gives the context the session marker the server writes at sign in and at the first quote, so the page asks
 * for the header state as it does for a visitor with a session.
 *
 * @param {import('@playwright/test').BrowserContext} ctx
 * @param {string} base the store's base URL
 */
export async function addSessionMarker(ctx, base) {
    await ctx.addCookies([{ name: 'hyperion_state', value: '1', url: base + '/' }]);
}

/**
 * Whether the page's cookies carry a session marker (evaluated in the page).
 *
 * @param {import('@playwright/test').Page} page
 */
export function pageHasSessionMarker(page) {
    return page.evaluate((names) => document.cookie.split(';').map((piece) => piece.trim()).some((piece) => {
        const at = piece.indexOf('=');
        return at > 0 && names.includes(piece.slice(0, at)) && !['', '[]', '%5B%5D'].includes(piece.slice(at + 1));
    }), SESSION_MARKERS);
}

/**
 * The widths that tell whether a page scrolls sideways: the root's scroll and client widths, the layout
 * viewport (`innerWidth`, which a mobile browser widens to fit an overflowing page), the page wrapper's scroll
 * width, and whether the header is hidden by the scroll behavior.
 *
 * @param {import('@playwright/test').Page} page
 */
export function horizontalOverflow(page) {
    return page.evaluate(() => {
        const root = document.documentElement;
        const wrapper = document.querySelector('.page-wrapper');
        return {
            scrollWidth: root.scrollWidth,
            clientWidth: root.clientWidth,
            innerWidth: window.innerWidth,
            wrapper: wrapper ? wrapper.scrollWidth : null,
            headerHidden: root.hasAttribute('data-hyperion-header-hidden'),
            scrollY: Math.round(window.scrollY),
        };
    });
}

/**
 * True when the facts of `horizontalOverflow()` show no sideways scrolling at the given viewport width.
 *
 * @param {{ scrollWidth: number, clientWidth: number, innerWidth: number, wrapper: number|null }} facts
 * @param {number} width
 */
export function noSidewaysScroll(facts, width) {
    return facts.scrollWidth === facts.clientWidth && facts.innerWidth === width && (facts.wrapper === null || facts.wrapper <= width);
}

/**
 * The shadow panels of the drawers (the navigation drawer of the header, the filter drawer of a listing and
 * the mini-cart): their computed `display` and their rectangle in viewport coordinates, null for a drawer the
 * page does not have or that has not rendered its shadow root yet.
 *
 * @param {import('@playwright/test').Page} page
 */
export function drawerPanels(page) {
    return page.evaluate(() => {
        const panel = (host) => {
            const el = host?.shadowRoot?.querySelector('[part="panel"]');
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return {
                display: getComputedStyle(el).display,
                rect: { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) },
            };
        };
        return {
            menu: panel(document.querySelector('.page-header hyperion-dropdown[placement="drawer"], header hyperion-dropdown[placement="drawer"]')),
            filters: panel(document.querySelector('#hyperion-filter-drawer')),
            minicart: panel(document.querySelector('hyperion-mini-cart')),
        };
    });
}
