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
vi.mock('../../components/recaptcha-client.js', () => ({
    executeRecaptcha: vi.fn().mockResolvedValue(null),
}));
vi.mock('../drafts.js', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../drafts.js')>()),
    restoreDraft: vi.fn(),
}));

import * as shippingApi from '../../api/shipping.js';
import * as paymentApi from '../../api/payment.js';
import * as couponApi from '../../api/coupon.js';
import guestFixture from '../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import customerFixture from '../../fixtures/checkoutConfig.customer.json' with { type: 'json' };
import { declaredValue, withDeclaredValue } from '../../components/address-fields.js';
import type { AddressFieldConfig } from '../../../extension-api.js';
import initialFixture from '../../fixtures/hyperion.initial.json' with { type: 'json' };
import { setCheckoutConfig } from '../../bootstrap-config.js';
import paymentRenderers from '../../fixtures/payment-renderers.json' with { type: 'json' };
import type { CheckoutConfig, GuestQuoteConfig, InitialStateConfig } from '../../types/config.js';
import type { CustomerDataAuthenticated } from '../../types/customer.js';
import type { ShippingMethod } from '../../types/shipping.js';
import type { Totals } from '../../types/totals.js';
import { restoreDraft } from '../drafts.js';
import { createFlowActions, type FlowActions } from '../flow-actions.js';
import { hydrateStore, startInitialRequests } from '../hydrate.js';
import { createStore, setStoreForTests, type Store } from '../index.js';
import { createSelectors, expectedAgreements } from '../selectors.js';
import { offeredPaymentMethods } from '../../utils/payment-offer.js';
import { resetAnalyticsForTests } from '../../utils/analytics.js';
import { billingFollowsShipping, effectiveShippingAddress } from '../../extension/address-override.js';

/** The configuration with the bundle's payment renderer entries, as the server emits them. */
function withPaymentRenderers(config: CheckoutConfig | null): CheckoutConfig {
    const base = (config ?? {}) as unknown as { hyperion?: Record<string, unknown> };
    return { ...base, hyperion: { ...(base.hyperion ?? {}), paymentRenderers } } as unknown as CheckoutConfig;
}

const shippingMocks = vi.mocked(shippingApi);
const restoreDraftMock = vi.mocked(restoreDraft);

function rate(carrier: string, code: string): ShippingMethod {
    return {
        carrier_code: carrier,
        method_code: code,
        carrier_title: carrier,
        method_title: code,
        amount: 5,
        base_amount: 5,
        available: true,
        error_message: '',
        price_excl_tax: 5,
        price_incl_tax: 5,
    };
}

const SHIPPING = {
    firstname: 'Hunt',
    lastname: 'Four',
    company: null,
    city: 'Austin',
    region: 'Texas',
    region_code: 'TX',
    region_id: '57',
    postcode: '78701',
    country_id: 'US',
    telephone: '5125550100',
    fax: null,
    vat_id: null,
    prefix: null,
    middlename: null,
    suffix: null,
    street: ['100 Congress Avenue', 'Suite 200'],
};

function guestConfig(guestQuote: GuestQuoteConfig | null, extra: Record<string, unknown> = {}): CheckoutConfig {
    const base = guestFixture as unknown as CheckoutConfig;
    return {
        ...base,
        hyperion: { ...base.hyperion, guestQuote },
        selectedShippingMethod: null,
        ...extra,
    } as CheckoutConfig;
}

function fakeFlow(): FlowActions & { estimateShipping: ReturnType<typeof vi.fn>; syncBillingAddress: ReturnType<typeof vi.fn> } {
    return {
        estimateShipping: vi.fn().mockResolvedValue(undefined),
        syncBillingAddress: vi.fn().mockResolvedValue(undefined),
        saveShippingAndEstimateTotals: vi.fn(),
        applyCoupon: vi.fn(),
        removeCoupon: vi.fn(),
        savePaymentInformation: vi.fn(),
        refreshPaymentInformation: vi.fn(),
        invalidateBillingSync: vi.fn(),
    } as unknown as FlowActions & { estimateShipping: ReturnType<typeof vi.fn>; syncBillingAddress: ReturnType<typeof vi.fn> };
}

