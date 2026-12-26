// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Cookie restriction mode notice (`web/cookie/cookie_restriction`).
//
// Port of `Magento_Cookie/js/notices.js` + `mage/cookies`: the banner is
// rendered for everyone (pages are edge cached), hidden by default, and
// shown on load unless the shopper already answered it: the consent cookie
// exists, or the decline cookie of this browser session says `1`.
//
// "Allow Cookies" writes the same cookie core writes:
// `user_allowed_save_cookie` holding a JSON object keyed by website id
// (`{"1":1}`), URL encoded, `path=/`, `samesite=lax`, `secure` on https,
// expiring after `web/cookie/cookie_restriction_lifetime` seconds. The
// server side (`Magento\Cookie\Helper\Cookie::isUserNotAllowSaveCookie()`)
// reads it back unchanged, so the value shape must not drift. It removes a
// decline cookie left by an earlier answer and dispatches
// `hyperion:cookie-consent` on the document with the stored value as its
// `detail`. When the browser refuses the cookie, the shopper goes to core's
// "cookies required" page.
//
// "Decline" first takes the website ids the page carries out of a consent
// cookie that another tab may have written since the page loaded: the map is
// written back with the attributes "Allow Cookies" uses when other websites
// remain, and expires when none remains or when it does not parse. It then
// writes `hyperion_cookie_declined=1` as a session cookie (no expiry,
// `path=/`, the same `secure` and `samesite` rules), so the notice stays
// closed until the browser session ends, and dispatches
// `hyperion:cookie-consent` with `detail: { granted: false }`. A listener
// decides by reading the consent cookie, not by the detail of the event, so
// a Decline is never read as consent.
//
// A page restored from the back / forward cache, and a prerendered page when
// it is activated, read the two cookies again: a notice answered meanwhile in
// another page is hidden and gives its room back. An Allow for this website
// found that way is new to the page, so it is dispatched like one given here,
// once, with the stored value as its `detail`; a Decline changes nothing for
// the page and dispatches nothing. When the focus was inside the notice, it is
// handed over as after an answer given here (below); a focus anywhere else is
// not moved. An unanswered notice stays.
//
// The notice is fixed at the bottom of the window and showing it moves no
// focus. While it shows, the page keeps a bottom scroll padding of the
// notice's height (measured, and again whenever the notice or the window
// changes size), so a control that takes the focus is scrolled above it
// instead of under it, plus the same bottom padding on the root, so the
// last controls of the page can get there too. Both go with the notice.
// After either button answered with the keyboard, the focus goes back to the
// element that had it before the notice, else to the page heading (the first
// rendered `h1` of `main`, a visually hidden one included), else to the first
// control of the page, in document order, that really takes it: a control
// that is not rendered, sits in a closed dialog, in the content of a closed
// disclosure, in hidden or inert content, or refuses the focus is passed
// over; an in-page link (the skip link) hands the focus to its target when
// that target has a name or text, and is passed over when the target is an
// empty anchor, which a screen reader would announce as nothing. The focus
// never scrolls the page.

export const COOKIE_NOTICE_SELECTOR = '[data-hyperion-cookie-notice]';
export const DECLINED_COOKIE_NAME = 'hyperion_cookie_declined';
const ACCEPT_SELECTOR = '[data-hyperion-cookie-allow]';
const DECLINE_SELECTOR = '[data-hyperion-cookie-decline]';
const BOUND_ATTRIBUTE = 'data-hyperion-cookie-bound';

export function readCookie(name) {
    const prefix = name + '=';
    const parts = document.cookie.split(';');
    for (let i = 0; i < parts.length; i++) {
        const piece = parts[i].trim();
        if (piece.indexOf(prefix) === 0) {
            try {
                return decodeURIComponent(piece.substring(prefix.length));
            } catch {
                return piece.substring(prefix.length);
            }
        }
    }
    return null;
}

