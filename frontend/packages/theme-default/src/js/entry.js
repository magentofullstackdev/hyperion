// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Hyperion theme entry bundle.
//
// Responsibilities:
//   1. The chunk loader: components and page libraries are separate chunks,
//      requested when the page needs them (the maps below).
//   2. The form key and the htmx hooks every request needs: error toasts,
//      the full-page swap guard, `hx-confirm` through <hyperion-confirm>.
//   3. The header state gate and the back / forward cache restore
//      (lib/page-lifecycle.js), and the reload after a deploy replaced the
//      chunks.
//
// HTMX is a standalone deferred script of the head
// (HyperionCore::head/scripts.phtml) and is therefore NOT imported here.

import '../css/source/entry.css';
import { define, isClaimed } from './lib/registry.js';
import { version } from '../../package.json';

// The public hook of child themes: `hyperion.define(tag, cls)` (lib/registry.js).
window.hyperion = Object.assign(window.hyperion || {}, { define, isClaimed, version });

// An analytics event sent before <hyperion-gtag> listens (its chunk is still
// on the way) waits here; the component takes them all, once, when it starts.
if (document.querySelector('hyperion-gtag')) {
    const early = [];
    const keep = (event) => early.push(event);
    document.addEventListener('hyperion:gtag', keep);
    window.hyperion.takeEvents = () => {
        document.removeEventListener('hyperion:gtag', keep);
        return early.splice(0);
    };
}

import { installCheckoutLinkBusy } from './lib/checkout-link-busy.js';
import { forgetCheckoutDraftsAfterSignOut } from './lib/checkout-drafts.js';
import { installSwapAnchor } from './lib/swap-anchor.js';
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
// Without the mark both start at once.
const scriptsRan = document.querySelector('script[data-hyperion-claims]')
    ? whenDeferredScriptsRan().then(registerConfirm)
    : null;
if (!scriptsRan) registerConfirm();
const askConfirm = (message) => (scriptsRan ? scriptsRan.then(() => HyperionConfirm.ask(message)) : HyperionConfirm.ask(message));

// The history write parses the product record and touches localStorage:
// nothing the first paint or the first interaction needs, so it runs in an
// idle slot.
const whenIdle = (fn) => (window.requestIdleCallback || ((callback) => setTimeout(callback, 1)))(fn);

