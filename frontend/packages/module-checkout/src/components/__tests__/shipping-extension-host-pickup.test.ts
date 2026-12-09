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

import type { ShippingExtensionConfig, ShippingExtensionValue } from '../../../extension-api.js';
import { MagentoApiError } from '../../api/errors.js';
import * as paymentApi from '../../api/payment.js';
import * as shippingApi from '../../api/shipping.js';
import { setCheckoutConfig } from '../../bootstrap-config.js';
import paymentRenderers from '../../fixtures/payment-renderers.json' with { type: 'json' };
import { resetCheckoutContextForTests } from '../../extension/context.js';
import { resetGatesForTests, shippingExtensionsValid } from '../../extension/gates.js';
import { registerBuiltinModule, resetExtensionLoaderForTests, setModuleImporterForTests } from '../../extension/loader.js';
import { resetFiltersForTests } from '../../extension/request-filters.js';
import { restoredShippingExtensions } from '../../store/drafts.js';
import { flowActions, initFlowActions, resetFlowActionsForTests } from '../../store/flow-actions.js';
import { resetFlowSelectorsForTests } from '../../store/flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../../store/index.js';
import { stopOrderRecovery } from '../../store/recovery.js';
import { resetValidationRequestsForTests } from '../../store/validation-request.js';
import type { Address } from '../../types/address.js';
import type { CheckoutConfig } from '../../types/config.js';
import type { PaymentDetails, ShippingInformationRequest, ShippingMethod } from '../../types/shipping.js';
import type { Totals } from '../../types/totals.js';
import { declaredFields } from '../../utils/address-validation.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import { deliveryModeHiddenMethods } from '../../utils/payment-offer.js';
import { installShippingExtensions, resetShippingExtensionsForTests, SHIPPING_EXTENSION_SAVE_DELAY_MS, type ShippingExtensionHost } from '../shipping-extension-host.js';

const ORIGIN = 'https://shop.example';
const CHOOSE_STORE = 'Choose a store to collect your order.';

const rate = (carrier: string, method: string, amount: number): ShippingMethod => ({
    carrier_code: carrier, method_code: method, carrier_title: carrier, method_title: method,
    amount, base_amount: amount, available: true, error_message: '', price_excl_tax: amount, price_incl_tax: amount,
});

const FLAT = rate('flatrate', 'flatrate', 5);
const FLAT_METHOD = { carrier_code: 'flatrate', method_code: 'flatrate' };

const details = (): PaymentDetails => ({
    payment_methods: [{ code: 'checkmo', title: 'Check / Money order' }],
    totals: {
        grand_total: '52.00', base_grand_total: '52.00', subtotal: '52.00', base_subtotal: '52.00',
        discount_amount: '0', base_discount_amount: '0', subtotal_with_discount: '52.00', subtotal_incl_tax: '52.00',
        shipping_amount: '0', shipping_tax_amount: '0', shipping_incl_tax: '0', shipping_discount_amount: '0',
        tax_amount: '0', coupon_code: null, items_qty: '1', items: [], total_segments: [],
        quote_currency_code: 'EUR', base_currency_code: 'EUR',
    } as unknown as Totals,
});

const TYPED: Address = {
    country_id: 'US', city: 'Calder', firstname: 'Veronica', lastname: 'Costello', telephone: '555',
    postcode: '49628', street: ['1 Typed Street'], region_id: '33', save_in_address_book: true,
    custom_attributes: [{ attribute_code: 'fiscal_code', value: 'RSSNNA80A01F205X' }],
};
const SAVED: Address = { ...TYPED, id: '5', custom_attributes: [] };
const BILLING: Address = {
    country_id: 'IT', city: 'Torino', firstname: 'Anna', lastname: 'Rossi', telephone: '0111234567',
    postcode: '10121', street: ['Corso Francia 1'], region_id: '751', save_in_address_book: false,
};

/** The address the store pickup element sends for its store, as the contract of the events shapes it. */
const STORE_SNAPSHOT = {
    firstname: 'Anna', lastname: 'Rossi', telephone: '0212345678',
    street: ['Via Dante 7, scala B'], city: 'Milano', postcode: '20121', country_id: 'IT',
    region_id: 739, region: 'Milano', save_in_address_book: false,
};

