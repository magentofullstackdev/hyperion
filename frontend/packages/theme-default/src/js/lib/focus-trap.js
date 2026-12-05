// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Keyboard focus helpers for the modal drawers (mobile menu, mini-cart).
//
// A drawer that is open must keep Tab / Shift+Tab inside itself and a
// drawer that is closed must not be reachable at all (`inert` on the
// panel). The panels live in shadow roots and show light-DOM content
// through slots, so the focusable elements are collected through the
// flattened tree: shadow children, assigned slot content and nested
// shadow roots alike.

export const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    'summary',
    '[tabindex]:not([tabindex="-1"])',
].join(', ');

function isSkipped(el) {
    return el.hidden || el.hasAttribute('inert') || el.getAttribute('aria-hidden') === 'true';
}

/**
 * The walk behind `collectFocusable()`. `extra` is one more element to keep
 * at its place in the order although its markup makes it no Tab stop.
 */
function collect(root, extra = null) {
    const out = [];
    const take = (el) => {
        if (el === extra || el.matches(FOCUSABLE_SELECTOR)) out.push(el);
    };
    const walk = (node) => {
        for (const child of node.children ?? []) {
            if (child.localName === 'slot') {
                // The default slot never holds elements that name another
                // slot (happy-dom assigns them anyway).
                const assigned = child.assignedElements({ flatten: true })
                    .filter((el) => child.name || !el.getAttribute('slot'));
                for (const assignedEl of assigned) {
                    if (isSkipped(assignedEl)) continue;
                    take(assignedEl);
                    walk(assignedEl);
                }
                continue;
            }
            if (isSkipped(child)) continue;
            take(child);
            walk(child.shadowRoot ?? child);
        }
    };
    walk(root);
    return out;
}

/** Every focusable element under `root` in document order, slots and shadow roots included. */
export function collectFocusable(root) {
    return collect(root);
}

/** The focused element, descending into shadow roots. */
export function deepActiveElement(root = document) {
    let active = root.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    return active;
}

/**
 * Gives the focus to the first candidate that takes it, but only while the
 * focus is lost (no active element, the body, or an element a swap removed):
 * a shopper who already moved on keeps the focus where it is.
 *
 * A candidate is an element or a function that returns one (or null), so a
 * lookup runs only when the candidates before it failed. A disconnected or
 * disabled candidate is skipped; one that is not focusable by itself (a
 * heading, a list root) gets `tabindex="-1"` first. A candidate the browser
 * refuses (it sits under `display: none`, an inert or a closed ancestor) is
 * passed over and the walk goes on. The focus scrolls only with `scroll`:
 * the page's `scroll-padding-top` keeps the target below the sticky header.
 *
 * Restores after an htmx swap call this at `htmx:afterSettle` of the swapped
 * section (after a `delete` swap at `htmx:afterRequest`): until the settle,
 * a new element with the id of an old one still carries the old `class`.
 *
 * @param {Array<Element | null | undefined | (() => Element | null | undefined)>} candidates
 * @param {{ scroll?: boolean }} [options]
 * @returns {Element | null} the element that took the focus
 */
export function restoreLostFocus(candidates, { scroll = false } = {}) {
    const active = deepActiveElement(document);
    if (active && active !== document.body && active.isConnected) return null;
    for (const candidate of candidates) {
        const el = typeof candidate === 'function' ? candidate() : candidate;
        if (!el || !el.isConnected || typeof el.focus !== 'function' || el.disabled === true) continue;
        const added = !el.hasAttribute('tabindex') && !el.matches(FOCUSABLE_SELECTOR);
        if (added) el.setAttribute('tabindex', '-1');
        el.focus({ preventScroll: !scroll });
        if (deepActiveElement(el.ownerDocument) === el) return el;
        if (added) el.removeAttribute('tabindex');
    }
    return null;
}

/**
 * Keep a Tab / Shift+Tab keydown inside `root`. Returns true when the
 * event was a Tab and has been handled (wrapped or swallowed).
 */
export function trapTabKey(event, root) {
    if (event.key !== 'Tab') return false;
    const active = deepActiveElement();
    // The focused element takes part in the walk even when its markup makes
    // it no Tab stop: a browser may focus a box that scrolls (Firefox does,
    // the item list of a drawer for one), a script a heading. Its place in
    // the order decides, so Tab from it goes on to the next control and
    // only wraps at the ends. Sending it back to the first control would
    // lock a keyboard out of everything behind that box.
    const order = collect(root, active);
    const items = order.filter((el) => el !== active || el.matches(FOCUSABLE_SELECTOR));
    if (items.length === 0) {
        event.preventDefault();
        return true;
    }
    const at = order.indexOf(active);
    const inside = at !== -1;
    if (event.shiftKey) {
        if (!inside || at === 0) {
            event.preventDefault();
            items[items.length - 1].focus();
        }
    } else if (!inside || at === order.length - 1) {
        event.preventDefault();
        items[0].focus();
    }
    return true;
}

/** Move focus to the first focusable element of `root`; returns whether one was found. */
/** A control that pops the software keyboard up on a phone when focused. */
export function isTextEntry(el) {
    if (el.localName === 'textarea' || el.isContentEditable) return true;
    if (el.localName !== 'input') return false;
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    return !['button', 'checkbox', 'radio', 'submit', 'reset', 'file', 'range', 'color', 'image'].includes(type);
}

/**
 * Moves the focus to the first focusable element under `root`. With
 * `avoidTextEntry` a text field is skipped in favor of the next control
 * (a drawer that opened on its search box raised the phone keyboard over
 * the menu); the text field still gets the focus when it is all there is.
 * The focus never scrolls: the drawers are fixed to the viewport and their
 * host is the sticky header, where a scrolling focus() jumps the page.
 */
export function focusFirst(root, { avoidTextEntry = false } = {}) {
    const items = collectFocusable(root);
    const first = (avoidTextEntry ? items.find((el) => !isTextEntry(el)) : undefined) ?? items[0];
    if (!first) return false;
    first.focus({ preventScroll: true });
    return true;
}
