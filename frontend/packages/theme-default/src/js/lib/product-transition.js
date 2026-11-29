// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The tile image grows into the product image on the way from a listing to a
// product page: a shared element of the cross-document view transition.
//
// The product page names its main image statically (`_motion.css`, scoped by
// the body class `hyperion-vt-product`). On this side the name is given at the
// last moment, in `pageswap`, to the image of the tile whose link the shopper
// activated, and only when:
//
//   * the body carries `hyperion-vt-product` (the setting is on) and the
//     visitor did not ask for reduced motion, at install and at the swap;
//   * the browser has cross-document transitions (`pageswap`) and this
//     navigation runs one (`event.viewTransition`);
//   * the tile link was clicked in the last two seconds and the navigation
//     goes to its URL (`event.activation.entry.url`; a cross-origin target has
//     no activation entry);
//   * the tile image intersects the viewport and no modal dialog is open (the
//     quick add).
//
// Exactly one element of the document carries the name, and only while the
// old page is captured: the name is removed when the transition finishes, on
// `pagehide`, and on a restore from the back/forward cache, so a page that
// comes back never takes a named tile into its next navigation. Another
// element that carries the name from the style sheet (the main image of a
// product page that lists tiles) gives it up for that moment.

import { prefersReducedMotion } from './reduced-motion.js';

const BODY_CLASS = 'hyperion-vt-product';
const NAME = 'hyperion-product-image';
const TILE = '[data-hyperion-tile]';
const TILE_LINK = `${TILE} a[href]`;
const TILE_IMAGE = 'img[data-tile-image]';
const NAMED_STATICALLY = 'img[data-hyperion-gallery-main]';
const ACTIVATION_WINDOW_MS = 2000;

const installed = new WeakSet();

const intersectsViewport = (element, view) => {
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0
        && rect.bottom > 0 && rect.right > 0
        && rect.top < view.innerHeight && rect.left < view.innerWidth;
};

/**
 * Install the tile to product image transition on a document. Does nothing
 * (no listener) when the setting is off, under reduced motion or without
 * cross-document view transitions. Idempotent.
 *
 * @param {Document} root
 */
export function installProductTransition(root = document) {
    const view = root.defaultView;
    if (!view || installed.has(root)) return;
    if (root.body?.classList.contains(BODY_CLASS) !== true) return;
    if (prefersReducedMotion()) return;
    if (!('onpageswap' in view)) return;
    installed.add(root);

    /** @type {{ link: HTMLAnchorElement, href: string, at: number } | null} */
    let activated = null;
    /** @type {{ image: HTMLElement, released: HTMLElement[] } | null} */
    let named = null;

    const clear = () => {
        if (!named) return;
        named.image.style.removeProperty('view-transition-name');
        for (const element of named.released) element.style.removeProperty('view-transition-name');
        named = null;
    };

    const onClick = (event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const target = event.target instanceof Element ? event.target : null;
        const link = target?.closest(TILE_LINK);
        if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
        activated = { link, href: link.href, at: Date.now() };
    };

    const onPageswap = (event) => {
        const last = activated;
        activated = null;
        clear();
        const transition = event.viewTransition;
        if (!transition || !last || Date.now() - last.at > ACTIVATION_WINDOW_MS) return;
        if (event.activation?.entry?.url !== last.href) return;
        if (!last.link.isConnected || prefersReducedMotion()) return;
        if (root.querySelector('dialog:modal')) return;
        const image = last.link.closest(TILE)?.querySelector(TILE_IMAGE);
        if (!(image instanceof view.HTMLElement) || !intersectsViewport(image, view)) return;
        const released = [];
        for (const element of root.querySelectorAll(NAMED_STATICALLY)) {
            if (!(element instanceof view.HTMLElement) || element === image) continue;
            element.style.setProperty('view-transition-name', 'none');
            released.push(element);
        }
        image.style.setProperty('view-transition-name', NAME);
        named = { image, released };
        // The rejection of an aborted or skipped transition is handled by the
        // guard of the head; settling either way removes the name.
        transition.finished?.then(clear, clear);
    };

    const onPageshow = (event) => {
        if (event.persisted) {
            activated = null;
            clear();
        }
    };

    root.addEventListener('click', onClick);
    view.addEventListener('pageswap', onPageswap);
    view.addEventListener('pagehide', clear);
    view.addEventListener('pageshow', onPageshow);
}