describe('store hydration from checkoutConfig', () => {
    let store: Store;

    beforeEach(() => {
        vi.clearAllMocks();
        store = createStore();
        expectedAgreements.set([]);
    });

    afterEach(() => {
        setStoreForTests(null);
    });

    it('a guest without a saved address starts empty and requests nothing', () => {
        hydrateStore(store, guestConfig({ email: null, shippingAddress: null, billingAddress: null }));

        expect(store.isGuest.get()).toBe(true);
        expect(store.maskedQuoteId.get()).toBe(String(guestFixture.quoteData.entity_id));
        expect(store.email.get()).toBe('');
        expect(store.shippingAddress.get()).toBeNull();
        expect(store.billingAddress.get()).toBeNull();
        expect(store.billingSameAsShipping.get()).toBe(true);
        expect(store.selectedShippingMethod.get()).toBeNull();
        expect(store.items.get().length).toBe(guestFixture.quoteItemData.length);

        const flow = fakeFlow();
        startInitialRequests(store, flow);
        expect(flow.estimateShipping).not.toHaveBeenCalled();
        expect(flow.syncBillingAddress).not.toHaveBeenCalled();
    });

    it('a guest reload restores the email, the quote address and the selected method, then re-estimates', () => {
        hydrateStore(store, guestConfig(
            { email: 'guest@example.com', shippingAddress: SHIPPING, billingAddress: null },
            { selectedShippingMethod: { carrier_code: 'flatrate', method_code: 'flatrate', amount: 5 } }
        ));

        expect(store.email.get()).toBe('guest@example.com');
        expect(store.shippingAddress.get()).toMatchObject({
            firstname: 'Hunt',
            lastname: 'Four',
            city: 'Austin',
            postcode: '78701',
            country_id: 'US',
            telephone: '5125550100',
            street: ['100 Congress Avenue', 'Suite 200'],
            region_id: '57',
            region: { region: 'Texas', region_code: 'TX', region_id: 57 },
        });
        expect(store.shippingAddress.get()).not.toHaveProperty('company');
        expect(store.billingSameAsShipping.get()).toBe(true);
        expect(store.billingAddress.get()).toBeNull();
        expect(store.selectedShippingMethod.get()).toEqual({ carrier_code: 'flatrate', method_code: 'flatrate' });

        const flow = fakeFlow();
        startInitialRequests(store, flow);
        expect(flow.estimateShipping).toHaveBeenCalledTimes(1);
        expect(flow.syncBillingAddress).not.toHaveBeenCalled();
    });

    it('a guest reload with a saved method re-confirms it: one estimate, one shipping save, appliedShippingMethod set', async () => {
        const config = guestConfig(
            { email: 'guest@example.com', shippingAddress: SHIPPING, billingAddress: null },
            { selectedShippingMethod: { carrier_code: 'flatrate', method_code: 'flatrate', amount: 5 } }
        );
        setCheckoutConfig(withPaymentRenderers(config));
        hydrateStore(store, config);
        setStoreForTests(store);
        const flow = createFlowActions();
        const selectors = createSelectors(store);
        shippingMocks.estimateGuestShippingMethods.mockResolvedValueOnce([rate('flatrate', 'flatrate'), rate('tablerate', 'bestway')]);
        shippingMocks.saveGuestShippingInformation.mockResolvedValueOnce({
            payment_methods: [{ code: 'checkmo', title: 'Check / Money order' }],
            totals: { grand_total: '39.00' } as Totals,
        });

        // The hydrated address is complete for the flow as it is (an incomplete
        // one would make the save silently skip).
        expect(store.shippingAddress.get()).toMatchObject({ save_in_address_book: false });
        startInitialRequests(store, flow);
        await vi.waitFor(() => {
            expect(store.appliedShippingMethod.get()).toEqual({ carrier_code: 'flatrate', method_code: 'flatrate' });
        });

        expect(shippingMocks.estimateGuestShippingMethods).toHaveBeenCalledTimes(1);
        expect(shippingMocks.saveGuestShippingInformation).toHaveBeenCalledTimes(1);
        const [, request] = shippingMocks.saveGuestShippingInformation.mock.calls[0]!;
        expect(request.addressInformation.shipping_carrier_code).toBe('flatrate');
        expect(request.addressInformation.shipping_address).toMatchObject({ city: 'Austin', postcode: '78701', email: 'guest@example.com' });
        expect(store.selectedShippingMethod.get()).toEqual({ carrier_code: 'flatrate', method_code: 'flatrate' });
        expect(store.availablePaymentMethods.get().map((m) => m.code)).toEqual(['checkmo']);
        expect(selectors.shippingReady.get()).toBe(true);
    });

    it('a billing address of its own turns "same as shipping" off and travels with the shipping save: no billing request at boot', () => {
        hydrateStore(store, guestConfig({
            email: 'guest@example.com',
            shippingAddress: SHIPPING,
            billingAddress: { ...SHIPPING, city: 'Calder', postcode: '49628', region: 'Michigan', region_code: 'MI', region_id: '33' },
        }));

        expect(store.billingSameAsShipping.get()).toBe(false);
        expect(store.billingAddress.get()).toMatchObject({ city: 'Calder', region_id: '33' });

        const flow = fakeFlow();
        startInitialRequests(store, flow);
        expect(flow.estimateShipping).toHaveBeenCalledTimes(1);
        expect(flow.syncBillingAddress).not.toHaveBeenCalled();
    });

    it('a virtual guest quote hydrates the billing address only and never a shipping method', () => {
        const config = guestConfig(
            { email: 'gift@example.com', shippingAddress: null, billingAddress: SHIPPING },
            { selectedShippingMethod: { carrier_code: 'flatrate', method_code: 'flatrate' } }
        );
        config.quoteData = { ...config.quoteData, is_virtual: '1' } as CheckoutConfig['quoteData'];
        hydrateStore(store, config);

        expect(store.isVirtual.get()).toBe(true);
        expect(store.shippingAddress.get()).toBeNull();
        expect(store.billingAddress.get()).toMatchObject({ city: 'Austin' });
        expect(store.selectedShippingMethod.get()).toBeNull();

        const flow = fakeFlow();
        startInitialRequests(store, flow);
        expect(flow.estimateShipping).not.toHaveBeenCalled();
        expect(flow.syncBillingAddress).toHaveBeenCalledTimes(1);
    });

    it('a customer hydrates from customerData and ignores guestQuote', () => {
        const base = customerFixture as unknown as CheckoutConfig;
        const config = { ...base, hyperion: { ...base.hyperion, guestQuote: null } } as CheckoutConfig;
        hydrateStore(store, config);

        expect(store.isGuest.get()).toBe(false);
        expect(store.customer.get()).not.toBeNull();
        const customer = base.customerData as CustomerDataAuthenticated;
        expect(store.email.get()).toBe(customer.email);
        expect(store.savedAddresses.get().length).toBeGreaterThan(0);
        expect(store.selectedShippingAddressId.get()).toBe(customer.default_shipping);
        expect(store.shippingAddress.get()?.id).toBe(customer.default_shipping);

        const flow = fakeFlow();
        startInitialRequests(store, flow);
        expect(flow.estimateShipping).toHaveBeenCalledTimes(1);
    });

    it('seeds the manual agreements gate', () => {
        hydrateStore(store, guestConfig(null, {
            checkoutAgreements: {
                isEnabled: true,
                agreements: [
                    { agreementId: 2, mode: 1, checkboxText: 'I agree', content: 'c', contentHeight: '' },
                    { agreementId: 5, mode: 0, checkboxText: '', content: 'auto', contentHeight: '' },
                ],
            },
        }));
        expect(expectedAgreements.get()).toEqual([2]);
    });
});

