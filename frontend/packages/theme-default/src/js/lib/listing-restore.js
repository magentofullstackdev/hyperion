// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// What the infinite loading of a listing keeps across a page change.
//
//   * Load previous: the "Load previous products" link (`#hyperion-load-previous`
//     above the tiles) inserts the page before the current first one at the
//     top of the tiles list. The tiles the shopper was looking at stay where
//     they are: the position of the first visible tile is recorded before the
//     swap (htmx:beforeSwap) and, in htmx:afterSwap, once the tiles AND the
//     out of band Load previous block are in the document and before the
//     browser paints, the page scrolls by the distance that tile moved. The
//     browser's own scroll anchoring is off for the swap (`overflow-anchor`
//     on the root): it does not anchor near the top of the page, Safari has
//     none, and the focused link it would prefer as its anchor is replaced by
//     the swap, so the script alone decides, in the frame of the insertion,
//     and the layout shift observer sees no movement. A keyboard
//     activation moves the focus to the next Load previous link, or to the
//     first product of the inserted page once page 1 is in.
//   * The range of the status line: an append answer is cached by its URL and
//     cannot know which page the grid starts with, so it says "Showing 36 of
//     96 products". When earlier pages are missing (the block above the tiles
//     names the first product shown), the line says "Showing 13 to 36 of 96
//     products" instead, written into the answer before htmx inserts it, and
//     rewritten in place after a Load previous.
//   * Back from a product: a click on a tile link that leaves the listing
//     records the listing URL, the product and the distance of its tile from
//     the top of the viewport in sessionStorage and takes the scroll
//     restoration of this history entry over. The click is read on the window,
//     after every listener of the document: a click another listener prevented
//     (the quick add link opens its dialog) navigates nowhere and records
//     nothing. When the listing is loaded again by Back or Forward with the
//     same URL, the tile is put back at the same distance. Any other load of a
//     listing gives the scroll back to the browser, and drops the record when
//     it names this URL. A page restored from the back / forward cache still
//     has its DOM and its scroll: it only drops its record and gives the
//     scroll back.

export const RETURN_KEY = 'hyperion_listing_return';

const TILES = '[data-hyperion-tiles]';
const TILE = '[data-hyperion-tile]';
const PREVIOUS = '#hyperion-load-previous';
const PREVIOUS_BUTTON = '[data-hyperion-load-previous-button]';
const PREVIOUS_FIRST = 'data-hyperion-load-previous-first';
const FOOT_ID = 'hyperion-load-more';
const STATUS = '[data-hyperion-load-more-status]';
const RANGE = 'data-hyperion-load-more-range';
const FROM_START = 'data-hyperion-load-more-text';
const LAST = 'data-hyperion-load-more-last';
const TOTAL = 'data-hyperion-load-more-total';
// The tile name link, the one tab stop of a tile.
const TILE_LINK = 'h2 a[href]';
// A smaller distance is sub-pixel rounding.
const ANCHOR_TOLERANCE_PX = 0.5;

const installs = new WeakMap();

function readRecord(storage) {
    try {
        const raw = storage?.getItem(RETURN_KEY);
        if (!raw) return null;
        const record = JSON.parse(raw);
        return record && typeof record.url === 'string' ? record : null;
    } catch {
        return null;
    }
}

function writeRecord(storage, record) {
    try {
        storage?.setItem(RETURN_KEY, JSON.stringify(record));
        return true;
    } catch {
        // Storage disabled or full: the browser keeps its own restoration.
        return false;
    }
}

function clearRecord(storage) {
    try {
        storage?.removeItem(RETURN_KEY);
    } catch {
        // Nothing stored then.
    }
}

function setScrollRestoration(win, value) {
    try {
        if (win.history && 'scrollRestoration' in win.history) win.history.scrollRestoration = value;
    } catch {
        // A sandboxed document may refuse it.
    }
}

function navigationType(win) {
    const entry = win.performance?.getEntriesByType?.('navigation')?.[0];
    if (entry && typeof entry.type === 'string') return entry.type;
    return win.performance?.navigation?.type === 2 ? 'back_forward' : 'navigate';
}

function storageOf(win) {
    try {
        return win.sessionStorage;
    } catch {
        return null;
    }
}

/** The number of the first product shown, 1 when the grid starts at page 1. */
function firstShown(root) {
    const value = Number.parseInt(root.querySelector(PREVIOUS)?.getAttribute(PREVIOUS_FIRST) ?? '', 10);
    return Number.isFinite(value) && value > 1 ? value : 1;
}