// Component and library chunks.
//
// Every component and library is a dynamic import of these maps; the build
// gives each its own chunk or, for the modules of `CHUNK_GROUPS` in
// vite.config.ts, one chunk per group. The entry requests a chunk only when
// the page needs it. Custom elements upgrade whenever their definition arrives. Requests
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
//                enter, focus, touch or click inside a matching element;
//                the loader is called with that event (or with the last
//                click inside the element when one came before the request
//                started), and again with the last click that came while
//                the chunk was loading.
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
    // The account's stored payment methods: a provider's form, loaded on a press.
    'hyperion-vault-add': () => import('./components/hyperion-vault-add.js'),
    'hyperion-paypal-review': () => import('./components/hyperion-paypal-review.js'),
    // The page a Braintree local payment returns to when it paid in the same tab.
    'hyperion-braintree-lpm-return': () => import('./components/hyperion-braintree-lpm-return.js'),
    'hyperion-wishlist-sidebar': () => import('./components/hyperion-wishlist-sidebar.js'),
    'hyperion-compare-sidebar': () => import('./components/hyperion-compare-sidebar.js'),
    'hyperion-recently-viewed': () => import('./components/hyperion-recently-viewed.js'),
    'hyperion-gtag': () => import('./components/hyperion-gtag.js'),
    'hyperion-captcha': () => import('./components/hyperion-captcha.js'),
    'hyperion-delivery-estimate': () => import('./components/hyperion-delivery-estimate.js'),
    // Optional Mage-OS modules: the tags exist only where their templates print them.
    'hyperion-passkey': () => import('./components/hyperion-passkey.js'),
    'hyperion-rma-form': () => import('./components/hyperion-rma-form.js'),
    '[data-hyperion-topmenu]': () => import('./lib/mega-hover.js').then((m) => m.installMegaHover(document)),
    // The phone header that hides while the page scrolls down.
    '[data-hyperion-header-autohide]': () => import('./lib/header-scroll.js').then((m) => m.installHeaderScroll(document)),
    // Category and search listings: filters, Load more, focus and status.
    '[data-hyperion-product-grid], [data-hyperion-tile]': () => import('./lib/listing.js').then((m) => m.installListing(document)),
    // The add bar of the product page and the checkout bar of the cart: the
    // script shows and hides them, so a hidden bar is never focusable.
    '[data-hyperion-sticky-atc], [data-hyperion-sticky-for]': () => import('./lib/sticky-atc.js').then((m) => m.installStickyAtc(document)),
    // Quantity steppers outside the cart form.
    '[data-hyperion-qty-step]': () => import('./lib/qty-stepper.js').then((m) => m.installQtyStepper(document)),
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
    // The cart page: quantity steppers, busy state and focus of its form.
    '#hyperion-cart-form': () => import('./lib/cart-qty.js').then((m) => m.installCartQty(document)),
    // The shipping estimator of the cart: focus after its swaps, the last destination.
    '[data-hyperion-cart-estimate]': () => import('./lib/estimate-memory.js').then((m) => m.installEstimateMemory(document)),
    // The wish list page: the focus after an item is removed.
    '[data-hyperion-wishlist-remove]': () => import('./lib/wishlist-focus.js').then((m) => m.installWishlistFocus(document)),
    // Section menus of CMS content (the sample Privacy Policy page).
    '.block-collapsible-nav': () => import('./lib/collapsible-nav.js').then((m) => m.installCollapsibleNav(document)),
    // Print This Page controls (the print pages' wrappers carry the attribute too, without a control).
    'button[data-hyperion-print], a[data-hyperion-print]': () => import('./lib/print.js').then((m) => m.installPrint(document)),
    // The cookie restriction notice, printed only while that mode is on.
    '[data-hyperion-cookie-notice]': () => import('./lib/cookie-notice.js').then((m) => m.initCookieNotice(document)),
    // The product page records itself in the recently viewed history.
    '[data-hyperion-product-view]': () => import('./lib/product-history.js')
        .then((m) => whenIdle(() => m.recordCurrentProductView(document))),
    // The results page records the query of its landing.
    'body.catalogsearch-result-index': () => import('./lib/search-history.js').then((m) => m.initSearchHistory(document)),
    '[data-hyperion-search-beacon]': () => import('./lib/search-beacon.js').then((m) => m.installSearchBeacon(document)),
    // Visible labels of icon-only controls: Escape dismisses them.
    '[data-hyperion-tooltip]': () => import('./lib/tooltip.js').then((m) => m.installTooltips(document)),
};

// An intent loader receives the event that requested it, or the last click
// on its element when one came before the request started; a click that
// comes while the chunk is on its way is handed over in a second call. The
// library performs the action of a click it receives.
const ON_INTENT = {
    // The header search: its toggle, the panel (Ctrl+K moves the focus
    // into it) and the search form of the mobile drawer.
    '[data-hyperion-search-toggle], [data-hyperion-search-panel], form[role="search"]': (event) => import('./lib/search-combobox.js').then((m) => m.installSearchCombobox(document, event)),
    // The size guide of the product page: dialog, fetch and close.
    '[data-hyperion-size-guide]': (event) => import('./lib/size-guide.js').then((m) => m.installSizeGuide(document, event)),
    // The quick add dialog of the product tiles: the registration module
    // defines the tag, the static `install()` of the defined class performs
    // the click that requested the chunk (or came while it was loading) and
    // answers true when it did. A held click nobody performed (the tag was
    // removed or replaced by a class without `install()`, the dialog could
    // not open) is an error: the loader then follows the link.
    '[data-hyperion-quick-add]': (event) => import('./components/hyperion-quick-add.js').then(() => {
        const performed = customElements.get('hyperion-quick-add')?.install?.(document, event);
        if (event?.type === 'click' && event.defaultPrevented && performed !== true) throw new Error('quick add did not open');
    }),
};

