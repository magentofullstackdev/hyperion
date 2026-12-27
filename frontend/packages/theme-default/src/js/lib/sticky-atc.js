// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Reveal of the phone bars that stand in for an off-screen button: the add
// bar of the product page (`[data-hyperion-sticky-atc]`) and the checkout bar
// of the cart (`[data-hyperion-sticky-for]`).
//
// A bar watches the button whose id its `data-hyperion-sticky-for` names
// (`product-addtocart-button` by default) and carries `data-visible` while
// that button is outside the viewport; `_product.css` keeps the bar
// `visibility: hidden` (out of the tab order, the accessibility tree and the
// hit test) without the attribute and uncovers and covers it on it. The focus
// never stays in a hidden bar: when the bar hides with the focus inside, or
// the focus enters it while it is hiding, the focus goes to the button it
// stands in for, without scrolling (that button is on screen then).
//
// One IntersectionObserver per bar. After an htmx swap the bars are looked up
// again: a swapped bar or a swapped button is watched anew, a bar that left
// the page is released, and a bar that replaces a visible one with the same
// button starts visible (no reveal on every cart update).

const BAR = '[data-hyperion-sticky-atc], [data-hyperion-sticky-for]';
const DEFAULT_TARGET = 'product-addtocart-button';
const VISIBLE = 'data-visible';
const RESCAN_EVENTS = ['htmx:oobAfterSwap', 'htmx:afterSwap', 'htmx:afterSettle'];

/**
 * @typedef {{ target: Element, observer: IntersectionObserver, onFocusIn: (event: FocusEvent) => void }} Watch
 * @type {WeakMap<Document, { bars: Map<Element, Watch>, teardown: () => void }>}
 */
const installs = new WeakMap();

const targetIdOf = (bar) => bar.getAttribute('data-hyperion-sticky-for') || DEFAULT_TARGET;

function focusTarget(target) {
    if (typeof target.focus === 'function') target.focus({ preventScroll: true });
}

function release(bar, entry) {
    entry.observer.disconnect();
    bar.removeEventListener('focusin', entry.onFocusIn);
}

function setVisible(doc, bar, target, visible) {
    bar.toggleAttribute(VISIBLE, visible);
    if (!visible && bar.contains(doc.activeElement)) focusTarget(target);
}

function watch(doc, bars, bar, wasVisible) {
    const id = targetIdOf(bar);
    const target = doc.getElementById(id);
    const current = bars.get(bar);
    if (current && current.target === target) return;
    if (current) release(bar, current);
    bars.delete(bar);
    if (!target) {
        bar.removeAttribute(VISIBLE);
        return;
    }
    if (!current && wasVisible.has(id)) bar.setAttribute(VISIBLE, '');
    const observer = new IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1];
        setVisible(doc, bar, target, !entry.isIntersecting);
    });
    // A control focused while the bar is being covered (still painted for the
    // exit) would be left in a hidden bar.
    const onFocusIn = () => {
        if (!bar.hasAttribute(VISIBLE)) focusTarget(target);
    };
    bar.addEventListener('focusin', onFocusIn);
    observer.observe(target);
    bars.set(bar, { target, observer, onFocusIn });
}

function scan(doc, bars) {
    /** @type {Set<string>} */
    const wasVisible = new Set();
    bars.forEach((entry, bar) => {
        if (!bar.isConnected) {
            if (bar.hasAttribute(VISIBLE)) wasVisible.add(targetIdOf(bar));
            release(bar, entry);
            bars.delete(bar);
        }
    });
    doc.querySelectorAll(BAR).forEach((bar) => watch(doc, bars, bar, wasVisible));
}

/**
 * Watch every bar of the document; a second call looks the bars up again.
 *
 * @param {Document} doc
 * @returns {() => void} teardown
 */
export function installStickyAtc(doc = document) {
    const existing = installs.get(doc);
    if (existing) {
        scan(doc, existing.bars);
        return existing.teardown;
    }
    if (typeof IntersectionObserver !== 'function') return () => {};
    const bars = new Map();
    const rescan = () => scan(doc, bars);
    RESCAN_EVENTS.forEach((name) => doc.addEventListener(name, rescan));
    const teardown = () => {
        RESCAN_EVENTS.forEach((name) => doc.removeEventListener(name, rescan));
        bars.forEach((entry, bar) => release(bar, entry));
        bars.clear();
        installs.delete(doc);
    };
    installs.set(doc, { bars, teardown });
    scan(doc, bars);
    return teardown;
}