const VALUE: ShippingExtensionValue = {
    address: { pickup_location_code: 'store_milano' },
    summary: { label: 'Pick up at', lines: ['Milano Store', 'Via Dante 7, scala B'] },
    state: { location: { pickup_location_code: 'store_milano' }, contact: { firstname: 'Anna', lastname: 'Rossi', telephone: '0212345678' } },
};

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
        blockedPaymentMethods: [],
    },
    phrases: {},
    value: null,
};

/** Stands for the store pickup element: it talks to the checkout through the public shipping events only. */
class FakeStorePickup extends HTMLElement {
    public static hyperionApi = '1';
    public context: unknown = null;
    public options: unknown = null;
    public method: unknown = null;
    /** Every value the host gave, with whether the element was connected then. */
    public readonly given: Array<{ value: ShippingExtensionValue | null; connected: boolean }> = [];
    private _value: ShippingExtensionValue | null = null;

    public get value(): ShippingExtensionValue | null { return this._value; }
    public set value(next: ShippingExtensionValue | null) {
        this._value = next;
        this.given.push({ value: next, connected: this.isConnected });
    }

    public choose(): void {
        this.emit('hyperion-shipping:address-override', { address: STORE_SNAPSHOT, keepContact: false, separateBilling: true });
        this.emit('hyperion-shipping:data', VALUE);
        this.emit('hyperion-shipping:valid', {});
    }

    public emit(name: string, detail: unknown): void {
        this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
    }
}

