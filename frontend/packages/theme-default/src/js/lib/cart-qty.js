// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Quantity steppers of the cart page.
//
// The cart form posts itself when a quantity field changes (its
// `hx-trigger` listens to the `change` of every `[data-hyperion-qty]`
// field, debounced), and the answer replaces the whole cart section. This
// helper supplies what the attributes cannot:
//
//   * the minus / plus buttons: they move the field by its `step` inside
//     `min` / `max` and fire the `change` the form waits for;
//   * the busy state: while the form's request runs, the edited lines carry
//     `aria-busy="true"` and their stepper buttons do nothing (the field
//     stays usable: a newer change replaces the request in flight). No
//     button is disabled for it: a control that turns disabled under the
//     focus loses the focus, and a screen reader says "unavailable" in the
//     middle of the update;
//   * the keyboard focus after a quantity change: the swap replaces the
//     edited line, so after the swap the focus goes back to the control of
//     that line the shopper was on (the button pressed, or the one the Tab
//     key reached after a typed quantity), found by the line's item id. A
//     shopper who moved to another part of the page keeps the focus there;
//   * the keyboard focus after every other request that replaces the cart
//     section (Remove, Move to Wishlist, a gift message saved or removed):
//     the control that had the focus (or, with the focus nowhere, the one
//     that sent the request) is remembered by its line (item id and place)
//     and its `data-hyperion-*` hook. After the swap the same control of the
//     same line takes the focus; when the line is gone, the same control of
//     the line now at that place, else of the line before it, else the cart
//     heading. A gift message hands it to the summary of its editor. The
//     estimator's controls are left to lib/estimate-memory.js;
//   * the refused change: a request that ends without a new cart (an error
//     status such as the 422 of an expired form key or of a quantity the
//     store refuses, a network error, a timeout, an abort) changed nothing,
//     so the edited fields go back to the quantity the server rendered (their
//     `value` attribute, which only a new cart fragment changes), and a lost
//     focus goes back to the control last used (the field when the restored
//     quantity disables that button). A request followed by a newer
//     change is superseded: the newer request decides. The answer's toast
//     tells the shopper why; nothing else is announced;
//   * the quantities an answer does not know: the section may be replaced
//     while a quantity is still in its debounce (htmx drops the delayed
//     request of a form that left the document) or while its request waits
//     (lib/cart-queue.js). The new section takes over those quantities: one
//     whose request waits stays busy until its own answer, one that was not
//     sent yet fires its `change` again.
//
// Delegated on the document: the cart section is swapped on every change.
// The mini-cart drawer has its own stepper logic inside its shadow root.
// Every focus move waits for the settle of the new section (htmx keeps the
// old element's `class` on a new one with the same id until then) and
// happens only while the focus is lost.
//
// The same install tells the rest of the page that the cart changed
// (`installCartChangeSignal`): every answer of the cart page that brings a
// new cart section or a new totals card (a quantity change, a removed line,
// an estimate, a rate choice, a coupon applied or canceled) dispatches ONE
// `hyperion:cart-changed` on the document, which marks a mini-cart body
// fetched earlier as stale. The header badge alone misses the answers that
// keep the item count.

import { installCartQueue } from './cart-queue.js';
import { FOCUSABLE_SELECTOR, restoreLostFocus } from './focus-trap.js';

const FORM = '#hyperion-cart-form';
const ROOT = '[data-hyperion-cart-root]';
const TOTALS = '[data-hyperion-cart-totals]';
const LINE = '[data-hyperion-cart-item]';
const INPUT = '[data-hyperion-qty]';
const STEP = '[data-hyperion-qty-step]';
const EDITING = 'data-hyperion-qty-editing';
const BUSY = 'aria-busy';
const HEADING = '#hyperion-cart-title';
const GIFT = 'data-hyperion-gift-message';
const ESTIMATE_FORM = '[data-hyperion-cart-estimate-form]';
// The controls of a line, found again by these hooks in the new section.
const LINE_HOOKS = ['[data-hyperion-cart-remove]', '[data-hyperion-move-to-wishlist]', '[data-hyperion-cart-edit]', INPUT, '[data-hyperion-qty-step="-1"]', '[data-hyperion-qty-step="1"]'];
export const CART_CHANGED_EVENT = 'hyperion:cart-changed';

