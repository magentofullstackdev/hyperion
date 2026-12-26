// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The behavior of the product listings (category and search results), one
// chunk requested when a grid or a tile is in the document.
//
//   * the layered navigation across a swap (open cards, focus, robots meta)
//     and the focus of the toolbar, pager and chips row controls
//     (lib/listing-filters.js);
//   * the focus of the infinite loading link, the cap of the automatic mode
//     and its retry after a failed request (lib/listing-load-more.js);
//   * the filter drawer of the phones: the layered navigation sits inside
//     `<hyperion-dropdown id="hyperion-filter-drawer" drawer-below="md">`, a
//     drawer below `md` and the plain rail above it. The Filters button of
//     the sticky bar opens it, the "Show N products" button of its footer
//     closes it; on close (that button, Escape, the backdrop) the focus goes
//     to the CURRENT Filters button (the toolbar is re-rendered by every
//     swap, the button that opened the drawer may be gone) and the top of the
//     grid scrolls into view, so the shopper lands on the results. A filter
//     chosen inside the open drawer swaps the grid and the navigation as
//     usual and the drawer stays open;
//   * the status line: after every swap that replaced the grid root, the
//     text of its `data-hyperion-listing-count-text` attribute goes into the
//     visually hidden `[data-hyperion-listing-status]` line printed outside
//     the grid, the one live region of the listing. After a Load more or a
//     Load previous (the grid root stays, its foot is replaced or rewritten)
//     the line gets the range text of the foot instead, once per answer, or
//     the text of the error row a failed one added
//     (`[data-hyperion-listing-error]`, once per new row);
//   * Load previous, the range of the infinite loading status and the
//     position after Back from a product (lib/listing-restore.js);
//   * the tile image that grows into the product image on the way to a
//     product page, when the body carries `hyperion-vt-product`
//     (lib/product-transition.js);
//   * the tile image on hover, for a mouse or another fine pointer only: a
//     tile whose image carries `data-hover-src` (and `data-hover-srcset`)
//     shows that second image while the pointer is inside, a color dot
//     (`[data-hyperion-tile-color]` with `data-image`) shows its variant
//     image while the pointer is on it. Each image is requested on the first
//     hover only and shown once it has loaded, if the pointer is still
//     there. The `<source>` companions of the tile `<picture>` belong to the
//     default image and would win over the new `src`: they are taken out
//     while another image shows and put back with the default one. A touch
//     never swaps; the tap follows the link.
//
// Everything is delegated on the document, so a grid swapped in later needs
// nothing; installListing() runs once per document.
import { installListingFilters, installListingFocus } from './listing-filters.js';
import { installLoadMoreCap, installLoadMoreFocus, installLoadMoreRetry } from './listing-load-more.js';
import { installListingRestore } from './listing-restore.js';
import { installProductTransition } from './product-transition.js';
import { scrollBehavior } from './reduced-motion.js';

const DRAWER_ID = 'hyperion-filter-drawer';
const GRID = '[data-hyperion-product-grid]';
const OPEN = '[data-hyperion-filter-open]';
const CLOSE = '[data-hyperion-filter-close]';
const STATUS = '[data-hyperion-listing-status]';
const COUNT_TEXT = 'data-hyperion-listing-count-text';
const FOOT_ID = 'hyperion-load-more';
const FOOT_STATUS = '[data-hyperion-load-more-status]';
const ERROR_ROW = '[data-hyperion-listing-error]';
const ALERT = '[role="alert"]';
// The drawer breakpoint of `drawer-below="md"`.
const PHONE = '(max-width: 767.98px)';
// A live region announces a change of its text: the line is emptied first, so
// the same count after a sort is read again.
const ANNOUNCE_DELAY_MS = 100;

const TILE = '[data-hyperion-tile]';
const TILE_IMAGE = 'img[data-tile-image]';
const TILE_COLOR = '[data-hyperion-tile-color][data-image]';
const FINE_HOVER = '(hover: hover) and (pointer: fine)';

const installed = new WeakSet();

const isPhone = () => typeof matchMedia !== 'function' || matchMedia(PHONE).matches === true;

