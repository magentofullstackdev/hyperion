// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Open model, keyboard dismissal and the current item of the desktop menu
// (the category tree of HyperionNavigation and the mega menu of
// Magentofullstackdev_HyperionMegaMenu).
//
// Once this module runs, the root items of a menu outside the drawer open on
// the `is-open` class alone (the menu gets `data-hyperion-hover-intent`,
// which `_topmenu-open.css` reads instead of `:hover` and `:focus-within`).
// The `aria-expanded` of the item's root toggle (`data-hyperion-root-toggle`)
// follows the class, whatever opened it.
//
// Mouse: hover intent. An item opens at once when no other one is open.
// While one is open, entering another root item switches only after
// `switchDelay` ms, and leaving that item first cancels the switch: a
// diagonal move from "Women" across "Men" towards the Women panel keeps the
// Women panel. A mega panel anchors to the header and spans its full width,
// so there is a strip of header between the link and the panel where the
// pointer is over neither; the item stays open for `delay` ms after the
// pointer left it and its panel, long enough to cross the strip, also
// diagonally. The mouse events a touch screen emulates after a tap are
// ignored: a tap on a root link follows the link.
//
// Keyboard and touch: the root toggle opens and closes the panel (a click:
// Enter and Space on the button, a tap); the down arrow on the root link or
// on the toggle opens it and moves the focus to its first link. The focus
// passing over a root link opens nothing, so the links of a closed panel are
// no Tab stops. A panel opened that way stays open while the focus is inside
// its item and closes when the focus leaves the item, on a press outside it,
// when the toggle is activated again or another panel opens.
//
// Escape inside an open root item closes it: the focus goes to the toggle,
// or stays on the root link when it was there. Inside a nested flyout of the
// category tree it closes that flyout only (the innermost one holding the
// focus) and moves the focus to the link of its item: the item gets the
// `is-closed` class, which the `:focus-within` rules of the flyouts exclude,
// until the focus leaves the item or the pointer enters it. Escape with the
// focus elsewhere closes a panel the pointer opened. A panel closed under
// the pointer stays closed until the pointer leaves its item. The mobile
// drawer (a `hyperion-dropdown`) owns its toggles and its Escape and is
// left alone.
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
const TOGGLE_SELECTOR = '[data-hyperion-root-toggle]';
const INTENT_ATTRIBUTE = 'data-hyperion-hover-intent';
const BRANCH_ATTRIBUTE = 'data-hyperion-current-branch';
// The link of a root item: the one of its row (desktop trees, drawer leaves, a
// mega menu drawer branch), else the "Shop all" link that opens its own list
// (a category drawer branch, whose row is the disclosure button). Selected by
// shape and marker, never by the first link of the item.
const ROW_LINK_SELECTOR = ':scope > a[href], :scope > div:not([data-hyperion-mega-panel]) > a[href]';
const SHOP_ALL_SELECTOR = ':scope > [data-hyperion-submenu] > li > a[href][data-hyperion-shop-all]';
const rootLink = (item) => item.querySelector(ROW_LINK_SELECTOR) ?? item.querySelector(SHOP_ALL_SELECTOR);
// The toggle printed right after the link of a root item, in its row.
const rootToggle = (item) => item.querySelector(`:scope > div > ${TOGGLE_SELECTOR}`);

const installs = new WeakMap();

const inDrawer = (el) => el.closest('hyperion-dropdown') !== null;

