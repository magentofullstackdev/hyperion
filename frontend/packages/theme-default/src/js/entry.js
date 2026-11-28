// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Hyperion theme entry bundle.
//
// Responsibilities:
//   1. Attach a global HTMX response-error listener so that network or 4xx/5xx
//      responses surface a user-visible notification instead of leaving the
//      page in a broken state.
//   2. Provide a single initialization hook -- Lit components are loaded on
//      demand as separate chunks, not from this entry bundle, so pages that
//      do not use a component pay no cost for it.
//
// HTMX itself is loaded from a versioned CDN <script> tag in the default
// Layout XML handle and is therefore NOT imported here.

import '../css/source/entry.css';
import { define, isClaimed } from './lib/registry.js';
import { version } from '../../package.json';

// The public hook of child themes: `hyperion.define(tag, cls)` (lib/registry.js).
window.hyperion = Object.assign(window.hyperion || {}, { define, version });

import { installCollapsibleNav } from './lib/collapsible-nav.js';
import { installCartQty } from './lib/cart-qty.js';
import { installCheckoutLinkBusy } from './lib/checkout-link-busy.js';
import { installPrint } from './lib/print.js';
import { forgetCheckoutDraftsAfterSignOut } from './lib/checkout-drafts.js';
import { whenThemeStylesheetReady } from './lib/theme-stylesheet.js';
// The confirmation dialog answers `hx-confirm` from the first htmx event on,
// so it is the one component the entry carries and registers itself.
import { HyperionConfirm } from './components/confirm.js';

const registerConfirm = () => {
    if (!isClaimed('hyperion-confirm')) define('hyperion-confirm', HyperionConfirm);
};

// A child theme whose entry replaces components marks its script tag with
// `data-hyperion-claims`. That script runs after this one, so the confirm
// dialog and the chunk requests then wait until the deferred scripts ran
// (DOMContentLoaded) and the child's `hyperion.define()` claims are in.
// Without the mark both start at once, as they always did.
const scriptsRan = document.querySelector('script[data-hyperion-claims]')
    ? whenDeferredScriptsRan().then(registerConfirm)
    : null;
if (!scriptsRan) registerConfirm();
const askConfirm = (message) => (scriptsRan ? scriptsRan.then(() => HyperionConfirm.ask(message)) : HyperionConfirm.ask(message));

// Component and library chunks.
//
// Every component is a separate input in vite.config.ts, so Vite emits one
// chunk per component; the entry requests a chunk only when the page needs
// it. Custom elements upgrade whenever their definition arrives. Requests
// start when the theme stylesheet applies (lib/theme-stylesheet.js): on the
// page types that paint their fold from an inline critical sheet the
// stylesheet loads without blocking, and chunks requested at module time
// would share the connection with the images of the fold and upgrade
// elements before their styles are in. A page that links the stylesheet
// synchronously starts them at once.
//
// This is the canonical place to add or remove components from the runtime:
//
//   EAGER        loaded on every page (the header carries them).
//   ON_PRESENCE  CSS selector -> loader, requested once when a matching
//                element is in the document: at start, after every htmx
//                settle (the swapped subtree included), inside a `<template>`
//                a component moves into the page later, and in any root
//                announced with a `hyperion:rendered` event: a component that
//                renders markup into its own shadow root (which a document
//                query does not reach) can dispatch it, bubbling and composed,
//                with the root as `detail.root`, and the loader scans that
//                root.
//   ON_INTENT    CSS selector -> loader, requested on the first pointer
//                enter, focus, touch or click inside a matching element.
//
// A loader may return nothing (a feature the browser lacks) and may run the
// module's install function on the document. A key that is an element name a
// child theme claimed through `hyperion.define()` is never requested; the key
// of a chunk that defines several elements lists them all (a selector list),
// and the chunk is skipped only when every one of them is claimed.
const EAGER = {
    'hyperion-dropdown': () => import('./components/hyperion-dropdown.js'),
    'hyperion-mini-cart': () => import('./components/hyperion-mini-cart.js'),
    'hyperion-notification': () => import('./components/hyperion-notification.js'),
};