/** The status text of a Load more block for the first product shown. */
function statusText(foot, first) {
    if (first <= 1) return foot.getAttribute(FROM_START);
    const range = foot.getAttribute(RANGE);
    const last = foot.getAttribute(LAST);
    const total = foot.getAttribute(TOTAL);
    if (!range || last === null || total === null) return null;
    return range.replace('{first}', String(first)).replace('{last}', last).replace('{total}', total);
}

function syncStatus(foot, first) {
    const status = foot?.querySelector(STATUS);
    const text = foot ? statusText(foot, first) : null;
    if (!status || text === null || text.trim() === '') return;
    // An unchanged text is not written again: the listing announces a change of it.
    if (status.textContent.trim() !== text.trim()) status.textContent = text.trim();
}

function isPrependRequest(detail) {
    // `detail.elt` of a swap event is the element it is dispatched on (the
    // target); the element that asked is in the request configuration.
    const elt = detail?.requestConfig?.elt ?? detail?.elt;
    if (elt instanceof Element && elt.matches(PREVIOUS_BUTTON)) return true;
    const path = detail?.requestConfig?.path ?? detail?.pathInfo?.requestPath ?? '';
    return typeof path === 'string' && /[?&]append=prev(?:&|$)/.test(path);
}

function firstVisibleTile(tiles) {
    for (const tile of tiles.querySelectorAll(TILE)) {
        if (tile.getBoundingClientRect().bottom > 0) return tile;
    }
    return null;
}

/**
 * Install the restore behavior of the listings on a document. Idempotent: a
 * second call for the same document returns the uninstall function of the
 * first one.
 *
 * @param {Document} root
 * @param {Window} [win]
 * @returns {() => void} uninstall
 */