/** The root item with a submenu that holds `target`, outside the drawer. */
function rootItem(target) {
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
    // An item closed under the pointer: it reopens once the pointer left it.
    let dismissed = null;
    // The root item under the mouse pointer.
    let hovered = null;
    // Items the toggle or the down arrow opened: the pointer leaving them
    // does not close them, the focus leaving them does.
    const held = new Set();
    // The last pointer was a finger: the mouse events emulated after a tap
    // are not hover.
    let touch = false;
    // The root item of a press in progress (a press on something that takes
    // no focus moves the focus to the body).
    let pressed = null;
    let pressTimer = null;

    const clearClose = (item) => {
        clearTimeout(closeTimers.get(item));
        closeTimers.delete(item);
    };

    const cancelSwitch = () => {
        clearTimeout(switchTimer);
        switchTimer = null;
        candidate = null;
    };

    const setOpen = (item, open) => {
        item.classList.toggle(OPEN_CLASS, open);
        if (!open) held.delete(item);
        rootToggle(item)?.setAttribute('aria-expanded', open ? 'true' : 'false');
    };

    const close = (item) => {
        clearClose(item);
        setOpen(item, false);
    };

    // Closed under the pointer: the next mouseover inside it must not reopen it.
    const dismiss = (item) => {
        if (hovered === item) dismissed = item;
        close(item);
    };

    const openItems = () => [...root.querySelectorAll(`${ROOT_ITEM_SELECTOR}.${OPEN_CLASS}`)].filter((item) => !inDrawer(item));

    const openNow = (item, hold = false) => {
        cancelSwitch();
        clearClose(item);
        for (const other of openItems()) {
            if (other !== item) close(other);
        }
        setOpen(item, true);
        if (hold) held.add(item);
    };

    const scheduleClose = (item) => {
        clearClose(item);
        closeTimers.set(item, setTimeout(() => {
            closeTimers.delete(item);
            setOpen(item, false);
        }, delay));
    };

    const markIntent = () => {
        for (const menu of root.querySelectorAll(MENU_SELECTOR)) {
            if (!inDrawer(menu)) menu.setAttribute(INTENT_ATTRIBUTE, '');
        }
    };

    const onPointer = (event) => {
        touch = event.pointerType === 'touch';
    };

    const onOver = (event) => {
        if (touch) return;
        const item = rootItem(event.target);
        hovered = item;
        if (item && item === dismissed) return;
        // The pointer reopens a flyout the keyboard closed.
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
        if (touch) return;
        const item = rootItem(event.target);
        if (!item) return;
        const next = event.relatedTarget;
        if (next && item.contains(next)) return;
        if (hovered === item) hovered = null;
        if (dismissed === item) dismissed = null;
        if (candidate === item) cancelSwitch();
        if (item.classList.contains(OPEN_CLASS) && !held.has(item)) scheduleClose(item);
    };

    const onClick = (event) => {
        const toggle = event.target.closest?.(TOGGLE_SELECTOR);
        const item = toggle ? rootItem(toggle) : null;
        if (!item || rootToggle(item) !== toggle) return;
        event.preventDefault();
        if (item.classList.contains(OPEN_CLASS)) dismiss(item);
        else openNow(item, true);
    };

    // A press outside every open panel closes them.
    const onPress = (event) => {
        onPointer(event);
        const item = rootItem(event.target);
        pressed = item;
        clearTimeout(pressTimer);
        pressTimer = setTimeout(() => {
            pressed = null;
        }, 0);
        for (const other of openItems()) {
            if (other !== item) close(other);
        }
    };

    // The link of a menu item: a direct child, or inside the wrapper div of a
    // mega root item.
    const itemLink = (item) => item.querySelector(':scope > a, :scope > div:not([data-hyperion-mega-panel]) a');

    const onArrowDown = (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const focused = event.target;
        const item = focused instanceof Element ? rootItem(focused) : null;
        if (!item || (focused !== rootLink(item) && focused !== rootToggle(item))) return;
        event.preventDefault();
        openNow(item, true);
        item.querySelector(`:scope > ${SUBMENU_SELECTOR} a[href]`)?.focus({ preventScroll: true });
    };

    const onKeydown = (event) => {
        if (event.defaultPrevented) return;
        if (event.key === 'ArrowDown') {
            onArrowDown(event);
            return;
        }
        if (event.key !== 'Escape') return;
        const focused = event.target;
        if (!(focused instanceof Element)) return;
        if (focused.closest('hyperion-dropdown')) return;
        // The innermost open nested flyout holding the focus and its item.
        const submenu = focused.closest(MENU_SELECTOR) ? focused.closest(SUBMENU_SELECTOR) : null;
        const owner = submenu?.parentElement?.closest('li');
        if (submenu && owner && !owner.matches(ROOT_ITEM_SELECTOR)) {
            event.preventDefault();
            owner.classList.add(CLOSED_CLASS);
            itemLink(owner)?.focus();
            return;
        }
        // An open root item holding the focus. The focus moves before the
        // panel closes: the focused link would disappear under it.
        const item = rootItem(focused);
        if (item?.classList.contains(OPEN_CLASS)) {
            event.preventDefault();
            cancelSwitch();
            const link = rootLink(item);
            if (focused !== link) (rootToggle(item) ?? link)?.focus({ preventScroll: true });
            dismiss(item);
            return;
        }
        // A panel the pointer opened, with the focus outside it.
        const open = openItems();
        if (open.length === 0) return;
        event.preventDefault();
        cancelSwitch();
        for (const other of open) dismiss(other);
    };

    const onFocusOut = (event) => {
        const next = event.relatedTarget;
        const closed = event.target.closest?.(`${MENU_SELECTOR} li.${CLOSED_CLASS}`);
        if (closed && !(next && closed.contains(next))) closed.classList.remove(CLOSED_CLASS);
        const item = rootItem(event.target);
        if (!item?.classList.contains(OPEN_CLASS)) return;
        if (next && item.contains(next)) return;
        if (!next && pressed === item) return;
        // Under the mouse pointer the item stays open as a hovered one.
        if (hovered === item) {
            held.delete(item);
            return;
        }
        close(item);
    };

    const onSwap = () => {
        markIntent();
        markCurrentItem(root);
    };

    root.addEventListener('pointerover', onPointer);
    root.addEventListener('pointerdown', onPress);
    root.addEventListener('mouseover', onOver);
    root.addEventListener('mouseout', onOut);
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onKeydown);
    root.addEventListener('focusout', onFocusOut);
    root.addEventListener('htmx:afterSwap', onSwap);
    onSwap();

    const uninstall = () => {
        root.removeEventListener('pointerover', onPointer);
        root.removeEventListener('pointerdown', onPress);
        root.removeEventListener('mouseover', onOver);
        root.removeEventListener('mouseout', onOut);
        root.removeEventListener('click', onClick);
        root.removeEventListener('keydown', onKeydown);
        root.removeEventListener('focusout', onFocusOut);
        root.removeEventListener('htmx:afterSwap', onSwap);
        for (const timer of closeTimers.values()) clearTimeout(timer);
        closeTimers.clear();
        clearTimeout(pressTimer);
        cancelSwitch();
        for (const menu of root.querySelectorAll(`[${INTENT_ATTRIBUTE}]`)) menu.removeAttribute(INTENT_ATTRIBUTE);
        installs.delete(root);
    };
    installs.set(root, uninstall);
    return uninstall;
}