function installFilterDrawer(root) {
    const drawer = () => root.getElementById?.(DRAWER_ID) ?? root.querySelector(`#${DRAWER_ID}`);
    // The state the drawer announced last. The component dispatches its open
    // and close events before it reflects the `open` attribute, so the
    // attribute only tells the state a render later: it is read only before
    // the first event of this drawer element (the state the server rendered).
    let announced = null;
    const syncExpanded = () => {
        const element = drawer();
        const open = announced && announced.element === element
            ? announced.open
            : element?.hasAttribute('open') === true;
        for (const button of root.querySelectorAll(OPEN)) button.setAttribute('aria-expanded', String(open));
    };
    const fromEvent = (event) => {
        const open = event.detail?.open;
        announced = {
            element: event.target,
            open: typeof open === 'boolean' ? open : event.type === 'hyperion-dropdown-open',
        };
    };

    const onClick = (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) return;
        if (target.closest(OPEN)) {
            const element = drawer();
            if (element && !element.hidden) element.show?.();
            return;
        }
        if (target.closest(CLOSE)) drawer()?.close?.();
    };

    const onOpen = (event) => {
        if (event.target !== drawer()) return;
        fromEvent(event);
        syncExpanded();
    };

    // The component gives the focus back to its opener when that one is still
    // in the document, right after it dispatched the event: the microtask runs
    // after it and settles on the current button whatever happened.
    const onClose = (event) => {
        if (event.target !== drawer()) return;
        fromEvent(event);
        syncExpanded();
        // Closed by a resize across the breakpoint: the navigation is the
        // rail now, the focus stays where it is.
        if (!isPhone()) return;
        queueMicrotask(() => {
            root.querySelector(OPEN)?.focus({ preventScroll: true });
            root.querySelector(GRID)?.scrollIntoView?.({ block: 'start', behavior: scrollBehavior() });
        });
    };

    root.addEventListener('click', onClick);
    root.addEventListener('hyperion-dropdown-open', onOpen);
    root.addEventListener('hyperion-dropdown-close', onClose);
    // A swap while the drawer is open renders a new Filters button.
    root.addEventListener('htmx:afterSettle', syncExpanded);
}

function installListingStatus(root) {
    const footOf = () => root.getElementById?.(FOOT_ID) ?? root.querySelector(`#${FOOT_ID}`);
    const footText = (foot) => foot?.querySelector(FOOT_STATUS)?.textContent.trim() ?? '';
    let grid = root.querySelector(GRID);
    // The foot and its range text the line knows: a settle that changes
    // neither (htmx settles every out of band part of one answer) says nothing.
    let foot = footOf();
    let range = footText(foot);
    let timer = 0;
    // The error rows the line knows. A failed Load more or Load previous
    // appends a plain row (it arrives with its text, so it cannot be a live
    // region itself): the line says the text of a new one, once. A row that
    // is an alert itself, or holds one, speaks for itself and is skipped.
    const told = new WeakSet();
    const knowErrors = (scope) => {
        const rows = scope ? [...scope.querySelectorAll(ERROR_ROW)] : [];
        const fresh = rows.filter((row) => !told.has(row));
        fresh.forEach((row) => told.add(row));
        return fresh;
    };
    knowErrors(grid);

    const announce = (text) => {
        const status = root.querySelector(STATUS);
        if (!status || text === '') return;
        status.textContent = '';
        clearTimeout(timer);
        timer = setTimeout(() => { status.textContent = text; }, ANNOUNCE_DELAY_MS);
    };

    root.addEventListener('htmx:afterSettle', () => {
        const current = root.querySelector(GRID);
        if (!current) return;
        const currentFoot = footOf();
        const currentRange = footText(currentFoot);
        const footChanged = currentFoot !== foot || currentRange !== range;
        foot = currentFoot;
        range = currentRange;
        if (current !== grid) {
            grid = current;
            // A failed grid says its message through the count text: its error
            // box is known from here on, never said a second time.
            knowErrors(current);
            announce(current.getAttribute(COUNT_TEXT)?.trim() ?? '');
            return;
        }
        const failed = knowErrors(current).filter((row) => !row.matches(ALERT) && !row.querySelector(ALERT));
        if (failed.length) {
            announce(failed[failed.length - 1].textContent.replace(/\s+/g, ' ').trim());
            return;
        }
        if (footChanged && currentFoot) announce(currentRange);
    });
}

const finePointer = (event) =>
    event.pointerType !== 'touch' && event.pointerType !== 'pen'
    && typeof matchMedia === 'function' && matchMedia(FINE_HOVER).matches === true;

