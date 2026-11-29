// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Minus / plus buttons of a quantity field outside the cart page (the
// product page form). A button `[data-hyperion-qty-step="-1|1"]` names its
// field with `aria-controls`; a click moves the field by its `step` (1 while
// it has none) inside `min` / `max` and fires the `input` and `change` events
// a typed value would fire. Without this module the field works alone.
//
// Delegated on the document, so buttons added later work too. The cart form
// (`#hyperion-cart-form`) has its own stepper logic (lib/cart-qty.js): its
// buttons are left alone.

const STEP = '[data-hyperion-qty-step]';
const CART_FORM = '#hyperion-cart-form';

const installed = new WeakSet();

const numberOf = (raw) => {
    const value = raw === null || raw === '' ? NaN : Number(raw);
    return Number.isFinite(value) ? value : NaN;
};

/**
 * Move a number field by its step in one direction, clamped to its range.
 *
 * @param {HTMLInputElement} input
 * @param {number} direction -1 or 1
 * @returns {boolean} whether the value changed
 */
export function stepQuantity(input, direction) {
    const sign = Math.sign(direction) || 0;
    if (!sign || input.disabled || input.readOnly) return false;
    const stepAttribute = numberOf(input.getAttribute('step'));
    const step = stepAttribute > 0 ? stepAttribute : 1;
    const min = numberOf(input.getAttribute('min'));
    const max = numberOf(input.getAttribute('max'));
    const current = numberOf(input.value);
    const start = Number.isFinite(current) ? current : (Number.isFinite(min) ? min : 0);
    // Float steps (0.1 + 0.2) are rounded to the four decimals a quantity keeps.
    let next = Math.round((start + sign * step) * 10000) / 10000;
    if (Number.isFinite(min)) next = Math.max(next, min);
    if (Number.isFinite(max)) next = Math.min(next, max);
    if (next === current) return false;
    input.value = String(next);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
}

/**
 * Install the delegated click handler once per document.
 *
 * @param {Document} doc
 */
export function installQtyStepper(doc = document) {
    if (installed.has(doc)) return;
    installed.add(doc);
    doc.addEventListener('click', (event) => {
        const origin = event.target;
        const button = origin && typeof origin.closest === 'function' ? origin.closest(STEP) : null;
        if (!button || button.closest(CART_FORM)) return;
        const input = doc.getElementById(button.getAttribute('aria-controls') || '');
        if (!input || input.tagName !== 'INPUT') return;
        stepQuantity(input, Number.parseInt(button.getAttribute('data-hyperion-qty-step') || '', 10));
    });
}