const ON_PRESENCE = {
    'hyperion-slider': () => import('./components/hyperion-slider.js'),
    'hyperion-carousel': () => import('./components/hyperion-carousel.js'),
    'hyperion-gallery': () => import('./components/hyperion-gallery.js'),
    'hyperion-tabs, hyperion-tab': () => import('./components/hyperion-tabs.js'),
    'hyperion-accordion, hyperion-accordion-item': () => import('./components/hyperion-accordion.js'),
    'hyperion-swatches': () => import('./components/hyperion-swatches.js'),
    'hyperion-filter-accordion': () => import('./components/hyperion-filter-accordion.js'),
    'hyperion-coupon-form': () => import('./components/hyperion-coupon-form.js'),
    'hyperion-account-nav': () => import('./components/hyperion-account-nav.js'),
    'hyperion-address-card': () => import('./components/hyperion-address-card.js'),
    'hyperion-list-toggle': () => import('./components/hyperion-list-toggle.js'),
    'hyperion-recaptcha': () => import('./components/hyperion-recaptcha.js'),
    'hyperion-messages': () => import('./components/hyperion-messages.js'),
    'hyperion-order-cancel': () => import('./components/hyperion-order-cancel.js'),
    'hyperion-bundle-options': () => import('./components/hyperion-bundle-options.js'),
    'hyperion-custom-options': () => import('./components/hyperion-custom-options.js'),
    'hyperion-region-select': () => import('./components/hyperion-region-select.js'),
    'hyperion-msrp-popup': () => import('./components/hyperion-msrp-popup.js'),
    // The express buttons themselves (the PayPal smart buttons among them)
    // are loaded by <hyperion-express-slot>, each when its box nears the
    // viewport.
    'hyperion-express-slot': () => import('./components/hyperion-express-slot.js'),
    'hyperion-paypal-message': () => import('./components/hyperion-paypal-message.js'),
    'hyperion-paypal-review': () => import('./components/hyperion-paypal-review.js'),
    'hyperion-wishlist-sidebar': () => import('./components/hyperion-wishlist-sidebar.js'),
    'hyperion-compare-sidebar': () => import('./components/hyperion-compare-sidebar.js'),
    'hyperion-recently-viewed': () => import('./components/hyperion-recently-viewed.js'),
    'hyperion-gtag': () => import('./components/hyperion-gtag.js'),
    'hyperion-captcha': () => import('./components/hyperion-captcha.js'),
    '[data-hyperion-topmenu]': () => import('./lib/mega-hover.js').then((m) => m.installMegaHover(document)),
    '#hyperion-layered-nav': () => import('./lib/listing-filters.js').then((m) => m.installListingFilters(document)),
    '[data-hyperion-load-more]': () => import('./lib/listing-load-more.js').then((m) => m.installLoadMoreFocus(document)),
    // PageBuilder behavior (tabs, hover overlays, video backgrounds, maps):
    // booted on the page, then on every swapped subtree.
    '[data-content-type]': () => import('./lib/pagebuilder.js').then((m) => {
        m.bootPageBuilder(document);
        document.body.addEventListener('htmx:afterSettle', (event) => {
            const root = event?.detail?.elt;
            m.bootPageBuilder(root?.isConnected ? root : document);
        });
    }),
    // The Email a Friend form (recipient rows).
    '[data-hyperion-sendfriend]': () => import('./lib/sendfriend.js').then((m) => m.installSendFriend(document)),
};

const ON_INTENT = {};

const INTENT_EVENTS = ['pointerenter', 'focusin', 'touchstart', 'click'];
const INTENT_OPTIONS = { capture: true, passive: true };

