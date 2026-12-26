// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The required options of the product form, checked before the add to cart
// request leaves. The form is `novalidate`, so the browser does not check it:
// the elements that hold options (`<hyperion-custom-options>`,
// `<hyperion-bundle-options>`) each own one RequiredOptions, and the checks of
// one form answer together, in the order of the page, so that one field takes
// the focus however many of them refuse and whichever chunk loaded first.
//
// A form is asked at three moments: the htmx request of the form
// (`htmx:configRequest`), the submit of a form htmx does not drive, and
// `hyperion:product-form-check`, the cancelable event an express button
// dispatches on the form before it posts it (`productFormProblem()` of
// lib/express-context.js, which this module must not import: it lives in
// another chunk). A refusal cancels the event, so nothing is sent and the
// wallet does not open.

const REQUIRED = 'input[required], select[required], textarea[required]';
// A set of checkboxes that needs one tick. `required` on a box would ask for
// that very box, so the server marks the element around them instead.
const REQUIRED_GROUP = '[data-hyperion-required-group]';
const HTMX_FORM = '[hx-post], [data-hx-post]';
const ERROR_ATTRIBUTE = 'data-hyperion-option-error';
const FORM_EVENTS = ['submit', 'htmx:configRequest', 'hyperion:product-form-check'];

/** Form -> the checks of the elements inside it. */
const checksOfForm = new WeakMap();
let errorCount = 0;

function addToken(element, name, token) {
    const tokens = (element.getAttribute(name) ?? '').split(/\s+/).filter(Boolean);
    if (!tokens.includes(token)) element.setAttribute(name, [...tokens, token].join(' '));
}

function removeToken(element, name, token) {
    const tokens = (element.getAttribute(name) ?? '').split(/\s+/).filter((t) => t && t !== token);
    if (tokens.length) element.setAttribute(name, tokens.join(' '));
    else element.removeAttribute(name);
}

/** Whether one control holds no answer. */
function isEmpty(control) {
    if (control instanceof HTMLInputElement && (control.type === 'radio' || control.type === 'checkbox')) {
        return !control.checked;
    }
    if (control instanceof HTMLInputElement && control.type === 'file') {
        return !(control.files && control.files.length > 0);
    }
    if (control instanceof HTMLSelectElement) {
        return ![...control.selectedOptions].some((option) => option.value !== '');
    }
    return String(control.value ?? '').trim() === '';
}

const inPageOrder = (a, b) => (a.host.compareDocumentPosition(b.host) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);

// The events start on the form and this listener is on the form, so it runs
// before the checks that listen on the document for the htmx request (swatches,
// grouped quantities). At a plain submit the swatches run first, in the capture
// phase: the focus stays where a refusal of theirs put it.
function onFormEvent(event) {
    const form = event.currentTarget;
    if (event.target !== form) return;
    // htmx sends the request itself: its configRequest is checked.
    if (event.type === 'submit' && window.htmx && form.matches(HTMX_FORM)) return;
    // Every check runs, so that every empty option of the form is marked.
    const [first] = [...(checksOfForm.get(form) ?? [])].sort(inPageOrder)
        .map((check) => check.mark())
        .filter(Boolean);
    if (!first) return;
    if (!event.defaultPrevented) first.focus();
    event.preventDefault();
}

/**
 * The required options inside one element of the product form. Each empty one
 * gets `aria-invalid="true"` and the sentence of the element's
 * `required-message` attribute in a line tied with `aria-describedby`; both go
 * as soon as it is answered (`recheck()`).
 */
export class RequiredOptions {
    /** @param {HTMLElement} host */
    constructor(host) {
        this.host = host;
        // Group element -> its message line, for every group shown invalid.
        this._errors = new Map();
        this._form = null;
    }

    /** Starts to answer for the form around the element. */
    connect() {
        this._form = this.host.closest('form');
        if (!this._form) return;
        const checks = checksOfForm.get(this._form) ?? new Set();
        checksOfForm.set(this._form, checks.add(this));
        // The same listener again is ignored by the browser.
        for (const type of FORM_EVENTS) this._form.addEventListener(type, onFormEvent);
    }

