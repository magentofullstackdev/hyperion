// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { LitElement, nothing } from 'lit';

const PRICED_SELECTOR = '[data-price]';
const REQUIRED_SELECTOR = 'input[required], select[required], textarea[required]';
const HTMX_FORM = '[hx-post], [data-hx-post]';
const ERROR_ATTRIBUTE = 'data-hyperion-option-error';
const PRODUCT_FORM_CHECK = 'hyperion:product-form-check';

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

/**
 * Live price of the customizable options of the product page. The options
 * are server-rendered (`Magento_Catalog::product/view/options.phtml` and
 * `options/type/*.phtml`); this element adds the chosen ones to the base
 * price and mirrors the total into the product price element. Purely
 * cosmetic: the form posts the same fields with or without it.
 *
 * A configurable product changes its base price when a variant is picked:
 * `<hyperion-swatches>` announces it with `hyperion-swatch-change` and
 * rewrites the price element, so the total is applied again after it.
 *
 * Required options are checked before the add to cart request leaves (the
 * form is `novalidate`, so the browser does not): at the htmx request of the
 * form (`htmx:configRequest`) or, for a form htmx does not drive, at its
 * submit. Each empty required control gets `aria-invalid="true"` and the
 * `required-message` sentence in a line after the control (after the group
 * for radio buttons and the controls of one fieldset), tied with
 * `aria-describedby`; the first one takes the focus and nothing is sent. A
 * control that is filled in loses the state at once. The focus is left alone
 * when another check (the swatches) already stopped the request. The same
 * validation answers `hyperion:product-form-check`, the cancelable event an
 * express button dispatches on the form before it posts it
 * (`productFormProblem()` of `lib/express-context.js`): a refusal cancels
 * it, so the wallet does not open.
 *
 * Light DOM contract: the element sits inside the product form; every
 * priced control (an input, or an option of a select) carries `data-price`;
 * required controls carry `required`.
 *
 * @summary Live price and required check of the product custom options.
 *
 * @attr data-base-price - Final price of the product before options.
 * @attr data-currency - ISO 4217 code for `Intl.NumberFormat`.
 * @attr data-locale - BCP 47 locale for `Intl.NumberFormat`.
 * @attr data-price-target - Selector of the element that shows the product price.
 * @attr required-message - Sentence shown under an empty required option (translated); the browser's validation message when absent.
 *
 * @example
 * <form id="product_addtocart_form" novalidate>
 *     <hyperion-custom-options class="block space-y-5" data-base-price="45" data-currency="USD"
 *         data-locale="en-US" data-price-target="#hyperion-product-price"
 *         required-message="This is a required field.">
 *         <label for="options_1_text">Engraving</label>
 *         <input type="text" id="options_1_text" name="options[1]" data-price="5" required>
 *     </hyperion-custom-options>
 * </form>
 */
export class HyperionCustomOptions extends LitElement {
    constructor() {
        super();
        this._onChange = this._onChange.bind(this);
        this._onSwatchChange = this._onSwatchChange.bind(this);
        this._onSubmit = this._onSubmit.bind(this);
        this._onConfigRequest = this._onConfigRequest.bind(this);
        // Group element -> its message line, for every group shown invalid.
        this._errors = new Map();
        this._form = null;
    }

    createRenderRoot() {
        return this;
    }

    render() {
        return nothing;
    }

    connectedCallback() {
        super.connectedCallback();
        this._basePrice = parseFloat(this.getAttribute('data-base-price') || '0') || 0;
        this._formatter = this._buildFormatter();
        this.addEventListener('change', this._onChange);
        this.addEventListener('input', this._onChange);
        document.addEventListener('hyperion-swatch-change', this._onSwatchChange);
        this._form = this.closest('form');
        this._form?.addEventListener('submit', this._onSubmit);
        this._form?.addEventListener('htmx:configRequest', this._onConfigRequest);
        this._form?.addEventListener(PRODUCT_FORM_CHECK, this._onConfigRequest);
        if (this._optionsTotal() !== 0) {
            this._update();
        }
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.removeEventListener('change', this._onChange);
        this.removeEventListener('input', this._onChange);
        document.removeEventListener('hyperion-swatch-change', this._onSwatchChange);
        this._form?.removeEventListener('submit', this._onSubmit);
        this._form?.removeEventListener('htmx:configRequest', this._onConfigRequest);
        this._form?.removeEventListener(PRODUCT_FORM_CHECK, this._onConfigRequest);
        this._form = null;
    }

    _buildFormatter() {
        const currency = this.getAttribute('data-currency') || '';
        const locale = this.getAttribute('data-locale') || undefined;
        try {
            return currency
                ? new Intl.NumberFormat(locale, { style: 'currency', currency })
                : new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        } catch (_e) {
            return null;
        }
    }

    _onChange(event) {
        this._update();
        this._recheck(event?.target);
    }

    // --- Required options -------------------------------------------------

