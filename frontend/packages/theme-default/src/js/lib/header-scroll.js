// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The header that leaves the screen while the shopper scrolls down and comes
// back on any scroll up. Two store settings, one per width: phones and
// tablets (below lg) and desktop (from lg).
//
// One passive `scroll` listener, read once per animation frame, toggles
// `data-hyperion-header-hidden` on <html>; `_header.css` translates the
// sticky header wrapper by its own height under it. The header hides once
// the page has moved down more than HIDE_AFTER pixels in one direction and
// past the header itself, and returns after SHOW_AFTER pixels up. It never
// hides while a drawer or the search sheet holds the body scroll lock or is
// open (OPEN_PANELS), while a menu of the header is open (OPEN_MENUS: they
// hang under the header and would leave with it), while a dialog is open,
// while a control of the header holds the keyboard focus (`:focus-visible`:
// a focused control must stay on screen), or under reduced motion; a panel
// of the header opening shows it at once. Focus that a tap left on a control
// does not hold the header: the toggle of a drawer gets the focus back when
// the drawer closes and keeps it while a finger scrolls, so the header would
// stay for the rest of the page. A translated header is the containing block
// of the fixed panels inside it, so an open one would be laid out against
// the header box.
//
// Only for a header that carries `data-hyperion-header-autohide`: its value
// lists the widths the store switched on, `mobile`, `desktop` or both (no
// value means `mobile`). At a width that is not listed nothing hides.

const ROOT_FLAG = 'data-hyperion-header-hidden';
const MODES = 'data-hyperion-header-autohide';
const HEADER = `[${MODES}]`;
const WRAPPER = '.page-header';
const NARROW = '(max-width: 1023.98px)';
const REDUCE = '(prefers-reduced-motion: reduce)';
const HIDE_AFTER = 64;

/** The fixed panels of the header in their open state (also keyed on in _header.css). */
export const OPEN_PANELS = 'hyperion-dropdown[placement="drawer"][open], hyperion-mini-cart[open], [data-hyperion-search-panel]:not([hidden])';
/** The menus that hang under the header in their open state: the account menu and the panels of the desktop bar. */
export const OPEN_MENUS = 'hyperion-dropdown[open], [data-hyperion-topmenu] > li.is-open';
const SHOW_AFTER = 8;

let installed = null;

const query = (media) => (typeof window.matchMedia === 'function' ? window.matchMedia(media) : null);

/**
 * Install the behavior once for the document; later calls return the same teardown.
 *
 * @param {Document} doc
 * @returns {() => void} removes every listener and shows the header
 */
export function installHeaderScroll(doc = document) {
    if (installed) return installed;
    const header = doc.querySelector(HEADER);
    if (!header) return () => {};
    const wrapper = header.closest(WRAPPER) ?? header;
    const root = doc.documentElement;
    const narrow = query(NARROW);
    const reduce = query(REDUCE);
    const modes = (header.getAttribute(MODES) || 'mobile').split(/\s+/);
    // Without media queries the page is treated as a narrow one.
    const enabled = () => modes.includes(narrow && !narrow.matches ? 'desktop' : 'mobile');

    let lastY = window.scrollY;
    let travel = 0;
    let pending = false;
    let frame = 0;

    const hidden = () => root.hasAttribute(ROOT_FLAG);
    const show = () => root.removeAttribute(ROOT_FLAG);
    // An engine that does not know the selector is treated as a keyboard: the header stays.
    const keyboardFocusInside = () => {
        const active = doc.activeElement;
        if (!active || !wrapper.contains(active)) return false;
        try {
            return active.matches(':focus-visible');
        } catch {
            return true;
        }
    };

    const blocked = () => !enabled()
        || reduce?.matches === true
        || doc.body.hasAttribute('data-hyperion-scroll-locked')
        || wrapper.querySelector(OPEN_PANELS) !== null
        || wrapper.querySelector(OPEN_MENUS) !== null
        || doc.querySelector('dialog[open]') !== null
        || keyboardFocusInside();

    const update = () => {
        pending = false;
        const y = Math.max(0, window.scrollY);
        const delta = y - lastY;
        lastY = y;
        if (delta === 0) return;
        if (blocked()) {
            travel = 0;
            show();
            return;
        }
        // Travel in one direction: a change of direction starts over.
        travel = (travel > 0) === (delta > 0) ? travel + delta : delta;
        if (y <= wrapper.offsetHeight) {
            show();
        } else if (travel > HIDE_AFTER && !hidden()) {
            root.setAttribute(ROOT_FLAG, '');
        } else if (travel <= -SHOW_AFTER && hidden()) {
            show();
        }
    };

    const onScroll = () => {
        if (pending) return;
        pending = true;
        frame = requestAnimationFrame(update);
    };
    const onFocusIn = () => {
        if (keyboardFocusInside()) show();
    };
    const onMediaChange = () => {
        if (blocked()) show();
    };
    // A drawer opening (the body lock, or a panel of the header opening
    // before its lock is taken) brings the header back at once.
    const lockObserver = typeof MutationObserver === 'function'
        ? new MutationObserver(() => {
            if (doc.body.hasAttribute('data-hyperion-scroll-locked')) show();
        })
        : null;
    const panelObserver = typeof MutationObserver === 'function'
        ? new MutationObserver(() => {
            if (hidden() && wrapper.querySelector(OPEN_PANELS) !== null) show();
        })
        : null;

    window.addEventListener('scroll', onScroll, { passive: true });
    wrapper.addEventListener('focusin', onFocusIn);
    narrow?.addEventListener?.('change', onMediaChange);
    reduce?.addEventListener?.('change', onMediaChange);
    lockObserver?.observe(doc.body, { attributes: true, attributeFilter: ['data-hyperion-scroll-locked'] });
    panelObserver?.observe(wrapper, { attributes: true, subtree: true, attributeFilter: ['open', 'hidden'] });

    installed = () => {
        window.removeEventListener('scroll', onScroll);
        wrapper.removeEventListener('focusin', onFocusIn);
        narrow?.removeEventListener?.('change', onMediaChange);
        reduce?.removeEventListener?.('change', onMediaChange);
        lockObserver?.disconnect();
        panelObserver?.disconnect();
        if (pending) cancelAnimationFrame(frame);
        show();
        installed = null;
    };
    return installed;
}
