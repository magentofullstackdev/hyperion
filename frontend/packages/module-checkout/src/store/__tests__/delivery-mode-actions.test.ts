// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

vi.mock('../../api/shipping.js', () => ({
    estimateGuestShippingMethods: vi.fn(),
    estimateCustomerShippingMethods: vi.fn(),
    saveGuestShippingInformation: vi.fn(),
    saveCustomerShippingInformation: vi.fn(),
}));
vi.mock('../../api/payment.js', () => ({
    placeGuestOrder: vi.fn(),
    placeCustomerOrder: vi.fn(),
    setGuestPaymentInformation: vi.fn(),
    setCustomerPaymentInformation: vi.fn(),
    getGuestPaymentInformation: vi.fn(),
    getCustomerPaymentInformation: vi.fn(),
    assignGuestBillingAddress: vi.fn(),
    assignCustomerBillingAddress: vi.fn(),
}));
vi.mock('../../api/coupon.js', () => ({
    applyGuestCoupon: vi.fn(),
    applyCustomerCoupon: vi.fn(),
    removeGuestCoupon: vi.fn(),
    removeCustomerCoupon: vi.fn(),
}));
vi.mock('../../api/cart.js', () => ({
    getGuestTotals: vi.fn(),
    getCustomerTotals: vi.fn(),
    getGuestCartState: vi.fn(),
    getCustomerCartState: vi.fn(),
}));
vi.mock('../../api/gift-message.js', () => ({ saveGuestGiftMessage: vi.fn(), saveCustomerGiftMessage: vi.fn() }));
vi.mock('../../components/recaptcha-client.js', () => ({ executeRecaptcha: vi.fn().mockResolvedValue(null) }));
vi.mock('../../utils/navigate.js', () => ({ navigateTo: vi.fn() }));
vi.mock('../../utils/minimum-order.js', () => ({ minimumOrderError: vi.fn(() => null) }));

import type { ShippingExtensionConfig } from '../../../extension-api.js';
import { PICKUP_LOCATION_REFUSALS, setPhraseTranslations } from '../../api/error-kinds.js';
import { MagentoApiError } from '../../api/errors.js';
import * as couponApi from '../../api/coupon.js';
import * as paymentApi from '../../api/payment.js';
import * as shippingApi from '../../api/shipping.js';
import { setCheckoutConfig } from '../../bootstrap-config.js';
import paymentRenderers from '../../fixtures/payment-renderers.json' with { type: 'json' };
import { shippingExtensionView, type ShippingExtensionView } from '../../components/shipping-extension-view.js';
import { resetGatesForTests } from '../../extension/gates.js';
import { resetFiltersForTests } from '../../extension/request-filters.js';
import type { Address } from '../../types/address.js';
import type { CheckoutConfig } from '../../types/config.js';
import type { PaymentDetails, ShippingInformationRequest, ShippingMethod } from '../../types/shipping.js';
import type { Totals } from '../../types/totals.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import { deliveryModeHiddenMethods } from '../../utils/payment-offer.js';
import { flowActions, initFlowActions, resetFlowActionsForTests } from '../flow-actions.js';
import { resetFlowSelectorsForTests } from '../flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../index.js';
import { stopOrderRecovery } from '../recovery.js';
import { createSelectors } from '../selectors.js';
import { resetAnalyticsForTests } from '../../utils/analytics.js';

const rate = (carrier: string, method: string, amount: number): ShippingMethod => ({
    carrier_code: carrier, method_code: method, carrier_title: carrier, method_title: method,
    amount, base_amount: amount, available: true, error_message: '', price_excl_tax: amount, price_incl_tax: amount,
});

const FLAT = rate('flatrate', 'flatrate', 5);
const TABLE = rate('tablerate', 'bestway', 7);
const FLAT_METHOD = { carrier_code: 'flatrate', method_code: 'flatrate' };
const PICKUP = { carrier_code: 'instore', method_code: 'pickup' };

