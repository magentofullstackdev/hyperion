// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The page keeps its scroll position while htmx replaces a part of it.
//
// htmx inserts the new markup before the old one and removes the old one
// next. A browser that lays the page out between the two steps sees the old
// element pushed down by the height of the new one, and its scroll anchoring
// follows an anchor inside the old element: the page ends up that much lower
// once the old element is gone. An element about to be replaced is therefore
// no candidate for the anchor. The rest of the page still is, so a change
// above the viewport is compensated as always.

const PROPERTY = 'overflow-anchor';

/** @param {Document} [root] */
export function installSwapAnchor(root = document) {
    const exclude = ({ detail }) => detail?.target?.style?.setProperty(PROPERTY, 'none');
    // A target that stays in the page (only its content was replaced).
    const restore = ({ detail }) => detail?.target?.style?.removeProperty(PROPERTY);
    for (const [before, after] of [['htmx:beforeSwap', 'htmx:afterSwap'], ['htmx:oobBeforeSwap', 'htmx:oobAfterSwap']]) {
        root.addEventListener(before, exclude);
        root.addEventListener(after, restore);
    }
}
