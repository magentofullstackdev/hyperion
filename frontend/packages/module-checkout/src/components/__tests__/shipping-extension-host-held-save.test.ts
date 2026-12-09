// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
import { MagentoApiError } from '../../api/errors.js';
import * as paymentApi from '../../api/payment.js';
import * as shippingApi from '../../api/shipping.js';
import { setCheckoutConfig } from '../../bootstrap-config.js';
import { resetCheckoutContextForTests } from '../../extension/context.js';
import { resetGatesForTests, shippingExtensionsValid } from '../../extension/gates.js';
import { resetExtensionLoaderForTests, setModuleImporterForTests } from '../../extension/loader.js';
import { resetFiltersForTests } from '../../extension/request-filters.js';
import { restoredShippingExtensions } from '../../store/drafts.js';
import { flowActions, initFlowActions, resetFlowActionsForTests } from '../../store/flow-actions.js';
import { resetFlowSelectorsForTests } from '../../store/flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../../store/index.js';
import { stopOrderRecovery } from '../../store/recovery.js';
import { resetValidationRequestsForTests } from '../../store/validation-request.js';
import type { CheckoutConfig } from '../../types/config.js';
import type { PaymentDetails, ShippingInformationRequest, ShippingMethod } from '../../types/shipping.js';
import type { Totals } from '../../types/totals.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import { registerKitBuiltins } from '../kits/builtins.js';
import { installShippingExtensions, resetShippingExtensionsForTests, SHIPPING_EXTENSION_SAVE_DELAY_MS, type ShippingExtensionHost } from '../shipping-extension-host.js';

const ORIGIN = 'https://shop.example';
const REFUSED = 'The delivery date is not available. Choose another date.';
const CHOOSE = 'Choose a delivery date.';
/** 2027-03-01 is offered by every method; 2027-03-03 only by the flat rate. */
const EVERY_METHOD_DAY = '2027-03-01';
const FLAT_ONLY_DAY = '2027-03-03';

const rate = (carrier: string, method: string, amount: number): ShippingMethod => ({
    carrier_code: carrier, method_code: method, carrier_title: carrier, method_title: method,
    amount, base_amount: amount, available: true, error_message: '', price_excl_tax: amount, price_incl_tax: amount,
});

const FLAT = rate('flatrate', 'flatrate', 5);
const TABLE = rate('tablerate', 'bestway', 7);

const details = (): PaymentDetails => ({
    payment_methods: [{ code: 'checkmo', title: 'Check / Money order' }],
    totals: {
        grand_total: '57.00', base_grand_total: '57.00', subtotal: '52.00', base_subtotal: '52.00',
        discount_amount: '0', base_discount_amount: '0', subtotal_with_discount: '52.00', subtotal_incl_tax: '52.00',
        shipping_amount: '5', shipping_tax_amount: '0', shipping_incl_tax: '5', shipping_discount_amount: '0',
        tax_amount: '0', coupon_code: null, items_qty: '1', items: [], total_segments: [],
        quote_currency_code: 'USD', base_currency_code: 'USD',
    } as unknown as Totals,
});

function dateEntry(required: boolean): ShippingExtensionConfig {
    return {
        id: 'hyperion_delivery_date',
        match: { carrier: '/(?!instore$).+/', method: null },
        slot: 'after-methods',
        tag: null,
        moduleUrl: null,
        kit: 'delivery-date',
        apiVersion: '1',
        required,
        sortOrder: 10,
        options: {
            required,
            days: [{ date: EVERY_METHOD_DAY, methods: null }, { date: FLAT_ONLY_DAY, methods: ['flatrate_flatrate'] }],
            slots: [],
        },
        phrases: {},
        value: null,
    };
}

