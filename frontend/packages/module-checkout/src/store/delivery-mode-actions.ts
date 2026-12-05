// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The delivery mode: an order delivered to the shopper (`ship`) or
 * collected in store (`pickup`).
 *
 * A shipping extension is active only while its `match` fits the SELECTED
 * rate, and the in-store pickup rate is never a row of the rate list
 * (`isPickupRate()`). So the mode selects it: `setDeliveryMode('pickup')`
 * parks the delivery step (the typed address, the saved address id, the
 * rate, the "same as shipping" choice) and selects the pickup rate, which
 * activates the in-store pickup entry (`kit` `store-pickup`); its element
 * takes the address step and talks to the checkout through the shipping
 * extension events like any other. `setDeliveryMode('ship')` puts the parked
 * step back, the entry deactivates (the host drops its address and its
 * contribution) and the rates of the delivery address are asked, whose save
 * makes the quote a delivery quote again. The value the entry reported stays
 * with the host, so a second visit to pickup mode shows the store chosen
 * before.
 *
 * While the order is collected in store there is nothing to estimate (the
 * rate is the entry's `options.rate`, the address the store's), so the flow
 * actions ask no rates, the selection counts as offered though no list
 * shows it (`isPickupSelection()`), and the payment methods the entry lists
 * in `options.blockedPaymentMethods` are not offered (`applyDeliveryMode()`).
 *
 * Core refuses an order or a shipping save whose store no longer fits the
 * quote with one of two messages (`refusesPickupLocation()` of the error
 * taxonomy, re-exported here for the flow actions): the entry's
 * value then goes to null (`forgetPickupLocation()`), and its element asks
 * for another store.
 */
import type { ShippingExtensionConfig } from '../../extension-api.js';
import { peekCheckoutConfig } from '../bootstrap-config.js';
import { shippingExtensionView } from '../components/shipping-extension-view.js';
import type { CheckoutConfig } from '../types/config.js';
import type { SelectedShippingMethod } from '../types/shipping.js';
import { deliveryModeHiddenMethods } from '../utils/payment-offer.js';
import type { DeliveryMode, Store } from './index.js';

export const PICKUP_RATE: SelectedShippingMethod = Object.freeze({ carrier_code: 'instore', method_code: 'pickup' });

/** True for the in-store pickup rate, which the rate list never shows. */
export function isPickupRate(rate: { readonly carrier_code: string; readonly method_code?: string | null } | null | undefined): boolean {
    return rate !== null && rate !== undefined && rate.carrier_code === PICKUP_RATE.carrier_code && rate.method_code === PICKUP_RATE.method_code;
}

/** The in-store pickup entry of the page, whether the order can be collected now or not; null without one. */
export function storePickupEntry(config: CheckoutConfig | null = peekCheckoutConfig()): ShippingExtensionConfig | null {
    const list: unknown = config?.hyperion?.shippingExtensions;
    if (!Array.isArray(list)) return null;
    return (list as ShippingExtensionConfig[]).find((entry) => entry !== null && typeof entry === 'object' && entry.kit === 'store-pickup') ?? null;
}

/** The in-store pickup entry when the order can be collected in store (`options.available`); null otherwise. */
export function availableStorePickup(config: CheckoutConfig | null = peekCheckoutConfig()): ShippingExtensionConfig | null {
    const entry = storePickupEntry(config);
    return entry !== null && entry.options?.available === true ? entry : null;
}

/** The quote is collected in store: its rate is the pickup rate and the entry holds the store it was saved with. */
export function isPickupQuote(config: CheckoutConfig): boolean {
    const entry = storePickupEntry(config);
    return entry !== null && entry.value !== null && entry.value !== undefined && isPickupRate(config.selectedShippingMethod ?? null);
}

/** Reads signals. */
export function isPickupMode(store: Store): boolean {
    return store.deliveryMode.get() === 'pickup';
}

/**
 * The exception of the "offered" test: in pickup mode the pickup rate is the
 * selection, offered by the entry's `options.rate` and listed nowhere.
 * Reads signals.
 */
export function isPickupSelection(store: Store, selected: SelectedShippingMethod | null): boolean {
    return isPickupMode(store) && isPickupRate(selected);
}

/** The delivery mode and the payment methods it hides, set together. */
export function applyDeliveryMode(store: Store, mode: DeliveryMode, config: CheckoutConfig | null = peekCheckoutConfig()): void {
    store.deliveryMode.set(mode);
    const blocked: unknown = mode === 'pickup' ? storePickupEntry(config)?.options?.blockedPaymentMethods : null;
    deliveryModeHiddenMethods.set(Array.isArray(blocked) ? blocked.filter((code): code is string => typeof code === 'string') : []);
}

export interface DeliveryModeDeps {
    readonly store: Store;
    /** An order is being placed or exists: nothing changes. */
    isOrdering(): boolean;
    /** The quote no longer carries the delivery step: Place Order closes, the rates on their way are dropped. */
    invalidateShipping(): void;
    invalidateBillingSync(): void;
    /** The payment selection after the methods offered changed. */
    reconcilePayment(): void;
    /** Ask the rates of the shipping address now; resolves once the save they lead to is answered. */
    estimateShippingNow(): Promise<void>;
}

export interface DeliveryModeActions {
    /** Deliver the order (`ship`) or collect it in store (`pickup`). */
    setDeliveryMode(mode: DeliveryMode): Promise<void>;
    /** Core refused the store of the quote: the entry's value goes to null and its element asks for another store. */
    forgetPickupLocation(): void;
}

export function createDeliveryModeActions(deps: DeliveryModeDeps): DeliveryModeActions {
    const { store } = deps;

    function toPickup(): void {
        if (availableStorePickup() === null) return;
        store.parkedDelivery.set({
            address: store.shippingAddress.get(),
            addressId: store.selectedShippingAddressId.get(),
            method: store.selectedShippingMethod.get(),
            billingSame: store.billingSameAsShipping.get(),
        });
        applyDeliveryMode(store, 'pickup');
        deps.invalidateShipping();
        // The store's address is not the shopper's: the billing address is
        // entered on its own.
        store.billingSameAsShipping.set(false);
        deps.invalidateBillingSync();
        deps.reconcilePayment();
        store.selectedShippingMethod.set(PICKUP_RATE);
    }

    async function toShip(): Promise<void> {
        const parked = store.parkedDelivery.get();
        applyDeliveryMode(store, 'ship');
        store.parkedDelivery.set(null);
        if (parked !== null) {
            store.shippingAddress.set(parked.address);
            store.selectedShippingAddressId.set(parked.addressId);
            store.billingSameAsShipping.set(parked.billingSame);
        }
        deps.invalidateBillingSync();
        deps.invalidateShipping();
        store.selectedShippingMethod.set(parked?.method ?? null);
        deps.reconcilePayment();
        // The entry no longer matches the selection: the host drops its
        // address and its contribution now, so the rates and the save below
        // are those of the delivery address.
        shippingExtensionView.get()?.sync?.();
        // A restored address that is not complete is not saved: Place Order
        // stays closed by the address, and the quote stays a pickup quote on
        // the server until the address is completed (a reload meanwhile
        // starts in pickup mode again).
        await deps.estimateShippingNow();
    }

    return {
        setDeliveryMode: async (mode) => {
            if (mode === store.deliveryMode.get() || store.isVirtual.get() || deps.isOrdering()) return;
            if (mode === 'pickup') toPickup();
            else await toShip();
        },
        forgetPickupLocation: () => {
            const entry = storePickupEntry();
            if (entry !== null) shippingExtensionView.get()?.clearValue?.(entry.id);
        },
    };
}