const INTENT_EVENTS = ['pointerenter', 'focusin', 'touchstart', 'click'];
const INTENT_OPTIONS = { capture: true, passive: true };
// A plain click on a LINK that asks for its chunk (the quick add link of a
// tile) is held back: the library performs it once the chunk is there. On a
// phone the tap is the first intent, and the link would navigate before the
// chunk arrives. A modified click (new tab) and a control that is not a link
// keep their default; a chunk that fails sends the shopper to the link.
const heldLink = (event, hit) => {
    if (!hit?.matches?.('a[href]') || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
    event.preventDefault();
    return hit.href;
};

/**
 * Starts the three chunk maps on a document.
 *
 * @param {{eager?: Array<Function>|Object<string, Function>, presence?: Object<string, Function>, intent?: Object<string, Function>}} maps
 * @param {{doc?: Document, ready?: Promise<unknown>, claimed?: (key: string) => boolean, navigate?: (href: string) => void}} options
 *     `ready` gates every request; `claimed` is asked once `ready` resolved;
 *     `navigate` follows a held link when its chunk fails
 * @returns {{scan: (root?: ParentNode) => void}} `scan` runs the presence pass again
 */
export function installChunkLoader({ eager = [], presence = {}, intent = {} }, { doc = document, ready = Promise.resolve(), claimed = isClaimed, navigate = (href) => doc.defaultView?.location.assign(href) } = {}) {
    const run = (key, load, href) => ready
        .then(() => (key.split(',').every((tag) => claimed(tag.trim())) ? undefined : load()))
        .catch((error) => {
            console.error('[hyperion] a script chunk failed to load', error);
            const link = href?.();
            if (link) navigate(link);
        });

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
    // Selector -> the last click that came while its chunk was loading.
    const loading = new Map();
    // Selector -> the address of a link whose click is held back for its chunk.
    const held = new Map();
    const detach = () => {
        if (!wanted.size && !loading.size) INTENT_EVENTS.forEach((type) => doc.removeEventListener(type, onIntent, INTENT_OPTIONS));
    };
    const onIntent = (event) => {
        const target = event.target;
        if (!target || typeof target.closest !== 'function') return;
        const clicked = event.type === 'click';
        if (clicked) {
            loading.forEach((_, selector) => {
                const hit = target.closest(selector);
                if (!hit) return;
                // A click the browser keeps (new tab) never replaces a held one.
                const link = heldLink(event, hit);
                if (link || !held.get(selector)) loading.set(selector, event);
                if (link) held.set(selector, link);
            });
        }
        for (const [selector, load] of wanted) {
            const hit = target.closest(selector);
            if (!hit) continue;
            wanted.delete(selector);
            loading.set(selector, null);
            if (clicked) held.set(selector, heldLink(event, hit));
            const take = () => {
                const click = loading.get(selector);
                loading.set(selector, null);
                return click;
            };
            const href = () => {
                const link = held.get(selector);
                held.delete(selector);
                return link;
            };
            run(selector, () => load(take() || event), href).then(() => {
                const click = take();
                const link = href();
                loading.delete(selector);
                detach();
                return click && run(selector, () => load(click), () => link);
            });
        }
        detach();
    };
    // The click listener is not passive: it may hold a link back.
    if (wanted.size) INTENT_EVENTS.forEach((type) => doc.addEventListener(type, onIntent, type === 'click' ? { capture: true } : INTENT_OPTIONS));

    Object.entries(eager).forEach(([key, load]) => run(key, load));
    scan();
    doc.body.addEventListener('htmx:afterSettle', (event) => scan(event?.detail?.elt));
    doc.addEventListener('hyperion:rendered', (event) => scan(event?.detail?.root));
    return { scan };
}

// Form-key provider and `data-post` controls live in `lib/`, so they can
// be unit tested; see the header of the file for the background (Varnish
// strips Set-Cookie, Luma's form-key-provider and mage/dataPost widgets).
import { ensureFormKey, parseDataPost, readFormKeyCookie, submitDataPost } from './lib/form-key.js';
// The texts of the error toasts, shared with the components that show the
// failure of their own requests in place.
import { errorPhrase, isToastRefusal, isUnselectedFullPage, readErrorPhrases, requestErrorText } from './lib/request-errors.js';

const NOTIFICATION_SELECTOR = '[data-hyperion-notification]';

function onHtmxBeforeRequest(event) {
    // The form of the request is synced with the cookie before htmx
    // serializes it.
    const form = event?.detail?.elt?.closest?.('form');
    if (form) ensureFormKey(form);
}

function onHtmxConfigRequest(event) {
    const params = event?.detail?.parameters;
    if (!params || !Object.prototype.hasOwnProperty.call(params, 'form_key')) return;
    // The guarantee: whatever an input holds, the outgoing parameter is
    // the live cookie.
    params.form_key = readFormKeyCookie() || ensureFormKey();
}

// After a swap (and each out-of-band swap): the forms of the new subtree
// get the current key, the missing inputs included.
function onHtmxAfterSwap(event) {
    const root = event.target?.isConnected ? event.target : undefined;
    ensureFormKey(root);
    autoSubmitForms(root);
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

function showErrorNotification(text) {
    if (!text) return;
    if (customElements.get('hyperion-notification')) {
        document.dispatchEvent(new CustomEvent('hyperion:notify', { detail: { tone: 'error', text } }));
        return;
    }
    // Until the component is defined the placeholder is written directly;
    // the component shows it on upgrade, with the timer of an error.
    const target = document.querySelector(NOTIFICATION_SELECTOR);
    if (!target) return;
    target.setAttribute('data-tone', 'error');
    target.setAttribute('auto-close', '8000');
    target.textContent = text;
    target.hidden = false;
}

// The header state gate and the back / forward cache restore: loaded at
// start, outside the chunk maps (the mini-cart imports the same chunk).
let lifecycle = null;

// A failed header state request shows nothing: it is asked once more and
// the page keeps the guest state otherwise.
function onHtmxResponseError(event) {
    const detail = event?.detail;
    if (lifecycle?.isHeaderStateRequest(detail)) {
        lifecycle.retryHeaderState();
        return;
    }
    showErrorNotification(requestErrorText(detail));
}

function onHtmxSendError(event) {
    if (lifecycle?.isHeaderStateRequest(event?.detail)) lifecycle.retryHeaderState();
    else showErrorNotification(errorPhrase('errorNetwork'));
}

// A dynamic import failed: after a deploy the hashed chunk names of this
// page are gone. One reload per pathname fetches the page that points at
// the new ones (the guard survives the reload, so a page whose cache was
// not flushed stays as it is instead of reloading in a loop). Never while
// offline, and never over a field the shopper edited (typed text, a changed
// check or selection): a toast says that something failed instead.
const RELOAD_KEY = 'hyperion_reloaded';
// A select is edited when its selection differs from the one the page
// printed: the options with a `selected` attribute (the last one for a
// single select), or the first option when none has it.
const printed = (option) => option.hasAttribute('selected');
const printedIndex = (select) => {
    const marked = [...select.options].map(printed).lastIndexOf(true);
    return marked === -1 && select.options.length ? 0 : marked;
};
const edited = (field) => {
    if (field.tagName === 'SELECT') {
        return [...field.options].some((option, index) => option.selected !== (field.multiple ? printed(option) : index === printedIndex(field)));
    }
    return /^(checkbox|radio)$/.test(field.type) ? field.checked !== field.defaultChecked : field.value !== field.defaultValue;
};

export function reloadAfterStaleChunk(event, win = window) {
    const doc = win.document;
    if (win.navigator.onLine === false) return false;
    try {
        if (win.sessionStorage.getItem(RELOAD_KEY) === win.location.pathname) return false;
        if (Array.from(doc.querySelectorAll('input, textarea, select')).some(edited)) {
            showErrorNotification(errorPhrase('errorGeneric'));
            return false;
        }
        win.sessionStorage.setItem(RELOAD_KEY, win.location.pathname);
    } catch {
        return false;
    }
    event.preventDefault();
    win.location.reload();
    return true;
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
//
// A swap another listener already canceled is left alone: a component that
// shows the failure of its own request in place (the quick add dialog)
// cancels it from a capturing listener, before this one runs.
function onHtmxBeforeSwap(event) {
    if (event?.defaultPrevented) return;
    const xhr = event?.detail?.xhr;

    // Validation failures (missing swatch selection, out-of-stock qty, ...)
    // come back as 422 with a red toast in the body. HTMX refuses to swap
    // 4xx responses by default and would only raise the generic
    // "Request failed (422)" via htmx:responseError, so opt this one in
    // and clear the error flag.
    if (isToastRefusal(xhr)) {
        event.detail.shouldSwap = true;
        event.detail.isError = false;
        return;
    }

    // hx-select is the explicit "extract a fragment from this full page"
    // signal. If the requesting element opted in (e.g. the account-nav
    // links enhanced by hyperion-account-nav.js, which set
    // hx-select="#hyperion-account-content"), the response is *expected*
    // to be a full HTML document -- HTMX will narrow it to the selected
    // fragment before swapping. Canceling here would surface a bogus
    // error toast on every such call (`isUnselectedFullPage()`).
    if (!isUnselectedFullPage(event.detail)) return;

    event.preventDefault();
    const url = xhr.responseURL || event?.detail?.requestConfig?.path || 'unknown';
    console.warn(
        `[hyperion] Blocked full-page HTMX swap from ${url} (status ${xhr.status}). ` +
        'The server returned an HTML document instead of a fragment -- check that ' +
        'the intercepting plugin fired (HX-Request header) and cache tags are fresh.'
    );
    showErrorNotification(errorPhrase('errorGeneric'));
}

// Site-styled confirmation for plain POST forms (`data-hyperion-confirm`):
// the stored card delete, the compare "Clear All". The form submits only
// after the <hyperion-confirm> dialog answered yes; the attribute set on
// the way through lets the re-submission pass, and goes once it ran (a form
// that stays on the page asks again next time).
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
        form.removeAttribute('data-hyperion-confirmed');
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
// a sibling <ul data-hyperion-submenu>. This handler drives the accordion of
// the drawer; the root toggles of the desktop bar belong to lib/mega-hover.js.
function onSubmenuToggleClick(event) {
    const btn = event.target.closest('[data-hyperion-submenu-toggle]');
    if (!btn || (btn.hasAttribute('data-hyperion-root-toggle') && !btn.closest('hyperion-dropdown'))) return;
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

// Header search opener: the toggle and Ctrl / Cmd+K show the panel and
// focus its field. Closing (the toggle again, Escape, an outside click, the
// sheet's close button) and the state attributes are lib/search-combobox.js,
// loaded on the first intent towards the search.
function openSearchPanel() {
    const panel = document.querySelector('[data-hyperion-search-panel]');
    if (!panel) return;
    panel.hidden = false;
    // Focus in the same task that opened the panel: a key typed right after
    // the click lands in the field, and a tap raises the phone keyboard.
    // The panel hangs off the sticky header: preventScroll, or Chrome
    // scrolls the page towards the header's in-flow position.
    panel.querySelector('input[type=search]')?.focus({ preventScroll: true });
}

function onSearchToggleClick(event) {
    if (!event.target.closest('[data-hyperion-search-toggle]')) return;
    event.preventDefault();
    openSearchPanel();
}

// The shortcut leaves a field, an editor or a select alone: Ctrl+K is
// theirs there (a link dialog, the browser's own binding).
function onDocumentKeydown(event) {
    if (!(event.metaKey || event.ctrlKey) || event.key?.toLowerCase() !== 'k') return;
    const target = event.composedPath?.()[0] || event.target;
    if (target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName)) return;
    event.preventDefault();
    openSearchPanel();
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
    readErrorPhrases(document);
    ensureFormKey();
    window.addEventListener('vite:preloadError', reloadAfterStaleChunk);
    // htmx processed the header once the deferred scripts ran.
    import('./lib/page-lifecycle.js').then((m) => {
        lifecycle = m;
        m.installPageLifecycle(document, whenDeferredScriptsRan());
    }).catch((error) => console.error('[hyperion] a script chunk failed to load', error));
    // The sign-out page: the checkout's typed data of the tab, the
    // estimator's remembered destinations, the recent searches, the recently
    // viewed and the recently compared products go with the session, before
    // the entry requests any component chunk. A class a child theme defined
    // or queued before this entry ran is upgraded earlier and can read them.
    forgetCheckoutDraftsAfterSignOut(document);
    autoSubmitForms();
    installChunkLoader(
        { eager: EAGER, presence: ON_PRESENCE, intent: ON_INTENT },
        { ready: scriptsRan ? Promise.all([whenThemeStylesheetReady(), scriptsRan]) : whenThemeStylesheetReady() },
    );
    document.body.addEventListener('htmx:responseError', onHtmxResponseError);
    document.body.addEventListener('htmx:sendError', onHtmxSendError);
    document.body.addEventListener('htmx:timeout', onHtmxSendError);
    document.body.addEventListener('htmx:beforeSwap', onHtmxBeforeSwap);
    document.body.addEventListener('htmx:beforeRequest', onHtmxBeforeRequest);
    document.body.addEventListener('htmx:configRequest', onHtmxConfigRequest);
    document.body.addEventListener('htmx:confirm', onHtmxConfirm);
    document.body.addEventListener('submit', onConfirmedFormSubmit);
    document.body.addEventListener('htmx:afterSwap', onHtmxAfterSwap);
    document.body.addEventListener('htmx:oobAfterSwap', onHtmxAfterSwap);
    document.body.addEventListener('click', onDataPostClick);
    document.body.addEventListener('click', onSubmenuToggleClick);
    installCheckoutLinkBusy(document);
    installSwapAnchor(document);
    document.body.addEventListener('click', onSearchToggleClick);
    document.addEventListener('keydown', onDocumentKeydown);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
    init();
}
