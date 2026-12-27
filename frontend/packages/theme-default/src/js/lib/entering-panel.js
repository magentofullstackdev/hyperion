// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// `data-entering` on the panel of a drawer, for the frames in which it enters.
//
// `@starting-style` gives an entering panel its off-screen first frame, and
// must match then only: WebKit applies it again to a panel already open when
// the slotted content of its host changes (a filter applied in the filter
// drawer swaps the layered navigation), and the whole drawer would leave the
// screen and slide in once more. The first animation frame comes before the
// styles of the opened panel are computed, the second one after its
// transition has started: from there on the attribute has no use.
const ATTRIBUTE = 'data-entering';

/** Call it in the task that shows the panel. */
export function markEntering(panel) {
    if (!panel) return;
    panel.setAttribute(ATTRIBUTE, '');
    requestAnimationFrame(() => requestAnimationFrame(() => clearEntering(panel)));
}

/** Call it when the panel closes: it may do so before its second frame. */
export function clearEntering(panel) {
    panel?.removeAttribute(ATTRIBUTE);
}
