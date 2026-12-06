// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Visible labels of icon-only controls.
//
// A label is the last child of the control it explains (a link or a button
// that has an accessible name of its own), hidden from the accessibility tree:
//
//     <a href="..." aria-label="View order 000001963">
//         <svg aria-hidden="true">...</svg>
//         <span data-hyperion-tooltip="end" aria-hidden="true">View Order</span>
//     </a>
//
// `_tooltip.css` shows it while the control is hovered (on a device that can
// hover) or has the keyboard focus. This file only makes it dismissible: one
// Escape listener on the document marks every label shown at that moment
// with `data-hyperion-tooltip-dismissed`, which the stylesheet keeps hidden,
// and the mark goes once the control has neither the pointer nor the focus,
// so the label comes back on the next hover or focus. Escape is not consumed:
// a dialog or a menu that closes on it still does, and neither the focus nor
// the pointer moves. Labels added later (a swapped fragment, a component that
// renders one) are covered because every listener is on the document.

export const LABEL_SELECTOR = '[data-hyperion-tooltip]';
export const DISMISSED_ATTRIBUTE = 'data-hyperion-tooltip-dismissed';

const installed = new WeakSet();

/**
 * Whether a label is shown right now. The stylesheet is the one place that
 * decides it (hover, keyboard focus, the dismissed mark), so the answer is
 * the computed visibility of the label.
 *
 * @param {Element} label
 * @returns {boolean}
 */
export function isTooltipShown(label) {
    const view = label.ownerDocument?.defaultView;
    return Boolean(view) && view.getComputedStyle(label).visibility === 'visible';
}

/**
 * Installs the Escape handler of the labels on a document. A second call on
 * the same document adds nothing.
 *
 * @param {Document} doc
 */
export function installTooltips(doc = document) {
    if (installed.has(doc)) return;
    installed.add(doc);

    // The labels this handler marked: the pointer and focus listeners return
    // at once while it is empty.
    const dismissed = new Set();

    const onKeydown = (event) => {
        if (event.key !== 'Escape') return;
        doc.querySelectorAll(`${LABEL_SELECTOR}:not([${DISMISSED_ATTRIBUTE}])`).forEach((label) => {
            if (!isTooltipShown(label)) return;
            label.setAttribute(DISMISSED_ATTRIBUTE, '');
            dismissed.add(label);
        });
    };

    const hasFocus = (host) => host.contains(doc.activeElement);
    const isHovered = (host) => host.matches(':hover');

    // The pointer or the focus left an element. A label whose control keeps
    // the other one (or the one that moved inside the control, onto the
    // label for instance) stays dismissed.
    const onLeave = (event) => {
        if (!dismissed.size) return;
        const next = event.relatedTarget;
        dismissed.forEach((label) => {
            const host = label.parentElement;
            if (!label.isConnected || !host || !label.hasAttribute(DISMISSED_ATTRIBUTE)) {
                dismissed.delete(label);
                return;
            }
            if (!(event.target instanceof Node) || !host.contains(event.target)) return;
            if (next instanceof Node && host.contains(next)) return;
            const keeps = event.type === 'focusout' ? isHovered(host) : hasFocus(host);
            if (keeps) return;
            label.removeAttribute(DISMISSED_ATTRIBUTE);
            dismissed.delete(label);
        });
    };

    doc.addEventListener('keydown', onKeydown);
    doc.addEventListener('pointerout', onLeave);
    doc.addEventListener('focusout', onLeave);
}
