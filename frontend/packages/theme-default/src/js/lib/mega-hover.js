// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Hover intent, keyboard dismissal and the current item of the desktop menu
// (the category tree of HyperionNavigation and the mega menu of
// Magentofullstackdev_HyperionMegaMenu).
//
// Pointer: once this module runs, the root items of a menu open on the
// `is-open` class instead of `:hover` (the menu gets
// `data-hyperion-hover-intent`, which `_topmenu.css` reads). An item opens at
// once when no other one is open. While one is open, entering another root
// item switches only after `switchDelay` ms, and leaving that item first
// cancels the switch: a diagonal move from "Women" across "Men" towards the
// Women panel keeps the Women panel. A mega panel anchors to the header and
// spans its full width, so there is a strip of header between the link and
// the panel where the pointer is over neither; the item stays open for
// `delay` ms after the pointer left it and its panel, long enough to cross
// the strip, also diagonally.
//
// Keyboard: a flyout or panel opens through `:focus-within` when the focus
// enters its item. Escape inside an open submenu closes that submenu (the
// innermost one holding the focus) and moves the focus to the link of its
// item: the item gets the `is-closed` class, which the `:focus-within` rules
// exclude, until the focus leaves the item or the pointer enters it. Escape
// with the focus elsewhere closes a panel the pointer opened; it stays closed
// until the pointer leaves its item. The mobile drawer (a `hyperion-dropdown`)
// owns its own Escape and is left alone.
//
// Current item: the menu is a fragment shared by every page, so the server
// cannot mark the item of the page. At install and after every htmx swap the
// root link whose path equals the page's gets `aria-current="page"` (in a
// category drawer branch that is its "Shop all" link);
// without one, the root link whose path is the longest segment prefix of the
// page's (a category above the current one) gets
// `data-hyperion-current-branch`. `_topmenu.css` underlines both.
//
// Events are delegated so a menu swapped in later (ESI inline, htmx) needs
// no new listener. A second install on the same root returns the first one's
// teardown.

const OPEN_CLASS = 'is-open';
const CLOSED_CLASS = 'is-closed';
const MENU_SELECTOR = '[data-hyperion-topmenu]';
const ROOT_ITEM_SELECTOR = `${MENU_SELECTOR} > li`;
const SUBMENU_SELECTOR = '[data-hyperion-submenu]';
const INTENT_ATTRIBUTE = 'data-hyperion-hover-intent';
const BRANCH_ATTRIBUTE = 'data-hyperion-current-branch';
// The link of a root item: the one of its row (desktop trees, drawer leaves, a
// mega menu drawer branch), else the "Shop all" link that opens its own list
// (a category drawer branch, whose row is the disclosure button). Selected by
// shape and marker, never by the first link of the item.
const ROW_LINK_SELECTOR = ':scope > a[href], :scope > div:not([data-hyperion-mega-panel]) > a[href]';
const SHOP_ALL_SELECTOR = ':scope > [data-hyperion-submenu] > li > a[href][data-hyperion-shop-all]';
const rootLink = (item) => item.querySelector(ROW_LINK_SELECTOR) ?? item.querySelector(SHOP_ALL_SELECTOR);

const installs = new WeakMap();

const inDrawer = (el) => el.closest('hyperion-dropdown') !== null;

/** The root item with a submenu that holds `target`, outside the drawer. */
function pointerItem(target) {
    const item = target?.closest?.(ROOT_ITEM_SELECTOR);
    if (!item || inDrawer(item) || !item.querySelector(`:scope > ${SUBMENU_SELECTOR}`)) return null;
    return item;
}

/** Path segments of a pathname; the URL suffix of the last one (`.html`) is ignored. */
function segments(pathname) {
    const parts = pathname.split('/').filter(Boolean);
    if (parts.length) parts[parts.length - 1] = parts[parts.length - 1].replace(/\.[a-z0-9]+$/i, '');
    return parts;
}

const trimSlash = (pathname) => pathname.replace(/\/+$/, '') || '/';

/**
 * Mark the root link of the current page (exact path) or of its branch
 * (longest segment prefix) in every menu under `root`.
 *
 * @param {ParentNode} root
 * @param {Location | URL} [location]
 */
export function markCurrentItem(root = document, location = window.location) {
    const here = trimSlash(location.pathname);
    const hereSegments = segments(location.pathname);
    for (const menu of root.querySelectorAll(MENU_SELECTOR)) {
        const links = [...menu.children]
            .map((item) => (item.localName === 'li' ? rootLink(item) : null))
            .filter(Boolean);
        let exact = null;
        let branch = null;
        let branchLength = 0;
        for (const link of links) {
            if (link.getAttribute('aria-current') === 'page') link.removeAttribute('aria-current');
            link.removeAttribute(BRANCH_ATTRIBUTE);
            let url;
            try {
                url = new URL(link.getAttribute('href'), location.href);
            } catch {
                continue;
            }
            if (url.origin !== location.origin) continue;
            if (trimSlash(url.pathname) === here) {
                exact ??= link;
                continue;
            }
            const linkSegments = segments(url.pathname);
            if (linkSegments.length === 0 || linkSegments.length >= hereSegments.length) continue;
            if (linkSegments.every((part, index) => part === hereSegments[index]) && linkSegments.length > branchLength) {
                branch = link;
                branchLength = linkSegments.length;
            }
        }
        if (exact) exact.setAttribute('aria-current', 'page');
        else branch?.setAttribute(BRANCH_ATTRIBUTE, '');
    }
}