/**
 * Starts the three chunk maps on a document.
 *
 * @param {{eager?: Array<Function>|Object<string, Function>, presence?: Object<string, Function>, intent?: Object<string, Function>}} maps
 * @param {{doc?: Document, ready?: Promise<unknown>, claimed?: (key: string) => boolean}} options
 *     `ready` gates every request; `claimed` is asked once `ready` resolved
 * @returns {{scan: (root?: ParentNode) => void}} `scan` runs the presence pass again
 */
export function installChunkLoader({ eager = [], presence = {}, intent = {} }, { doc = document, ready = Promise.resolve(), claimed = isClaimed } = {}) {
    const run = (key, load) => ready
        .then(() => (key.split(',').every((tag) => claimed(tag.trim())) ? undefined : load()))
        .catch((error) => console.error('[hyperion] a script chunk failed to load', error));

    const present = new Map(Object.entries(presence));
    const scan = (root) => {
        if (!present.size) return;
        const templates = Array.from(doc.querySelectorAll('template'));
        for (const [selector, load] of present) {
            if (doc.querySelector(selector) || root?.matches?.(selector) || root?.querySelector?.(selector)
                || templates.some((template) => template.content?.querySelector(selector))) {
                present.delete(selector);
                run(selector, load);
            }
        }
    };

    const wanted = new Map(Object.entries(intent));
    const onIntent = (event) => {
        const target = event.target;
        if (!target || typeof target.closest !== 'function') return;
        for (const [selector, load] of wanted) {
            if (!target.closest(selector)) continue;
            wanted.delete(selector);
            run(selector, load);
        }
        if (!wanted.size) INTENT_EVENTS.forEach((type) => doc.removeEventListener(type, onIntent, INTENT_OPTIONS));
    };
    if (wanted.size) INTENT_EVENTS.forEach((type) => doc.addEventListener(type, onIntent, INTENT_OPTIONS));

    Object.entries(eager).forEach(([key, load]) => run(key, load));
    scan();
    doc.body.addEventListener('htmx:afterSettle', (event) => scan(event?.detail?.elt));
    doc.addEventListener('hyperion:rendered', (event) => scan(event?.detail?.root));
    return { scan };
}

// Form-key provider, `data-post` controls and the cookie notice live in
// `lib/`, so they can be unit tested; see the header of each file for
// the background (Varnish strips Set-Cookie, Luma's form-key-provider
// and mage/dataPost widgets, Magento_Cookie/js/notices.js).
import { ensureFormKey, getCachedFormKey, parseDataPost, submitDataPost } from './lib/form-key.js';
import { initCookieNotice } from './lib/cookie-notice.js';
import { recordCurrentProductView } from './lib/product-history.js';
import { initSearchHistory } from './lib/search-history.js';

const NOTIFICATION_SELECTOR = '[data-hyperion-notification]';

function onHtmxBeforeRequest() {
    // A fresh swap may have inserted markup carrying a stale form_key
    // (e.g. the mini-cart fragment). Re-sync before every outgoing
    // request so the serialized form always reflects the current cookie.
    ensureFormKey();
}

function onHtmxConfigRequest(event) {
    const params = event?.detail?.parameters;
    if (!params || !Object.prototype.hasOwnProperty.call(params, 'form_key')) return;
    // Belt-and-braces: even if the DOM input still holds a stale value
    // for any reason, replace the outgoing parameter with the live cookie.
    params.form_key = getCachedFormKey() || ensureFormKey();
}

function onHtmxAfterSwap(event) {
    ensureFormKey();
    autoSubmitForms(event?.detail?.elt);
}

// Core `data-post` controls (order history reorder, wishlist
// `data-post-remove`, ...) post a form built from their JSON payload;
// `confirmation` payloads ask through <hyperion-confirm>.
function onDataPostClick(event) {
    const control = event.target.closest('[data-post], [data-post-remove]');
    if (!control) return;
    const params = parseDataPost(control.getAttribute('data-post') || control.getAttribute('data-post-remove'));
    if (!params) return;
    event.preventDefault();
    submitDataPost(params, askConfirm);
}