    _onSubmit(event) {
        if (event.target !== this._form) return;
        // htmx sends the request itself: its configRequest is checked below.
        if (window.htmx && this._form.matches(HTMX_FORM)) return;
        // The swatches check the submit on the document in the capture phase,
        // before this listener: the focus stays where a refusal of theirs put it.
        if (!this.validate({ focus: !event.defaultPrevented })) event.preventDefault();
    }

    // The htmx request of the form and the check of an express button. Both
    // events start on the form and this listener is on the form, so it runs
    // before the checks that listen on the document (swatches, grouped
    // quantities): the event is never canceled yet here and the focus guard
    // only matters for the plain form submit above. It stays for a listener
    // a child theme adds on the form before this element connects.
    _onConfigRequest(event) {
        if (event.target !== this._form) return;
        if (!this.validate({ focus: !event.defaultPrevented })) event.preventDefault();
    }

    /**
     * The required groups of the options: the radio buttons of one name, or
     * the required controls of one fieldset, or a single control. The group
     * element carries the message line (appended to a fieldset, after a
     * single control).
     */
    _requiredGroups() {
        const groups = new Map();
        for (const control of this.querySelectorAll(REQUIRED_SELECTOR)) {
            if (control.disabled) continue;
            const fieldset = control.closest('fieldset');
            let key = fieldset && this.contains(fieldset) ? fieldset : control;
            if (key === control && control.type === 'radio') {
                key = [...this.querySelectorAll('input[type="radio"]')].find((radio) => radio.name === control.name) ?? control;
            }
            if (!groups.has(key)) groups.set(key, { key, inFieldset: key.tagName === 'FIELDSET', controls: [] });
            groups.get(key).controls.push(control);
        }
        return [...groups.values()];
    }

    // The controls of a group that are missing their answer; radio buttons
    // count as one answer for the group.
    _missing(group) {
        const radios = group.controls.filter((control) => control.type === 'radio');
        const others = group.controls.filter((control) => control.type !== 'radio');
        const missing = others.filter(isEmpty);
        if (radios.length && radios.every(isEmpty)) missing.unshift(...radios);
        return missing;
    }

    /**
     * Whether every required option has an answer. Every empty group is
     * shown invalid; with `focus`, its first empty control takes the focus.
     *
     * @returns {boolean}
     */
    validate({ focus = true } = {}) {
        let first = null;
        for (const group of this._requiredGroups()) {
            const missing = this._missing(group);
            if (missing.length) {
                this._showInvalid(group, missing);
                first ??= missing[0];
            } else {
                this._clearInvalid(group);
            }
        }
        if (first && focus) first.focus();
        return first === null;
    }

    // A change inside a group shown invalid updates it at once.
    _recheck(target) {
        if (!(target instanceof Element) || this._errors.size === 0) return;
        const group = this._requiredGroups().find((g) => g.controls.includes(target));
        if (!group || !this._errors.has(group.key)) return;
        const missing = this._missing(group);
        if (missing.length) this._showInvalid(group, missing);
        else this._clearInvalid(group);
    }

    _showInvalid(group, missing) {
        let line = this._errors.get(group.key) ?? null;
        const text = this.getAttribute('required-message') || missing[0].validationMessage || '';
        if (!line && text) {
            line = document.createElement('p');
            line.id = `hyperion-option-error-${++errorCount}`;
            line.className = 'mt-1 text-sm text-error-strong';
            line.setAttribute(ERROR_ATTRIBUTE, '');
            if (group.inFieldset) group.key.append(line);
            else group.controls[0].after(line);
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

    _onSwatchChange(event) {
        const price = Number(event.detail?.price);
        if (Number.isFinite(price)) {
            this._basePrice = price;
        }
        this._update();
    }

    /** Sum of the prices of the controls the shopper filled in or selected. */
    _optionsTotal() {
        let total = 0;
        // The whole add-to-cart form, not just this element: a product can have
        // customizable options AND priced downloadable links, each in its own
        // wrapper, and the price shown is base + all of them.
        for (const el of (this.closest('form') ?? this).querySelectorAll(PRICED_SELECTOR)) {
            const price = parseFloat(el.getAttribute('data-price') || '0') || 0;
            if (price === 0) continue;
            if (el instanceof HTMLOptionElement) {
                if (el.selected) total += price;
            } else if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
                if (el.checked) total += price;
            } else if (el instanceof HTMLInputElement && el.type === 'file') {
                if (el.files && el.files.length > 0) total += price;
            } else if (String(el.value || '').trim() !== '') {
                total += price;
            }
        }
        return total;
    }

    _update() {
        const selector = this.getAttribute('data-price-target');
        const target = selector ? document.querySelector(selector) : null;
        if (!target || !this._formatter) return;
        // Server markup keeps the amount in `.price`; after a swatch change
        // the element holds the spans written by <hyperion-swatches>.
        const amountEl = target.querySelector('[data-price-type="finalPrice"] .price')
            || target.querySelector(':scope > span');
        if (!amountEl) return;
        // The price box is a live region: an unchanged amount is not written
        // again, or a swatch pick would read the same price once more.
        const text = this._formatter.format(this._basePrice + this._optionsTotal());
        if (amountEl.textContent !== text) amountEl.textContent = text;
    }
}