// Merge the website ids already accepted (a returning shopper on another
// website of the same domain) with the ids the page carries.
export function mergeConsentValue(existing, incoming) {
    let merged = {};
    if (typeof existing === 'string' && existing !== '') {
        try {
            const parsed = JSON.parse(existing);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) merged = { ...parsed };
        } catch {
            merged = {};
        }
    }
    let ids = incoming;
    if (typeof ids === 'string') {
        try {
            ids = JSON.parse(ids);
        } catch {
            ids = null;
        }
    }
    if (ids && typeof ids === 'object' && !Array.isArray(ids)) {
        Object.keys(ids).forEach((id) => {
            merged[id] = 1;
        });
    }
    return merged;
}

// The inverse of `mergeConsentValue()`: the accepted map without the website
// ids the page carries. Null when no website remains, when the stored value
// is not a map, or when the page carries no ids (the refusal cannot be
// limited to this website then, so it covers the whole cookie).
export function withdrawConsentValue(existing, incoming) {
    let accepted;
    let ids = incoming;
    try {
        accepted = JSON.parse(existing);
        if (typeof ids === 'string') ids = JSON.parse(ids);
    } catch {
        return null;
    }
    const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
    if (!isMap(accepted) || !isMap(ids) || Object.keys(ids).length === 0) return null;
    const remaining = { ...accepted };
    Object.keys(ids).forEach((id) => {
        delete remaining[id];
    });
    return Object.keys(remaining).length > 0 ? remaining : null;
}

// `path`, `secure` and `samesite` of every cookie the notice writes.
function cookieScope() {
    const cfg = window.cookiesConfig || {};
    const secure = cfg.secure || location.protocol === 'https:' ? '; secure' : '';
    return '; path=/' + secure + '; samesite=' + (cfg.samesite || 'lax');
}

export function writeConsentCookie(name, value, lifetimeSeconds) {
    const lifetime = Number(lifetimeSeconds);
    const expires = Number.isFinite(lifetime) && lifetime > 0
        ? '; expires=' + new Date(Date.now() + lifetime * 1000).toUTCString()
        : '';
    document.cookie = name + '=' + encodeURIComponent(JSON.stringify(value)) + expires + cookieScope();
}

// A session cookie: no `expires` and no `max-age`, so it ends with the browser session.
function writeDeclinedCookie() {
    document.cookie = DECLINED_COOKIE_NAME + '=1' + cookieScope();
}

// An expiry in the past (`max-age=0` can survive the current millisecond in some engines).
function expireCookie(name) {
    document.cookie = name + '=; expires=' + new Date(0).toUTCString() + cookieScope();
}

function removeDeclinedCookie() {
    if (readCookie(DECLINED_COOKIE_NAME) === null) return;
    expireCookie(DECLINED_COOKIE_NAME);
}

// Take this page's website ids out of the consent cookie, before a Decline is announced.
function withdrawConsent(notice, name) {
    const existing = readCookie(name);
    if (existing === null) return;
    const remaining = withdrawConsentValue(existing, notice.getAttribute('data-cookie-value'));
    if (remaining) writeConsentCookie(name, remaining, notice.getAttribute('data-cookie-lifetime'));
    else expireCookie(name);
}

// The shopper answered the notice: the consent cookie exists, or this browser session declined.
function isAnswered(name) {
    return !!readCookie(name) || readCookie(DECLINED_COOKIE_NAME) === '1';
}

const consentName = (notice) => notice.getAttribute('data-cookie-name') || 'user_allowed_save_cookie';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), '
    + 'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// What `show()` set up, undone by `hide()`.
const shown = new WeakMap();

function reserveRoom(notice) {
    const root = document.documentElement;
    const before = { scroll: root.style.scrollPaddingBottom, padding: root.style.paddingBottom };
    const measure = () => {
        const height = Math.ceil(notice.getBoundingClientRect().height);
        root.style.scrollPaddingBottom = height > 0 ? `${height}px` : before.scroll;
        root.style.paddingBottom = height > 0 ? `${height}px` : before.padding;
    };
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(notice);
    window.addEventListener('resize', measure);
    return () => {
        observer?.disconnect();
        window.removeEventListener('resize', measure);
        root.style.scrollPaddingBottom = before.scroll;
        root.style.paddingBottom = before.padding;
    };
}

