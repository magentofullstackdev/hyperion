// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Cookie restriction mode notice (`web/cookie/cookie_restriction`).
//
// Port of `Magento_Cookie/js/notices.js` + `mage/cookies`: the banner is
// rendered for everyone (pages are edge cached), hidden by default, and
// shown on load unless the consent cookie already exists. Accepting writes
// the same cookie core writes: `user_allowed_save_cookie` holding a JSON
// object keyed by website id (`{"1":1}`), URL encoded, `path=/`,
// `samesite=lax`, `secure` on https, expiring after
// `web/cookie/cookie_restriction_lifetime` seconds. The server side
// (`Magento\Cookie\Helper\Cookie::isUserNotAllowSaveCookie()`) reads it back
// unchanged, so the value shape must not drift.
//
// The notice is fixed at the bottom of the window. While it shows, the
// page keeps a bottom scroll padding of the notice's height (measured, and
// again whenever the notice or the window changes size), so a control that
// takes the focus is scrolled above it instead of under it, plus the same
// bottom padding on the root, so the last controls of the page can get
// there too. Both go with the notice. After "Allow Cookies" the focus goes
// back to the element that had it before the notice, else to the target of
// the page's skip link (or the first control of the page).

export const COOKIE_NOTICE_SELECTOR = '[data-hyperion-cookie-notice]';
const ACCEPT_SELECTOR = '[data-hyperion-cookie-allow]';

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

export function writeConsentCookie(name, value, lifetimeSeconds) {
    const cfg = window.cookiesConfig || {};
    const lifetime = Number(lifetimeSeconds);
    const expires = Number.isFinite(lifetime) && lifetime > 0
        ? '; expires=' + new Date(Date.now() + lifetime * 1000).toUTCString()
        : '';
    const secure = cfg.secure || location.protocol === 'https:' ? '; secure' : '';
    const sameSite = '; samesite=' + (cfg.samesite || 'lax');
    document.cookie = name + '=' + encodeURIComponent(JSON.stringify(value)) +
        expires + '; path=/' + secure + sameSite;
}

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

function focusAfterNotice(notice, previous) {
    if (previous?.isConnected && !notice.contains(previous)) {
        previous.focus();
        if (document.activeElement === previous) return;
    }
    const first = [...document.body.querySelectorAll(FOCUSABLE)]
        .find((el) => !notice.contains(el) && !el.closest('[hidden], [inert]'));
    if (!first) return;
    const hash = first.matches('a[href^="#"]') ? first.getAttribute('href').slice(1) : '';
    let target = null;
    if (hash) {
        try {
            target = document.getElementById(decodeURIComponent(hash));
        } catch {
            target = null;
        }
    }
    if (target) {
        if (!target.matches(FOCUSABLE) && !target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus();
        return;
    }
    first.focus();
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

// Decide the banner's visibility and wire its accept button. Returns
// true when the banner is shown.
export function initCookieNotice(root) {
    const scope = root && typeof root.querySelector === 'function' ? root : document;
    const notice = scope.querySelector(COOKIE_NOTICE_SELECTOR);
    if (!notice) return false;

    const name = notice.getAttribute('data-cookie-name') || 'user_allowed_save_cookie';
    if (readCookie(name)) {
        hide(notice);
        return false;
    }

    const button = notice.querySelector(ACCEPT_SELECTOR);
    if (button && !button.hasAttribute('data-hyperion-cookie-bound')) {
        button.setAttribute('data-hyperion-cookie-bound', '');
        button.addEventListener('click', (event) => {
            event.preventDefault();
            const value = mergeConsentValue(readCookie(name), notice.getAttribute('data-cookie-value'));
            writeConsentCookie(name, value, notice.getAttribute('data-cookie-lifetime'));
            if (readCookie(name)) {
                const hadFocus = notice.contains(document.activeElement);
                const previous = shown.get(notice)?.focus.state.outside ?? null;
                hide(notice);
                // The focused button just disappeared: the focus would fall to the body.
                if (hadFocus) focusAfterNotice(notice, previous);
                document.dispatchEvent(new CustomEvent('hyperion:cookie-consent', { detail: value }));
                return;
            }
            // Cookies are blocked in this browser: core sends the shopper
            // to the "cookies required" page.
            const noCookiesUrl = notice.getAttribute('data-no-cookies-url');
            if (noCookiesUrl) window.location.href = noCookiesUrl;
        });
    }
    show(notice);
    return true;
}