const TYPED: Address = {
    country_id: 'US', city: 'Calder', firstname: 'Veronica', lastname: 'Costello', telephone: '555',
    postcode: '49628', street: ['1 Typed Street'], region_id: '33', save_in_address_book: false,
};
const SAVED: Address = { ...TYPED, id: '5', street: ['6146 Honey Bluff Parkway'] };
const STORE_ADDRESS: Address = {
    firstname: 'Anna', lastname: 'Rossi', telephone: '0212345678', street: ['Via Dante 7'],
    city: 'Milano', postcode: '20121', country_id: 'IT', region_id: '739', save_in_address_book: false,
};
const BILLING: Address = { ...TYPED, firstname: 'Anna', lastname: 'Rossi', street: ['2 Billing Road'] };

const PAYPAL = { code: 'paypal_express', title: 'PayPal' };
const CHECKMO = { code: 'checkmo', title: 'Check / Money order' };

const details = (): PaymentDetails => ({
    payment_methods: [CHECKMO, PAYPAL],
    totals: {
        grand_total: '57.00', base_grand_total: '57.00', subtotal: '52.00', base_subtotal: '52.00',
        discount_amount: '0', base_discount_amount: '0', subtotal_with_discount: '52.00', subtotal_incl_tax: '52.00',
        shipping_amount: '5', shipping_tax_amount: '0', shipping_incl_tax: '5', shipping_discount_amount: '0',
        tax_amount: '0', coupon_code: null, items_qty: '1', items: [], total_segments: [],
        quote_currency_code: 'USD', base_currency_code: 'USD',
    } as unknown as Totals,
});

const PICKUP_ENTRY: ShippingExtensionConfig = {
    id: 'hyperion_store_pickup',
    match: { carrier: 'instore', method: 'pickup' },
    slot: 'replaces-address',
    tag: null,
    moduleUrl: null,
    kit: 'store-pickup',
    apiVersion: '1',
    required: true,
    sortOrder: 10,
    options: {
        available: true,
        rate: { carrier_code: 'instore', method_code: 'pickup', carrier_title: 'In-Store Pickup Delivery', method_title: 'In-Store Pickup', amount: 0, base_amount: 0, price_incl_tax: 0, price_excl_tax: 0 },
        blockedPaymentMethods: ['paypal_express'],
    },
    phrases: {},
    value: null,
};

function refusal(message: string): MagentoApiError {
    return new MagentoApiError(400, '400', message, {}, [], { rawMessage: message });
}