// Pages whose only purpose is a POST (product alert unsubscribe from an
// email link) render a form with `data-hyperion-autosubmit`; core submits
// them from a RequireJS widget.
function autoSubmitForms(root) {
    const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
    scope.querySelectorAll('form[data-hyperion-autosubmit]').forEach((form) => {
        if (form.hasAttribute('data-hyperion-autosubmitted')) return;
        form.setAttribute('data-hyperion-autosubmitted', '');
        form.submit();
    });
}

function showErrorNotification(message) {
    const target = document.querySelector(NOTIFICATION_SELECTOR);
    if (!target) {
        // No notification region rendered on this page -- fail silently rather
        // than throwing, since shell pages may legitimately lack one.
        return;
    }
    target.setAttribute('role', 'alert');
    // Paint with the error tone so _components.css applies the red
    // fill + on-error text. Also give the host its positioning
    // classes since the persistent placeholder renders without them.
    target.setAttribute('data-tone', 'error');
    target.textContent = message;
    target.hidden = false;
}

function onHtmxResponseError(event) {
    const xhr = event?.detail?.xhr;
    const status = xhr ? xhr.status : 0;
    const message = status
        ? `Request failed (${status}). Please try again.`
        : 'Network error. Please check your connection and try again.';
    showErrorNotification(message);
}

function onHtmxSendError() {
    showErrorNotification('Network error. Please check your connection and try again.');
}

// Full-page response guard.
//
// Defense-in-depth against HTMX silently swapping an entire PDP / error page
// into a fragment target. The normal failure mode is: an afterExecute plugin
// doesn't intercept (stale DI cache, upstream throw), Magento returns a 302
// _goBack(), HTMX follows the redirect and receives a full HTML document. If
// the swap target lacks `hx-select`, the whole <!doctype html>...</html> body
// ends up inside it -- reproducing the page inside itself.
//
// `hx-select="#hyperion-notification"` already narrows the add-to-cart /
// wishlist / compare flows, but any future HTMX target added without it would
// be exposed again. This listener cancels the swap whenever the response body
// looks like a standalone HTML document and surfaces a generic error toast.
const FULL_PAGE_RESPONSE_PATTERN = /^\s*(?:<!doctype\s+html|<html[\s>])/i;
const NOTIFICATION_MARKER = 'data-hyperion-notification';

function onHtmxBeforeSwap(event) {
    const xhr = event?.detail?.xhr;
    const body = xhr?.responseText;

    // Validation failures (missing swatch selection, out-of-stock qty, ...)
    // come back as 422 with a red toast in the body. HTMX refuses to swap
    // 4xx responses by default and would only raise the generic
    // "Request failed (422)" via htmx:responseError, so opt this one in
    // and clear the error flag.
    if (xhr && xhr.status === 422 && typeof body === 'string' && body.includes(NOTIFICATION_MARKER)) {
        event.detail.shouldSwap = true;
        event.detail.isError = false;
        return;
    }

    if (!body || !FULL_PAGE_RESPONSE_PATTERN.test(body)) return;

    // hx-select is the explicit "extract a fragment from this full page"
    // signal. If the requesting element opted in (e.g. the account-nav
    // links enhanced by hyperion-account-nav.js, which set
    // hx-select="#hyperion-account-content"), the response is *expected*
    // to be a full HTML document -- HTMX will narrow it to the selected
    // fragment before swapping. Canceling here would surface a bogus
    // error toast on every such call.
    //
    // Note: at htmx:beforeSwap, `event.detail.elt` is the swap *target*
    // (the element being replaced), not the requesting element. The
    // original requester lives at `event.detail.requestConfig.elt`.
    // `event.detail.select` is HTMX's resolved select string for this
    // swap (set when hx-select is present, or via the hx-reselect /
    // selectOverride pathway). Either signal is enough to skip the guard.
    const requester = event?.detail?.requestConfig?.elt;
    const resolvedSelect = event?.detail?.select;
    if (resolvedSelect || (requester && typeof requester.getAttribute === 'function' && requester.getAttribute('hx-select'))) {
        return;
    }

    event.preventDefault();
    const url = xhr.responseURL || event?.detail?.requestConfig?.path || 'unknown';
    console.warn(
        `[hyperion] Blocked full-page HTMX swap from ${url} (status ${xhr.status}). ` +
        'The server returned an HTML document instead of a fragment -- check that ' +
        'the intercepting plugin fired (HX-Request header) and cache tags are fresh.'
    );
    showErrorNotification('Something went wrong. Please try again.');
}

