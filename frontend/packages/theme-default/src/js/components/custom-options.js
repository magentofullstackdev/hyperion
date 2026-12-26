// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { LitElement, nothing } from 'lit';
import { RequiredOptions } from '../lib/required-options.js';

const PRICED_SELECTOR = '[data-price]';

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
 * for radio buttons, checkboxes and the controls of one fieldset), tied with
 * `aria-describedby`; the first one takes the focus and nothing is sent. A
 * control that is filled in loses the state at once. The focus is left alone
 * when another check (the swatches) already stopped the request, and one
 * field takes it when `<hyperion-bundle-options>` refuses the same form: the
 * first in the page. The same check answers `hyperion:product-form-check`,
 * the cancelable event an express button dispatches on the form before it
 * posts it (`productFormProblem()` of `lib/express-context.js`): a refusal
 * cancels it, so the wallet does not open. The check lives in
 * `lib/required-options.js`.
 *
 * Light DOM contract: the element sits inside the product form; every
 * priced control (an input, or an option of a select) carries `data-price`;
 * required controls carry `required`. A set of checkboxes that needs at least
 * one tick carries `data-hyperion-required-group` on the element around the
 * boxes, and no `required` on a box, which would ask for that very box.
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
 *         <fieldset data-hyperion-required-group>
 *             <legend>Extras</legend>
 *             <label><input type="checkbox" name="options[2][]" value="3" data-price="2"> Gift box</label>
 *             <label><input type="checkbox" name="options[2][]" value="4" data-price="1"> Card</label>
 *         </fieldset>
 *     </hyperion-custom-options>
 * </form>
 */
export class HyperionCustomOptions extends LitElement {
    constructor() {
        super();
        this._onChange = this._onChange.bind(this);
        this._onSwatchChange = this._onSwatchChange.bind(this);
        this._required = new RequiredOptions(this);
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
        this._required.connect();
        if (this._optionsTotal() !== 0) {
            this._update();
        }
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.removeEventListener('change', this._onChange);
        this.removeEventListener('input', this._onChange);
        document.removeEventListener('hyperion-swatch-change', this._onSwatchChange);
        this._required.disconnect();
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
        this._required.recheck(event?.target);
    }

    /**
     * Whether every required option has an answer. Every empty one is shown
     * invalid; with `focus`, the first one takes the focus.
     *
     * @returns {boolean}
     */
    validate({ focus = true } = {}) {
        const first = this._required.mark();
        if (first && focus) first.focus();
        return first === null;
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
