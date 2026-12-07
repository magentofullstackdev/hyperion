// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Derived (computed) signals.
 *
 * `canPlaceOrder` is the gate for the Place Order button.
 * Virtual carts skip shipping checks; non-virtual carts require a
 * chosen shipping method. `canPlaceOrderIgnoringLatch` is the same gate
 * without the "an order is being placed" latch: what the order pipeline
 * evaluates after it took the latch itself.
 *
 * The gates of the checkout's extensions (`extension/gates.ts`) come
 * last, as in `placeOrderBlocker()`.
 *
 * Agreements gate: if `expectedAgreements` is set by bootstrap
 * (from `checkoutConfig.checkoutAgreements`), every non-auto agreement
 * must appear in `acceptedAgreements`. When the admin has no active
 * agreements, `expectedAgreements` stays empty and the check is a
 * no-op.
 */
import { Signal } from 'signal-polyfill';

import { selectedRowKey } from '../components/payment-host/payment-rows.js';
import { rowState } from '../components/payment-host/row-state.js';
import { billingFollowsShipping, effectiveShippingAddress } from '../extension/address-override.js';
import { extensionGateMessage } from '../extension/gates.js';
import type { Address } from '../types/address.js';
import { isAddressComplete, missingReplacementFields } from '../utils/address-validation.js';
import { offeredPaymentMethods } from '../utils/payment-offer.js';
import { EMAIL_SHAPE } from '../validation/rules.js';
import { antiAbuseBlocker } from './anti-abuse.js';
import { isPickupSelection } from './delivery-mode-actions.js';
import type { Store } from './index.js';

/**
 * Whether `address`, the effective shipping address
 * (`effectiveShippingAddress()`), can be sent. An address a shipping
 * extension put in place of the typed one (a pickup point, a store) is the
 * extension's: the fields the store declares on top of the built-in ones
 * (`hyperion.addressFields`) belong to the shopper's own address, so they
 * are neither added to it nor asked of it. Reads signals.
 */
export function isShippingAddressComplete(store: Store, address: Address | null): address is Address {
    if (store.shippingAddressOverride.get() === null) return isAddressComplete(address, undefined, 'shipping');
    return address !== null && missingReplacementFields(address).length === 0;
}

/**
 * The billing address the payment-information request sends, null while it
 * cannot be sent: the one predicate of the Place Order gate
 * (`billingAddressValid`) and of the request builder of the flow actions.
 *
 * Entered on its own (a virtual quote, "same as shipping" off, an override
 * that asks for a separate billing address) it is the billing address,
 * checked for the billing form. Otherwise the effective shipping address
 * doubles as the billing address: the typed one is checked for the shipping
 * form, which carries the billing fields while it doubles as the billing
 * address; an address an extension put in place of the typed one is checked
 * as a replacement (`isShippingAddressComplete()`) AND as a billing address
 * for the billing form, because the server validates the billing copy with
 * the fields the store declares for billing, which a replacement never
 * carries. The way out is "same as shipping" off. Reads signals.
 */
export function paymentBillingAddress(store: Store): Address | null {
    if (!billingFollowsShipping(store) || store.isVirtual.get()) {
        const billing = store.billingAddress.get();
        return isAddressComplete(billing, undefined, 'billing') ? billing : null;
    }
    const effective = effectiveShippingAddress(store);
    if (!isShippingAddressComplete(store, effective)) return null;
    if (store.shippingAddressOverride.get() === null) return effective;
    return isAddressComplete(effective, undefined, 'billing') ? effective : null;
}

/**
 * List of agreement IDs that must be accepted before Place Order
 * unlocks. Populated by bootstrap from `checkoutConfig.checkoutAgreements`
 * (only manual-mode entries). Lives as a module-level signal
 * because it comes from config, not user action.
 */
export const expectedAgreements = new Signal.State<readonly number[]>([]);

