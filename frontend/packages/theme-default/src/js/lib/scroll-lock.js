// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Body scroll lock for the modal drawers (mini-cart, mobile menu) without
// the layout jump. `html { scrollbar-gutter: stable }` (_theme.css) keeps
// the viewport gutter while the body is `overflow: hidden`, so in the
// browsers that support it nothing moves and nothing must be compensated.
// Where the gutter collapses (no support, classic scrollbars) the root
// element grows by the scrollbar width when the overflow is hidden: that
// growth, measured on the root itself (not `clientWidth`, which ignores
// the gutter), is added as right padding on the body so the content keeps
// its position whatever the scrollbar width of the browser is. Overlay
// scrollbars (macOS, mobile) measure 0 and add nothing. Locks are counted,
// so two open drawers release once. The drawers also dismiss the toasts they
// open over (`dismissAllNotifications`) and make the page behind them inert
// (`setPageInert`).

let locks = 0;
let previous = null;

const rootWidth = () => document.documentElement.getBoundingClientRect().width;

export function lockBodyScroll() {
    locks++;
    if (locks > 1) return;
    const body = document.body;
    previous = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
    const before = rootWidth();
    body.style.overflow = 'hidden';
    const growth = rootWidth() - before;
    if (growth > 0) {
        const current = parseFloat(getComputedStyle(body).paddingRight) || 0;
        body.style.paddingRight = `${current + growth}px`;
    }
    body.setAttribute('data-hyperion-scroll-locked', '');
}

export function unlockBodyScroll() {
    if (locks === 0) return;
    locks--;
    if (locks > 0) return;
    const body = document.body;
    body.style.overflow = previous?.overflow ?? '';
    body.style.paddingRight = previous?.paddingRight ?? '';
    body.removeAttribute('data-hyperion-scroll-locked');
    previous = null;
}

/*
 * Inert page behind a modal drawer or sheet. `setPageInert(true, host)` makes
 * everything outside `host` inert: walking from the host up to <body>, every
 * sibling of the host and of each of its ancestors gets the `inert`
 * attribute (a drawer of the sticky header leaves the rest of the header, the
 * page and the footer behind it unreachable). The toast host, the page's two
 * announcer regions, the confirm dialog host and any open <dialog> stay
 * reachable: a toast may show the result of an action taken in the drawer,
 * the regions announce it (an inert region is silent), and a dialog may open
 * over it. A
 * dialog that opens while the page is inert lifts the attribute from its
 * branch at once. The calls are counted like the scroll locks: the latest
 * open host decides what stays reachable, the last release restores the page.
 * Only the attributes this module set are removed again.
 */
const EXEMPT = 'hyperion-notification, #hyperion-notification, #hyperion-announce-polite, #hyperion-announce-assertive, '
    + 'hyperion-confirm, dialog[open]';

let inertHosts = [];
let inertApplied = new Set();
let dialogObserver = null;

const parentOf = (node) => node.parentElement
    ?? (node.parentNode instanceof ShadowRoot ? node.parentNode.host : null);

const isExempt = (el) => el.matches(EXEMPT) || el.querySelector(EXEMPT) !== null;

function inertTargets(host) {
    const targets = new Set();
    const body = host?.ownerDocument?.body ?? document.body;
    let node = host;
    while (node && node !== body && node !== document.documentElement) {
        const parent = parentOf(node);
        if (!parent) break;
        for (const sibling of parent.children) {
            if (sibling !== node && !isExempt(sibling)) targets.add(sibling);
        }
        node = parent;
    }
    return targets;
}

function applyPageInert() {
    const host = inertHosts[inertHosts.length - 1];
    const targets = host ? inertTargets(host) : new Set();
    for (const el of inertApplied) {
        if (!targets.has(el)) el.removeAttribute('inert');
    }
    const applied = new Set();
    for (const el of targets) {
        if (inertApplied.has(el)) {
            applied.add(el);
        } else if (!el.hasAttribute('inert')) {
            el.setAttribute('inert', '');
            applied.add(el);
        }
    }
    inertApplied = applied;
}

function watchDialogs(on) {
    if (on && !dialogObserver && typeof MutationObserver === 'function') {
        dialogObserver = new MutationObserver((records) => {
            if (records.some((record) => record.target.localName === 'dialog')) applyPageInert();
        });
        dialogObserver.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });
    } else if (!on && dialogObserver) {
        dialogObserver.disconnect();
        dialogObserver = null;
    }
}

/**
 * Make the page behind `except` inert (`on`) or release one such call.
 *
 * @param {boolean} on
 * @param {Element} except the host of the drawer or sheet that stays reachable
 */
export function setPageInert(on, except) {
    if (on) {
        inertHosts.push(except);
    } else {
        const index = inertHosts.lastIndexOf(except);
        if (index === -1) return;
        inertHosts.splice(index, 1);
    }
    applyPageInert();
    watchDialogs(inertHosts.length > 0);
}

/** Test hook: forget every lock (the DOM is reset between tests). */
export function resetScrollLock() {
    locks = 0;
    previous = null;
    for (const el of inertApplied) el.removeAttribute('inert');
    inertHosts = [];
    inertApplied = new Set();
    watchDialogs(false);
}

/**
 * Dismiss every visible toast: a modal drawer that opens over a toast
 * dismisses it, so the toast neither covers the panel nor stays behind it.
 *
 * @param {ParentNode} [root]
 */
export function dismissAllNotifications(root = document) {
    for (const toast of root.querySelectorAll('hyperion-notification:not([hidden])')) {
        if (typeof toast.dismiss === 'function') toast.dismiss();
        else toast.setAttribute('hidden', '');
    }
}
