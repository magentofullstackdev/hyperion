// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const flow = {
    saveShippingAndEstimateTotals: vi.fn().mockResolvedValue(undefined),
    estimateShippingNow: vi.fn().mockResolvedValue(undefined),
    estimateShipping: vi.fn().mockResolvedValue(undefined),
    invalidateBillingSync: vi.fn(),
    syncBillingAddress: vi.fn().mockResolvedValue(undefined),
    flushShippingForm: vi.fn(),
};
vi.mock('../../store/flow-actions.js', () => ({
    flowActions: () => flow,
}));

import type { ShippingExtensionConfig, ShippingExtensionValue } from '../../../extension-api.js';
import { setCheckoutConfig } from '../../bootstrap-config.js';
import { billingFollowsShipping, effectiveShippingAddress } from '../../extension/address-override.js';
import { resetCheckoutContextForTests } from '../../extension/context.js';
import { resetGatesForTests } from '../../extension/gates.js';
import { resetExtensionLoaderForTests, setModuleImporterForTests } from '../../extension/loader.js';
import { resetFiltersForTests } from '../../extension/request-filters.js';
import {
    DRAFT_WRITE_DELAY_MS,
    OVERRIDE_KEY_PREFIX,
    discardDrafts,
    draftKey,
    readDraft,
    restoreDraft,
    restoredShippingExtensions,
    startDraftPersistence,
} from '../../store/drafts.js';
import { resetFlowSelectorsForTests } from '../../store/flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../../store/index.js';
import { resetValidationRequestsForTests } from '../../store/validation-request.js';
import type { Address } from '../../types/address.js';
import type { CheckoutConfig } from '../../types/config.js';
import type { ShippingMethod } from '../../types/shipping.js';
import { resetShippingExtensionsForTests, startShippingExtensions } from '../shipping-extension-host.js';

const ORIGIN = 'https://shop.example';
const STORE_CODE = 'default';
const GUEST_QUOTE = 'masked-1';
const CUSTOMER_QUOTE = '2705';
const CONFIG = { storeCode: STORE_CODE, hyperion: { enabled: true, extensionApi: '1.0-beta' } } as unknown as CheckoutConfig;

const created: HTMLElement[] = [];

class TestPicker extends HTMLElement {
    public static hyperionApi = '1';
    public context: unknown = null;
    public options: unknown = null;
    public method: unknown = null;
    public value: unknown = null;

    public constructor() {
        super();
        created.push(this);
    }
}

const rate = (carrier: string, method: string, amount: number): ShippingMethod => ({
    carrier_code: carrier,
    method_code: method,
    carrier_title: carrier,
    method_title: method,
    amount,
    base_amount: amount,
    available: true,
    error_message: '',
    price_excl_tax: amount,
    price_incl_tax: amount,
});

const LOCKER_RATE = { carrier_code: 'locker', method_code: 'standard' };
const FLAT_RATE = { carrier_code: 'flatrate', method_code: 'flatrate' };
const POINT_VALUE: ShippingExtensionValue = { address: { locker_id: 'HL-001' } };
const POINT = {
    firstname: 'Locker',
    lastname: 'HL-001',
    company: 'Congress Avenue Locker',
    street: ['100 Congress Ave'],
    city: 'Austin',
    postcode: '78701',
    country_id: 'US',
    region_id: '57',
};

const HOME: Address = {
    firstname: 'Veronica',
    lastname: 'Costello',
    street: ['77 Home Avenue'],
    city: 'Calder',
    postcode: '49628',
    country_id: 'US',
    region_id: '33',
    telephone: '5552293326',
};

const SAVED: Address = { ...HOME, street: ['5 Saved Road'], id: '1', customer_id: '7' };

function entry(value: ShippingExtensionValue | null): ShippingExtensionConfig {
    return {
        id: 'vendor_locker',
        match: { carrier: 'locker', method: null },
        slot: 'below-method',
        tag: 'test-typed-address-picker',
        moduleUrl: `${ORIGIN}/static/Vendor_Locker/js/picker.js`,
        kit: null,
        apiVersion: '1',
        required: false,
        sortOrder: 10,
        options: {},
        phrases: {},
        value,
    };
}