async function flush(): Promise<void> {
    for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function sentShipping(): ShippingInformationRequest[] {
    return [
        ...vi.mocked(shippingApi.saveGuestShippingInformation).mock.calls.map(([, request]) => request),
        ...vi.mocked(shippingApi.saveCustomerShippingInformation).mock.calls.map(([request]) => request),
    ];
}

function estimates(): number {
    return vi.mocked(shippingApi.estimateGuestShippingMethods).mock.calls.length
        + vi.mocked(shippingApi.estimateCustomerShippingMethods).mock.calls.length;
}

/** A view of the shipping extension chunk that holds nothing and records what the flow asks of it. */
function fakeView(): ShippingExtensionView & { clearValue: Mock<(id: string) => void>; sync: Mock<() => void> } {
    return {
        address: (editor) => editor,
        afterMethods: () => null,
        summary: () => null,
        holdsSave: () => false,
        validate: async () => true,
        sync: vi.fn<() => void>(),
        clearValue: vi.fn<(id: string) => void>(),
    };
}

describe('the delivery mode actions, through the real flow actions and write queue', () => {
    let store: Store;

    function configure(entries: readonly ShippingExtensionConfig[] = [PICKUP_ENTRY]): void {
        setCheckoutConfig({
            storeCode: 'default',
            hyperion: { enabled: true, extensionApi: '1.0-beta', shippingExtensions: entries, paymentRenderers },
        } as unknown as CheckoutConfig);
    }

    beforeEach(() => {
        vi.clearAllMocks();
        setActiveCatalogForTests({});
        configure();
        resetGatesForTests();
        resetFiltersForTests();
        resetFlowSelectorsForTests();
        deliveryModeHiddenMethods.set([]);
        store = createStore();
        setStoreForTests(store);
        store.maskedQuoteId.set('masked-1');
        store.isGuest.set(true);
        store.email.set('anna@example.com');
        store.shippingAddress.set(TYPED);
        store.availableShippingMethods.set([FLAT, TABLE]);
        store.estimateState.set('ready');
        store.selectedShippingMethod.set(FLAT_METHOD);
        store.appliedShippingMethod.set(FLAT_METHOD);
        store.availablePaymentMethods.set([CHECKMO, PAYPAL]);
        store.selectedPaymentMethod.set('paypal_express');
        store.totals.set(details().totals);
        vi.mocked(shippingApi.estimateGuestShippingMethods).mockResolvedValue([FLAT, TABLE]);
        vi.mocked(shippingApi.estimateCustomerShippingMethods).mockResolvedValue([FLAT, TABLE]);
        vi.mocked(shippingApi.saveGuestShippingInformation).mockResolvedValue(details());
        vi.mocked(shippingApi.saveCustomerShippingInformation).mockResolvedValue(details());
        vi.mocked(paymentApi.getGuestPaymentInformation).mockResolvedValue(details());
        vi.mocked(paymentApi.getCustomerPaymentInformation).mockResolvedValue(details());
        vi.mocked(couponApi.applyGuestCoupon).mockResolvedValue(true);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        initFlowActions();
    });

    afterEach(async () => {
        stopOrderRecovery();
        resetFlowActionsForTests();
        shippingExtensionView.set(null);
        resetGatesForTests();
        resetFiltersForTests();
        deliveryModeHiddenMethods.set([]);
        setPhraseTranslations(null);
        await flush();
        setStoreForTests(null);
        vi.restoreAllMocks();
    });

    it('parks the typed address, the saved address id, the rate and the billing choice, and selects the pickup rate', async () => {
        await flowActions().setDeliveryMode('pickup');
        await flush();

        expect(store.deliveryMode.get()).toBe('pickup');
        expect(store.parkedDelivery.get()).toEqual({ address: TYPED, addressId: null, method: FLAT_METHOD, billingSame: true });
        expect(store.parkedDelivery.get()?.address).toBe(TYPED);
        expect(store.selectedShippingMethod.get()).toEqual(PICKUP);
        expect(store.billingSameAsShipping.get()).toBe(false);
        expect(store.shippingDirty.get()).toBe(true);
        // The store is chosen next: no rate is asked and nothing is saved yet.
        expect(estimates()).toBe(0);
        expect(sentShipping()).toHaveLength(0);
    });

    it('deselects a payment method pickup mode does not offer, and offers it again for delivery', async () => {
        const selectors = createSelectors(store);
        await flowActions().setDeliveryMode('pickup');

        // The only method left is an offline one: selected for the shopper, as whenever the list changes.
        expect(store.selectedPaymentMethod.get()).toBe('checkmo');
        store.selectedPaymentMethod.set('paypal_express');
        expect(selectors.paymentMethodSelected.get()).toBe(false);

        await flowActions().setDeliveryMode('ship');

        expect(selectors.paymentMethodSelected.get()).toBe(true);
    });

    it('leaves the choice to the shopper when the method pickup mode hides was selected among several others', async () => {
        store.availablePaymentMethods.set([CHECKMO, { code: 'banktransfer', title: 'Bank Transfer' }, PAYPAL]);

        await flowActions().setDeliveryMode('pickup');

        expect(store.selectedPaymentMethod.get()).toBeNull();
        expect(createSelectors(store).paymentMethodSelected.get()).toBe(false);
    });

    it('keeps a payment method pickup mode still offers', async () => {
        store.selectedPaymentMethod.set('checkmo');

        await flowActions().setDeliveryMode('pickup');

        expect(store.selectedPaymentMethod.get()).toBe('checkmo');
    });

    it('puts back the saved address, its id, the rate and the billing choice, and saves the delivery quote', async () => {
        store.isGuest.set(false);
        store.quoteId.set('7');
        store.savedAddresses.set([SAVED]);
        store.shippingAddress.set(SAVED);
        store.selectedShippingAddressId.set('5');
        store.selectedShippingMethod.set({ carrier_code: 'tablerate', method_code: 'bestway' });
        store.appliedShippingMethod.set({ carrier_code: 'tablerate', method_code: 'bestway' });

        await flowActions().setDeliveryMode('pickup');
        store.shippingAddressOverride.set({ extensionId: 'hyperion_store_pickup', address: STORE_ADDRESS, keepContact: false, separateBilling: true });
        store.shippingAddressOverride.set(null);
        await flowActions().setDeliveryMode('ship');
        await flush();

        expect(store.deliveryMode.get()).toBe('ship');
        expect(store.parkedDelivery.get()).toBeNull();
        expect(store.shippingAddress.get()).toBe(SAVED);
        expect(store.selectedShippingAddressId.get()).toBe('5');
        expect(store.billingSameAsShipping.get()).toBe(true);
        expect(store.selectedShippingMethod.get()).toEqual({ carrier_code: 'tablerate', method_code: 'bestway' });
        expect(vi.mocked(shippingApi.estimateCustomerShippingMethods)).toHaveBeenCalledTimes(1);
        const sent = sentShipping();
        expect(sent).toHaveLength(1);
        const information = sent[0]!.addressInformation;
        expect(information.shipping_carrier_code).toBe('tablerate');
        expect(information.shipping_method_code).toBe('bestway');
        expect(information.shipping_address).toMatchObject({ customer_address_id: 5, city: 'Calder' });
        expect(JSON.stringify(information)).not.toContain('pickup_location_code');
        expect(store.appliedShippingMethod.get()).toEqual({ carrier_code: 'tablerate', method_code: 'bestway' });
    });

    it('asks the host to drop the pickup address in the same turn as the switch back to delivery', async () => {
        const view = fakeView();
        shippingExtensionView.set(view);
        await flowActions().setDeliveryMode('pickup');
        view.sync.mockImplementation(() => {
            expect(store.selectedShippingMethod.get()).toEqual(FLAT_METHOD);
            store.shippingAddressOverride.set(null);
        });
        store.shippingAddressOverride.set({ extensionId: 'hyperion_store_pickup', address: STORE_ADDRESS, keepContact: false, separateBilling: true });

        await flowActions().setDeliveryMode('ship');

        expect(view.sync).toHaveBeenCalledTimes(1);
        const estimated = vi.mocked(shippingApi.estimateGuestShippingMethods).mock.calls.map(([, payload]) => payload.address.city);
        expect(estimated).toEqual(['Calder']);
        expect(sentShipping().map((request) => request.addressInformation.shipping_address.city)).toEqual(['Calder']);
    });

    it('saves nothing when the address it puts back is not complete', async () => {
        const incomplete: Address = { ...TYPED, street: [] };
        store.shippingAddress.set(incomplete);

        await flowActions().setDeliveryMode('pickup');
        await flowActions().setDeliveryMode('ship');
        await wait(50);
        await flush();

        expect(store.shippingAddress.get()).toBe(incomplete);
        expect(sentShipping()).toHaveLength(0);
        expect(createSelectors(store).canPlaceOrder.get()).toBe(false);
    });

    it('asks no rates in pickup mode: estimates, typing, silent refreshes and coupons', async () => {
        await flowActions().setDeliveryMode('pickup');

        await flowActions().estimateShipping();
        await flowActions().estimateShippingNow();
        flowActions().scheduleShippingEstimate();
        await flowActions().refreshShippingRatesSilently();
        await flowActions().applyCoupon('SAVE10');
        await wait(400);
        await flush();

        expect(estimates()).toBe(0);
        // The coupon refreshed the payment information only.
        expect(vi.mocked(couponApi.applyGuestCoupon)).toHaveBeenCalledTimes(1);
        expect(vi.mocked(paymentApi.getGuestPaymentInformation)).toHaveBeenCalled();
    });

    it('saves the pickup rate with the store address once the pickup entry gives it, and the server confirms it', async () => {
        shippingExtensionView.set(fakeView());
        await flowActions().setDeliveryMode('pickup');

        store.shippingAddressOverride.set({ extensionId: 'hyperion_store_pickup', address: STORE_ADDRESS, keepContact: false, separateBilling: true });
        await flowActions().estimateShippingNow();

        expect(estimates()).toBe(0);
        const sent = sentShipping();
        expect(sent).toHaveLength(1);
        const information = sent[0]!.addressInformation;
        expect(information.shipping_carrier_code).toBe('instore');
        expect(information.shipping_method_code).toBe('pickup');
        expect(information.shipping_address).toMatchObject({ city: 'Milano', street: ['Via Dante 7'], email: 'anna@example.com' });
        expect(information).not.toHaveProperty('billing_address');
        expect(store.appliedShippingMethod.get()).toEqual(PICKUP);
        expect(store.shippingDirty.get()).toBe(false);
    });

    it('reports the confirmed pickup save to analytics with the titles of the entry\'s own rate', async () => {
        const span = document.createElement('span');
        span.setAttribute('data-hyperion-gtag-event', 'begin_checkout');
        span.setAttribute('data-hyperion-gtag-payload', JSON.stringify({ currency: 'USD', value: 52, items: [] }));
        document.body.append(span);
        resetAnalyticsForTests();
        const tiers: unknown[] = [];
        const listener = (event: Event): void => {
            const detail = (event as CustomEvent<{ name: string; payload: Record<string, unknown> }>).detail;
            if (detail.name === 'add_shipping_info') tiers.push(detail.payload['shipping_tier']);
        };
        document.addEventListener('hyperion:gtag', listener);
        try {
            shippingExtensionView.set(fakeView());
            await flowActions().setDeliveryMode('pickup');
            store.shippingAddressOverride.set({ extensionId: 'hyperion_store_pickup', address: STORE_ADDRESS, keepContact: false, separateBilling: true });
            await flowActions().estimateShippingNow();
        } finally {
            document.removeEventListener('hyperion:gtag', listener);
            span.remove();
            resetAnalyticsForTests();
        }

        expect(store.appliedShippingMethod.get()).toEqual(PICKUP);
        expect(tiers).toEqual(['In-Store Pickup Delivery - In-Store Pickup']);
    });

    it.each(PICKUP_LOCATION_REFUSALS)('a shipping save refused with "%s" gives the pickup entry a null value and no section error', async (phrase) => {
        const view = fakeView();
        shippingExtensionView.set(view);
        await flowActions().setDeliveryMode('pickup');
        vi.mocked(shippingApi.saveGuestShippingInformation).mockRejectedValueOnce(refusal(phrase));

        store.shippingAddressOverride.set({ extensionId: 'hyperion_store_pickup', address: STORE_ADDRESS, keepContact: false, separateBilling: true });
        await flowActions().estimateShippingNow();
        await flush();

        expect(view.clearValue).toHaveBeenCalledWith('hyperion_store_pickup');
        expect(store.sectionStatus.get()['shipping-methods']).toBeNull();
        expect(store.appliedShippingMethod.get()).toBeNull();
    });

    it('another refusal of a shipping save keeps the value and shows in its section', async () => {
        const view = fakeView();
        shippingExtensionView.set(view);
        await flowActions().setDeliveryMode('pickup');
        vi.mocked(shippingApi.saveGuestShippingInformation).mockRejectedValueOnce(refusal('The shipping method is missing. Select the shipping method and try again.'));

        store.shippingAddressOverride.set({ extensionId: 'hyperion_store_pickup', address: STORE_ADDRESS, keepContact: false, separateBilling: true });
        await flowActions().estimateShippingNow();
        await flush();

        expect(view.clearValue).not.toHaveBeenCalled();
        expect(store.sectionStatus.get()['shipping-methods']).not.toBeNull();
    });

    it('an order refused because the store no longer fits the quote gives the pickup entry a null value, not a banner', async () => {
        const view = fakeView();
        shippingExtensionView.set(view);
        store.selectedPaymentMethod.set('checkmo');
        await flowActions().setDeliveryMode('pickup');
        store.billingAddress.set(BILLING);
        store.shippingAddressOverride.set({ extensionId: 'hyperion_store_pickup', address: STORE_ADDRESS, keepContact: false, separateBilling: true });
        await flowActions().estimateShippingNow();
        await flush();
        expect(store.appliedShippingMethod.get()).toEqual(PICKUP);
        expect(store.billingSynced.get()).toBe(true);
        vi.mocked(paymentApi.placeGuestOrder).mockRejectedValueOnce(refusal('Quote does not have Pickup Location assigned.'));

        const prepared = await flowActions().prepareOrder();
        expect(prepared).toEqual({ status: 'ready' });
        const outcome = await flowActions().submitOrder();

        expect(outcome).toBeNull();
        expect(view.clearValue).toHaveBeenCalledWith('hyperion_store_pickup');
        expect(store.globalError.get()).toBeNull();
        expect(store.isPlacingOrder.get()).toBe(false);
    });

    it('an order refused because core no longer finds the store for the sales channel gives the pickup entry a null value, not a banner or a section error', async () => {
        const view = fakeView();
        shippingExtensionView.set(view);
        store.selectedPaymentMethod.set('checkmo');
        await flowActions().setDeliveryMode('pickup');
        store.billingAddress.set(BILLING);
        store.shippingAddressOverride.set({ extensionId: 'hyperion_store_pickup', address: STORE_ADDRESS, keepContact: false, separateBilling: true });
        await flowActions().estimateShippingNow();
        await flush();
        const rendered = 'Can not find Pickup Location with code hyp_pickup_a for website Sales Channel "base".';
        vi.mocked(paymentApi.placeGuestOrder).mockRejectedValueOnce(new MagentoApiError(
            404, '404', rendered, { 1: 'hyp_pickup_a', 2: 'website', 3: 'base' }, [],
            { rawMessage: 'Can not find Pickup Location with code %1 for %2 Sales Channel "%3".' },
        ));

        expect(await flowActions().prepareOrder()).toEqual({ status: 'ready' });
        expect(await flowActions().submitOrder()).toBeNull();

        expect(view.clearValue).toHaveBeenCalledWith('hyperion_store_pickup');
        expect(store.globalError.get()).toBeNull();
        expect(Object.values(store.sectionStatus.get()).filter((status) => status !== null)).toEqual([]);
        expect(store.isPlacingOrder.get()).toBe(false);
    });

    it('does not switch to pickup when the store cannot serve the cart', async () => {
        configure([{ ...PICKUP_ENTRY, options: { ...PICKUP_ENTRY.options, available: false } }]);

        await flowActions().setDeliveryMode('pickup');

        expect(store.deliveryMode.get()).toBe('ship');
        expect(store.parkedDelivery.get()).toBeNull();
        expect(store.selectedShippingMethod.get()).toEqual(FLAT_METHOD);
    });

    it('an order refused in the wording of the store gives the pickup entry a null value, not a banner', async () => {
        const translated = 'Il preventivo non ha un punto di ritiro assegnato.';
        setPhraseTranslations({ 'Quote does not have Pickup Location assigned.': translated });
        const view = fakeView();
        shippingExtensionView.set(view);
        store.selectedPaymentMethod.set('checkmo');
        await flowActions().setDeliveryMode('pickup');
        store.billingAddress.set(BILLING);
        store.shippingAddressOverride.set({ extensionId: 'hyperion_store_pickup', address: STORE_ADDRESS, keepContact: false, separateBilling: true });
        await flowActions().estimateShippingNow();
        await flush();
        vi.mocked(paymentApi.placeGuestOrder).mockRejectedValueOnce(refusal(translated));

        expect(await flowActions().prepareOrder()).toEqual({ status: 'ready' });
        expect(await flowActions().submitOrder()).toBeNull();

        expect(view.clearValue).toHaveBeenCalledWith('hyperion_store_pickup');
        expect(store.globalError.get()).toBeNull();
    });
});