describe('hydration from the state the quote already holds', () => {
    let store: Store;
    let scheduled: Array<() => void>;
    const schedule = (task: () => void): void => { scheduled.push(task); };

    const FLAT = { carrier_code: 'flatrate', method_code: 'flatrate' };
    const BILLING = { ...SHIPPING, city: 'Calder', postcode: '49628', region: 'Michigan', region_code: 'MI', region_id: '33' };

    /** A second saved address, so "the address of the quote" is not the default one. */
    const SECOND = {
        id: '2',
        customer_id: '1',
        firstname: 'Veronica',
        lastname: 'Costello',
        company: null,
        city: 'Austin',
        country_id: 'US',
        postcode: '78701',
        region: { region: 'Texas', region_code: 'TX', region_id: 57 },
        region_id: '57',
        street: ['100 Congress Avenue'],
        telephone: '5125550100',
        fax: null,
        vat_id: null,
        prefix: null,
        middlename: null,
        suffix: null,
    };
    const SECOND_ON_QUOTE = {
        ...SHIPPING,
        firstname: 'Veronica',
        lastname: 'Costello',
        street: ['100 Congress Avenue'],
        customer_address_id: 2,
        same_as_billing: '1',
    };

    function initialState(extra: Partial<InitialStateConfig> = {}): InitialStateConfig {
        return {
            shippingMethods: [rate('flatrate', 'flatrate')],
            paymentMethods: [{ code: 'checkmo', title: 'Check / Money order' }],
            appliedShippingMethod: FLAT,
            quoteAddresses: null,
            fingerprint: 'f00d',
            ...extra,
        } as InitialStateConfig;
    }

    function guestWithInitial(initial: InitialStateConfig | null, guestQuote?: GuestQuoteConfig): CheckoutConfig {
        const config = guestConfig(
            guestQuote ?? { email: 'guest@example.com', shippingAddress: SHIPPING, billingAddress: null },
            { selectedShippingMethod: { ...FLAT, amount: 5 } }
        );
        return { ...config, hyperion: { ...config.hyperion, initial } } as CheckoutConfig;
    }

    function customerWithInitial(initial: InitialStateConfig | null): CheckoutConfig {
        const base = customerFixture as unknown as CheckoutConfig;
        const customer = base.customerData as CustomerDataAuthenticated;
        return {
            ...base,
            customerData: { ...customer, addresses: { ...customer.addresses, '2': SECOND } },
            hyperion: { ...base.hyperion, guestQuote: null, initial },
            selectedShippingMethod: { ...FLAT, amount: 5 },
        } as unknown as CheckoutConfig;
    }

    /** Hydrate like the boot does: config, store, then the flow built on the hydrated store. */
    function boot(config: CheckoutConfig): { flow: FlowActions; selectors: ReturnType<typeof createSelectors> } {
        setCheckoutConfig(withPaymentRenderers(config));
        hydrateStore(store, config);
        setStoreForTests(store);
        const flow = createFlowActions();
        startInitialRequests(store, flow, schedule);
        return { flow, selectors: createSelectors(store) };
    }

    function expectNoRequest(): void {
        for (const api of [shippingApi, paymentApi, couponApi]) {
            for (const fn of Object.values(vi.mocked(api))) {
                expect(fn).not.toHaveBeenCalled();
            }
        }
    }

    function acceptAgreements(): void {
        store.acceptedAgreements.set([...expectedAgreements.get()]);
    }

    beforeEach(() => {
        vi.clearAllMocks();
        restoreDraftMock.mockReset();
        for (const fn of Object.values(shippingMocks)) fn.mockReset();
        store = createStore();
        scheduled = [];
        expectedAgreements.set([]);
    });

    afterEach(() => {
        setStoreForTests(null);
    });

    it('a guest whose quote holds the address and a confirmed method can place the order with no request', async () => {
        const { selectors } = boot(guestWithInitial(initialState()));
        acceptAgreements();
        await Promise.resolve();

        expect(store.availableShippingMethods.get().map((m) => m.carrier_code)).toEqual(['flatrate']);
        expect(store.selectedShippingMethod.get()).toEqual(FLAT);
        expect(store.appliedShippingMethod.get()).toEqual(FLAT);
        expect(store.availablePaymentMethods.get().map((m) => m.code)).toEqual(['checkmo']);
        expect(store.selectedPaymentMethod.get()).toBe('checkmo');
        expect(store.estimateState.get()).toBe('ready');
        expect(store.shippingDirty.get()).toBe(false);
        expect(store.billingSynced.get()).toBe(true);
        expect(selectors.shippingReady.get()).toBe(true);
        expect(selectors.canPlaceOrder.get()).toBe(true);
        expectNoRequest();
        expect(scheduled).toHaveLength(1);
    });

    it('a hydration with a confirmed shipping method and the only payment method sends no analytics event; the first order attempt reports both once, shipping first', async () => {
        const span = document.createElement('span');
        span.setAttribute('data-hyperion-gtag-event', 'begin_checkout');
        span.setAttribute('data-hyperion-gtag-payload', JSON.stringify({ currency: 'USD', value: 39, items: [] }));
        document.body.append(span);
        resetAnalyticsForTests();
        const events: { name: string; payload: Record<string, unknown> }[] = [];
        const listener = (event: Event): void => {
            events.push((event as CustomEvent<{ name: string; payload: Record<string, unknown> }>).detail);
        };
        document.addEventListener('hyperion:gtag', listener);
        try {
            const { flow } = boot(guestWithInitial(initialState()));
            acceptAgreements();
            await Promise.resolve();
            expect(store.selectedPaymentMethod.get()).toBe('checkmo');
            expect(events).toEqual([]);

            expect((await flow.prepareOrder({ skipPaymentReady: true })).status).toBe('ready');
            flow.cancelOrder();
            await flow.prepareOrder({ skipPaymentReady: true });
            flow.cancelOrder();
        } finally {
            document.removeEventListener('hyperion:gtag', listener);
            span.remove();
            resetAnalyticsForTests();
        }

        expect(events.map((event) => [event.name, event.payload['shipping_tier'] ?? event.payload['payment_type']])).toEqual([
            ['add_shipping_info', 'flatrate - flatrate'],
            ['add_payment_info', 'checkmo'],
        ]);
    });

    it('a guest billing address of its own is already on the quote: confirmed without a request', () => {
        const { selectors } = boot(guestWithInitial(
            initialState(),
            { email: 'guest@example.com', shippingAddress: SHIPPING, billingAddress: BILLING }
        ));
        acceptAgreements();

        expect(store.billingSameAsShipping.get()).toBe(false);
        expect(store.billingSynced.get()).toBe(true);
        expect(selectors.billingReady.get()).toBe(true);
        expect(selectors.canPlaceOrder.get()).toBe(true);
        expectNoRequest();
    });

    describe('from the JSON the server provider emits (shared fixture, asserted by its PHP unit test too)', () => {
        const emitted = initialFixture as unknown as { guest: InitialStateConfig; customer: InitialStateConfig };
        const FIXTURE_RATE = { carrier_code: 'flatrate', method_code: 'flatrate' };

        it('carries real JSON types: booleans, a numeric or null address id, numeric amounts', () => {
            const addresses = emitted.customer.quoteAddresses!;
            expect(typeof addresses.billingSameAsShipping).toBe('boolean');
            expect(typeof addresses.shipping!['customer_address_id']).toBe('number');
            expect(addresses.billing!['customer_address_id']).toBeNull();
            expect(typeof addresses.shipping!['same_as_billing']).toBe('boolean');
            expect(typeof addresses.shipping!['region_id']).toBe('string');
            expect(Array.isArray(addresses.shipping!['street'])).toBe(true);
            expect(typeof emitted.guest.shippingMethods[0]!.amount).toBe('number');
            expect(typeof emitted.guest.shippingMethods[0]!.available).toBe('boolean');
            expect(emitted.guest.quoteAddresses).toBeNull();
            expect(emitted.guest.fingerprint).toMatch(/^[0-9a-f]{40}$/);
        });

        it('a guest whose quote holds the emitted address starts with its rate applied and no request', () => {
            const quoteAddress = { ...emitted.customer.quoteAddresses!.shipping! };
            delete quoteAddress['customer_address_id'];
            delete quoteAddress['same_as_billing'];
            const { selectors } = boot(guestWithInitial(
                emitted.guest,
                { email: 'guest@example.com', shippingAddress: quoteAddress, billingAddress: null }
            ));
            acceptAgreements();

            expect(store.availableShippingMethods.get()).toEqual(emitted.guest.shippingMethods);
            expect(store.appliedShippingMethod.get()).toEqual(FIXTURE_RATE);
            expect(store.availablePaymentMethods.get()).toEqual([{ code: 'checkmo', title: 'Check / Money order' }]);
            expect(store.selectedPaymentMethod.get()).toBe('checkmo');
            expect(store.estimateState.get()).toBe('ready');
            expect(selectors.canPlaceOrder.get()).toBe(true);
            expectNoRequest();
        });

        it('a customer gets the saved address named by the numeric id and the typed billing address, with no request', () => {
            const onQuote = emitted.customer.quoteAddresses!.shipping!;
            const saved = {
                id: '12',
                customer_id: '1',
                firstname: onQuote['firstname'],
                lastname: onQuote['lastname'],
                company: null,
                city: onQuote['city'],
                country_id: onQuote['country_id'],
                postcode: onQuote['postcode'],
                region: { region: onQuote['region'], region_code: onQuote['region_code'], region_id: Number(onQuote['region_id']) },
                region_id: onQuote['region_id'],
                street: onQuote['street'],
                telephone: onQuote['telephone'],
                fax: null,
                vat_id: null,
                prefix: null,
                middlename: null,
                suffix: null,
            };
            const config = customerWithInitial(emitted.customer);
            const customer = config.customerData as CustomerDataAuthenticated;
            const { selectors } = boot({
                ...config,
                customerData: { ...customer, addresses: { ...customer.addresses, '12': saved } },
            } as unknown as CheckoutConfig);
            acceptAgreements();

            expect(store.selectedShippingAddressId.get()).toBe('12');
            expect(store.shippingAddress.get()?.id).toBe('12');
            expect(store.billingSameAsShipping.get()).toBe(false);
            expect(store.selectedBillingAddressId.get()).toBeNull();
            expect(store.billingAddress.get()).toMatchObject({ city: 'Austin', region_id: '57', save_in_address_book: true });
            expect(store.billingAddress.get()).not.toHaveProperty('id');
            expect(store.appliedShippingMethod.get()).toEqual(FIXTURE_RATE);
            expect(store.billingSynced.get()).toBe(true);
            expect(selectors.canPlaceOrder.get()).toBe(true);
            expectNoRequest();
        });
    });

    it('several payment methods wait for the shopper: the gate opens with the choice, still with no request', () => {
        const { selectors } = boot(guestWithInitial(initialState({
            paymentMethods: [{ code: 'checkmo', title: 'Check' }, { code: 'banktransfer', title: 'Bank transfer' }],
        })));
        acceptAgreements();

        expect(store.selectedPaymentMethod.get()).toBeNull();
        expect(selectors.canPlaceOrder.get()).toBe(false);
        store.selectedPaymentMethod.set('banktransfer');
        expect(selectors.canPlaceOrder.get()).toBe(true);
        expectNoRequest();
    });

    it('a saved address whose custom attributes arrive as a map keyed by code is read as the list the web API uses', () => {
        const base = customerFixture as unknown as CheckoutConfig;
        const customer = base.customerData as CustomerDataAuthenticated;
        // What the customer data holds once an address has a visible custom attribute; an option carries its label too.
        const mapped = {
            ...SECOND,
            custom_attributes: {
                tax_code: { attribute_code: 'tax_code', value: 'ABC123XYZ' },
                invoice_kind: { attribute_code: 'invoice_kind', value: '2', label: 'Company' },
            },
        };
        const field = { code: 'tax_code', label: 'Tax code', type: 'text', target: 'custom_attributes' } as AddressFieldConfig;
        const config = {
            ...base,
            customerData: { ...customer, addresses: { ...customer.addresses, '2': mapped } },
            hyperion: { ...base.hyperion, addressFields: [field] },
        } as unknown as CheckoutConfig;
        setCheckoutConfig(config);
        hydrateStore(store, config);

        const saved = store.savedAddresses.get().find((address) => address.id === '2')!;
        expect(saved.custom_attributes).toEqual([
            { attribute_code: 'tax_code', value: 'ABC123XYZ' },
            { attribute_code: 'invoice_kind', value: '2' },
        ]);
        expect(declaredValue(saved, field)).toBe('ABC123XYZ');
        expect(withDeclaredValue(saved, field, 'NEW456').custom_attributes).toEqual([
            { attribute_code: 'invoice_kind', value: '2' },
            { attribute_code: 'tax_code', value: 'NEW456' },
        ]);
        // An address with a list, or with none, is the object the customer data gave.
        expect(store.savedAddresses.get().find((address) => address.id === '1')).toBe(customer.addresses['1']);
    });

    it('a saved address of the quote comes back with the values the quote holds for the declared fields kept with the order, and only those', () => {
        const config = customerWithInitial(initialState({
            quoteAddresses: {
                shipping: { ...SECOND_ON_QUOTE, extension_attributes: { tax_code: 'ABC123XYZ', gift_registry_id: 7 } },
                billing: null,
                billingSameAsShipping: true,
            },
        }));
        const field = { code: 'tax_code', label: 'Tax code', type: 'text', target: 'extension_attributes', forms: ['billing'] };
        boot({ ...config, hyperion: { ...config.hyperion, addressFields: [field] } } as unknown as CheckoutConfig);

        const address = store.shippingAddress.get();
        expect(address?.id).toBe('2');
        expect(store.selectedShippingAddressId.get()).toBe('2');
        expect(address?.extension_attributes).toEqual({ tax_code: 'ABC123XYZ' });
        // The address book entry itself is left as the customer data gave it.
        expect(store.savedAddresses.get().find((saved) => saved.id === '2')).not.toHaveProperty('extension_attributes');
    });

    it('a customer gets the saved address of the quote selected, not the default one, with no request', () => {
        const { selectors } = boot(customerWithInitial(initialState({
            quoteAddresses: { shipping: SECOND_ON_QUOTE, billing: null, billingSameAsShipping: true },
        })));
        acceptAgreements();

        expect(store.selectedShippingAddressId.get()).toBe('2');
        expect(store.shippingAddress.get()?.id).toBe('2');
        expect(store.billingSameAsShipping.get()).toBe(true);
        expect(store.appliedShippingMethod.get()).toEqual(FLAT);
        expect(selectors.canPlaceOrder.get()).toBe(true);
        expectNoRequest();
    });

    it('a customer address typed in the checkout comes back as a new address to save, with no request', () => {
        const typed = { ...SHIPPING, customer_address_id: null, same_as_billing: '0' };
        const typedBilling = { ...BILLING, customer_address_id: null, save_in_address_book: '0' };
        const { selectors } = boot(customerWithInitial(initialState({
            quoteAddresses: { shipping: typed, billing: typedBilling, billingSameAsShipping: false },
        })));
        acceptAgreements();

        expect(store.selectedShippingAddressId.get()).toBeNull();
        expect(store.shippingAddress.get()).toMatchObject({ firstname: 'Hunt', city: 'Austin', save_in_address_book: true });
        expect(store.shippingAddress.get()).not.toHaveProperty('id');
        expect(store.selectedBillingAddressId.get()).toBeNull();
        expect(store.billingAddress.get()).toMatchObject({ city: 'Calder', save_in_address_book: false });
        expect(store.billingSameAsShipping.get()).toBe(false);
        expect(store.billingSynced.get()).toBe(true);
        expect(selectors.canPlaceOrder.get()).toBe(true);
        expectNoRequest();
    });

    it('a customer billing address of the address book is selected by its id', () => {
        boot(customerWithInitial(initialState({
            quoteAddresses: {
                shipping: { ...SECOND_ON_QUOTE, same_as_billing: '0' },
                billing: {
                    firstname: 'Veronica', lastname: 'Costello', street: ['6146 Honey Bluff Parkway'], city: 'Calder',
                    region: 'Michigan', region_code: 'MI', region_id: '33', postcode: '49628-7978', country_id: 'US',
                    telephone: '(555) 229-3326', customer_address_id: '1',
                },
                billingSameAsShipping: false,
            },
        })));

        expect(store.selectedBillingAddressId.get()).toBe('1');
        expect(store.billingAddress.get()?.id).toBe('1');
        expect(store.billingSameAsShipping.get()).toBe(false);
        expect(store.billingSynced.get()).toBe(true);
        expectNoRequest();
    });

    it('without the stored state the rates are asked and the method is saved as before', async () => {
        shippingMocks.estimateGuestShippingMethods.mockResolvedValue([rate('flatrate', 'flatrate')]);
        shippingMocks.saveGuestShippingInformation.mockResolvedValue({
            payment_methods: [{ code: 'checkmo', title: 'Check / Money order' }],
            totals: { grand_total: '39.00' } as Totals,
        });
        boot(guestWithInitial(null));

        expect(store.estimateState.get()).not.toBe('ready');
        expect(store.appliedShippingMethod.get()).toBeNull();
        await vi.waitFor(() => { expect(store.appliedShippingMethod.get()).toEqual(FLAT); });
        expect(shippingMocks.estimateGuestShippingMethods).toHaveBeenCalledTimes(1);
        expect(shippingMocks.saveGuestShippingInformation).toHaveBeenCalledTimes(1);
        expect(scheduled).toHaveLength(0);
    });

    it('a saved address edited since the quote took it is selected, but the stored state is not trusted', async () => {
        shippingMocks.estimateCustomerShippingMethods.mockResolvedValue([rate('flatrate', 'flatrate')]);
        shippingMocks.saveCustomerShippingInformation.mockResolvedValue({
            payment_methods: [{ code: 'checkmo', title: 'Check / Money order' }],
            totals: { grand_total: '39.00' } as Totals,
        });
        boot(customerWithInitial(initialState({
            quoteAddresses: {
                shipping: { ...SECOND_ON_QUOTE, street: ['1 Old Street'] },
                billing: null,
                billingSameAsShipping: true,
            },
        })));

        expect(store.selectedShippingAddressId.get()).toBe('2');
        expect(store.estimateState.get()).not.toBe('ready');
        expect(store.availableShippingMethods.get()).toEqual([]);
        expect(scheduled).toHaveLength(0);
        await vi.waitFor(() => { expect(shippingMocks.saveCustomerShippingInformation).toHaveBeenCalledTimes(1); });
        expect(shippingMocks.estimateCustomerShippingMethods).toHaveBeenCalledTimes(1);
    });

    it('a quote address whose saved address is gone keeps the default address and asks the rates', () => {
        const config = customerWithInitial(initialState({
            quoteAddresses: {
                shipping: { ...SECOND_ON_QUOTE, customer_address_id: 99 },
                billing: null,
                billingSameAsShipping: true,
            },
        }));
        setCheckoutConfig(withPaymentRenderers(config));
        hydrateStore(store, config);

        expect(store.selectedShippingAddressId.get()).toBe('1');
        expect(store.estimateState.get()).toBe('idle');
        const flow = fakeFlow();
        startInitialRequests(store, flow, schedule);
        expect(flow.estimateShipping).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['is not among the stored rates', { appliedShippingMethod: { carrier_code: 'ups', method_code: 'GND' } }],
        ['is an error row', { shippingMethods: [{ ...rate('flatrate', 'flatrate'), available: false }] }],
    ])('a confirmed method that %s is ignored', (_title, extra) => {
        const config = guestWithInitial(initialState(extra as Partial<InitialStateConfig>));
        setCheckoutConfig(withPaymentRenderers(config));
        hydrateStore(store, config);

        expect(store.estimateState.get()).toBe('idle');
        expect(store.appliedShippingMethod.get()).toBeNull();
        const flow = fakeFlow();
        startInitialRequests(store, flow, schedule);
        expect(flow.estimateShipping).toHaveBeenCalledTimes(1);
    });

    it('an incomplete quote address is not enough for the stored state', () => {
        const config = guestWithInitial(
            initialState(),
            { email: 'guest@example.com', shippingAddress: { ...SHIPPING, city: null }, billingAddress: null }
        );
        setCheckoutConfig(withPaymentRenderers(config));
        hydrateStore(store, config);

        expect(store.estimateState.get()).toBe('idle');
        expect(store.appliedShippingMethod.get()).toBeNull();
    });

    it('a draft that puts another destination in the form gets its own estimate', () => {
        restoreDraftMock.mockImplementation((target) => {
            const current = target.shippingAddress.get();
            if (current) target.shippingAddress.set({ ...current, postcode: '10001' });
            target.shippingDirty.set(true);
        });
        const config = guestWithInitial(initialState());
        setCheckoutConfig(withPaymentRenderers(config));
        hydrateStore(store, config);

        expect(restoreDraftMock).toHaveBeenCalledWith(store, config);
        expect(store.estimateState.get()).toBe('idle');
        const flow = fakeFlow();
        startInitialRequests(store, flow, schedule);
        expect(flow.estimateShipping).toHaveBeenCalledTimes(1);
        expect(scheduled).toHaveLength(0);
    });

    it('a draft that only changed a name keeps the stored rates and is saved at once', () => {
        restoreDraftMock.mockImplementation((target) => {
            const current = target.shippingAddress.get();
            if (current) target.shippingAddress.set({ ...current, firstname: 'Typed' });
            target.shippingDirty.set(true);
        });
        const config = guestWithInitial(initialState());
        setCheckoutConfig(withPaymentRenderers(config));
        hydrateStore(store, config);

        expect(store.estimateState.get()).toBe('ready');
        const flow = fakeFlow();
        startInitialRequests(store, flow, schedule);
        expect(flow.estimateShipping).toHaveBeenCalledTimes(1);
    });

    it('the late refresh completes the stored list below its rows without closing the gate and keeps the confirmed selection', async () => {
        const { selectors } = boot(guestWithInitial(initialState()));
        acceptAgreements();
        let answer: (rates: ShippingMethod[]) => void = () => undefined;
        shippingMocks.estimateGuestShippingMethods.mockReturnValue(
            new Promise<ShippingMethod[]>((resolve) => { answer = resolve; })
        );

        scheduled[0]!();
        await Promise.resolve();
        expect(shippingMocks.estimateGuestShippingMethods).toHaveBeenCalledTimes(1);
        expect(store.isLoadingShippingMethods.get()).toBe(false);
        expect(store.estimateState.get()).toBe('ready');
        expect(store.shippingDirty.get()).toBe(false);
        expect(selectors.canPlaceOrder.get()).toBe(true);

        answer([rate('tablerate', 'bestway'), rate('flatrate', 'flatrate')]);
        await vi.waitFor(() => { expect(store.availableShippingMethods.get()).toHaveLength(2); });
        // The row on screen stays first: the rate the stored list missed goes below it.
        expect(store.availableShippingMethods.get().map((m) => m.carrier_code)).toEqual(['flatrate', 'tablerate']);
        expect(store.selectedShippingMethod.get()).toEqual(FLAT);
        expect(store.appliedShippingMethod.get()).toEqual(FLAT);
        expect(selectors.canPlaceOrder.get()).toBe(true);
        expect(shippingMocks.saveGuestShippingInformation).not.toHaveBeenCalled();
    });

    it('a refreshed list without the confirmed method selects another rate and saves it', async () => {
        boot(guestWithInitial(initialState()));
        shippingMocks.estimateGuestShippingMethods.mockResolvedValue([rate('tablerate', 'bestway')]);
        shippingMocks.saveGuestShippingInformation.mockResolvedValue({
            payment_methods: [{ code: 'checkmo', title: 'Check / Money order' }],
            totals: { grand_total: '41.00' } as Totals,
        });

        scheduled[0]!();
        const best = { carrier_code: 'tablerate', method_code: 'bestway' };
        await vi.waitFor(() => { expect(store.appliedShippingMethod.get()).toEqual(best); });
        expect(store.selectedShippingMethod.get()).toEqual(best);
        expect(shippingMocks.saveGuestShippingInformation).toHaveBeenCalledTimes(1);
        const [, request] = shippingMocks.saveGuestShippingInformation.mock.calls[0]!;
        expect(request.addressInformation.shipping_carrier_code).toBe('tablerate');
    });

    it('a failed refresh shows nothing and leaves the gate open', async () => {
        const { flow, selectors } = boot(guestWithInitial(initialState()));
        acceptAgreements();
        shippingMocks.estimateGuestShippingMethods.mockRejectedValue(new Error('offline'));

        await flow.refreshShippingRatesSilently();

        expect(store.globalError.get()).toBeNull();
        expect(store.sectionStatus.get()['shipping-methods']).toBeNull();
        expect(store.estimateState.get()).toBe('ready');
        expect(store.availableShippingMethods.get()).toHaveLength(1);
        expect(selectors.canPlaceOrder.get()).toBe(true);
    });

    it('a refresh answered after the destination changed is dropped', async () => {
        const { flow } = boot(guestWithInitial(initialState()));
        let answer: (rates: ShippingMethod[]) => void = () => undefined;
        shippingMocks.estimateGuestShippingMethods.mockReturnValueOnce(
            new Promise<ShippingMethod[]>((resolve) => { answer = resolve; })
        );

        const refresh = flow.refreshShippingRatesSilently();
        // Not enough for rates any more, so the edit itself asks nothing.
        store.shippingAddress.set({ ...store.shippingAddress.get()!, postcode: '' });
        flow.scheduleShippingEstimate();
        answer([rate('tablerate', 'bestway'), rate('ups', 'GND')]);
        await refresh;

        expect(store.availableShippingMethods.get().map((m) => m.carrier_code)).toEqual(['flatrate']);
        expect(shippingMocks.estimateGuestShippingMethods).toHaveBeenCalledTimes(1);
    });

    it('nothing is refreshed while the rates are not the confirmed ones', async () => {
        const { flow } = boot(guestWithInitial(null, { email: null, shippingAddress: null, billingAddress: null }));

        await flow.refreshShippingRatesSilently();

        expect(shippingMocks.estimateGuestShippingMethods).not.toHaveBeenCalled();
    });

    it('the coupon of the quote totals is shown as applied', () => {
        const base = guestConfig(null);
        hydrateStore(store, { ...base, totalsData: { ...base.totalsData, coupon_code: 'H20' } } as CheckoutConfig);
        expect(store.appliedCoupon.get()).toBe('H20');

        const empty = createStore();
        hydrateStore(empty, guestConfig(null));
        expect(empty.appliedCoupon.get()).toBeNull();
    });

    describe('a saved address in a country the store does not sell to', () => {
        /** The countries the store sells to: Luxembourg is not one of them. */
        const DIRECTORY = { US: { name: 'United States' }, IT: { name: 'Italy' } };

        /** The customer of `customerWithInitial` with address 1 moved to `country` and the store's directory. */
        function customerAbroad(initial: InitialStateConfig | null, country = 'LU', extra: Record<string, unknown> = {}): CheckoutConfig {
            const config = customerWithInitial(initial);
            const customer = config.customerData as CustomerDataAuthenticated;
            return {
                ...config,
                directoryData: DIRECTORY,
                customerData: {
                    ...customer,
                    addresses: { ...customer.addresses, '1': { ...customer.addresses['1']!, country_id: country } },
                    ...extra,
                },
            } as unknown as CheckoutConfig;
        }

        it('is not chosen as the default: the first allowed saved address is, for shipping and billing', () => {
            const config = customerAbroad(null);
            setCheckoutConfig(withPaymentRenderers(config));
            hydrateStore(store, config);

            expect(store.savedAddresses.get().map((a) => a.id)).toEqual(['1', '2']);
            expect(store.selectedShippingAddressId.get()).toBe('2');
            expect(store.shippingAddress.get()?.id).toBe('2');
            expect(store.selectedBillingAddressId.get()).toBe('2');
            expect(store.billingAddress.get()?.id).toBe('2');
        });

        it('named by the quote is not restored and the stored state is not trusted', () => {
            const config = customerAbroad(initialState({
                quoteAddresses: {
                    shipping: { ...SECOND_ON_QUOTE, country_id: 'LU', customer_address_id: 1 },
                    billing: { ...SECOND_ON_QUOTE, country_id: 'LU', customer_address_id: '1' },
                    billingSameAsShipping: false,
                },
            }));
            setCheckoutConfig(withPaymentRenderers(config));
            hydrateStore(store, config);

            expect(store.selectedShippingAddressId.get()).toBe('2');
            expect(store.selectedBillingAddressId.get()).toBe('2');
            expect(store.estimateState.get()).toBe('idle');
            expect(store.appliedShippingMethod.get()).toBeNull();
            const flow = fakeFlow();
            startInitialRequests(store, flow, schedule);
            expect(flow.estimateShipping).toHaveBeenCalledTimes(1);
        });

        it('leaves nothing selected when no saved address can be used, so the new address form opens', () => {
            const config = customerAbroad(null);
            const customer = config.customerData as CustomerDataAuthenticated;
            const abroad = {
                ...config,
                customerData: {
                    ...customer,
                    addresses: { ...customer.addresses, '2': { ...customer.addresses['2']!, country_id: 'LU' } },
                },
            } as unknown as CheckoutConfig;
            setCheckoutConfig(withPaymentRenderers(abroad));
            hydrateStore(store, abroad);

            expect(store.savedAddresses.get()).toHaveLength(2);
            expect(store.selectedShippingAddressId.get()).toBeNull();
            expect(store.shippingAddress.get()).toBeNull();
            expect(store.selectedBillingAddressId.get()).toBeNull();
            expect(store.billingAddress.get()).toBeNull();
            const flow = fakeFlow();
            startInitialRequests(store, flow, schedule);
            expect(flow.estimateShipping).not.toHaveBeenCalled();
        });

        it('a default id that names no listed address gives way to the first allowed one, never to an id without an address', () => {
            const config = customerAbroad(null, 'US', { default_shipping: '77', default_billing: '77' });
            setCheckoutConfig(withPaymentRenderers(config));
            hydrateStore(store, config);

            expect(store.selectedShippingAddressId.get()).toBe('1');
            expect(store.shippingAddress.get()?.id).toBe('1');
            expect(store.selectedBillingAddressId.get()).toBe('1');
            expect(store.billingAddress.get()?.id).toBe('1');
        });

        it('every country is allowed while the directory is unknown', () => {
            const config = { ...customerAbroad(null), directoryData: undefined } as unknown as CheckoutConfig;
            setCheckoutConfig(withPaymentRenderers(config));
            hydrateStore(store, config);

            expect(store.selectedShippingAddressId.get()).toBe('1');
        });
    });

    describe('extension attributes of the quote address', () => {
        const DECLARED = [{
            code: 'sdi_code', label: 'SDI code', type: 'text', target: 'extension_attributes', forms: ['shipping'],
            required: false, pattern: null, maxLength: null, options: [], countries: [], autocomplete: null, hint: null, sortOrder: 10,
        }];
        const ATTRIBUTES = { sdi_code: 'ABC1234', carrier_point_id: 'HL-001', carrier_flag: true, carrier_rank: 3 };

        function withAddressFields(config: CheckoutConfig): CheckoutConfig {
            return { ...config, hyperion: { ...config.hyperion, addressFields: DECLARED } } as unknown as CheckoutConfig;
        }

        it('keeps only the declared ones on the store address of a customer, and the next shipping save sends only those', async () => {
            shippingMocks.estimateCustomerShippingMethods.mockResolvedValue([rate('flatrate', 'flatrate')]);
            shippingMocks.saveCustomerShippingInformation.mockResolvedValue({
                payment_methods: [{ code: 'checkmo', title: 'Check / Money order' }],
                totals: { grand_total: '39.00' } as Totals,
            });
            boot(withAddressFields(customerWithInitial(initialState({
                appliedShippingMethod: { carrier_code: 'ups', method_code: 'GND' },
                quoteAddresses: {
                    shipping: { ...SHIPPING, customer_address_id: null, extension_attributes: ATTRIBUTES },
                    billing: null,
                    billingSameAsShipping: true,
                },
            }))));

            expect(store.shippingAddress.get()?.extension_attributes).toEqual({ sdi_code: 'ABC1234' });
            await vi.waitFor(() => { expect(shippingMocks.saveCustomerShippingInformation).toHaveBeenCalledTimes(1); });
            const [request] = shippingMocks.saveCustomerShippingInformation.mock.calls[0]!;
            expect(request.addressInformation.shipping_address.extension_attributes).toEqual({ sdi_code: 'ABC1234' });
            expect(request.addressInformation.billing_address?.extension_attributes).toEqual({ sdi_code: 'ABC1234' });
        });

        it('keeps none of them on a guest address when no address field is declared', () => {
            const config = guestWithInitial(null, {
                email: 'guest@example.com',
                shippingAddress: { ...SHIPPING, extension_attributes: ATTRIBUTES },
                billingAddress: null,
            });
            setCheckoutConfig(withPaymentRenderers(config));
            hydrateStore(store, config);

            expect(store.shippingAddress.get()).not.toHaveProperty('extension_attributes');
        });
    });
});