// Site-styled confirmation for plain POST forms (`data-hyperion-confirm`):
// the stored card delete, the compare "Clear All". The form submits only
// after the <hyperion-confirm> dialog answered yes; the attribute set on
// the way through lets the re-submission pass.
function onConfirmedFormSubmit(event) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    const question = form.getAttribute('data-hyperion-confirm');
    if (!question || form.hasAttribute('data-hyperion-confirmed')) return;
    event.preventDefault();
    askConfirm(question).then((ok) => {
        if (!ok) return;
        form.setAttribute('data-hyperion-confirmed', '');
        if (typeof form.requestSubmit === 'function') form.requestSubmit();
        else form.submit();
    });
}

// Site-styled confirmation for `hx-confirm`.
//
// HTMX fires `htmx:confirm` before every request; when the element carries
// `hx-confirm`, `detail.question` holds the text and HTMX would call
// `window.confirm()`. Cancel that, ask through <hyperion-confirm> and
// resume with `issueRequest(true)` (true = skip the built-in confirm).
function onHtmxConfirm(event) {
    const detail = event?.detail;
    if (!detail || !detail.question || typeof detail.issueRequest !== 'function') return;
    event.preventDefault();
    askConfirm(detail.question).then((ok) => {
        if (ok) detail.issueRequest(true);
    });
}

// Mobile Topmenu submenu toggle.
//
// The server-rendered navigation tree (Hyperion\Navigation\Block\Topmenu)
// emits a <button data-hyperion-submenu-toggle> next to every <a> that has
// a sibling <ul data-hyperion-submenu>. Desktop (md:+) shows submenus via
// pure CSS :hover; this handler drives the mobile tap-to-expand accordion.
function onSubmenuToggleClick(event) {
    const btn = event.target.closest('[data-hyperion-submenu-toggle]');
    if (!btn) return;
    const row = btn.parentElement;
    const submenu = row?.nextElementSibling;
    if (!submenu || !submenu.matches('[data-hyperion-submenu]')) return;

    event.preventDefault();
    const wasOpen = btn.getAttribute('aria-expanded') === 'true';
    btn.setAttribute('aria-expanded', wasOpen ? 'false' : 'true');
    submenu.classList.toggle('hidden', wasOpen);
    const icon = btn.querySelector('svg');
    if (icon) icon.classList.toggle('rotate-180', !wasOpen);
}

// Header search toggle.
//
// The header template renders a magnifier button with
// [data-hyperion-search-toggle] and a hidden full-width panel with
// [data-hyperion-search-panel]. Clicking the button flips the panel's
// `hidden` attribute, focuses the input, and flips the button's
// aria-expanded. The panel closes on ESC, on a click outside, and when
// another search-toggle fires.
function toggleSearchPanel(forceOpen) {
    const btn = document.querySelector('[data-hyperion-search-toggle]');
    const panel = document.querySelector('[data-hyperion-search-panel]');
    if (!btn || !panel) return;

    const isOpen = !panel.hasAttribute('hidden');
    const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : !isOpen;

    if (shouldOpen) {
        panel.removeAttribute('hidden');
        btn.setAttribute('aria-expanded', 'true');
        // The panel hangs off the sticky header: preventScroll, or Chrome
        // scrolls the page towards the header's in-flow position.
        requestAnimationFrame(() => {
            panel.querySelector('input[type=search]')?.focus({ preventScroll: true });
        });
    } else {
        panel.setAttribute('hidden', '');
        btn.setAttribute('aria-expanded', 'false');
    }
}

