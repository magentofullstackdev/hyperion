// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import guestFixture from '../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import { setCheckoutConfig } from '../../bootstrap-config.js';
import type { CheckoutConfig } from '../../types/config.js';
import { declaredFields } from '../../utils/address-validation.js';
import { resetCaptchaStateForTests } from '../captcha-state.js';
import { createStore, setStoreForTests, type Store } from '../index.js';
import { createSelectors, expectedAgreements } from '../selectors.js';

const FLATRATE = { carrier_code: 'flatrate', method_code: 'flatrate' };

/** A guest checkout with nothing missing: Place Order is open. */
function completeStore(): Store {
    const config = guestFixture as unknown as CheckoutConfig;
    const store = createStore();
    setStoreForTests(store);
    store.maskedQuoteId.set('masked-1');
    store.email.set('ok@example.com');
    store.shippingAddress.set({
        firstname: 'Veronica',
        lastname: 'Costello',
        street: ['Via Roma 1'],
        city: 'Milano',
        postcode: '20121',
        country_id: 'IT',
        telephone: '+39 02 1234567',
    });
    store.availableShippingMethods.set([{
        ...FLATRATE,
        carrier_title: 'Flat Rate',
        method_title: 'Fixed',
        amount: 5,
        base_amount: 5,
        available: true,
        error_message: '',
        price_excl_tax: 5,
        price_incl_tax: 5,
    }]);
    store.selectedShippingMethod.set(FLATRATE);
    store.appliedShippingMethod.set(FLATRATE);
    store.availablePaymentMethods.set([{ code: 'checkmo', title: 'Check / Money order' }]);
    store.selectedPaymentMethod.set('checkmo');
    store.totals.set(config.totalsData);
    return store;
}

describe('canPlaceOrder latch', () => {
    let store: Store;
    let selectors: ReturnType<typeof createSelectors>;

    beforeEach(() => {
        setCheckoutConfig(guestFixture as unknown as CheckoutConfig);
        resetCaptchaStateForTests();
        expectedAgreements.set([]);
        store = completeStore();
        selectors = createSelectors(store);
    });

    it('is open for a complete checkout with no order under way', () => {
        expect(selectors.canPlaceOrder.get()).toBe(true);
    });

    it('is closed while an order is prepared, sent or placed', () => {
        store.orderOutcome.set('placing');
        expect(selectors.canPlaceOrder.get()).toBe(false);
        store.orderOutcome.set('placed');
        expect(selectors.canPlaceOrder.get()).toBe(false);
    });

    it('is closed while the outcome of an order is unknown, and the gate itself stays open', () => {
        store.orderOutcome.set('unknown');
        expect(selectors.canPlaceOrder.get()).toBe(false);
        expect(selectors.canPlaceOrderIgnoringLatch.get()).toBe(true);
    });

    it('is closed once the customer session ended', () => {
        store.sessionExpired.set(true);
        expect(selectors.canPlaceOrder.get()).toBe(false);
        expect(selectors.canPlaceOrderIgnoringLatch.get()).toBe(true);
    });

    it('is closed once the quote is gone', () => {
        store.quoteGone.set(true);
        expect(selectors.canPlaceOrder.get()).toBe(false);
        expect(selectors.canPlaceOrderIgnoringLatch.get()).toBe(true);
    });
});

describe('the shipping address and rate of an order collected in store', () => {
    const PICKUP = { carrier_code: 'instore', method_code: 'pickup' };
    const STORE_ADDRESS = {
        firstname: 'Anna',
        lastname: 'Rossi',
        street: ['Via Dante 7'],
        city: 'Milano',
        postcode: '20121',
        country_id: 'IT',
        telephone: '0212345678',
    };
    let store: Store;
    let selectors: ReturnType<typeof createSelectors>;

    beforeEach(() => {
        setCheckoutConfig(guestFixture as unknown as CheckoutConfig);
        resetCaptchaStateForTests();
        expectedAgreements.set([]);
        store = completeStore();
        selectors = createSelectors(store);
    });

    afterEach(() => {
        declaredFields.set(null);
    });

    it('reads the effective address: typed address empty, override complete', () => {
        store.shippingAddress.set(null);
        expect(selectors.shippingAddressValid.get()).toBe(false);

        store.shippingAddressOverride.set({ extensionId: 'hyperion_store_pickup', address: STORE_ADDRESS, keepContact: false, separateBilling: true });

        expect(selectors.shippingAddressValid.get()).toBe(true);
    });

    it('does not ask an address that replaces the typed one for the fields the store declares', () => {
        declaredFields.set({ missing: () => ['fiscal_code'], render: () => null, describe: () => null });
        expect(selectors.shippingAddressValid.get()).toBe(false);

        store.shippingAddressOverride.set({ extensionId: 'hyperion_store_pickup', address: STORE_ADDRESS, keepContact: false, separateBilling: true });

        expect(selectors.shippingAddressValid.get()).toBe(true);
    });

    it('still asks an address that replaces the typed one for the built-in fields', () => {
        store.shippingAddressOverride.set({
            extensionId: 'hyperion_store_pickup', address: { ...STORE_ADDRESS, city: '' }, keepContact: false, separateBilling: true,
        });

        expect(selectors.shippingAddressValid.get()).toBe(false);
    });

    it('counts the pickup rate as offered in pickup mode only, although no list shows it', () => {
        store.selectedShippingMethod.set(PICKUP);
        store.appliedShippingMethod.set(PICKUP);
        expect(selectors.shippingReady.get()).toBe(false);

        store.deliveryMode.set('pickup');
        expect(selectors.shippingReady.get()).toBe(true);

        // No rates are read for the store's address: an earlier failure of the list does not count.
        store.estimateState.set('error');
        expect(selectors.shippingReady.get()).toBe(true);
    });

    it('keeps the server confirmation rule in pickup mode', () => {
        store.deliveryMode.set('pickup');
        store.selectedShippingMethod.set(PICKUP);
        expect(selectors.shippingReady.get()).toBe(false);

        store.appliedShippingMethod.set(PICKUP);
        store.shippingDirty.set(true);
        expect(selectors.shippingReady.get()).toBe(false);
    });

    it('does not count another rate missing from the list as offered in pickup mode', () => {
        store.deliveryMode.set('pickup');
        store.selectedShippingMethod.set({ carrier_code: 'tablerate', method_code: 'bestway' });
        store.appliedShippingMethod.set({ carrier_code: 'tablerate', method_code: 'bestway' });

        expect(selectors.shippingReady.get()).toBe(false);
    });
});
