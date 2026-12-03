// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * `<hc-store-pickup>`: the element of the `store-pickup` kit, reserved for
 * the in-store pickup module. This element is a placeholder that keeps the
 * kit id resolvable: it takes its properties, renders nothing, reports no
 * value and no validity, so a required entry keeps the shipping save and
 * Place Order closed with the checkout's generic message.
 */
import type {
    ShippingContext,
    ShippingExtensionElement,
    ShippingExtensionValue,
    ShippingMethodSnapshot,
} from '../../../extension-api.js';

export const STORE_PICKUP_TAG = 'hc-store-pickup';

export class StorePickupKit extends HTMLElement implements ShippingExtensionElement {
    public static readonly hyperionApi = '1';

    public context!: ShippingContext;
    public options: Readonly<Record<string, unknown>> = {};
    public method: ShippingMethodSnapshot | null = null;
    public value: ShippingExtensionValue | null = null;
}

if (!customElements.get(STORE_PICKUP_TAG)) customElements.define(STORE_PICKUP_TAG, StorePickupKit);

declare global {
    interface HTMLElementTagNameMap { 'hc-store-pickup': StorePickupKit; }
}
