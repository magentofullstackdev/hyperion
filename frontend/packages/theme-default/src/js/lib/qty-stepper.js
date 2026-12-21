// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Minus / plus buttons of a quantity field outside the cart page (the
// product page form). A button `[data-hyperion-qty-step="-1|1"]` names its
// field with `aria-controls`; a click moves the field by its `step` (1 while
// it has none) inside `min` / `max` and fires the `input` and `change` events
// a typed value would fire. Without this module the field works alone.
//
// A button changes a field that does not have the focus, so nothing would
// be said: the status line `[data-hyperion-qty-status]` printed next to the
// buttons (same parent) gets the new quantity in its phrase, the attribute's
// value with `%1` ("Quantity: %1"). Nothing is written when the field did
// not move (a step past `min` or `max`), and a typed quantity is read by the
// field itself.
//
// Delegated on the document, so buttons added later work too. The cart form
// (`#hyperion-cart-form`) has its own stepper logic (lib/cart-qty.js): its
// buttons are left alone.
//
// The quantities of a grouped product are checked here too, before the add
// to cart request leaves: the product page prints the stepper for every
// product type (hidden for a grouped one), so this module is the one that
// is always there with the form. The element `[data-hyperion-grouped-required]`
// wraps the quantity fields and carries the sentence to show. When every
// quantity is zero the request is not sent (`htmx:configRequest`, or the
// submit of a form htmx does not drive): the first field gets
// `aria-invalid="true"` and the sentence, appended to the wrapper and tied
// with `aria-describedby`, and takes the focus. A quantity above zero
// clears the state at once. The same check answers
// `hyperion:product-form-check`, the cancelable event an express button
// dispatches on the form before it posts it (`productFormProblem()` of
// lib/express-context.js, which this module must not import): a refusal
// cancels it.

const STEP = '[data-hyperion-qty-step]';
const STATUS = 'data-hyperion-qty-status';
const PRODUCT_FORM_CHECK = 'hyperion:product-form-check';
const CART_FORM = '#hyperion-cart-form';
const GROUPED = '[data-hyperion-grouped-required]';
const GROUPED_FIELDS = 'input[name^="super_group["]:not([disabled])';
const GROUPED_ERROR = 'data-hyperion-grouped-error';
const HTMX_FORM = '[hx-post], [data-hx-post]';

const installed = new WeakSet();
let groupedErrors = 0;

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
function describedBy(field, id, on) {
    const tokens = (field.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((t) => t && t !== id);
    if (on) tokens.push(id);
    if (tokens.length) field.setAttribute('aria-describedby', tokens.join(' '));
    else field.removeAttribute('aria-describedby');
}

function clearGrouped(wrapper) {
    const line = wrapper.querySelector(`[${GROUPED_ERROR}]`);
    wrapper.querySelectorAll(GROUPED_FIELDS).forEach((field) => {
        field.removeAttribute('aria-invalid');
        if (line) describedBy(field, line.id, false);
    });
    line?.remove();
}

/**
 * Whether the grouped product of `form` (if any) has a quantity above zero.
 * When it has none, the first quantity field is shown invalid and, with
 * `focus`, takes the focus.
 *
 * @param {HTMLFormElement} form
 * @returns {boolean}
 */
export function checkGroupedQuantities(form, { focus = true } = {}) {
    const wrapper = form?.querySelector?.(GROUPED);
    const fields = wrapper ? [...wrapper.querySelectorAll(GROUPED_FIELDS)] : [];
    if (!fields.length) return true;
    if (fields.some((field) => Number(field.value) > 0)) {
        clearGrouped(wrapper);
        return true;
    }
    const [first] = fields;
    const text = wrapper.getAttribute('data-hyperion-grouped-required') ?? '';
    let line = wrapper.querySelector(`[${GROUPED_ERROR}]`);
    if (!line && text) {
        line = wrapper.ownerDocument.createElement('p');
        line.id = `hyperion-grouped-error-${++groupedErrors}`;
        line.className = 'mt-2 text-sm text-error-strong';
        line.setAttribute(GROUPED_ERROR, '');
        wrapper.append(line);
    }
    if (line) {
        line.textContent = text;
        describedBy(first, line.id, true);
    }
    first.setAttribute('aria-invalid', 'true');
    if (focus) first.focus();
    return false;
}

function installGroupedCheck(doc) {
    // Capture: the check runs before any other submit handler reads the form.
    doc.addEventListener('submit', (event) => {
        const form = event.target;
        if (!(form instanceof HTMLFormElement) || !form.querySelector(GROUPED)) return;
        // htmx sends the request itself: its configRequest is checked below.
        if (doc.defaultView?.htmx && form.matches(HTMX_FORM)) return;
        if (!checkGroupedQuantities(form, { focus: !event.defaultPrevented })) event.preventDefault();
    }, true);
    doc.addEventListener('htmx:configRequest', (event) => {
        const form = event.detail?.elt ?? event.target;
        if (!(form instanceof HTMLFormElement) || !form.querySelector(GROUPED)) return;
        if (!checkGroupedQuantities(form, { focus: !event.defaultPrevented })) event.preventDefault();
    });
    // An express button asks the same before it posts the form (lib/express-context.js).
    doc.addEventListener(PRODUCT_FORM_CHECK, (event) => {
        const form = event.target;
        if (!(form instanceof HTMLFormElement) || !form.querySelector(GROUPED)) return;
        if (!checkGroupedQuantities(form, { focus: !event.defaultPrevented })) event.preventDefault();
    });
    const recheck = (event) => {
        const wrapper = event.target?.closest?.(GROUPED);
        if (!wrapper?.querySelector('[aria-invalid="true"]')) return;
        if ([...wrapper.querySelectorAll(GROUPED_FIELDS)].some((field) => Number(field.value) > 0)) clearGrouped(wrapper);
    };
    doc.addEventListener('input', recheck);
    doc.addEventListener('change', recheck);
}

export function installQtyStepper(doc = document) {
    if (installed.has(doc)) return;
    installed.add(doc);
    installGroupedCheck(doc);
    doc.addEventListener('click', (event) => {
        const origin = event.target;
        const button = origin && typeof origin.closest === 'function' ? origin.closest(STEP) : null;
        if (!button || button.closest(CART_FORM)) return;
        const input = doc.getElementById(button.getAttribute('aria-controls') || '');
        if (!input || input.tagName !== 'INPUT') return;
        if (!stepQuantity(input, Number.parseInt(button.getAttribute('data-hyperion-qty-step') || '', 10))) return;
        const status = button.parentElement?.querySelector(`[${STATUS}]`);
        const phrase = status?.getAttribute(STATUS) ?? '';
        if (!phrase) return;
        const text = phrase.replace('%1', input.value);
        if (status.textContent !== text) {
            status.textContent = text;
            return;
        }
        // The same sentence again (2, a typed 1, then 2 with the button): a
        // region whose text does not change is not announced, so it is
        // emptied and written a frame later.
        status.textContent = '';
        requestAnimationFrame(() => {
            status.textContent = text;
        });
    });
}