const signaled = new WeakSet();

/**
 * Dispatch `hyperion:cart-changed` on the document once per htmx answer that
 * swapped in a cart section or a totals card, as the main target or out of
 * band. htmx fires `htmx:afterSwap` on every element an answer swapped in,
 * all with the details of that answer, so the answer's request (or, without
 * one, the details object) counts it once. Another swap of the page (the
 * header state, a toast, the rate list inside the card) dispatches nothing.
 * Installed once per document; the returned function removes it.
 *
 * @param {Document} [root]
 * @returns {() => void}
 */
export function installCartChangeSignal(root = document) {
    if (signaled.has(root)) return () => {};
    signaled.add(root);
    const counted = new WeakSet();
    const onAfterSwap = (event) => {
        const swapped = event.target;
        if (!swapped?.matches?.(`${ROOT}, ${TOTALS}`)) return;
        const answer = event.detail?.xhr ?? event.detail;
        if (answer && typeof answer === 'object') {
            if (counted.has(answer)) return;
            counted.add(answer);
        }
        root.dispatchEvent(new CustomEvent(CART_CHANGED_EVENT));
    };
    root.addEventListener('htmx:afterSwap', onAfterSwap);
    return () => {
        root.removeEventListener('htmx:afterSwap', onAfterSwap);
        signaled.delete(root);
    };
}

// The quantity rules of a line, read from its number input. The stepper
// moves by a numeric `step` (1 while it is absent or `any`); a decimal or
// `any` step makes the line a decimal one. `min` falls back to 1 for whole
// quantities and to "above zero" for decimal ones.
export function qtyRulesOf(input) {
    const stepAttribute = input.getAttribute('step');
    const stepNumber = stepAttribute === null || stepAttribute === '' ? NaN : Number(stepAttribute);
    const hasNumericStep = Number.isFinite(stepNumber) && stepNumber > 0;
    const decimal = stepAttribute === 'any' || (hasNumericStep && !Number.isInteger(stepNumber));
    const parse = (raw) => {
        const value = decimal ? parseFloat(raw) : parseInt(raw, 10);
        // Float steps (0.1 + 0.2) are rounded to the four decimals a quantity keeps.
        return Number.isFinite(value) ? Math.round(value * 10000) / 10000 : NaN;
    };
    const min = parse(input.getAttribute('min'));
    const max = parse(input.getAttribute('max'));
    return {
        parse,
        step: hasNumericStep ? stepNumber : 1,
        min: Number.isFinite(min) ? min : (decimal ? 0 : 1),
        minExclusive: !Number.isFinite(min) && decimal,
        max: Number.isFinite(max) ? max : Infinity,
    };
}

function isAllowed(rules, qty) {
    if (!Number.isFinite(qty) || qty > rules.max) return false;
    return rules.minExclusive ? qty > rules.min : qty >= rules.min;
}

const directionOf = (button) => Math.sign(parseInt(button.getAttribute('data-hyperion-qty-step'), 10) || 0);
const stepped = (rules, qty, direction) => Math.round((qty + direction * rules.step) * 10000) / 10000;

// Each button is enabled exactly when its step stays inside the rules.
function paintButtons(line) {
    const input = line.querySelector(INPUT);
    if (!input) return;
    const rules = qtyRulesOf(input);
    const qty = rules.parse(input.value);
    line.querySelectorAll(STEP).forEach((button) => {
        button.disabled = !isAllowed(rules, stepped(rules, qty, directionOf(button)));
    });
}