export function installMegaHover(root = document, { delay = 250, switchDelay = 100 } = {}) {
    if (installs.has(root)) return installs.get(root);

    const closeTimers = new Map();
    let switchTimer = null;
    let candidate = null;
    // An item Escape closed under the pointer: it reopens once the pointer left it.
    let dismissed = null;

    const clearClose = (item) => {
        clearTimeout(closeTimers.get(item));
        closeTimers.delete(item);
    };

    const cancelSwitch = () => {
        clearTimeout(switchTimer);
        switchTimer = null;
        candidate = null;
    };

    const openItems = () => [...root.querySelectorAll(`${ROOT_ITEM_SELECTOR}.${OPEN_CLASS}`)];

    const openNow = (item) => {
        cancelSwitch();
        clearClose(item);
        for (const other of openItems()) {
            if (other === item) continue;
            clearClose(other);
            other.classList.remove(OPEN_CLASS);
        }
        item.classList.add(OPEN_CLASS);
    };

    const scheduleClose = (item) => {
        clearClose(item);
        closeTimers.set(item, setTimeout(() => {
            closeTimers.delete(item);
            item.classList.remove(OPEN_CLASS);
        }, delay));
    };

    const markIntent = () => {
        for (const menu of root.querySelectorAll(MENU_SELECTOR)) {
            if (!inDrawer(menu)) menu.setAttribute(INTENT_ATTRIBUTE, '');
        }
    };

    const onOver = (event) => {
        const item = pointerItem(event.target);
        if (item && item === dismissed) return;
        // The pointer reopens an item the keyboard closed.
        event.target.closest?.(`${MENU_SELECTOR} li.${CLOSED_CLASS}`)?.classList.remove(CLOSED_CLASS);
        if (!item) return;
        clearClose(item);
        const others = openItems().filter((other) => other !== item);
        if (others.length === 0) {
            openNow(item);
        } else if (candidate !== item) {
            cancelSwitch();
            candidate = item;
            switchTimer = setTimeout(() => openNow(item), switchDelay);
        }
    };

    const onOut = (event) => {
        const item = pointerItem(event.target);
        if (!item) return;
        const next = event.relatedTarget;
        if (next && item.contains(next)) return;
        if (dismissed === item) dismissed = null;
        if (candidate === item) cancelSwitch();
        if (item.classList.contains(OPEN_CLASS)) scheduleClose(item);
    };

    // The link of a menu item: a direct child, or inside the wrapper div of a
    // mega root item.
    const itemLink = (item) => item.querySelector(':scope > a, :scope > div:not([data-hyperion-mega-panel]) a');

    const onKeydown = (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        const focused = event.target;
        if (!(focused instanceof Element)) return;
        if (focused.closest('hyperion-dropdown')) return;
        // The innermost open submenu holding the focus and its item.
        const submenu = focused.closest(MENU_SELECTOR) ? focused.closest(SUBMENU_SELECTOR) : null;
        const item = submenu?.parentElement?.closest('li');
        if (submenu && item) {
            event.preventDefault();
            item.classList.add(CLOSED_CLASS);
            if (item.classList.contains(OPEN_CLASS)) {
                clearClose(item);
                item.classList.remove(OPEN_CLASS);
            }
            itemLink(item)?.focus();
            return;
        }
        // A panel the pointer opened, with the focus outside it.
        const open = openItems().filter((other) => !inDrawer(other));
        if (open.length === 0) return;
        event.preventDefault();
        cancelSwitch();
        for (const other of open) {
            clearClose(other);
            other.classList.remove(OPEN_CLASS);
            if (other.contains(document.activeElement)) other.classList.add(CLOSED_CLASS);
            dismissed = other;
        }
    };

    const onFocusOut = (event) => {
        const item = event.target.closest?.(`${MENU_SELECTOR} li.${CLOSED_CLASS}`);
        if (!item) return;
        const next = event.relatedTarget;
        if (next && item.contains(next)) return;
        item.classList.remove(CLOSED_CLASS);
    };

    const onSwap = () => {
        markIntent();
        markCurrentItem(root);
    };

    root.addEventListener('mouseover', onOver);
    root.addEventListener('mouseout', onOut);
    root.addEventListener('keydown', onKeydown);
    root.addEventListener('focusout', onFocusOut);
    root.addEventListener('htmx:afterSwap', onSwap);
    onSwap();

    const uninstall = () => {
        root.removeEventListener('mouseover', onOver);
        root.removeEventListener('mouseout', onOut);
        root.removeEventListener('keydown', onKeydown);
        root.removeEventListener('focusout', onFocusOut);
        root.removeEventListener('htmx:afterSwap', onSwap);
        for (const timer of closeTimers.values()) clearTimeout(timer);
        closeTimers.clear();
        cancelSwitch();
        for (const menu of root.querySelectorAll(`[${INTENT_ATTRIBUTE}]`)) menu.removeAttribute(INTENT_ATTRIBUTE);
        installs.delete(root);
    };
    installs.set(root, uninstall);
    return uninstall;
}