describe('hydration of a quote collected in store', () => {
    const PICKUP = { carrier_code: 'instore', method_code: 'pickup' };
    const FLAT = { carrier_code: 'flatrate', method_code: 'flatrate' };
    /** The quote shipping address of a pickup quote: the store's. */
    const STORE_ADDRESS = {
        ...SHIPPING,
        firstname: 'Anna',
        lastname: 'Rossi',
        street: ['Via Dante 7'],
        city: 'Milano',
        postcode: '20121',
        country_id: 'IT',
        region: 'Milano',
        region_code: 'MI',
        region_id: '739',
    };
    const OWN_BILLING = { ...SHIPPING, firstname: 'Anna', lastname: 'Rossi' };
    const VALUE = {
        address: { pickup_location_code: 'store_milano' },
        summary: { label: 'Pick up at', lines: ['Milano Store'] },
        state: { location: { pickup_location_code: 'store_milano', name: 'Milano Store' }, contact: { firstname: 'Anna', lastname: 'Rossi', telephone: '0212345678' } },
    };

    function pickupEntry(value: unknown): Record<string, unknown> {
        return {
            id: 'hyperion_store_pickup',
            match: { carrier: 'instore', method: 'pickup' },
            slot: 'replaces-address',
            tag: null,
            moduleUrl: null,
            kit: 'store-pickup',
            apiVersion: '1',
            required: true,
            sortOrder: 10,
            options: { available: true, blockedPaymentMethods: ['paypal_express'] },
            phrases: {},
            value,
        };
    }

    const INITIAL = {
        shippingMethods: [rate('flatrate', 'flatrate'), rate('instore', 'pickup')],
        paymentMethods: [{ code: 'checkmo', title: 'Check / Money order' }, { code: 'paypal_express', title: 'PayPal' }],
        appliedShippingMethod: PICKUP,
        quoteAddresses: null,
        fingerprint: 'f00d',
    } as unknown as InitialStateConfig;

    function guestPickup(value: unknown): CheckoutConfig {
        const config = guestConfig(
            { email: 'anna@example.com', shippingAddress: STORE_ADDRESS, billingAddress: OWN_BILLING } as unknown as GuestQuoteConfig,
            { selectedShippingMethod: { ...PICKUP, amount: 0 } }
        );
        return { ...config, hyperion: { ...config.hyperion, initial: INITIAL, shippingExtensions: [pickupEntry(value)] } } as unknown as CheckoutConfig;
    }

    function customerPickup(): CheckoutConfig {
        const base = customerFixture as unknown as CheckoutConfig;
        return {
            ...base,
            selectedShippingMethod: { ...PICKUP, amount: 0 },
            hyperion: {
                ...base.hyperion,
                guestQuote: null,
                shippingExtensions: [pickupEntry(VALUE)],
                initial: {
                    ...INITIAL,
                    quoteAddresses: { shipping: STORE_ADDRESS, billing: { ...OWN_BILLING, customer_address_id: 1 }, billingSameAsShipping: false },
                },
            },
        } as unknown as CheckoutConfig;
    }

    let store: Store;

    function boot(config: CheckoutConfig): FlowActions {
        setCheckoutConfig(withPaymentRenderers(config));
        hydrateStore(store, config);
        setStoreForTests(store);
        const flow = createFlowActions();
        startInitialRequests(store, flow, () => undefined);
        return flow;
    }

    function expectNoRequest(): void {
        for (const api of [shippingApi, paymentApi, couponApi]) {
            for (const fn of Object.values(vi.mocked(api))) expect(fn).not.toHaveBeenCalled();
        }
    }

    beforeEach(() => {
        vi.clearAllMocks();
        restoreDraftMock.mockReset();
        vi.mocked(shippingApi.estimateGuestShippingMethods).mockResolvedValue([]);
        store = createStore();
        expectedAgreements.set([]);
    });

    afterEach(() => {
        setStoreForTests(null);
    });

    it('starts a guest in pickup mode with the store address never in the delivery form, and asks nothing', async () => {
        boot(guestPickup(VALUE));
        await Promise.resolve();

        expect(store.deliveryMode.get()).toBe('pickup');
        expect(store.selectedShippingMethod.get()).toEqual(PICKUP);
        expect(store.shippingAddress.get()).toBeNull();
        expect(store.billingSameAsShipping.get()).toBe(false);
        expect(store.billingAddress.get()?.city).toBe('Austin');
        expect(store.parkedDelivery.get()).toEqual({ address: null, addressId: null, method: null, billingSame: true });
        expectNoRequest();
    });

    it('starts a customer in pickup mode with the default address parked for delivery, never the store address', async () => {
        boot(customerPickup());
        await Promise.resolve();

        expect(store.deliveryMode.get()).toBe('pickup');
        expect(store.selectedShippingMethod.get()).toEqual(PICKUP);
        const delivery = store.shippingAddress.get();
        expect(delivery?.id).toBe('1');
        expect(delivery?.city).toBe('Calder');
        expect(store.selectedShippingAddressId.get()).toBe('1');
        expect(store.parkedDelivery.get()).toMatchObject({ address: delivery, addressId: '1', method: null, billingSame: true });
        expect(store.billingSameAsShipping.get()).toBe(false);
        expectNoRequest();
    });

    it.each([
        ['guest', () => guestPickup(VALUE)],
        ['customer', () => {
            // A billing address typed in the checkout: the store holds the quote's own.
            const customer = customerPickup();
            const initial = customer.hyperion.initial!;
            return { ...customer, hyperion: { ...customer.hyperion, initial: { ...initial, quoteAddresses: { ...initial.quoteAddresses!, billing: OWN_BILLING } } } } as unknown as CheckoutConfig;
        }],
    ])('starts a %s pickup quote with the payment methods the quote offers, without those pickup mode hides, before any request', async (_who, config) => {
        let restoredWith: readonly unknown[] | null = null;
        restoreDraftMock.mockImplementationOnce((target: Store) => { restoredWith = target.availablePaymentMethods.get(); });
        boot(config());
        await Promise.resolve();

        expect(store.availablePaymentMethods.get()).toEqual(INITIAL.paymentMethods);
        expect(offeredPaymentMethods(store.availablePaymentMethods.get(), store.totals.get()).map((m) => m.code)).toEqual(['checkmo']);
        expect(store.selectedPaymentMethod.get()).not.toBe('paypal_express');
        // The draft is put back over the methods, so a method it holds can be selected again.
        expect(restoredWith).toEqual(INITIAL.paymentMethods);
        // The store still saves its shipping information: nothing else is taken as confirmed.
        expect(store.appliedShippingMethod.get()).toBeNull();
        expectNoRequest();
    });

    it('leaves the payment methods of a pickup quote to the first save when the billing address is not the quote\'s own or the quote is not saved with the pickup rate', () => {
        const customer = customerPickup();
        boot({
            ...customer,
            hyperion: { ...customer.hyperion, initial: { ...customer.hyperion.initial!, quoteAddresses: { ...customer.hyperion.initial!.quoteAddresses!, billingSameAsShipping: true } } },
        } as CheckoutConfig);
        expect(store.availablePaymentMethods.get()).toEqual([]);
        setStoreForTests(null);

        store = createStore();
        const guest = guestPickup(VALUE);
        boot({ ...guest, hyperion: { ...guest.hyperion, initial: { ...INITIAL, appliedShippingMethod: FLAT } } } as unknown as CheckoutConfig);
        expect(store.deliveryMode.get()).toBe('pickup');
        expect(store.availablePaymentMethods.get()).toEqual([]);
    });

    it('hides the payment methods the pickup entry blocks, and keeps the rest', () => {
        boot(guestPickup(VALUE));
        store.availablePaymentMethods.set(INITIAL.paymentMethods);
        store.selectedPaymentMethod.set(null);

        expect(createSelectors(store).paymentMethodSelected.get()).toBe(false);
        store.selectedPaymentMethod.set('paypal_express');
        expect(createSelectors(store).paymentMethodSelected.get()).toBe(false);
        store.selectedPaymentMethod.set('checkmo');
        expect(createSelectors(store).paymentMethodSelected.get()).toBe(true);
    });

    it('hydrates a pickup quote whose entry holds no store as a delivery quote', () => {
        boot(guestPickup(null));

        expect(store.deliveryMode.get()).toBe('ship');
        expect(store.parkedDelivery.get()).toBeNull();
        expect(store.shippingAddress.get()?.city).toBe('Milano');
    });

    it('a quote with another rate is hydrated as before, whatever the pickup entry holds', () => {
        const config = guestPickup(VALUE);
        boot({ ...config, selectedShippingMethod: { ...FLAT, amount: 5 } } as CheckoutConfig);

        expect(store.deliveryMode.get()).toBe('ship');
        expect(store.shippingAddress.get()?.city).toBe('Milano');
    });
});