async function flush(): Promise<void> {
    for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

function emit(el: HTMLElement, name: string, detail: unknown): void {
    el.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
}

function emitPoint(separateBilling = false, address: Record<string, unknown> = POINT): void {
    emit(created[created.length - 1]!, 'hyperion-shipping:address-override', { address, keepContact: true, separateBilling });
}

type Shopper = 'guest' | 'customer';

interface Page {
    store: Store;
    stopDrafts: () => void;
}

let page: Page | null = null;

/** A page of the checkout up to the start of the host: identity, the quote's address and rate, the draft restored and written. */
function openPage(shopper: Shopper, hydrated: Address | null, selectedId: string | null = null): Store {
    const store = createStore();
    setStoreForTests(store);
    if (shopper === 'guest') {
        store.isGuest.set(true);
        store.maskedQuoteId.set(GUEST_QUOTE);
        store.email.set('guest@example.com');
    } else {
        store.isGuest.set(false);
        store.quoteId.set(CUSTOMER_QUOTE);
        store.customer.set({ id: 7, email: 'roni_cost@example.com', firstname: 'Veronica', addresses: {} } as never);
        store.email.set('roni_cost@example.com');
        store.savedAddresses.set([SAVED]);
    }
    store.shippingAddress.set(hydrated);
    store.selectedShippingAddressId.set(selectedId);
    store.availableShippingMethods.set([rate('flatrate', 'flatrate', 5), rate('locker', 'standard', 3)]);
    store.estimateState.set('ready');
    store.selectedShippingMethod.set(LOCKER_RATE);
    restoreDraft(store, CONFIG);
    page = { store, stopDrafts: startDraftPersistence(store, CONFIG) };
    return store;
}

/** The page is left: the draft is written from what the store holds now, every module state goes. */
function leavePage(): void {
    if (page === null) return;
    // The shipping save of the point was confirmed before the reload.
    page.store.shippingDirty.set(false);
    window.dispatchEvent(new Event('pagehide'));
    page.stopDrafts();
    page = null;
    resetShippingExtensionsForTests();
}

/** The quote's address after the point was saved, as hydration hands it to the next page. */
function quoteAddressOf(store: Store, shopper: Shopper): Address {
    const point = { ...effectiveShippingAddress(store)! };
    delete point.id;
    delete point.customer_id;
    return shopper === 'customer' ? { ...point, save_in_address_book: true } : point;
}

/** First page life: the shopper's address, the locker rate, a point picked and saved. Returns the quote's address. */
async function pickPoint(shopper: Shopper, address: Address, selectedId: string | null = null, separateBilling = false): Promise<Address> {
    const store = openPage(shopper, address, selectedId);
    startShippingExtensions([entry(null)]);
    await flush();
    emit(created[created.length - 1]!, 'hyperion-shipping:data', POINT_VALUE);
    emitPoint(separateBilling);
    await flush();
    const quoteAddress = quoteAddressOf(store, shopper);
    leavePage();
    return quoteAddress;
}

/** A reload on the point rate: the page starts from the point, the restored element puts it in place again. */
async function reloadOnPoint(shopper: Shopper, quoteAddress: Address, beforeHost?: (store: Store) => Promise<void>, separateBilling = false): Promise<Store> {
    const store = openPage(shopper, { ...quoteAddress });
    if (beforeHost) await beforeHost(store);
    startShippingExtensions([entry(POINT_VALUE)]);
    await flush();
    emitPoint(separateBilling);
    await flush();
    return store;
}

function storedShippingOf(shopper: Shopper): ReturnType<typeof readDraft> {
    return readDraft(STORE_CODE, shopper === 'guest' ? GUEST_QUOTE : CUSTOMER_QUOTE);
}

describe('the override a restored element sends again on a reloaded page', () => {
    beforeEach(() => {
        for (const fn of Object.values(flow)) fn.mockClear();
        created.length = 0;
        window.sessionStorage.clear();
        setCheckoutConfig(CONFIG);
        resetFlowSelectorsForTests();
        resetCheckoutContextForTests();
        resetExtensionLoaderForTests(() => ORIGIN);
        setModuleImporterForTests(() => {
            if (!customElements.get('test-typed-address-picker')) customElements.define('test-typed-address-picker', class extends TestPicker {});
            return Promise.resolve({});
        });
        resetGatesForTests();
        resetFiltersForTests();
        resetValidationRequestsForTests();
        restoredShippingExtensions.set({});
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(async () => {
        page?.stopDrafts();
        page = null;
        resetShippingExtensionsForTests();
        setModuleImporterForTests(null);
        resetFiltersForTests();
        resetGatesForTests();
        await flush();
        setStoreForTests(null);
        window.sessionStorage.clear();
        vi.restoreAllMocks();
    });

    it('adopts the point the quote already ships to without an estimate or a save', async () => {
        const quoteAddress = await pickPoint('guest', HOME);
        expect(flow.estimateShippingNow).toHaveBeenCalledTimes(1);
        for (const fn of Object.values(flow)) fn.mockClear();
        const store = await reloadOnPoint('guest', quoteAddress);
        expect(store.shippingAddressOverride.get()).toMatchObject({ extensionId: 'vendor_locker', keepContact: true });
        expect(effectiveShippingAddress(store)).toMatchObject({ street: ['100 Congress Ave'], company: 'Congress Avenue Locker', firstname: 'Veronica' });
        expect(flow.estimateShippingNow).not.toHaveBeenCalled();
        expect(flow.flushShippingForm).not.toHaveBeenCalled();
        expect(flow.saveShippingAndEstimateTotals).not.toHaveBeenCalled();
        expect(flow.invalidateBillingSync).not.toHaveBeenCalled();
        expect(store.shippingDirty.get()).toBe(false);
    });

    it('adopts it when the quote holds the street in fewer lines', async () => {
        const quoteAddress = await pickPoint('guest', HOME);
        for (const fn of Object.values(flow)) fn.mockClear();
        const store = openPage('guest', { ...quoteAddress, street: ['100 Congress Ave Suite 2'] });
        startShippingExtensions([entry(POINT_VALUE)]);
        await flush();
        emitPoint(false, { ...POINT, street: ['100 Congress Ave', 'Suite 2'] });
        await flush();
        expect(store.shippingAddressOverride.get()).not.toBeNull();
        expect(flow.estimateShippingNow).not.toHaveBeenCalled();
    });

    it('adopts it when the quote holds a region id the point sent as a code only', async () => {
        const quoteAddress = await pickPoint('guest', HOME);
        for (const fn of Object.values(flow)) fn.mockClear();
        const store = openPage('guest', { ...quoteAddress, region_id: '57', region: { region: 'Texas', region_code: 'TX', region_id: 57 } });
        startShippingExtensions([entry(POINT_VALUE)]);
        await flush();
        emitPoint(false, { ...POINT, region_id: undefined, region: 'TX' });
        await flush();
        expect(store.shippingAddressOverride.get()).not.toBeNull();
        expect(flow.estimateShippingNow).not.toHaveBeenCalled();
        expect(flow.saveShippingAndEstimateTotals).not.toHaveBeenCalled();
    });

    it('still estimates at once when the restored point is in another region of the same place', async () => {
        const quoteAddress = await pickPoint('guest', HOME);
        for (const fn of Object.values(flow)) fn.mockClear();
        openPage('guest', { ...quoteAddress, region_id: '57' });
        startShippingExtensions([entry(POINT_VALUE)]);
        await flush();
        emitPoint(false, { ...POINT, region_id: 12, region: 'California' });
        await flush();
        expect(flow.estimateShippingNow).toHaveBeenCalledTimes(1);
    });

    it('still estimates at once when the restored point is not the address the quote holds', async () => {
        const quoteAddress = await pickPoint('guest', HOME);
        for (const fn of Object.values(flow)) fn.mockClear();
        const store = openPage('guest', { ...quoteAddress });
        startShippingExtensions([entry(POINT_VALUE)]);
        await flush();
        emitPoint(false, { ...POINT, street: ['200 Congress Ave'] });
        await flush();
        expect(store.shippingAddressOverride.get()).not.toBeNull();
        expect(flow.estimateShippingNow).toHaveBeenCalledTimes(1);
    });

    it('turns "same as shipping" off for a guest who had no billing address of its own, and asks the billing write only through the form', async () => {
        const quoteAddress = await pickPoint('guest', HOME, null, true);
        for (const fn of Object.values(flow)) fn.mockClear();
        const store = await reloadOnPoint('guest', quoteAddress, undefined, true);
        expect(store.billingSameAsShipping.get()).toBe(true);
        expect(billingFollowsShipping(store)).toBe(false);
        expect(flow.invalidateBillingSync).toHaveBeenCalledTimes(1);
        // The flow sends it only when the billing form holds a complete address.
        expect(flow.syncBillingAddress).toHaveBeenCalledTimes(1);
        expect(flow.estimateShippingNow).not.toHaveBeenCalled();
    });

    it('leaves a billing address of its own alone: nothing to invalidate, nothing to send', async () => {
        const quoteAddress = await pickPoint('guest', HOME, null, true);
        for (const fn of Object.values(flow)) fn.mockClear();
        const store = await reloadOnPoint('guest', quoteAddress, async (reloaded) => {
            reloaded.billingSameAsShipping.set(false);
            reloaded.billingAddress.set({ ...HOME, street: ['1 Billing Street'] });
        }, true);
        expect(billingFollowsShipping(store)).toBe(false);
        expect(flow.invalidateBillingSync).not.toHaveBeenCalled();
        expect(flow.syncBillingAddress).not.toHaveBeenCalled();
        expect(flow.estimateShippingNow).not.toHaveBeenCalled();
    });

    it('keeps the point out of a customer\'s address book: the address the next save sends carries no book flag', async () => {
        const quoteAddress = await pickPoint('customer', SAVED, '1', true);
        expect(quoteAddress.save_in_address_book).toBe(true);
        const store = await reloadOnPoint('customer', quoteAddress, undefined, true);
        expect(store.shippingAddress.get()?.save_in_address_book).toBe(true);
        expect(effectiveShippingAddress(store)?.save_in_address_book).toBeUndefined();
    });
});

describe('the address the shopper had before a pickup point, across reloads', () => {
    beforeEach(() => {
        for (const fn of Object.values(flow)) fn.mockClear();
        created.length = 0;
        window.sessionStorage.clear();
        setCheckoutConfig(CONFIG);
        resetFlowSelectorsForTests();
        resetCheckoutContextForTests();
        resetExtensionLoaderForTests(() => ORIGIN);
        setModuleImporterForTests(() => {
            if (!customElements.get('test-typed-address-picker')) customElements.define('test-typed-address-picker', class extends TestPicker {});
            return Promise.resolve({});
        });
        resetGatesForTests();
        resetFiltersForTests();
        resetValidationRequestsForTests();
        restoredShippingExtensions.set({});
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(async () => {
        page?.stopDrafts();
        page = null;
        resetShippingExtensionsForTests();
        setModuleImporterForTests(null);
        resetFiltersForTests();
        resetGatesForTests();
        await flush();
        setStoreForTests(null);
        window.sessionStorage.clear();
        vi.restoreAllMocks();
    });

    it('gives a guest the typed address back after two reloads on the point rate', async () => {
        const quoteAddress = await pickPoint('guest', HOME);
        await reloadOnPoint('guest', quoteAddress);
        leavePage();
        // What the defect needs: the reloaded page wrote the point into the draft.
        expect(storedShippingOf('guest')?.shipping.address).toMatchObject({ street: ['100 Congress Ave'], company: 'Congress Avenue Locker' });

        const store = await reloadOnPoint('guest', quoteAddress);
        store.selectedShippingMethod.set(FLAT_RATE);
        await flush();
        expect(store.shippingAddressOverride.get()).toBeNull();
        expect(store.shippingAddress.get()).toMatchObject({ street: ['77 Home Avenue'], city: 'Calder', postcode: '49628' });
        expect(store.shippingAddress.get()?.company ?? '').toBe('');
        expect(flow.estimateShippingNow).toHaveBeenCalled();
    });

    it('gives a guest the typed address back when a value of the draft changes before the host is loaded', async () => {
        const quoteAddress = await pickPoint('guest', HOME);
        const store = await reloadOnPoint('guest', quoteAddress, async (reloaded) => {
            reloaded.email.set('other@example.com');
            await new Promise((resolve) => setTimeout(resolve, DRAFT_WRITE_DELAY_MS + 50));
            expect(storedShippingOf('guest')?.shipping.address).toMatchObject({ street: ['100 Congress Ave'] });
        });
        store.selectedShippingMethod.set(FLAT_RATE);
        await flush();
        expect(store.shippingAddress.get()).toMatchObject({ street: ['77 Home Avenue'], postcode: '49628' });
    });

    it('gives a customer the new address typed before the point back, with its own address book choice', async () => {
        const typed: Address = { ...HOME, save_in_address_book: false };
        const quoteAddress = await pickPoint('customer', typed);
        await reloadOnPoint('customer', quoteAddress);
        leavePage();

        const store = await reloadOnPoint('customer', quoteAddress);
        store.selectedShippingMethod.set(FLAT_RATE);
        await flush();
        expect(store.shippingAddress.get()).toMatchObject({ street: ['77 Home Avenue'], postcode: '49628', save_in_address_book: false });
        expect(store.selectedShippingAddressId.get()).toBeNull();
    });

    it('selects again the saved address a customer had before the point, after two reloads', async () => {
        const quoteAddress = await pickPoint('customer', SAVED, '1');
        await reloadOnPoint('customer', quoteAddress);
        leavePage();

        const store = await reloadOnPoint('customer', quoteAddress);
        store.selectedShippingMethod.set(FLAT_RATE);
        await flush();
        expect(store.shippingAddress.get()).toBe(SAVED);
        expect(store.selectedShippingAddressId.get()).toBe('1');
    });

    it('selects again the saved address when the payment method changes before the host is loaded', async () => {
        const quoteAddress = await pickPoint('customer', SAVED, '1');
        const store = await reloadOnPoint('customer', quoteAddress, async (reloaded) => {
            reloaded.selectedPaymentMethod.set('checkmo');
            await new Promise((resolve) => setTimeout(resolve, DRAFT_WRITE_DELAY_MS + 50));
            expect(storedShippingOf('customer')?.shipping.addressId).toBeNull();
        });
        store.selectedShippingMethod.set(FLAT_RATE);
        await flush();
        expect(store.shippingAddress.get()).toBe(SAVED);
        expect(store.selectedShippingAddressId.get()).toBe('1');
    });

    it('remembers the address typed while no point was in place, not the one before it', async () => {
        const store = openPage('guest', HOME);
        startShippingExtensions([entry(null)]);
        await flush();
        emit(created[created.length - 1]!, 'hyperion-shipping:data', POINT_VALUE);
        emitPoint();
        await flush();
        store.selectedShippingMethod.set(FLAT_RATE);
        await flush();
        expect(store.shippingAddressOverride.get()).toBeNull();
        store.shippingAddress.set({ ...HOME, street: ['9 Second Street'], postcode: '49630' });
        store.selectedShippingMethod.set(LOCKER_RATE);
        await flush();
        emitPoint();
        await flush();
        const quoteAddress = quoteAddressOf(store, 'guest');
        leavePage();

        await reloadOnPoint('guest', quoteAddress);
        leavePage();
        const reloaded = await reloadOnPoint('guest', quoteAddress);
        reloaded.selectedShippingMethod.set(FLAT_RATE);
        await flush();
        expect(reloaded.shippingAddress.get()).toMatchObject({ street: ['9 Second Street'], postcode: '49630' });
    });

    it('drops the record of the earlier address once it is back, and when the order is placed', async () => {
        const recordKey = `${OVERRIDE_KEY_PREFIX}:${STORE_CODE}:${GUEST_QUOTE}`;
        const quoteAddress = await pickPoint('guest', HOME);
        expect(window.sessionStorage.getItem(recordKey)).toContain('77 Home Avenue');

        const store = await reloadOnPoint('guest', quoteAddress);
        store.selectedShippingMethod.set(FLAT_RATE);
        await flush();
        expect(window.sessionStorage.getItem(recordKey)).toBeNull();

        store.selectedShippingMethod.set(LOCKER_RATE);
        await flush();
        emitPoint();
        await flush();
        expect(window.sessionStorage.getItem(recordKey)).not.toBeNull();
        discardDrafts();
        expect(window.sessionStorage.getItem(recordKey)).toBeNull();
        expect(window.sessionStorage.getItem(draftKey(STORE_CODE, GUEST_QUOTE))).toBeNull();
    });

    it('keeps an address the shopper edited after the reload while no point was in place', async () => {
        const quoteAddress = await pickPoint('guest', HOME);
        await reloadOnPoint('guest', quoteAddress);
        leavePage();
        const store = openPage('guest', { ...quoteAddress });
        startShippingExtensions([entry(POINT_VALUE)]);
        await flush();
        const edited: Address = { ...quoteAddress, company: '', street: ['3 Edited Lane'], postcode: '49631' };
        store.shippingAddress.set(edited);
        store.selectedShippingMethod.set(FLAT_RATE);
        await flush();
        expect(store.shippingAddress.get()).toBe(edited);
        expect(window.sessionStorage.getItem(`${OVERRIDE_KEY_PREFIX}:${STORE_CODE}:${GUEST_QUOTE}`)).toBeNull();
    });
});