function onSearchToggleClick(event) {
    const btn = event.target.closest('[data-hyperion-search-toggle]');
    if (!btn) return;
    event.preventDefault();
    toggleSearchPanel();
}

function onSearchPanelOutsideClick(event) {
    const panel = document.querySelector('[data-hyperion-search-panel]');
    if (!panel || panel.hasAttribute('hidden')) return;
    if (panel.contains(event.target)) return;
    if (event.target.closest('[data-hyperion-search-toggle]')) return;
    toggleSearchPanel(false);
}

function onDocumentKeydown(event) {
    // Ctrl+K / Cmd+K opens search.
    const isModifier = event.metaKey || event.ctrlKey;
    if (isModifier && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        toggleSearchPanel(true);
        return;
    }
    if (event.key === 'Escape') {
        // Escape inside the panel gives the focus back to the control that
        // opened it; a keyboard user would otherwise restart from the body.
        const panel = document.querySelector('[data-hyperion-search-panel]');
        const wasInside = !!panel && !panel.hasAttribute('hidden') && panel.contains(document.activeElement);
        toggleSearchPanel(false);
        if (wasInside) document.querySelector('[data-hyperion-search-toggle]')?.focus({ preventScroll: true });
    }
}

// Resolves once every deferred and module script of the document ran
// (DOMContentLoaded), at once when that moment has passed.
function whenDeferredScriptsRan() {
    const navigation = performance.getEntriesByType?.('navigation')?.[0];
    if (document.readyState === 'complete' || !navigation || navigation.domContentLoadedEventStart > 0) {
        return Promise.resolve();
    }
    return new Promise((resolve) => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
}

function init() {
    ensureFormKey();
    // The sign-out page: the checkout's typed data of the tab goes with the session.
    forgetCheckoutDraftsAfterSignOut(document);
    initCookieNotice();
    autoSubmitForms();
    installChunkLoader(
        { eager: EAGER, presence: ON_PRESENCE, intent: ON_INTENT },
        { ready: scriptsRan ? Promise.all([whenThemeStylesheetReady(), scriptsRan]) : whenThemeStylesheetReady() },
    );
    // The history write parses the product record and touches localStorage:
    // nothing the first paint or the first interaction needs, so it runs in an
    // idle slot instead of adding to the long task of the page's own scripts.
    (window.requestIdleCallback || ((fn) => setTimeout(fn, 1)))(() => recordCurrentProductView());
    initSearchHistory();
    document.body.addEventListener('htmx:responseError', onHtmxResponseError);
    document.body.addEventListener('htmx:sendError', onHtmxSendError);
    document.body.addEventListener('htmx:timeout', onHtmxSendError);
    document.body.addEventListener('htmx:beforeSwap', onHtmxBeforeSwap);
    document.body.addEventListener('htmx:beforeRequest', onHtmxBeforeRequest);
    document.body.addEventListener('htmx:configRequest', onHtmxConfigRequest);
    document.body.addEventListener('htmx:confirm', onHtmxConfirm);
    document.body.addEventListener('submit', onConfirmedFormSubmit);
    document.body.addEventListener('htmx:afterSwap', onHtmxAfterSwap);
    document.body.addEventListener('click', onDataPostClick);
    document.body.addEventListener('click', onSubmenuToggleClick);
    installCollapsibleNav(document);
    installCartQty(document);
    installCheckoutLinkBusy(document);
    installPrint(document);
    document.body.addEventListener('click', onSearchToggleClick);
    document.addEventListener('click', onSearchPanelOutsideClick);
    document.addEventListener('keydown', onDocumentKeydown);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
    init();
}