// The last element focused outside the notice while it shows.
function trackFocus(notice) {
    const state = { outside: notice.contains(document.activeElement) || document.activeElement === document.body
        ? null
        : document.activeElement };
    const onFocusIn = (event) => {
        if (!notice.contains(event.target)) state.outside = event.target;
    };
    document.addEventListener('focusin', onFocusIn);
    return { state, stop: () => document.removeEventListener('focusin', onFocusIn) };
}

// Gives `el` the focus without scrolling; true when it really has it now.
function takesFocus(el) {
    el.focus({ preventScroll: true });
    return document.activeElement === el;
}

// Inside the content of a closed `<details>` (its own summary stays reachable).
function inClosedDisclosure(el) {
    for (let details = el.closest('details:not([open])'); details; details = details.parentElement?.closest('details:not([open])') ?? null) {
        const summary = details.querySelector(':scope > summary');
        if (!summary || !summary.contains(el)) return true;
    }
    return false;
}

// A candidate the shopper can see and reach: rendered, and outside the
// notice, a closed dialog, closed disclosure content, hidden or inert content.
function isReachable(el, notice) {
    if (notice.contains(el) || el.closest('[hidden], [inert], dialog:not([open])') || inClosedDisclosure(el)) return false;
    if (typeof el.checkVisibility === 'function') return el.checkVisibility({ visibilityProperty: true });
    const box = el.getBoundingClientRect();
    return box.width > 0 || box.height > 0;
}

// The element an in-page link points at (the skip link's main content).
function linkTarget(el) {
    if (!el.matches('a[href^="#"]')) return null;
    const hash = el.getAttribute('href').slice(1);
    if (!hash) return null;
    try {
        return document.getElementById(decodeURIComponent(hash));
    } catch {
        return null;
    }
}

// A link target that is not focusable by itself gets `tabindex="-1"`, kept only when it took the focus.
function focusLinkTarget(target) {
    const added = !target.matches(FOCUSABLE) && !target.hasAttribute('tabindex');
    if (added) target.setAttribute('tabindex', '-1');
    if (takesFocus(target)) return true;
    if (added) target.removeAttribute('tabindex');
    return false;
}

// True when a screen reader has something to announce for `el`: a label, text or a named image.
function hasName(el) {
    const labelledBy = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
        .map((id) => document.getElementById(id)?.textContent ?? '').join('');
    return [el.getAttribute('aria-label'), labelledBy, el.textContent, el.getAttribute('title')]
        .some((text) => (text ?? '').trim() !== '')
        || el.querySelector('img[alt]:not([alt=""]), [aria-label]:not([aria-label=""])') !== null;
}

// The rendered `h1` elements of the main landmark (of the page when it has none), in document order.
function pageHeadings(notice) {
    const scope = document.querySelector('main') ?? document.body;
    return [...scope.querySelectorAll('h1')].filter((el) => isReachable(el, notice));
}

function focusAfterNotice(notice, previous) {
    if (previous?.isConnected && !notice.contains(previous) && takesFocus(previous)) return;
    // A heading without a tabindex gets `tabindex="-1"`; the focus never scrolls.
    for (const heading of pageHeadings(notice)) {
        if (focusLinkTarget(heading)) return;
    }
    for (const el of document.body.querySelectorAll(FOCUSABLE)) {
        if (!isReachable(el, notice)) continue;
        const target = linkTarget(el);
        if (target && !notice.contains(target)) {
            // An empty anchor is no destination, and neither is the link that points at it.
            if (!hasName(target)) continue;
            if (focusLinkTarget(target)) return;
        }
        if (takesFocus(el)) return;
    }
}

function hide(notice) {
    notice.hidden = true;
    const state = shown.get(notice);
    if (!state) return;
    shown.delete(notice);
    state.release();
    state.focus.stop();
}

function show(notice) {
    notice.hidden = false;
    if (shown.has(notice)) return;
    shown.set(notice, { release: reserveRoom(notice), focus: trackFocus(notice) });
}

