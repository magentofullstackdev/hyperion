// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * <delivery-mode>: "Ship it" or "Pick up in store", above the address step
 * of `<checkout-shipping>`, which imports this chunk and draws the element
 * only when the order can be collected in store (the in-store pickup entry
 * with `options.available`), or when the quote already is.
 *
 * A `fieldset` with its `legend` and two native radios
 * (`name="delivery_mode"`) drawn as two segments; a choice calls
 * `setDeliveryMode()` of the flow actions and leaves the focus on the
 * radio. The pickup segment shows the pickup rate (`options.rate`) as the
 * shipping tax display asks, or "Free". One polite status line, there from
 * the first render, says what comes next after a switch to pickup.
 *
 * Geometry (the same boxes as the server skeleton of the control): the
 * element lays out no box of its own (`<checkout-shipping>` gives it
 * `contents`); its one root is the `fieldset`, 3.5rem high (the two
 * segments share one grid row in two equal columns, `min-h-14`, room for
 * two label lines or a label and the price line, which never wraps) with a
 * 1rem margin below it. Neither the price nor the status line changes it.
 *
 * While the order is collected in store, the express buttons above the
 * checkout (`checkout-top`) are not shown: a wallet's own return path would
 * write a shipping address over the store's. A page that starts in pickup
 * mode gets them hidden from the first byte (`display: none` in the style
 * the server prints, `express/slot.phtml`, marked
 * `data-hyperion-hidden-for-pickup`), so its reload moves nothing. This
 * element hides and marks them the same way on a switch to pickup, and on a
 * switch to delivery shows again only a slot so marked: one that hid itself
 * because none of its buttons can be offered stays hidden.
 */
import { LitElement, html, nothing } from 'lit';
import { state } from 'lit/decorators.js';
import { SignalWatcher } from '@lit-labs/signals';

import { getCheckoutConfig, getPriceFormat } from '../bootstrap-config.js';
import { availableStorePickup, storePickupEntry } from '../store/delivery-mode-actions.js';
import { flowActions } from '../store/flow-actions.js';
import { getStore, type DeliveryMode } from '../store/index.js';
import { formatMoney } from '../utils/currency.js';
import { t } from '../utils/i18n.js';

const EXPRESS_ABOVE_CHECKOUT = 'hyperion-express-slot[placement="checkout-top"]';
/** On a slot hidden for pickup mode, here or by the server: only such a slot is shown again for delivery. */
const HIDDEN_FOR_PICKUP = 'data-hyperion-hidden-for-pickup';

function amount(value: unknown): number {
    const n = typeof value === 'number' ? value : parseFloat(String(value ?? ''));
    return Number.isFinite(n) ? n : 0;
}

/** The pickup rate as the store shows shipping prices; null without a rate. */
export function pickupPriceLabel(rate: unknown): string | null {
    if (rate === null || typeof rate !== 'object' || Array.isArray(rate)) return null;
    const r = rate as Record<string, unknown>;
    const config = getCheckoutConfig();
    const format = getPriceFormat();
    const incl = amount(r.price_incl_tax ?? r.amount);
    const excl = amount(r.price_excl_tax ?? r.amount);
    if (config.isDisplayShippingBothPrices && incl !== excl) {
        return t('Hyperion_Checkout::shipping_price_both', { excl: formatMoney(excl, format), incl: formatMoney(incl, format) });
    }
    const price = config.isDisplayShippingPriceExclTax ? excl : incl;
    return price === 0 ? t('Hyperion_Checkout::shipping_free') : formatMoney(price, format);
}

export class DeliveryModeControl extends SignalWatcher(LitElement) {
    /** The text of the status line; empty until a switch to pickup. */
    @state() private _status = '';

    public override createRenderRoot(): HTMLElement { return this; }

    public override render(): unknown {
        const store = getStore();
        const mode = store.deliveryMode.get();
        const busy = store.isPlacingOrder.get();
        const price = pickupPriceLabel(storePickupEntry()?.options?.rate);
        // A quote collected in store keeps its segment even when the store
        // can no longer serve the cart: only the way back is offered then.
        const pickupClosed = availableStorePickup() === null && mode !== 'pickup';
        return html`
            <fieldset class="m-0 mb-4 min-w-0 border-0 p-0" data-delivery-mode>
                <legend class="sr-only">${t('Hyperion_Checkout::delivery_mode_legend')}</legend>
                <div class="grid grid-cols-2 gap-2">
                    ${this._segment('ship', mode === 'ship', busy, t('Hyperion_Checkout::delivery_mode_ship'), null)}
                    ${this._segment('pickup', mode === 'pickup', busy || pickupClosed, t('Hyperion_Checkout::delivery_mode_pickup'), price)}
                </div>
                <p class="sr-only" role="status" data-delivery-mode-status>${this._status}</p>
            </fieldset>
        `;
    }

    protected override updated(): void {
        const pickup = getStore().deliveryMode.get() === 'pickup';
        // A slot that hid itself (none of its buttons can be offered) stays hidden.
        for (const slot of document.querySelectorAll<HTMLElement>(EXPRESS_ABOVE_CHECKOUT)) {
            if (pickup && slot.style.display !== 'none') {
                slot.style.display = 'none';
                slot.setAttribute(HIDDEN_FOR_PICKUP, '');
            } else if (!pickup && slot.hasAttribute(HIDDEN_FOR_PICKUP)) {
                slot.removeAttribute(HIDDEN_FOR_PICKUP);
                slot.style.display = '';
            }
        }
    }

    private _segment(value: DeliveryMode, checked: boolean, disabled: boolean, label: string, price: string | null): unknown {
        return html`
            <label class="flex min-h-14 min-w-0 items-center gap-2 rounded-control border px-3 py-2 ${checked ? 'border-accent bg-accent/5' : 'border-subtle bg-surface hover:border-accent'} ${disabled ? 'cursor-default' : 'cursor-pointer'}"
                   data-delivery-mode-option=${value}>
                <input type="radio"
                       name="delivery_mode"
                       value=${value}
                       class="h-4 w-4 shrink-0 text-accent focus:ring-2 focus:ring-accent"
                       .checked=${checked}
                       ?disabled=${disabled}
                       @change=${this._onChange} />
                <span class="flex min-w-0 flex-col">
                    <span class="text-sm font-medium leading-5 text-heading">${label}</span>
                    ${price === null
                        ? nothing
                        : html`<span class="truncate text-xs leading-4 text-heading" data-delivery-mode-price>${price}</span>`}
                </span>
            </label>
        `;
    }

    private _onChange(e: Event): void {
        const input = e.target as HTMLInputElement;
        if (!input.checked) return;
        const mode: DeliveryMode = input.value === 'pickup' ? 'pickup' : 'ship';
        this._status = mode === 'pickup' ? t('Hyperion_Checkout::delivery_mode_pickup_selected') : '';
        void flowActions().setDeliveryMode(mode);
    }
}

if (!customElements.get('delivery-mode')) {
    customElements.define('delivery-mode', DeliveryModeControl);
}

declare global {
    interface HTMLElementTagNameMap { 'delivery-mode': DeliveryModeControl; }
}
