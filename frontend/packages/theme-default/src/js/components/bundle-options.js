// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { LitElement, nothing } from 'lit';
import { RequiredOptions } from '../lib/required-options.js';

const TOTAL_SELECTOR = '[data-hyperion-bundle-total]';
const SUMMARY_SELECTOR = '[data-hyperion-bundle-summary-list]';

/**
 * Keeps the "Price as configured" total and the "Your Customization" list
 * (quantity x selection) of the bundle option form up to date whenever a
 * selection or a quantity changes. The template prints the lines of the
 * initial selection with the same markup, so the upgrade does not move the
 * layout. The form posts the same fields with or without it.
 *
 * Required options are checked before the add to cart request leaves, the way
 * `<hyperion-custom-options>` does it (`lib/required-options.js`): an empty
 * one gets `aria-invalid="true"` and the `required-message` sentence after its
 * choices, tied with `aria-describedby`, the first one in the page takes the
 * focus and nothing is sent. A choice clears the state at once. An express
 * button gets the same answer to `hyperion:product-form-check`.
 *
 * Light DOM contract: every option is a `[data-hyperion-bundle-option="<id>"]`
 * fieldset; each selection (a checked input or a selected option) carries
 * `data-price` (the price of its default quantity), `data-qty` (that default
 * quantity) and `data-name`. A quantity input
 * `[data-hyperion-bundle-qty="<id>"]` scales the selections of its option,
 * unless the fieldset carries `data-hyperion-bundle-can-change-qty="0"`. The
 * total is written into `[data-hyperion-bundle-total]`, the lines into
 * `[data-hyperion-bundle-summary-list]`. The select or the radio buttons of a
 * required option carry `required`; the fieldset of a required checkbox option
 * carries `data-hyperion-required-group` instead (one ticked box answers it).
 *
 * @summary Running total and required check of the bundle product options.
 *
 * @attr data-base-price - Starting amount of a fixed-price bundle; 0 when absent.
 * @attr data-currency - ISO 4217 code for `Intl.NumberFormat`; without it the amounts get two decimals and no symbol.
 * @attr data-locale - BCP 47 locale for `Intl.NumberFormat`.
 * @attr required-message - Sentence shown under an empty required option (translated); the browser's validation message when absent.
 *
 * @example
 * <hyperion-bundle-options data-currency="USD" data-locale="en-US" data-base-price="0"
 *         required-message="This is a required field.">
 *     <fieldset data-hyperion-bundle-option="1" data-hyperion-bundle-can-change-qty="1">
 *         <label><input type="radio" name="bundle_option[1]" value="2" data-price="15" data-qty="1" data-name="Sprite Yoga Strap" required checked> Sprite Yoga Strap</label>
 *         <input type="number" name="bundle_option_qty[1]" value="1" data-hyperion-bundle-qty="1">
 *     </fieldset>
 *     <ul data-hyperion-bundle-summary-list aria-live="polite"></ul>
 *     <strong data-hyperion-bundle-total aria-live="polite">$15.00</strong>
 * </hyperion-bundle-options>
 */
export class HyperionBundleOptions extends LitElement {
    constructor() {
        super();
        this._onChange = this._onChange.bind(this);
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
        this.addEventListener('change', this._onChange);
        this.addEventListener('input', this._onChange);
        this._required.connect();
        this._formatter = this._buildFormatter();
        this._update();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.removeEventListener('change', this._onChange);
        this.removeEventListener('input', this._onChange);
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
        this._required.recheck(event.target);
    }

    /** The chosen selections: `{ name, qty, price }` per line, and the total. */
    getConfiguration() {
        let total = parseFloat(this.getAttribute('data-base-price') || '0') || 0;
        const lines = [];
        for (const fieldset of this.querySelectorAll('[data-hyperion-bundle-option]')) {
            const optionId = fieldset.getAttribute('data-hyperion-bundle-option');
            const canChange = fieldset.getAttribute('data-hyperion-bundle-can-change-qty') !== '0';
            const qtyInput = canChange ? fieldset.querySelector(`[data-hyperion-bundle-qty="${optionId}"]`) : null;
            const qtyOverride = qtyInput ? parseFloat(qtyInput.value) : NaN;
            const chosen = fieldset.querySelectorAll('input:checked, option:checked');
            for (const el of chosen) {
                if (!el.value) continue;
                const price = parseFloat(el.getAttribute('data-price') || '0') || 0;
                const baseQty = parseFloat(el.getAttribute('data-qty') || '1') || 1;
                // data-price already includes the selection's default quantity;
                // scale it when the shopper changed the quantity.
                const qty = Number.isFinite(qtyOverride) && qtyOverride > 0 ? qtyOverride : baseQty;
                const linePrice = price * (qty / baseQty);
                total += linePrice;
                const label = el.getAttribute('data-name')
                    || (el.tagName === 'OPTION'
                        ? el.textContent
                        : el.closest('label')?.querySelector('span')?.textContent || el.value);
                lines.push({ name: String(label || '').replace(/\s+/g, ' ').trim(), qty, price: linePrice });
            }
        }
        return { total, lines };
    }

    _update() {
        const target = this.querySelector(TOTAL_SELECTOR);
        if (!target || !this._formatter) return;
        const { total, lines } = this.getConfiguration();
        target.textContent = this._formatter.format(total);
        const list = this.querySelector(SUMMARY_SELECTOR);
        if (list) {
            list.replaceChildren(...lines.map((line) => {
                const item = document.createElement('li');
                item.className = 'flex items-center justify-between gap-3';
                const name = document.createElement('span');
                name.textContent = `${line.qty} x ${line.name}`;
                const price = document.createElement('span');
                price.className = 'text-muted';
                price.textContent = this._formatter.format(line.price);
                item.append(name, price);
                return item;
            }));
        }
    }
}