    disconnect() {
        const checks = this._form ? checksOfForm.get(this._form) : null;
        checks?.delete(this);
        if (checks?.size === 0) {
            for (const type of FORM_EVENTS) this._form.removeEventListener(type, onFormEvent);
        }
        this._form = null;
    }

    /**
     * Shows every empty option invalid and clears the answered ones.
     *
     * @returns {HTMLElement|null} the first empty control, null when every
     *     required option has an answer
     */
    mark() {
        let first = null;
        for (const group of this._groups()) {
            const missing = this._missing(group);
            this._show(group, missing);
            first ??= missing[0] ?? null;
        }
        return first;
    }

    /** A change of a control inside a group shown invalid updates it at once. */
    recheck(target) {
        if (!(target instanceof Element) || this._errors.size === 0) return;
        const group = this._groups().find((g) => g.controls.includes(target));
        if (group && this._errors.has(group.key)) this._show(group, this._missing(group));
    }

    /**
     * The required groups in the order of the page: the boxes of a marked
     * group, the required controls of one fieldset, the radio buttons of one
     * name, or a single control.
     */
    _groups() {
        const groups = new Map();
        for (const element of this.host.querySelectorAll(`${REQUIRED_GROUP}, ${REQUIRED}`)) {
            if (element.matches(REQUIRED_GROUP)) {
                const controls = [...element.querySelectorAll('input[type="checkbox"]')].filter((box) => !box.disabled);
                if (controls.length) groups.set(element, { key: element, wraps: true, oneOf: true, controls });
                continue;
            }
            // The mark of a group speaks for all its controls.
            if (element.disabled || element.closest(REQUIRED_GROUP)) continue;
            const fieldset = element.closest('fieldset');
            const wraps = !!fieldset && this.host.contains(fieldset);
            let key = wraps ? fieldset : element;
            if (!wraps && element.type === 'radio') {
                key = [...this.host.querySelectorAll('input[type="radio"]')].find((radio) => radio.name === element.name) ?? element;
            }
            if (!groups.has(key)) groups.set(key, { key, wraps, oneOf: false, controls: [] });
            groups.get(key).controls.push(element);
        }
        return [...groups.values()];
    }

    // The controls of a group that are missing their answer; the boxes of a
    // marked group, and radio buttons, count as one answer.
    _missing({ controls, oneOf }) {
        const single = controls.filter((control) => oneOf || control.type === 'radio');
        const missing = controls.filter((control) => !single.includes(control) && isEmpty(control));
        if (single.length && single.every(isEmpty)) missing.unshift(...single);
        return missing;
    }

    _show(group, missing) {
        if (missing.length) this._showInvalid(group, missing);
        else this._clearInvalid(group);
    }

    _showInvalid(group, missing) {
        let line = this._errors.get(group.key) ?? null;
        const text = this.host.getAttribute('required-message') || missing[0].validationMessage || '';
        if (!line && text) {
            line = document.createElement('p');
            line.id = `hyperion-option-error-${++errorCount}`;
            line.className = 'mt-1 text-sm text-error-strong';
            line.setAttribute(ERROR_ATTRIBUTE, '');
            this._place(line, group);
        }
        if (line) line.textContent = text;
        this._errors.set(group.key, line);
        for (const control of group.controls) {
            const empty = missing.includes(control);
            if (empty) control.setAttribute('aria-invalid', 'true');
            else control.removeAttribute('aria-invalid');
            if (line && empty) addToken(control, 'aria-describedby', line.id);
            else if (line) removeToken(control, 'aria-describedby', line.id);
        }
    }

    // After a single control; inside a group element, after the row of its last
    // control, so that the quantity of a bundle option stays below the line.
    _place(line, group) {
        if (!group.wraps) {
            group.controls[0].after(line);
            return;
        }
        let row = group.controls[group.controls.length - 1];
        while (row.parentElement !== group.key) row = row.parentElement;
        row.after(line);
    }

    _clearInvalid(group) {
        if (!this._errors.has(group.key)) return;
        const line = this._errors.get(group.key);
        this._errors.delete(group.key);
        for (const control of group.controls) {
            control.removeAttribute('aria-invalid');
            if (line) removeToken(control, 'aria-describedby', line.id);
        }
        line?.remove();
    }
}