describe('hydration of a quote that ships to a pickup point put in place of the typed address', () => {
    let store: Store;
    let scheduled: Array<() => void>;
    const schedule = (task: () => void): void => { scheduled.push(task); };

    const KIT_RATE = { carrier_code: 'hyperionlocker', method_code: 'locker_kit' };
    const POINT_ON_QUOTE = { ...SHIPPING, company: 'Lamar Boulevard Pickup Shop', street: ['1000 N Lamar Blvd'], postcode: '78703' };
    const POINT_VALUE = {
        address: { hyperion_sample_locker_id: 'HK-102' },
        summary: { label: 'Your pickup point', lines: ['Lamar Boulevard Pickup Shop'] },
        state: {
            point: {
                id: 'HK-102',
                name: 'Lamar Boulevard Pickup Shop',
                address: { street: ['1000 N Lamar Blvd'], city: 'Austin', postcode: '78703', country_id: 'US' },
            },
        },
    };
    const KIT_ENTRY = {
        id: 'vendor_locker_kit',
        match: { carrier: 'hyperionlocker', method: 'locker_kit' },
        slot: 'below-method',
        tag: null,
        moduleUrl: null,
        kit: 'pickup-points',
        apiVersion: '1',
        required: true,
        sortOrder: 10,
        options: { endpoint: '/points', attribute: 'hyperion_sample_locker_id', overrideAddress: true, separateBilling: true },
        phrases: {},
        value: POINT_VALUE,
    };

    function initial(quoteAddresses: InitialStateConfig['quoteAddresses'] = null): InitialStateConfig {
        return {
            shippingMethods: [rate('flatrate', 'flatrate'), rate('hyperionlocker', 'locker_kit')],
            paymentMethods: [{ code: 'checkmo', title: 'Check / Money order' }],
            appliedShippingMethod: KIT_RATE,
            quoteAddresses,
            fingerprint: 'f00d',
        } as InitialStateConfig;
    }

    function withEntries(config: CheckoutConfig, entries: readonly unknown[]): CheckoutConfig {
        return { ...config, hyperion: { ...config.hyperion, shippingExtensions: entries } } as unknown as CheckoutConfig;
    }

    function guest(entries: readonly unknown[] = [KIT_ENTRY], billingAddress: unknown = null): CheckoutConfig {
        const config = guestConfig(
            { email: 'guest@example.com', shippingAddress: POINT_ON_QUOTE, billingAddress } as unknown as GuestQuoteConfig,
            { selectedShippingMethod: { ...KIT_RATE, amount: 4.5 } }
        );
        return withEntries({ ...config, hyperion: { ...config.hyperion, initial: initial() } } as CheckoutConfig, entries);
    }

    function customer(shipping: Record<string, unknown>): CheckoutConfig {
        const base = customerFixture as unknown as CheckoutConfig;
        const billing = { ...SHIPPING, city: 'Calder', postcode: '49628', region: 'Michigan', region_code: 'MI', region_id: '33' };
        return withEntries({
            ...base,
            hyperion: {
                ...base.hyperion,
                guestQuote: null,
                initial: initial({ shipping, billing, billingSameAsShipping: false } as unknown as InitialStateConfig['quoteAddresses']),
            },
            selectedShippingMethod: { ...KIT_RATE, amount: 4.5 },
        } as unknown as CheckoutConfig, [KIT_ENTRY]);
    }

    function boot(config: CheckoutConfig): { flow: ReturnType<typeof fakeFlow>; selectors: ReturnType<typeof createSelectors> } {
        setCheckoutConfig(withPaymentRenderers(config));
        hydrateStore(store, config);
        setStoreForTests(store);
        const flow = fakeFlow();
        startInitialRequests(store, flow, schedule);
        return { flow, selectors: createSelectors(store) };
    }

    beforeEach(() => {
        vi.clearAllMocks();
        restoreDraftMock.mockReset();
        store = createStore();
        scheduled = [];
        expectedAgreements.set([]);
    });

    afterEach(() => {
        setStoreForTests(null);
    });

    it('starts a guest on the override: the quote\'s address, the typed name kept, the billing address on its own, and no request', () => {
        const { flow, selectors } = boot(guest());
        const override = store.shippingAddressOverride.get();
        expect(override).toMatchObject({ extensionId: 'vendor_locker_kit', keepContact: true, separateBilling: true });
        expect(override?.address).toMatchObject({ company: 'Lamar Boulevard Pickup Shop', street: ['1000 N Lamar Blvd'], city: 'Austin', country_id: 'US' });
        expect(effectiveShippingAddress(store)).toMatchObject({ firstname: 'Hunt', lastname: 'Four', telephone: '5125550100', company: 'Lamar Boulevard Pickup Shop' });
        // The quote had no billing address of its own: "same as shipping" stays the shopper's choice, the requests treat it as off.
        expect(store.billingSameAsShipping.get()).toBe(true);
        expect(billingFollowsShipping(store)).toBe(false);
        expect(selectors.canPlaceOrder.get()).toBe(false);
        expect(flow.estimateShipping).not.toHaveBeenCalled();
        expect(flow.syncBillingAddress).not.toHaveBeenCalled();
        expect(scheduled).toHaveLength(1);
    });

    it('starts a customer on the override with the point never asked into the address book, as the override or as the typed address', () => {
        boot(customer({ ...POINT_ON_QUOTE, firstname: 'Veronica', lastname: 'Costello' }));
        // The typed address is what a save sends once the override is gone (another rate, the chunk not loaded).
        expect(store.shippingAddress.get()).toMatchObject({ company: 'Lamar Boulevard Pickup Shop', save_in_address_book: false });
        expect(store.shippingAddressOverride.get()?.address.save_in_address_book).toBeUndefined();
        expect(effectiveShippingAddress(store)?.save_in_address_book).toBeUndefined();
        expect(effectiveShippingAddress(store)).toMatchObject({ firstname: 'Veronica', company: 'Lamar Boulevard Pickup Shop' });
    });

    it('keeps the address book flag of a typed quote address when the page starts without an override', () => {
        boot(withEntries(customer({ ...POINT_ON_QUOTE, firstname: 'Veronica', lastname: 'Costello' }), []));
        expect(store.shippingAddressOverride.get()).toBeNull();
        expect(store.shippingAddress.get()?.save_in_address_book).toBe(true);
    });

    it('starts without an override when the quote ships to an address of the address book', () => {
        boot(customer({ ...POINT_ON_QUOTE, customer_address_id: 1 }));
        expect(store.shippingAddressOverride.get()).toBeNull();
    });

    it('starts without an override when a draft put another address in the form', () => {
        restoreDraftMock.mockImplementation((target: Store) => {
            target.shippingAddress.set({ ...target.shippingAddress.get()!, street: ['1 Locker Street'] });
            return undefined as never;
        });
        boot(guest());
        expect(store.shippingAddressOverride.get()).toBeNull();
    });

    const without: Array<[string, readonly unknown[]]> = [
        ['the kit does not replace the address', [{ ...KIT_ENTRY, options: { ...KIT_ENTRY.options, overrideAddress: false } }]],
        ['the entry is not the pickup points kit', [{ ...KIT_ENTRY, kit: null, tag: 'vendor-locker', moduleUrl: '/locker.js' }]],
        ['the entry is for another rate', [{ ...KIT_ENTRY, match: { carrier: 'hyperionlocker', method: 'locker' } }]],
        ['the entry has no match', [{ ...KIT_ENTRY, match: null }]],
        ['the value restores the point by its id only', [{ ...KIT_ENTRY, value: { address: { hyperion_sample_locker_id: 'HK-102' } } }]],
        ['the restored point has no country', [{ ...KIT_ENTRY, value: { ...POINT_VALUE, state: { point: { ...POINT_VALUE.state.point, address: { street: ['1000 N Lamar Blvd'], country_id: ' ' } } } } }]],
    ];
    for (const [name, entries] of without) {
        it(`starts without an override when ${name}`, () => {
            boot(guest(entries));
            expect(store.shippingAddressOverride.get()).toBeNull();
            expect(billingFollowsShipping(store)).toBe(true);
        });
    }

    it('takes the first entry in the order of the host, by sortOrder', () => {
        const later = { ...KIT_ENTRY, id: 'vendor_later', sortOrder: 20, options: { ...KIT_ENTRY.options, separateBilling: false } };
        const first = { ...KIT_ENTRY, id: 'vendor_first', sortOrder: 5 };
        boot(guest([later, first]));
        expect(store.shippingAddressOverride.get()).toMatchObject({ extensionId: 'vendor_first', separateBilling: true });
    });
});