// Hide an answered notice; a focus inside it is handed over without scrolling.
function dismiss(notice) {
    const hadFocus = notice.contains(document.activeElement);
    const previous = shown.get(notice)?.focus.state.outside ?? null;
    hide(notice);
    // The focused control just disappeared: the focus would fall to the body.
    if (hadFocus) focusAfterNotice(notice, previous);
}

// Hide the notice after an answer and announce the answer.
function close(notice, detail) {
    dismiss(notice);
    document.dispatchEvent(new CustomEvent('hyperion:cookie-consent', { detail }));
}

// The consent map when it names a website id the page carries, else null.
function storedConsent(notice, name) {
    try {
        const accepted = JSON.parse(readCookie(name));
        const ids = Object.keys(JSON.parse(notice.getAttribute('data-cookie-value')));
        return ids.some((id) => Number(accepted[id]) === 1) ? accepted : null;
    } catch {
        return null;
    }
}

// A page restored from the back / forward cache keeps the notice it had when
// the shopper left, and a prerendered page decided it before it was shown:
// another page may have answered it since. The listeners of this page have
// not heard of an Allow given there; a notice that is closed was answered
// here, or found answered, and is not looked at again.
function recheck() {
    const notice = document.querySelector(COOKIE_NOTICE_SELECTOR);
    if (!notice || notice.hidden) return;
    const name = consentName(notice);
    if (!isAnswered(name)) return;
    const consent = storedConsent(notice, name);
    if (consent) close(notice, consent);
    else dismiss(notice);
}

// `prerenderingchange` reaches only a prerendered document, once, at its activation.
let watching = false;
function watchAnswersElsewhere() {
    if (watching) return;
    watching = true;
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) recheck();
    });
    document.addEventListener('prerenderingchange', recheck);
}

function bindOnce(button, onClick) {
    if (!button || button.hasAttribute(BOUND_ATTRIBUTE)) return;
    button.setAttribute(BOUND_ATTRIBUTE, '');
    button.addEventListener('click', (event) => {
        event.preventDefault();
        onClick();
    });
}

// The address of an attribute as the browser would resolve it, or null unless
// it is an http(s) page of this origin: the only kind the notice navigates to.
function sameOriginAddress(value) {
    if (!value) return null;
    try {
        const url = new URL(value, window.location.href);
        const web = url.protocol === 'http:' || url.protocol === 'https:';
        return web && url.origin === window.location.origin ? url.href : null;
    } catch {
        return null;
    }
}

// Decide the banner's visibility and wire its two buttons. Returns
// true when the banner is shown.
export function initCookieNotice(root) {
    const scope = root && typeof root.querySelector === 'function' ? root : document;
    const notice = scope.querySelector(COOKIE_NOTICE_SELECTOR);
    if (!notice) return false;

    const name = consentName(notice);
    if (isAnswered(name)) {
        hide(notice);
        return false;
    }

    bindOnce(notice.querySelector(ACCEPT_SELECTOR), () => {
        const value = mergeConsentValue(readCookie(name), notice.getAttribute('data-cookie-value'));
        writeConsentCookie(name, value, notice.getAttribute('data-cookie-lifetime'));
        if (readCookie(name)) {
            removeDeclinedCookie();
            close(notice, value);
            return;
        }
        // Cookies are blocked in this browser: core sends the shopper
        // to the "cookies required" page.
        const noCookiesUrl = sameOriginAddress(notice.getAttribute('data-no-cookies-url'));
        if (noCookiesUrl) window.location.href = noCookiesUrl;
    });

    // Declining needs no cookie to work: when the browser refuses the
    // session cookie the notice still closes, and comes back on the next page.
    // A consent given in another tab since this page loaded is withdrawn for
    // this website first: listeners read the cookie, not the event detail.
    bindOnce(notice.querySelector(DECLINE_SELECTOR), () => {
        withdrawConsent(notice, name);
        writeDeclinedCookie();
        close(notice, { granted: false });
    });

    show(notice);
    watchAnswersElsewhere();
    return true;
}