export function createSelectors(store: Store): {
    emailValid: Signal.Computed<boolean>;
    shippingAddressValid: Signal.Computed<boolean>;
    billingAddressValid: Signal.Computed<boolean>;
    billingReady: Signal.Computed<boolean>;
    shippingMethodSelected: Signal.Computed<boolean>;
    shippingReady: Signal.Computed<boolean>;
    paymentMethodSelected: Signal.Computed<boolean>;
    paymentMethodReady: Signal.Computed<boolean>;
    agreementsAccepted: Signal.Computed<boolean>;
    canPlaceOrderIgnoringLatch: Signal.Computed<boolean>;
    canPlaceOrder: Signal.Computed<boolean>;
} {
    const emailValid = new Signal.Computed<boolean>(() => {
        return EMAIL_SHAPE.test(store.email.get());
    });

    // The EFFECTIVE address: the one an extension put in place of the typed
    // one (a store to collect the order from) when there is one.
    const shippingAddressValid = new Signal.Computed<boolean>(() => {
        if (store.isVirtual.get()) return true;
        return isShippingAddressComplete(store, effectiveShippingAddress(store));
    });

    const billingAddressValid = new Signal.Computed<boolean>(() => paymentBillingAddress(store) !== null);

    // A billing address entered on its own (virtual quote, or "same as
    // shipping" unchecked) must be on the quote as it stands in the form
    // (`billingSynced`, not `billingDirty`), with no quote write running or
    // waiting.
    const billingReady = new Signal.Computed<boolean>(() => {
        if (store.quoteWritesPending.get() > 0) return false;
        if (billingFollowsShipping(store) && !store.isVirtual.get()) return true;
        return !store.isSavingBilling.get() && store.billingSynced.get() && !store.billingDirty.get();
    });

    const shippingMethodSelected = new Signal.Computed<boolean>(() => {
        if (store.isVirtual.get()) return true;
        return store.selectedShippingMethod.get() !== null;
    });

    // The selection must be one of the rates of the CURRENT address and the
    // server must have confirmed it (`appliedShippingMethod` is set by the
    // last successful shipping-information save). While an estimate, a
    // save or any other quote write is in flight or waiting nothing is
    // known yet, so the gate stays closed.
    const shippingReady = new Signal.Computed<boolean>(() => {
        if (store.isVirtual.get()) return true;
        if (store.quoteWritesPending.get() > 0) return false;
        // The form was edited and no save confirmed the new address yet.
        if (store.shippingDirty.get()) return false;
        if (store.isLoadingShippingMethods.get() || store.isSavingShipping.get()) return false;
        const selected = store.selectedShippingMethod.get();
        // In pickup mode the pickup rate is offered by the in-store pickup
        // entry, never by a list: no rates are read for the store's address.
        const pickup = isPickupSelection(store, selected);
        // The rates of the address could not be read: the list on screen
        // belongs to another address.
        if (!pickup && store.estimateState.get() === 'error') return false;
        if (selected === null) return false;
        const offered = pickup || store.availableShippingMethods.get().some(
            (m) => m.available !== false
                && m.carrier_code === selected.carrier_code
                && m.method_code === selected.method_code
        );
        if (!offered) return false;
        const applied = store.appliedShippingMethod.get();
        return applied !== null
            && applied.carrier_code === selected.carrier_code
            && applied.method_code === selected.method_code;
    });

    // The selection must be one of the methods the quote currently offers:
    // a shipping save or a coupon can drop it (core refuses a method that is
    // not available for the quote).
    const paymentMethodSelected = new Signal.Computed<boolean>(() => {
        const code = store.selectedPaymentMethod.get();
        if (code === null) return false;
        return offeredPaymentMethods(store.availablePaymentMethods.get(), store.totals.get())
            .some((m) => m.code === code);
    });

    // A payment element may hold Place Order back until the shopper finished
    // a step inside it (PayPal authorization, a required field): what its
    // row last reported (`hyperion-payment:valid` / `:invalid`). A row whose
    // element could not be set up or gave up is not ready either.
    const paymentMethodReady = new Signal.Computed<boolean>(() => {
        const code = store.selectedPaymentMethod.get();
        if (code === null) return false;
        const key = selectedRowKey(code);
        const row = key === null ? null : rowState(key);
        return row === null || (row.valid && !row.fatal && row.failure === null);
    });

    const agreementsAccepted = new Signal.Computed<boolean>(() => {
        const expected = expectedAgreements.get();
        if (expected.length === 0) return true;
        const accepted = new Set(store.acceptedAgreements.get());
        return expected.every((id) => accepted.has(id));
    });

    const canPlaceOrderIgnoringLatch = new Signal.Computed<boolean>(() => {
        return (
            emailValid.get() &&
            shippingAddressValid.get() &&
            shippingMethodSelected.get() &&
            shippingReady.get() &&
            billingAddressValid.get() &&
            billingReady.get() &&
            antiAbuseBlocker(store) === null &&
            paymentMethodSelected.get() &&
            paymentMethodReady.get() &&
            agreementsAccepted.get() &&
            store.minimumOrderError.get() === null &&
            !store.isSettlingTotals.get() &&
            store.totals.get() !== null &&
            extensionGateMessage() === null
        );
    });

    // The latch: an order request is being prepared or sent, the order
    // exists or may exist (the quote is being asked, and no press shortens
    // that), or nothing can reach the quote any more (the session ended,
    // the cart is gone). Each of the last three shows its own message and
    // way forward next to the button.
    const canPlaceOrder = new Signal.Computed<boolean>(() => {
        const outcome = store.orderOutcome.get();
        return (
            canPlaceOrderIgnoringLatch.get() &&
            !store.isPlacingOrder.get() &&
            !store.orderPlaced.get() &&
            !store.sessionExpired.get() &&
            !store.quoteGone.get() &&
            outcome === 'none'
        );
    });

    return {
        emailValid,
        shippingAddressValid,
        billingAddressValid,
        billingReady,
        shippingMethodSelected,
        shippingReady,
        paymentMethodSelected,
        paymentMethodReady,
        agreementsAccepted,
        canPlaceOrderIgnoringLatch,
        canPlaceOrder,
    };
}