// Which control of the stepper an element is: `input`, `-1` or `1`.
function controlOf(element) {
    if (!element || typeof element.matches !== 'function') return null;
    if (element.matches(INPUT)) return 'input';
    if (element.matches(STEP)) return String(directionOf(element));
    return null;
}

function findControl(line, control) {
    if (control === 'input') return line.querySelector(INPUT);
    return line.querySelector(`[data-hyperion-qty-step="${control}"]`);
}

// A value inside a double-quoted attribute selector.
const escapeValue = (value) => String(value).replace(/["\\]/g, '\\$&');
const linesOf = (section) => Array.from(section.querySelectorAll(LINE));

// The item id of a line (`data-hyperion-cart-item`, else `data-item-id`),
// else its place in the list.
function identityOf(line, index) {
    return line.getAttribute('data-hyperion-cart-item') || line.getAttribute('data-item-id') || `#${index}`;
}

// The hook a control is found again by: a known one, else its first
// `data-hyperion-*` attribute.
function hookOf(control) {
    const known = LINE_HOOKS.find((selector) => control.matches(selector));
    if (known) return known;
    const attribute = Array.from(control.attributes).find((item) => item.name.startsWith('data-hyperion-'));
    return attribute ? `[${attribute.name}]` : null;
}

// The control of a line with that hook; a stepper button the new quantity
// disables stands for the line's field.
function controlIn(line, hook) {
    const control = line?.querySelector(hook) ?? null;
    if (control?.disabled && control.matches(STEP)) return line.querySelector(INPUT);
    return control;
}

export function installCartQty(root = document) {
    // The last edited line: its item id, the control the shopper used and the
    // field element (once it leaves the document the cart was swapped).
    let edit = null;
    let stepping = false;
    // Generation counters: quantity changes seen, and the count at the time
    // the request in flight started. A change after that start supersedes it.
    let changes = 0;
    let sentAt = 0;
    // The form's request under way, and the quantities no answer has
    // confirmed: item id => the value and the number of its change.
    let current = null;
    const edits = new Map();
    // The quantities a new section took over, to be sent at its settle.
    let unsent = [];

    // The focus move the next swap of the cart section owes: its answer
    // (`xhr`), the section it replaces and what to look for in the new one.
    let pending = null;

    const identityIn = (line) => identityOf(line, linesOf(line.closest(ROOT) ?? root).indexOf(line));

    const remember = (line, input, control) => {
        line.setAttribute(EDITING, '');
        edit = { itemId: identityIn(line), control, input };
    };

    const onClick = (event) => {
        const button = event.target?.closest?.(STEP);
        const line = button?.closest(LINE);
        const input = line?.querySelector(INPUT);
        // A line whose request runs takes no further step until its answer.
        if (!input || button.disabled || line.getAttribute(BUSY) === 'true') return;
        const rules = qtyRulesOf(input);
        const direction = directionOf(button);
        const current = rules.parse(input.value);
        // An empty or unreadable field restarts from the minimum.
        const next = Number.isFinite(current) ? stepped(rules, current, direction) : rules.min;
        if (!direction || !isAllowed(rules, next)) return;
        input.value = String(next);
        paintButtons(line);
        remember(line, input, String(direction));
        stepping = true;
        try {
            input.dispatchEvent(new Event('change', { bubbles: true }));
        } finally {
            stepping = false;
        }
    };

    const onChange = (event) => {
        const input = event.target;
        if (!input?.matches?.(INPUT)) return;
        const line = input.closest(LINE);
        if (!line) return;
        changes += 1;
        edits.set(identityIn(line), { value: input.value, change: changes });
        paintButtons(line);
        // A change fired by a stepper button is already recorded with its button.
        if (!stepping) remember(line, input, 'input');
    };

    const editedLines = () => root.querySelectorAll(`${LINE}[${EDITING}]`);

    const onBeforeRequest = (event) => {
        if (!event.detail?.elt?.matches?.(FORM)) return;
        const { elt: form, xhr } = event.detail;
        sentAt = changes;
        current = xhr ?? null;
        editedLines().forEach((line) => line.setAttribute(BUSY, 'true'));
        // The events of a form that left the document end at the form.
        form.addEventListener('htmx:afterRequest', (ending) => {
            if (!form.isConnected) onAfterRequest(ending);
        }, { once: true });
    };

    // A request that ends without a swap leaves the lines in the document:
    // a refused one (no 2xx status: error answer, network error, timeout,
    // abort) that no newer change superseded puts the edited fields back to
    // the server's quantity, then the buttons follow the rules again. A line
    // the answer re-rendered is a new element without the editing mark.
    const onAfterRequest = (event) => {
        if (!event.detail?.elt?.matches?.(FORM)) return;
        // The end of a request a newer one already took the place of.
        if (current && event.detail.xhr && event.detail.xhr !== current) return;
        current = null;
        const status = Number(event.detail.xhr?.status) || 0;
        const refused = status < 200 || status >= 300;
        const revert = refused && changes === sentAt;
        if (revert) edits.clear();
        let last = null;
        editedLines().forEach((line) => {
            line.removeAttribute(BUSY);
            const input = line.querySelector(INPUT);
            const confirmed = input?.getAttribute('value');
            if (revert && input && confirmed !== null) {
                input.value = confirmed;
                line.removeAttribute(EDITING);
                if (edit?.input === input) {
                    last = { line, control: edit.control };
                    edit = null;
                }
            }
            paintButtons(line);
        });
        // No swap follows: a focus that was lost is given back here. An
        // engine may leave the focus on a button the restored quantity
        // disables: that focus is lost too.
        const active = root.activeElement;
        if (!last || (active && active !== root.body && active.isConnected && active.disabled !== true)) return;
        const target = findControl(last.line, last.control);
        (target && !target.disabled ? target : last.line.querySelector(INPUT))?.focus({ preventScroll: true });
    };

    // A quantity change (a request of the cart form after an edit): the
    // focus at the time of the swap decides where it goes afterwards. On the
    // stepper it stays on that control, lost it returns to the control last
    // used, elsewhere in the cart it goes to the line's
    // field, outside the cart it is left alone.
    const captureEdit = () => {
        const active = root.activeElement;
        const lost = !active || active === root.body || !active.isConnected;
        if (!lost) {
            const line = active.closest?.(LINE);
            if (line && identityIn(line) === edit.itemId && controlOf(active)) {
                edit.control = controlOf(active);
            } else if (active.closest?.(ROOT)) {
                edit.control = 'input';
            } else {
                edit = null;
                return null;
            }
        }
        return { itemId: edit.itemId, control: edit.control };
    };

    // Any other request: the focused control of the section or, with the
    // focus nowhere (a click that focuses nothing, a confirmation dialog
    // that gave it back to nobody), the control that sent the request.
    const captureControl = (section, asker) => {
        const active = root.activeElement;
        const lost = !active || active === root.body || !active.isConnected;
        let control = lost ? asker : active;
        if (!(control instanceof Element) || !section.contains(control)) return null;
        // A gift message form is empty and sits apart: its fields name it.
        if (control.localName === 'form' && control.id) {
            control = section.querySelector(`[form="${escapeValue(control.id)}"]`) ?? control;
        }
        if (control.closest(ESTIMATE_FORM)) return null;
        const gift = control.closest(`[${GIFT}]`);
        if (gift) return { gift: gift.getAttribute(GIFT) };
        if (!control.matches(FOCUSABLE_SELECTOR)) return null;
        const hook = hookOf(control);
        if (!hook) return null;
        const line = control.closest(LINE);
        if (!line) return { hook };
        const index = linesOf(section).indexOf(line);
        return { itemId: identityOf(line, index), index, hook };
    };

    const onBeforeSwap = (event) => {
        const detail = event.detail ?? {};
        const section = detail.target;
        if (!(section instanceof Element) || !section.matches(ROOT)) return;
        const asker = detail.requestConfig?.elt ?? null;
        // The form's own answer knows every quantity it was sent.
        if (current && detail.xhr === current) {
            edits.forEach(({ change }, itemId) => { if (change <= sentAt) edits.delete(itemId); });
            current = null;
        }
        const capture = edit && asker?.matches?.(FORM) ? captureEdit() : captureControl(section, asker);
        pending = capture ? { ...capture, xhr: detail.xhr, section } : null;
    };

    // A new section: the quantities its answer does not know are put back
    // before the page is painted. htmx reads the section only at its settle,
    // so what has to be sent waits for it.
    const onAfterSwap = (event) => {
        const section = event.target;
        if (!section?.matches?.(ROOT) || edits.size === 0) return;
        unsent = [];
        const lines = linesOf(section);
        edits.forEach(({ value, change }, itemId) => {
            const line = lines.find((item, index) => identityOf(item, index) === itemId);
            const input = line?.querySelector(INPUT);
            if (!input) {
                edits.delete(itemId);
                return;
            }
            input.value = value;
            line.setAttribute(EDITING, '');
            if (edit?.itemId === itemId) edit.input = input;
            if (change <= sentAt) line.setAttribute(BUSY, 'true');
            else unsent.push(input);
            paintButtons(line);
        });
    };

    const targetsOf = (capture, section) => {
        const heading = () => section.querySelector(HEADING) ?? root.querySelector(HEADING);
        if (capture.control) {
            const line = linesOf(section).find((item, index) => identityOf(item, index) === capture.itemId);
            const target = line ? findControl(line, capture.control) : null;
            return [target && !target.disabled ? target : line?.querySelector(INPUT)];
        }
        if (capture.gift !== undefined) {
            return [() => section.querySelector(`[${GIFT}="${escapeValue(capture.gift)}"] > summary`), heading];
        }
        if (capture.index === undefined) return [() => section.querySelector(capture.hook), heading];
        const lines = linesOf(section);
        return [
            () => controlIn(lines.find((item, index) => identityOf(item, index) === capture.itemId), capture.hook),
            () => controlIn(lines[capture.index], capture.hook),
            () => (capture.index > 0 ? controlIn(lines[capture.index - 1], capture.hook) : null),
            heading,
        ];
    };

    // The settle of a new section: an edit whose line it replaced is done,
    // and the focus move of the same answer is made.
    const onAfterSettle = (event) => {
        const section = event.target;
        if (!section?.matches?.(ROOT)) return;
        if (edit && !edit.input.isConnected) edit = null;
        const again = unsent.filter((input) => section.contains(input));
        unsent = [];
        stepping = true;
        try {
            again.forEach((input) => input.dispatchEvent(new Event('change', { bubbles: true })));
        } finally {
            stepping = false;
        }
        if (!pending || section === pending.section || (event.detail?.xhr ?? null) !== (pending.xhr ?? null)) return;
        const capture = pending;
        pending = null;
        restoreLostFocus(targetsOf(capture, section));
    };

    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    root.addEventListener('htmx:beforeRequest', onBeforeRequest);
    root.addEventListener('htmx:afterRequest', onAfterRequest);
    root.addEventListener('htmx:beforeSwap', onBeforeSwap);
    root.addEventListener('htmx:afterSwap', onAfterSwap);
    root.addEventListener('htmx:afterSettle', onAfterSettle);
    const removeQueue = installCartQueue(root);
    const removeSignal = installCartChangeSignal(root);

    return () => {
        removeSignal();
        removeQueue();
        root.removeEventListener('click', onClick);
        root.removeEventListener('change', onChange);
        root.removeEventListener('htmx:beforeRequest', onBeforeRequest);
        root.removeEventListener('htmx:afterRequest', onAfterRequest);
        root.removeEventListener('htmx:beforeSwap', onBeforeSwap);
        root.removeEventListener('htmx:afterSwap', onAfterSwap);
        root.removeEventListener('htmx:afterSettle', onAfterSettle);
    };
}