export function installListingRestore(root = document, win = root.defaultView ?? window) {
    const existing = installs.get(root);
    if (existing) return existing;

    const storage = storageOf(win);

    // --- Back from a product ---------------------------------------------
    const record = readRecord(storage);
    if (navigationType(win) === 'back_forward' && record?.url === win.location.href) {
        clearRecord(storage);
        const id = String(record.productId ?? '');
        const tile = id === '' ? null : root.querySelector(`${TILE}[data-product-id="${CSS.escape(id)}"]`);
        if (tile) {
            const offset = Number(record.offset) || 0;
            const top = tile.getBoundingClientRect().top + win.scrollY - offset;
            win.scrollTo({ top: Math.max(0, top), left: 0, behavior: 'instant' });
        }
    } else if (record?.url === win.location.href) {
        // A fresh visit of the same listing starts at its top.
        clearRecord(storage);
    }
    // Without a record of its own (one record per tab: a later listing took
    // it) the entry would stay manual and open at the top.
    setScrollRestoration(win, 'auto');

    const onPageshow = (event) => {
        if (!event.persisted) return;
        if (readRecord(storage)?.url === win.location.href) clearRecord(storage);
        setScrollRestoration(win, 'auto');
    };

    const onClick = (event) => {
        if (event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const target = event.target instanceof Element ? event.target : null;
        const link = target?.closest('a[href]');
        if (!link || (link.target && link.target !== '_self')) return;
        const tile = link.closest(TILE);
        if (!tile || !tile.closest(TILES)) return;
        const productId = tile.getAttribute('data-product-id');
        if (!productId) return;
        const written = writeRecord(storage, {
            url: win.location.href,
            productId,
            offset: Math.round(tile.getBoundingClientRect().top),
        });
        if (written) setScrollRestoration(win, 'manual');
    };

    // --- Load previous ---------------------------------------------------
    let pending = null;
    let focusNext = false;
    // Chromium focuses a link on a mouse click too: only a keyboard
    // activation moves the focus (and with it the view) after the swap.
    let keyboard = false;

    const onKeydown = (event) => {
        keyboard = event.key === 'Enter' && event.target instanceof Element && event.target.matches(PREVIOUS_BUTTON);
    };
    const onPointerdown = () => { keyboard = false; };

    const onBeforeRequest = (event) => {
        const elt = event.detail?.elt;
        if (!(elt instanceof Element) || !elt.matches(PREVIOUS_BUTTON)) return;
        focusNext = keyboard && root.activeElement === elt;
        keyboard = false;
    };

    const docEl = root.documentElement;
    let anchoringOff = 0;
    // Native anchoring back on once the frame of the insertion is painted:
    // the second animation frame callback runs after that paint.
    const restoreAnchoring = () => {
        const token = ++anchoringOff;
        const raf = win.requestAnimationFrame?.bind(win) ?? ((callback) => win.setTimeout(callback, 16));
        raf(() => raf(() => {
            if (token === anchoringOff && docEl) docEl.style.removeProperty('overflow-anchor');
        }));
    };

    const onBeforeSwap = (event) => {
        const detail = event.detail;
        pending = null;
        if (!detail || detail.shouldSwap === false || !isPrependRequest(detail)) return;
        const tiles = detail.target instanceof Element && detail.target.matches(TILES)
            ? detail.target
            : root.querySelector(TILES);
        if (!tiles) return;
        // Scrolled past the tiles: the foot under them is the reference.
        const anchor = firstVisibleTile(tiles) ?? root.getElementById?.(FOOT_ID) ?? null;
        docEl?.style.setProperty('overflow-anchor', 'none');
        pending = {
            tiles,
            anchor,
            anchorTop: anchor ? anchor.getBoundingClientRect().top : 0,
            first: tiles.querySelector(TILE),
        };
    };

    // htmx fires afterSwap once per inserted element, all after the DOM is
    // complete: the first one does the work.
    const onAfterSwap = () => {
        const state = pending;
        if (!state) return;
        pending = null;
        if (state.anchor?.isConnected) {
            // Synchronous: the forced layout and the scroll land in the same
            // frame as the insertion.
            const moved = state.anchor.getBoundingClientRect().top - state.anchorTop;
            if (Math.abs(moved) > ANCHOR_TOLERANCE_PX) {
                win.scrollTo({ top: win.scrollY + moved, left: 0, behavior: 'instant' });
            }
        }
        restoreAnchoring();
        syncStatus(root.getElementById?.(FOOT_ID) ?? root.querySelector(`#${FOOT_ID}`), firstShown(root));
        if (!focusNext) return;
        focusNext = false;
        // The next link, or the first product of the page just inserted.
        const next = root.querySelector(`${PREVIOUS} ${PREVIOUS_BUTTON}`);
        const firstNew = state.tiles.querySelector(TILE);
        const target = next ?? (firstNew && firstNew !== state.first ? firstNew.querySelector(TILE_LINK) : null);
        // Not preventScroll: the link sits above the page just inserted and
        // the focus must not stay out of view.
        target?.focus();
    };

    // A prepend measured but never swapped (refused by another listener):
    // htmx:afterRequest comes after the swap, so a pending record here means
    // no swap took place.
    const onAfterRequest = () => {
        if (!pending) return;
        pending = null;
        anchoringOff++;
        docEl?.style.removeProperty('overflow-anchor');
    };

    // The Load more answer: its status line gets the range before it is
    // inserted, so the status line of the listing (lib/listing.js) reads it
    // once, already right.
    const onOobBeforeSwap = (event) => {
        const detail = event.detail;
        if (!(detail?.target instanceof Element) || detail.target.id !== FOOT_ID) return;
        const first = firstShown(root);
        if (first <= 1) return;
        const fragment = detail.fragment;
        const foot = fragment?.querySelector?.(`#${FOOT_ID}`) ?? (fragment instanceof Element ? fragment : null);
        syncStatus(foot, first);
    };

    win.addEventListener('click', onClick);
    win.addEventListener('pageshow', onPageshow);
    root.addEventListener('keydown', onKeydown, true);
    root.addEventListener('pointerdown', onPointerdown, true);
    root.addEventListener('htmx:beforeRequest', onBeforeRequest);
    root.addEventListener('htmx:beforeSwap', onBeforeSwap);
    root.addEventListener('htmx:afterSwap', onAfterSwap);
    root.addEventListener('htmx:afterRequest', onAfterRequest);
    root.addEventListener('htmx:oobBeforeSwap', onOobBeforeSwap);

    const uninstall = () => {
        installs.delete(root);
        win.removeEventListener('click', onClick);
        win.removeEventListener('pageshow', onPageshow);
        root.removeEventListener('keydown', onKeydown, true);
        root.removeEventListener('pointerdown', onPointerdown, true);
        root.removeEventListener('htmx:beforeRequest', onBeforeRequest);
        root.removeEventListener('htmx:beforeSwap', onBeforeSwap);
        root.removeEventListener('htmx:afterSwap', onAfterSwap);
        root.removeEventListener('htmx:afterRequest', onAfterRequest);
        root.removeEventListener('htmx:oobBeforeSwap', onOobBeforeSwap);
    };
    installs.set(root, uninstall);
    return uninstall;
}
