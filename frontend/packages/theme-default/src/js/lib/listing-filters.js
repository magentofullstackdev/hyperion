// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The layered navigation across a grid fragment swap.
//
// A filter, sort or page change requests the grid fragment, whose response
// carries the layered navigation (`#hyperion-layered-nav`: filter lists with
// links for the new state, active filter chips, Clear all) out of band, so a
// second filter adds to the first. The swap replaces the whole block: this
// carries three things over it, delegated on the document (the listing may be
// swapped later):
//
//   * the open filter cards: each `<details data-hyperion-filter>` of the new
//     block takes the open state of the card with the same request variable
//     on the page (cards new to the page stay closed), so the shopper's
//     expanded group does not snap back to the server default. The accordion
//     is exclusive and an applied filter leaves the list, so often NO open
//     card of the page survives: then the card of the filter just applied or
//     removed opens, else the server defaults stay (the first card open);
//   * the keyboard focus: when it was inside the block (a filter option or a
//     chip was activated) it moves to the chip of that filter, else to that
//     filter's card, else to the first chip or card, else to the first
//     control of the block, else to the grid root. It moves at the settle of
//     the new block, not right after the swap: until then htmx keeps the old
//     block's `class` on new elements with the same id, so the chips wrapper
//     of an unfiltered listing is still `hidden` and a browser refuses the
//     focus to the new chip. It moves only while the focus is lost, and it
//     scrolls the target into view only when the focus was a keyboard focus
//     (`:focus-visible`): a chip can sit above the viewport, or above the
//     scrolled body of the phone drawer, while a pointer user is not moved;
//   * the robots directive: the fragment response answers with an
//     `HX-Trigger` header (`hyperion:listing-robots`, the value the full
//     page of the pushed URL renders: `NOINDEX,NOFOLLOW` from two filters on,
//     the store default otherwise), and `<meta name="robots">` of the page,
//     outside every swap target, follows it.

import { collectFocusable, restoreLostFocus } from './focus-trap.js';

const NAV = '#hyperion-layered-nav';
const CARD = 'details[data-hyperion-filter]';
const CHIPS = '#hyperion-active-filters';
const GRID = '[data-hyperion-product-grid]';
const ROBOTS_EVENT = 'hyperion:listing-robots';
const ROBOTS_VALUE = /^[A-Z]+(,\s*[A-Z]+)*$/i;