async function flush(): Promise<void> {
    for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function sent(): ShippingInformationRequest[] {
    return [
        ...vi.mocked(shippingApi.saveGuestShippingInformation).mock.calls.map(([, request]) => request),
        ...vi.mocked(shippingApi.saveCustomerShippingInformation).mock.calls.map(([request]) => request),
    ];
}

function lastShippingAddress(): Record<string, unknown> {
    const last = sent().at(-1);
    if (last === undefined) throw new Error('no shipping save was sent');
    return last.addressInformation.shipping_address as unknown as Record<string, unknown>;
}

describe('in-store pickup through the shipping extension host, the real flow actions and write queue', () => {
    let store: Store;
    let host: ShippingExtensionHost;

    beforeEach(() => {
        vi.clearAllMocks();
        setActiveCatalogForTests({});
        setCheckoutConfig({
            storeCode: 'default',
            hyperion: { enabled: true, extensionApi: '1.0-beta', shippingExtensions: [PICKUP_ENTRY], paymentRenderers },
        } as unknown as CheckoutConfig);
        resetGatesForTests();
        resetFiltersForTests();
        resetCheckoutContextForTests();
        resetFlowSelectorsForTests();
        resetValidationRequestsForTests();
        resetExtensionLoaderForTests(() => ORIGIN);
        if (!customElements.get('hc-store-pickup')) customElements.define('hc-store-pickup', FakeStorePickup);
        registerBuiltinModule('kit-store-pickup', () => Promise.resolve({}));
        setModuleImporterForTests(() => Promise.resolve({}));
        restoredShippingExtensions.set({});
        deliveryModeHiddenMethods.set([]);
        store = createStore();
        setStoreForTests(store);
        store.maskedQuoteId.set('masked-1');
        store.isGuest.set(true);
        store.email.set('anna@example.com');
        store.shippingAddress.set(TYPED);
        store.availableShippingMethods.set([FLAT]);
        store.estimateState.set('ready');
        store.selectedShippingMethod.set(FLAT_METHOD);
        store.appliedShippingMethod.set(FLAT_METHOD);
        store.selectedPaymentMethod.set('checkmo');
        vi.mocked(shippingApi.estimateGuestShippingMethods).mockResolvedValue([FLAT]);
        vi.mocked(shippingApi.estimateCustomerShippingMethods).mockResolvedValue([FLAT]);
        vi.mocked(shippingApi.saveGuestShippingInformation).mockResolvedValue(details());
        vi.mocked(shippingApi.saveCustomerShippingInformation).mockResolvedValue(details());
        vi.mocked(paymentApi.getGuestPaymentInformation).mockResolvedValue(details());
        vi.mocked(paymentApi.getCustomerPaymentInformation).mockResolvedValue(details());
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        initFlowActions();
        installShippingExtensions([PICKUP_ENTRY]);
        host = document.createElement('shipping-extension-host') as ShippingExtensionHost;
        host.placement = 'replaces-address';
        document.body.appendChild(host);
    });

    afterEach(async () => {
        // A host keeps drawing after it left the page: it must not take the element of the next test.
        host.placement = 'below-method';
        document.body.innerHTML = '';
        resetShippingExtensionsForTests();
        stopOrderRecovery();
        resetFlowActionsForTests();
        resetGatesForTests();
        resetFiltersForTests();
        setModuleImporterForTests(null);
        deliveryModeHiddenMethods.set([]);
        declaredFields.set(null);
        await flush();
        setStoreForTests(null);
        vi.restoreAllMocks();
    });

    /** Pickup mode with the element mounted in place of the address editor. */
    async function pickupMode(): Promise<FakeStorePickup> {
        await flowActions().setDeliveryMode('pickup');
        await vi.waitFor(() => expect(host.querySelector('hc-store-pickup')).not.toBeNull());
        await flush();
        return host.querySelector('hc-store-pickup') as unknown as FakeStorePickup;
    }

    /** The element reports its store; the save it asks for is answered. */
    async function chooseStore(kit: FakeStorePickup): Promise<void> {
        kit.choose();
        await wait(SHIPPING_EXTENSION_SAVE_DELAY_MS + 50);
        await flowActions().queue.whenIdle();
        await flush();
    }

    it('mounts the element on the pickup rate, which no list shows, and gives it that rate', async () => {
        const kit = await pickupMode();

        expect(kit.method).toMatchObject({ carrier_code: 'instore', method_code: 'pickup', method_title: 'In-Store Pickup', amount: 0 });
        expect(kit.value).toBeNull();
        expect(shippingExtensionsValid.get()).not.toBeNull();
        expect(sent()).toHaveLength(0);
    });

    it('saves the store address as sent, the location code and the pickup rate, with the guest email', async () => {
        const kit = await pickupMode();
        await chooseStore(kit);

        const request = sent().at(-1)!.addressInformation;
        expect(request.shipping_carrier_code).toBe('instore');
        expect(request.shipping_method_code).toBe('pickup');
        expect(lastShippingAddress()).toMatchObject({
            street: ['Via Dante 7, scala B'], city: 'Milano', postcode: '20121', country_id: 'IT',
            region_id: 739, region: 'Milano', email: 'anna@example.com',
            extension_attributes: { pickup_location_code: 'store_milano' },
        });
        expect(store.appliedShippingMethod.get()).toEqual({ carrier_code: 'instore', method_code: 'pickup' });
        expect(shippingExtensionsValid.get()).toBeNull();
    });

    it('never sends a saved address id, "same as billing" or an address book flag with the store address', async () => {
        store.isGuest.set(false);
        store.quoteId.set('7');
        store.savedAddresses.set([SAVED]);
        store.shippingAddress.set(SAVED);
        store.selectedShippingAddressId.set('5');
        const kit = await pickupMode();
        await chooseStore(kit);

        const address = lastShippingAddress();
        expect(address).not.toHaveProperty('customer_address_id');
        expect(address).not.toHaveProperty('same_as_billing');
        expect(address.save_in_address_book).toBe(0);
        expect(address).not.toHaveProperty('email');
    });

    it('omits the billing address while it is incomplete and never sends the copy of the store address', async () => {
        const kit = await pickupMode();
        // Whatever the box said: the store address asks for a billing address of its own.
        store.billingSameAsShipping.set(true);
        await chooseStore(kit);
        expect(sent().at(-1)!.addressInformation).not.toHaveProperty('billing_address');

        store.billingAddress.set(BILLING);
        flowActions().invalidateBillingSync();
        await flowActions().syncBillingAddress();
        await flush();

        expect(sent().at(-1)!.addressInformation.billing_address).toMatchObject({ city: 'Torino', street: ['Corso Francia 1'] });
        expect(store.billingSynced.get()).toBe(true);
    });

    it('adds none of the fields the store declares to the store address, and does not ask them of it', async () => {
        declaredFields.set({ missing: (address) => (address.custom_attributes?.length ? [] : ['fiscal_code']), render: () => null, describe: () => null });
        const kit = await pickupMode();
        await chooseStore(kit);

        expect(sent()).toHaveLength(1);
        expect(lastShippingAddress()).not.toHaveProperty('custom_attributes');
    });

    it('drops the store address and the location code when the order is delivered again, and gives the store back on return', async () => {
        const kit = await pickupMode();
        await chooseStore(kit);
        expect(store.shippingAddressOverride.get()).not.toBeNull();

        await flowActions().setDeliveryMode('ship');
        await flush();

        expect(store.shippingAddressOverride.get()).toBeNull();
        expect(store.shippingExtensionData.get()).not.toHaveProperty('hyperion_store_pickup');
        expect(host.querySelector('hc-store-pickup')).toBeNull();
        const delivery = sent().at(-1)!.addressInformation;
        expect(delivery.shipping_carrier_code).toBe('flatrate');
        expect(lastShippingAddress()).toMatchObject({ city: 'Calder' });
        expect(JSON.stringify(delivery)).not.toContain('store_milano');

        await flowActions().setDeliveryMode('pickup');
        await vi.waitFor(() => expect(host.querySelector('hc-store-pickup')).toBe(kit as unknown as Element));
        expect(kit.value).toEqual(VALUE);
        expect(store.shippingExtensionData.get().hyperion_store_pickup?.value).toEqual(VALUE);
    });

    it('sends an empty location code with the delivery save after pickup, so core drops the store the quote address keeps', async () => {
        const kit = await pickupMode();
        await chooseStore(kit);
        const before = sent().length;

        await flowActions().setDeliveryMode('ship');
        await flush();

        expect(sent().length).toBeGreaterThan(before);
        expect(sent().at(-1)!.addressInformation.shipping_carrier_code).toBe('flatrate');
        expect(lastShippingAddress()).toMatchObject({ city: 'Calder', extension_attributes: { pickup_location_code: '' } });
    });

    it('keeps the store chosen through a delivery rate list that comes back without the pickup rate', async () => {
        const kit = await pickupMode();
        await chooseStore(kit);
        await flowActions().setDeliveryMode('ship');
        await flush();

        // Another estimate for the delivery address: its list never holds the pickup rate.
        await flowActions().estimateShippingNow();
        await flush();
        await flowActions().setDeliveryMode('pickup');
        await flush();

        expect(kit.value).toEqual(VALUE);
    });

    it('gives the mounted element a null value when core refuses its store, and holds Place Order', async () => {
        const kit = await pickupMode();
        await chooseStore(kit);
        vi.mocked(shippingApi.saveGuestShippingInformation).mockRejectedValueOnce(new MagentoApiError(
            400, '400', 'Pickup Location Address does not match Shipping Address for In-Store Pickup Quote.', {}, [],
            { rawMessage: 'Pickup Location Address does not match Shipping Address for In-Store Pickup Quote.' }
        ));

        // The element reports a new contact for the same store: the save is refused.
        kit.emit('hyperion-shipping:data', { ...VALUE, state: { ...VALUE.state as object, contact: { firstname: 'Bea' } } });
        kit.emit('hyperion-shipping:valid', {});
        await wait(SHIPPING_EXTENSION_SAVE_DELAY_MS + 50);
        await flowActions().queue.whenIdle();
        await flush();

        expect(kit.given.at(-1)).toEqual({ value: null, connected: true });
        expect(store.shippingExtensionData.get().hyperion_store_pickup).toEqual({ value: null, valid: false, message: null });
        expect(shippingExtensionsValid.get()).not.toBeNull();
        expect(store.sectionStatus.get()['shipping-methods']).toBeNull();

        kit.emit('hyperion-shipping:invalid', { message: CHOOSE_STORE });
        await flush();
        expect(shippingExtensionsValid.get()).toBe(CHOOSE_STORE);
    });

    it('reads the payment information, not the rates, when the element asks for a refresh in pickup mode', async () => {
        const kit = await pickupMode();
        vi.mocked(paymentApi.getGuestPaymentInformation).mockClear();

        kit.emit('hyperion-shipping:rates-refresh', {});
        await flowActions().queue.whenIdle();
        await flush();

        expect(vi.mocked(shippingApi.estimateGuestShippingMethods)).not.toHaveBeenCalled();
        expect(vi.mocked(paymentApi.getGuestPaymentInformation)).toHaveBeenCalledTimes(1);
    });

    describe('a payment method and a store save held by an incomplete collector', () => {
        const TWO_METHODS = (): PaymentDetails => ({
            ...details(),
            payment_methods: [{ code: 'checkmo', title: 'Check / Money order' }, { code: 'banktransfer', title: 'Bank Transfer Payment' }],
        });
        const NO_PHONE = { ...VALUE, state: { ...VALUE.state as object, contact: { firstname: 'Anna', lastname: 'Rossi', telephone: '' } } };
        const COLLECTOR_PHONE = 'Tell us who collects the order.';

        /** The element reports its store with a contact it does not accept yet: the save is held. */
        function chooseStoreWithoutPhone(kit: FakeStorePickup): void {
            kit.emit('hyperion-shipping:address-override', { address: STORE_SNAPSHOT, keepContact: false, separateBilling: true });
            kit.emit('hyperion-shipping:data', NO_PHONE);
            kit.emit('hyperion-shipping:invalid', { message: COLLECTOR_PHONE });
        }

        /** The collector's phone is typed: the element reports a complete value, its save is answered. */
        async function completeCollector(kit: FakeStorePickup): Promise<void> {
            kit.emit('hyperion-shipping:data', VALUE);
            kit.emit('hyperion-shipping:valid', {});
            await wait(SHIPPING_EXTENSION_SAVE_DELAY_MS + 50);
            await flowActions().queue.whenIdle();
            await flush();
        }

        beforeEach(() => {
            vi.mocked(shippingApi.saveGuestShippingInformation).mockResolvedValue(TWO_METHODS());
            vi.mocked(paymentApi.getGuestPaymentInformation).mockResolvedValue(TWO_METHODS());
            vi.mocked(paymentApi.setGuestPaymentInformation).mockResolvedValue(true);
            store.selectedPaymentMethod.set(null);
            store.billingAddress.set(BILLING);
        });

        it('offers no payment method to a new quote before its first shipping save, then one to choose', async () => {
            // A guest quote without an address: core lists no payment method in the page configuration.
            store.shippingAddress.set(null);
            store.availableShippingMethods.set([]);
            store.estimateState.set('idle');
            store.selectedShippingMethod.set(null);
            store.appliedShippingMethod.set(null);
            const kit = await pickupMode();
            chooseStoreWithoutPhone(kit);
            await wait(SHIPPING_EXTENSION_SAVE_DELAY_MS + 50);
            await flush();

            expect(sent()).toHaveLength(0);
            expect(store.availablePaymentMethods.get()).toEqual([]);

            await completeCollector(kit);

            expect(sent()).toHaveLength(1);
            expect(store.availablePaymentMethods.get().map((method) => method.code)).toEqual(['checkmo', 'banktransfer']);
            // Several methods: none is chosen for the shopper.
            expect(store.selectedPaymentMethod.get()).toBeNull();
            expect(paymentApi.setGuestPaymentInformation).not.toHaveBeenCalled();
        });

        it('keeps a method chosen while the store save is held, and the next flush saves it after the store', async () => {
            store.availablePaymentMethods.set(TWO_METHODS().payment_methods);
            const kit = await pickupMode();
            chooseStoreWithoutPhone(kit);
            // What a choice in the payment list does.
            store.selectedPaymentMethod.set('checkmo');
            flowActions().savePaymentMethod();
            await wait(SHIPPING_EXTENSION_SAVE_DELAY_MS + 300);
            await flush();
            expect(sent()).toHaveLength(0);
            expect(paymentApi.setGuestPaymentInformation).not.toHaveBeenCalled();

            await completeCollector(kit);

            expect(sent()).toHaveLength(1);
            expect(store.selectedPaymentMethod.get()).toBe('checkmo');

            await flowActions().queue.flush();

            expect(paymentApi.setGuestPaymentInformation).toHaveBeenCalledTimes(1);
            const [, request] = vi.mocked(paymentApi.setGuestPaymentInformation).mock.calls[0]!;
            expect(request.paymentMethod).toEqual({ method: 'checkmo' });
            expect(vi.mocked(shippingApi.saveGuestShippingInformation).mock.invocationCallOrder[0]!)
                .toBeLessThan(vi.mocked(paymentApi.setGuestPaymentInformation).mock.invocationCallOrder[0]!);
            expect(store.selectedPaymentMethod.get()).toBe('checkmo');
        });
    });
});