function installTileHover(root) {
    // The default image of a tile while another one shows: its attributes and
    // its <source> companions, detached.
    const parked = new WeakMap();
    // Image URLs already loaded (or failed) in this document.
    const ready = new Map();

    const load = (src, srcset, sizes) => {
        let promise = ready.get(src + ' ' + srcset);
        if (promise) return promise;
        promise = new Promise((resolve) => {
            const image = new Image();
            image.decoding = 'async';
            if (sizes) image.sizes = sizes;
            if (srcset) image.srcset = srcset;
            image.onload = () => resolve(true);
            image.onerror = () => resolve(false);
            image.src = src;
        });
        ready.set(src + ' ' + srcset, promise);
        return promise;
    };

    const show = (img, src, srcset) => {
        let state = parked.get(img);
        if (!state) {
            const picture = img.parentElement?.tagName === 'PICTURE' ? img.parentElement : null;
            state = {
                src: img.getAttribute('src'),
                srcset: img.getAttribute('srcset'),
                sources: picture ? Array.from(picture.querySelectorAll('source')) : [],
                shown: null,
            };
            parked.set(img, state);
            state.sources.forEach((source) => source.remove());
        }
        state.shown = src;
        if (srcset) img.setAttribute('srcset', srcset);
        else img.removeAttribute('srcset');
        img.setAttribute('src', src);
    };

    const restore = (img) => {
        const state = parked.get(img);
        if (!state) return;
        parked.delete(img);
        // Another script (the swatches of the tile) changed the image in the
        // meantime: the image is theirs now.
        if (img.getAttribute('src') !== state.shown) return;
        const picture = img.parentElement?.tagName === 'PICTURE' ? img.parentElement : null;
        if (picture) state.sources.forEach((source) => picture.insertBefore(source, img));
        if (state.srcset !== null) img.setAttribute('srcset', state.srcset);
        else img.removeAttribute('srcset');
        if (state.src !== null) img.setAttribute('src', state.src);
    };

    // Where the pointer is: the tile and the color dot under it.
    let hoveredTile = null;
    let hoveredDot = null;

    // The image the tile should show for where the pointer is now.
    const settle = (tile) => {
        const img = tile.querySelector(TILE_IMAGE);
        if (!img) return;
        const dot = hoveredDot;
        if (dot) {
            const src = dot.getAttribute('data-image');
            load(src, '', '').then((ok) => {
                if (ok && hoveredDot === dot) show(img, src, '');
            });
            return;
        }
        const hover = img.getAttribute('data-hover-src');
        // Until the second image is there (or without one), the default
        // image shows: a pointer leaving a dot brings it back.
        if (parked.get(img)?.shown !== hover) restore(img);
        if (!hover) return;
        const set = img.getAttribute('data-hover-srcset') ?? '';
        load(hover, set, img.getAttribute('sizes') ?? '').then((ok) => {
            if (ok && hoveredTile === tile && hoveredDot === null) show(img, hover, set);
        });
    };

    const onOver = (event) => {
        if (!finePointer(event)) return;
        const target = event.target instanceof Element ? event.target : null;
        const tile = target?.closest(TILE) ?? null;
        if (!tile) return;
        const dot = target.closest(TILE_COLOR);
        const nextDot = dot && tile.contains(dot) ? dot : null;
        // Moves inside the tile that change nothing.
        if (tile === hoveredTile && nextDot === hoveredDot) return;
        hoveredTile = tile;
        hoveredDot = nextDot;
        settle(tile);
    };

    const onOut = (event) => {
        const target = event.target instanceof Element ? event.target : null;
        const tile = target?.closest(TILE);
        if (!tile) return;
        const to = event.relatedTarget instanceof Element ? event.relatedTarget : null;
        if (to && tile.contains(to)) return;
        if (hoveredTile === tile) {
            hoveredTile = null;
            hoveredDot = null;
        }
        const img = tile.querySelector(TILE_IMAGE);
        if (img) restore(img);
    };

    root.addEventListener('pointerover', onOver);
    root.addEventListener('pointerout', onOut);
}

/**
 * Install the listing behavior on a document. Idempotent: a second call for
 * the same document does nothing.
 *
 * @param {Document} root
 */
export function installListing(root = document) {
    if (installed.has(root)) return;
    installed.add(root);
    installListingFilters(root);
    installListingFocus(root, { scrollBehavior });
    installLoadMoreFocus(root);
    installLoadMoreCap(root);
    installLoadMoreRetry(root);
    installFilterDrawer(root);
    installListingStatus(root);
    installListingRestore(root);
    installTileHover(root);
    installProductTransition(root);
}