const escapeKey = (key) => (globalThis.CSS?.escape ? CSS.escape(key) : key.replace(/["\\]/g, '\\$&'));

// A focus the keyboard gave (an engine without the selector counts as no).
const isKeyboardFocus = (element) => {
    try {
        return element.matches(':focus-visible');
    } catch {
        return false;
    }
};

export function installListingFilters(root = document) {
    let focusKey = null;
    let restoreFocus = false;
    let keyboardFocus = false;

    const onBeforeSwap = (event) => {
        const { target, fragment } = event.detail ?? {};
        if (!(target instanceof Element) || !target.matches(NAV) || !fragment?.querySelectorAll) return;

        const active = root.activeElement;
        const activeKey = active && target.contains(active)
            ? (active.closest('[data-hyperion-filter]')?.dataset.hyperionFilter ?? null)
            : null;
        restoreFocus = !!(active && target.contains(active));
        focusKey = restoreFocus ? activeKey : null;
        keyboardFocus = restoreFocus && isKeyboardFocus(active);

        const open = new Map();
        for (const card of target.querySelectorAll(CARD)) open.set(card.dataset.hyperionFilter, card.open);
        const cards = Array.from(fragment.querySelectorAll(CARD));
        if (!open.size || !cards.length) return;

        const defaults = cards.map((card) => card.open);
        let survived = false;
        for (const card of cards) {
            card.open = open.get(card.dataset.hyperionFilter) === true;
            survived ||= card.open;
        }
        if (survived) return;
        // The only open card was the one just used and it is gone (its filter
        // is applied), or a chip brought a card back: the applied / removed
        // filter's card opens when it is in the new block, else the server
        // defaults stand.
        const applied = activeKey ? cards.find((card) => card.dataset.hyperionFilter === activeKey) : null;
        if (applied) {
            applied.open = true;
        } else {
            cards.forEach((card, index) => { card.open = defaults[index]; });
        }
    };

    // The settle of the new block only: a settle of another swap (the grid,
    // a toast) does not spend the pending move.
    const onAfterSettle = (event) => {
        const nav = event.target;
        if (!restoreFocus || !(nav instanceof Element) || !nav.matches(NAV)) return;
        restoreFocus = false;
        const key = focusKey ? escapeKey(focusKey) : null;
        restoreLostFocus([
            () => (key ? nav.querySelector(`${CHIPS} a[data-hyperion-filter="${key}"]`) : null),
            () => (key ? nav.querySelector(`${CARD.replace(']', `="${key}"]`)} > summary`) : null),
            () => nav.querySelector(`${CHIPS} a`),
            () => nav.querySelector('summary'),
            () => collectFocusable(nav)[0] ?? null,
            () => root.querySelector(GRID),
        ], { scroll: keyboardFocus });
    };

    const onRobots = (event) => {
        const value = event.detail?.robots;
        if (typeof value !== 'string' || !ROBOTS_VALUE.test(value.trim())) return;
        let meta = root.querySelector('meta[name="robots"]');
        if (!meta) {
            const head = root.head ?? root.querySelector('head');
            if (!head) return;
            meta = root.createElement ? root.createElement('meta') : document.createElement('meta');
            meta.setAttribute('name', 'robots');
            head.appendChild(meta);
        }
        meta.setAttribute('content', value.trim());
    };

    root.addEventListener('htmx:oobBeforeSwap', onBeforeSwap);
    root.addEventListener('htmx:afterSettle', onAfterSettle);
    root.addEventListener(ROBOTS_EVENT, onRobots);

    return () => {
        root.removeEventListener('htmx:oobBeforeSwap', onBeforeSwap);
        root.removeEventListener('htmx:afterSettle', onAfterSettle);
        root.removeEventListener(ROBOTS_EVENT, onRobots);
    };
}

// The focus across a grid swap started from inside the grid.
//
// The toolbar, the pager and the phone chips row are part of the grid the
// answer replaces, so the control that started the request is gone once the
// swap is done and the focus would fall to the body:
//
//   * a toolbar control (a select by its `name`, any other control by its
//     `data-hyperion-toolbar-control` key) gives the focus to the control
//     with the same key in the new toolbar;
//   * a pager link gives it to the grid root (made focusable with
//     `tabindex="-1"`), which also scrolls into view: the shopper was at the
//     bottom of the old page and the new one starts at the top;
//   * a chip of the phone chips row gives it to the chip of the same filter
//     in the new row, else to the Filters button (the filter was the last
//     one, or Clear all was used).
//
// Only a request started by the focused control moves the focus (pointer
// users are unaffected), except the pager, whose scroll serves everyone.
// The focus moves once the NEW grid is in the document: a settle of another
// swap in between leaves the pending move alone. The move belongs to its
// request: it is dropped when that request fails or is aborted (a newer
// listing request replaced it), when a filter of the layered navigation asks
// for a new grid, and when the grid is replaced by another request's answer.
const TOOLBAR = '[data-hyperion-toolbar]';
const TOOLBAR_KEY = 'data-hyperion-toolbar-control';
const PAGER = '[data-hyperion-pager]';
const CHIP_ROW = '[data-hyperion-filter-chips]';
const FILTER_OPEN = '[data-hyperion-filter-open]';
const LAYERED_NAV = '#hyperion-layered-nav';

// The element that asked for a request: `detail.elt` of a response event is
// the element it is dispatched on, which is a parent once the asking element
// left the document.
const requestElt = (detail) => detail?.requestConfig?.elt ?? detail?.elt ?? null;

export function installListingFocus(root = document, { scrollBehavior = () => 'auto' } = {}) {
    let pending = null;

    const keyOf = (elt) => {
        if (elt.matches('select[name]')) return `select[name="${escapeKey(elt.getAttribute('name'))}"]`;
        const key = elt.closest(`[${TOOLBAR_KEY}]`)?.getAttribute(TOOLBAR_KEY);
        return key ? `[${TOOLBAR_KEY}="${escapeKey(key)}"]` : null;
    };

    const onBeforeRequest = (event) => {
        const elt = event.detail?.elt;
        if (!(elt instanceof Element)) return;
        // A filter of the layered navigation replaces the grid in its turn.
        if (elt.closest(LAYERED_NAV)) {
            pending = null;
            return;
        }
        const grid = root.querySelector(GRID);
        if (!grid || !grid.contains(elt)) return;
        const focused = root.activeElement === elt || (root.activeElement instanceof Element && elt.contains(root.activeElement));
        if (elt.closest(PAGER)) {
            pending = { grid, elt, kind: 'pager' };
            return;
        }
        if (!focused) {
            pending = null;
            return;
        }
        // The chips row is printed inside the toolbar: it is asked first.
        if (elt.closest(CHIP_ROW)) {
            pending = { grid, elt, kind: 'chip', key: elt.getAttribute('data-hyperion-filter') };
            return;
        }
        const key = elt.closest(TOOLBAR) ? keyOf(elt) : null;
        pending = key ? { grid, elt, kind: 'toolbar', key } : null;
    };

    // A failed, timed out or aborted request: no grid of its own will come.
    // A successful one comes back here before its settle.
    const onAfterRequest = (event) => {
        if (!pending || requestElt(event.detail) !== pending.elt) return;
        if (event.detail?.successful !== true) pending = null;
    };

    const onAfterSettle = (event) => {
        if (!pending) return;
        const grid = root.querySelector(GRID);
        // The old grid is still there: this settle belongs to another swap.
        if (!grid || grid === pending.grid) return;
        // A new grid another request brought: the move is not for it.
        const asker = event?.detail?.requestConfig?.elt;
        if (asker instanceof Element && asker !== pending.elt) {
            pending = null;
            return;
        }
        const { kind, key } = pending;
        pending = null;
        if (kind === 'pager') {
            if (!grid.hasAttribute('tabindex')) grid.setAttribute('tabindex', '-1');
            grid.focus({ preventScroll: true });
            grid.scrollIntoView?.({ block: 'start', behavior: scrollBehavior() });
            return;
        }
        if (kind === 'toolbar') {
            grid.querySelector(`${TOOLBAR} ${key}`)?.focus({ preventScroll: true });
            return;
        }
        const chip = key ? grid.querySelector(`${CHIP_ROW} [data-hyperion-filter="${escapeKey(key)}"]`) : null;
        (chip || grid.querySelector(FILTER_OPEN))?.focus({ preventScroll: true });
    };

    root.addEventListener('htmx:beforeRequest', onBeforeRequest);
    root.addEventListener('htmx:afterRequest', onAfterRequest);
    root.addEventListener('htmx:afterSettle', onAfterSettle);

    return () => {
        root.removeEventListener('htmx:beforeRequest', onBeforeRequest);
        root.removeEventListener('htmx:afterRequest', onAfterRequest);
        root.removeEventListener('htmx:afterSettle', onAfterSettle);
    };
}