async function flush(): Promise<void> {
    for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function pickDay(kit: HTMLElement, date: string): void {
    const select = kit.querySelector<HTMLSelectElement>('[data-delivery-date-days] select');
    if (select === null || ![...select.options].some((option) => option.value === date)) throw new Error(`no option for ${date}`);
    select.value = date;
    select.dispatchEvent(new Event('change', { bubbles: true }));
}

function sentDates(): unknown[] {
    return vi.mocked(shippingApi.saveGuestShippingInformation).mock.calls.map(([, request]) =>
        ((request as ShippingInformationRequest).addressInformation as { extension_attributes?: Record<string, unknown> }).extension_attributes?.hyperion_delivery_date ?? null);
}

describe('a delivery date the new rate does not offer, through the real flow actions and write queue', () => {
    let store: Store;

    beforeEach(() => {
        vi.clearAllMocks();
        setActiveCatalogForTests({});
        setCheckoutConfig({ storeCode: 'default', hyperion: { enabled: true, extensionApi: '1.0-beta' } } as unknown as CheckoutConfig);
        resetGatesForTests();
        resetFiltersForTests();
        resetCheckoutContextForTests();
        resetFlowSelectorsForTests();
        resetValidationRequestsForTests();
        resetExtensionLoaderForTests(() => ORIGIN);
        registerKitBuiltins();
        setModuleImporterForTests(() => Promise.resolve({}));
        restoredShippingExtensions.set({});
        store = createStore();
        setStoreForTests(store);
        store.maskedQuoteId.set('masked-1');
        store.isGuest.set(true);
        store.email.set('ok@example.com');
        store.shippingAddress.set({
            country_id: 'US', city: 'Calder', firstname: 'Veronica', lastname: 'Costello', telephone: '555',
            postcode: '49628', street: ['1 Typed Street'], region_id: '33',
        });
        store.availableShippingMethods.set([FLAT, TABLE]);
        store.estimateState.set('ready');
        store.selectedShippingMethod.set({ carrier_code: 'flatrate', method_code: 'flatrate' });
        store.selectedPaymentMethod.set('checkmo');
        vi.mocked(shippingApi.estimateGuestShippingMethods).mockResolvedValue([FLAT, TABLE]);
        vi.mocked(shippingApi.saveGuestShippingInformation).mockResolvedValue(details());
        vi.mocked(paymentApi.getGuestPaymentInformation).mockResolvedValue(details());
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        initFlowActions();
    });

    afterEach(async () => {
        document.body.innerHTML = '';
        resetShippingExtensionsForTests();
        stopOrderRecovery();
        resetFlowActionsForTests();
        resetGatesForTests();
        resetFiltersForTests();
        setModuleImporterForTests(null);
        await flush();
        setStoreForTests(null);
        vi.restoreAllMocks();
    });

    /** The kit mounted under the rates, a flat-rate-only day chosen and saved. */
    async function chooseFlatRateDay(required: boolean): Promise<HTMLElement> {
        installShippingExtensions([dateEntry(required)]);
        const host = document.createElement('shipping-extension-host') as ShippingExtensionHost;
        host.placement = 'after-methods';
        document.body.appendChild(host);
        await vi.waitFor(() => expect(host.querySelector('hc-delivery-date')).not.toBeNull());
        await flush();
        const kit = host.querySelector<HTMLElement>('hc-delivery-date')!;
        pickDay(kit, FLAT_ONLY_DAY);
        await wait(SHIPPING_EXTENSION_SAVE_DELAY_MS + 50);
        await flowActions().queue.whenIdle();
        await flush();
        expect(store.appliedShippingMethod.get()).toEqual({ carrier_code: 'flatrate', method_code: 'flatrate' });
        expect(sentDates().at(-1)).toBe(FLAT_ONLY_DAY);
        vi.mocked(shippingApi.saveGuestShippingInformation).mockClear();
        return kit;
    }

    it('ends with the message of a required date alone: no error of the refused save, Place Order held', async () => {
        await chooseFlatRateDay(true);
        let refuse: (reason: unknown) => void = () => undefined;
        vi.mocked(shippingApi.saveGuestShippingInformation).mockImplementationOnce(() => new Promise((_resolve, reject) => { refuse = reject; }));

        void flowActions().selectShippingMethod({ carrier_code: 'tablerate', method_code: 'bestway' });
        await flush();
        expect(shippingExtensionsValid.get()).toBe(CHOOSE);
        refuse(new MagentoApiError(400, '400', REFUSED));
        await flowActions().queue.whenIdle();
        await flush();

        // The save of the switch went out with the day it carried; nothing after it.
        expect(sentDates()).toEqual([FLAT_ONLY_DAY]);
        expect(store.sectionStatus.get()['shipping-methods'] ?? null).toBeNull();
        expect(store.globalError.get()).toBeNull();
        expect(shippingExtensionsValid.get()).toBe(CHOOSE);
        expect(store.appliedShippingMethod.get()).not.toEqual({ carrier_code: 'tablerate', method_code: 'bestway' });
    });

    it('replaces the refused save with one without the date for an optional date, as before', async () => {
        await chooseFlatRateDay(false);
        let refuse: (reason: unknown) => void = () => undefined;
        vi.mocked(shippingApi.saveGuestShippingInformation).mockImplementationOnce(() => new Promise((_resolve, reject) => { refuse = reject; }));

        void flowActions().selectShippingMethod({ carrier_code: 'tablerate', method_code: 'bestway' });
        await flush();
        refuse(new MagentoApiError(400, '400', REFUSED));
        await flowActions().queue.whenIdle();
        await flush();

        expect(sentDates()).toEqual([FLAT_ONLY_DAY, null]);
        expect(store.sectionStatus.get()['shipping-methods'] ?? null).toBeNull();
        expect(shippingExtensionsValid.get()).toBeNull();
        expect(store.appliedShippingMethod.get()).toEqual({ carrier_code: 'tablerate', method_code: 'bestway' });
    });

    it('drops the refusal of a save that runs while a required element reports invalid with no new value', async () => {
        let element: HTMLElement | null = null;
        setModuleImporterForTests(() => {
            if (!customElements.get('held-save-point-picker')) {
                customElements.define('held-save-point-picker', class extends HTMLElement {
                    public static hyperionApi = '1';
                    public context: unknown = null;
                    public options: unknown = null;
                    public method: unknown = null;
                    public value: unknown = null;
                    public constructor() {
                        super();
                        element = this;
                    }
                });
            }
            return Promise.resolve({});
        });
        installShippingExtensions([{
            ...dateEntry(true),
            id: 'vendor_point',
            match: null,
            kit: null,
            tag: 'held-save-point-picker',
            moduleUrl: `${ORIGIN}/static/point-picker.js`,
            options: {},
        }]);
        await vi.waitFor(() => expect(element).not.toBeNull());
        const report = (name: string, detail: unknown): void => {
            element!.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
        };
        report('hyperion-shipping:data', { address: { point_id: 'P-1' } });
        report('hyperion-shipping:valid', {});
        await wait(SHIPPING_EXTENSION_SAVE_DELAY_MS + 50);
        await flowActions().queue.whenIdle();
        expect(store.appliedShippingMethod.get()).toEqual({ carrier_code: 'flatrate', method_code: 'flatrate' });
        vi.mocked(shippingApi.saveGuestShippingInformation).mockClear();

        let refuse: (reason: unknown) => void = () => undefined;
        vi.mocked(shippingApi.saveGuestShippingInformation).mockImplementationOnce(() => new Promise((_resolve, reject) => { refuse = reject; }));
        store.shippingAddress.set({ ...store.shippingAddress.get()!, telephone: '556' });
        store.shippingDirty.set(true);
        void flowActions().saveShippingAndEstimateTotals();
        expect(store.isSavingShipping.get()).toBe(true);
        // The point is no longer available: the element says so and has no new value.
        report('hyperion-shipping:invalid', { message: 'This pickup point is closed. Choose another one.' });
        refuse(new MagentoApiError(400, '400', 'The pickup point is not available.'));
        await flowActions().queue.whenIdle();
        await flush();

        expect(shippingApi.saveGuestShippingInformation).toHaveBeenCalledTimes(1);
        expect(store.sectionStatus.get()['shipping-methods'] ?? null).toBeNull();
        expect(shippingExtensionsValid.get()).toBe('This pickup point is closed. Choose another one.');
    });
});
