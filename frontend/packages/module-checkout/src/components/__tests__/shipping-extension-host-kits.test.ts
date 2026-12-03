// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const flow = {
    saveShippingAndEstimateTotals: vi.fn().mockResolvedValue(undefined),
    estimateShippingNow: vi.fn().mockResolvedValue(undefined),
    estimateShipping: vi.fn().mockResolvedValue(undefined),
    invalidateBillingSync: vi.fn(),
    flushShippingForm: vi.fn(),
};
vi.mock('../../store/flow-actions.js', () => ({
    flowActions: () => flow,
}));

import type { ShippingExtensionConfig } from '../../../extension-api.js';
import { setCheckoutConfig } from '../../bootstrap-config.js';
import { resetCheckoutContextForTests } from '../../extension/context.js';
import { resetGatesForTests, shippingExtensionsValid } from '../../extension/gates.js';
import {
    registerBuiltinModule,
    resetExtensionLoaderForTests,
    setModuleImporterForTests,
} from '../../extension/loader.js';
import { resetFiltersForTests } from '../../extension/request-filters.js';
import { restoredShippingExtensions } from '../../store/drafts.js';
import { resetFlowSelectorsForTests } from '../../store/flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../../store/index.js';
import { resetValidationRequestsForTests } from '../../store/validation-request.js';
import type { CheckoutConfig } from '../../types/config.js';
import type { ShippingMethod } from '../../types/shipping.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import { registerKitBuiltins } from '../kits/builtins.js';
import { DeliveryNoteKit } from '../kits/delivery-note.js';
import {
    resetShippingExtensionsForTests,
    startShippingExtensions,
    type ShippingExtensionHost,
} from '../shipping-extension-host.js';

const ORIGIN = 'https://shop.example';
const INCOMPLETE = 'Complete the delivery options.';
const FAILED = 'This delivery option could not be loaded.';

const FLAT: ShippingMethod = {
    carrier_code: 'flatrate', method_code: 'flatrate', carrier_title: 'Flat Rate', method_title: 'Fixed',
    amount: 5, base_amount: 5, available: true, error_message: '', price_excl_tax: 5, price_incl_tax: 5,
};

const TABLE: ShippingMethod = { ...FLAT, carrier_code: 'tablerate', method_code: 'bestway', carrier_title: 'Best Way', method_title: 'Table Rate' };

function kitEntry(overrides: Partial<ShippingExtensionConfig> & Record<string, unknown>): ShippingExtensionConfig {
    return {
        id: 'hyperion_delivery_note',
        match: { carrier: '/(?!instore$).+/', method: null },
        slot: 'after-methods',
        tag: null,
        moduleUrl: null,
        kit: 'delivery-note',
        apiVersion: '1',
        required: false,
        sortOrder: 20,
        options: { maxLength: 200, label: null, leaveSafe: false },
        phrases: {},
        value: null,
        ...overrides,
    } as ShippingExtensionConfig;
}

async function flush(): Promise<void> {
    for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

async function renderHost(): Promise<ShippingExtensionHost> {
    const host = document.createElement('shipping-extension-host') as ShippingExtensionHost;
    host.placement = 'after-methods';
    document.body.appendChild(host);
    await host.updateComplete;
    return host;
}

describe('shipping extension host: kits', () => {
    let store: Store;
    const importer = vi.fn(() => Promise.resolve({}));

    beforeEach(() => {
        for (const fn of Object.values(flow)) fn.mockClear();
        importer.mockClear();
        setActiveCatalogForTests({
            'Hyperion_Checkout::shipping_extension_incomplete': INCOMPLETE,
            'Hyperion_Checkout::shipping_extension_failed': FAILED,
            'Hyperion_Checkout::retry': 'Try again',
        });
        setCheckoutConfig({ storeCode: 'default', hyperion: { enabled: true, extensionApi: '1.0-beta' } } as unknown as CheckoutConfig);
        store = createStore();
        setStoreForTests(store);
        store.availableShippingMethods.set([FLAT]);
        store.estimateState.set('ready');
        store.selectedShippingMethod.set({ carrier_code: 'flatrate', method_code: 'flatrate' });
        resetFlowSelectorsForTests();
        resetCheckoutContextForTests();
        resetExtensionLoaderForTests(() => ORIGIN);
        registerKitBuiltins();
        setModuleImporterForTests(importer);
        resetGatesForTests();
        resetFiltersForTests();
        resetValidationRequestsForTests();
        restoredShippingExtensions.set({});
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(async () => {
        document.body.innerHTML = '';
        resetShippingExtensionsForTests();
        setModuleImporterForTests(null);
        resetFiltersForTests();
        resetGatesForTests();
        await flush();
        setStoreForTests(null);
        vi.restoreAllMocks();
    });

    it('loads a kit entry through its built-in id and never through a URL, with its properties set before it is connected', async () => {
        expect(customElements.get('hc-store-pickup')).toBeUndefined();
        const resolver = vi.fn(() => import('../kits/store-pickup.js'));
        registerBuiltinModule('kit-store-pickup', resolver);
        startShippingExtensions([kitEntry({
            id: 'hyperion_store_pickup',
            kit: 'store-pickup',
            match: { carrier: 'flatrate', method: 'flatrate' },
            moduleUrl: `${ORIGIN}/static/Vendor_Pickup/js/pickup.js`,
            options: { available: true },
        })]);
        await flush();

        expect(resolver).toHaveBeenCalledTimes(1);
        expect(importer).not.toHaveBeenCalled();
        const host = await renderHost();
        await vi.waitFor(() => expect(host.querySelector('hc-store-pickup')).not.toBeNull());
        const pickup = host.querySelector('hc-store-pickup') as (HTMLElement & Record<string, unknown>) | null;
        expect(pickup).toBeInstanceOf(customElements.get('hc-store-pickup')!);
        expect(pickup?.options).toEqual({ available: true });
        expect((pickup?.context as { extensionId: string }).extensionId).toBe('hyperion_store_pickup');
        expect(pickup?.method).toMatchObject({ carrier_code: 'flatrate', method_code: 'flatrate' });
    });

    it('keeps a required placeholder kit closed with the generic message', async () => {
        startShippingExtensions([kitEntry({ id: 'hyperion_store_pickup', kit: 'store-pickup', required: true })]);
        await flush();
        expect(shippingExtensionsValid.get()).toBe(INCOMPLETE);
    });

    it('takes the values a kit reports like those of any entry', async () => {
        startShippingExtensions([kitEntry({ required: true })]);
        await flush();
        const host = await renderHost();
        await flush();
        expect(host.querySelector('hc-delivery-note')).toBeInstanceOf(DeliveryNoteKit);
        expect(shippingExtensionsValid.get()).toBeNull();
        const field = host.querySelector('textarea')!;
        field.value = 'Gate 4';
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('blur'));
        await flush();
        expect(store.shippingExtensionData.get().hyperion_delivery_note).toEqual({
            value: { information: { hyperion_courier_note: 'Gate 4', hyperion_leave_safe: false } },
            valid: true,
            message: null,
        });
        expect(store.shippingDirty.get()).toBe(true);
    });

    it('treats an unknown kit id as an entry that could not be loaded', async () => {
        startShippingExtensions([kitEntry({ kit: 'lockers' as never, required: true })]);
        await flush();
        expect(importer).not.toHaveBeenCalled();
        expect(shippingExtensionsValid.get()).toBe(FAILED);
        const host = await renderHost();
        expect(host.querySelector('[data-shipping-extension-failed="hyperion_delivery_note"]')?.textContent).toContain(FAILED);
        expect(console.error).toHaveBeenCalledWith(expect.stringContaining('unknown kit "lockers"'));
    });

    it('never takes a tag next to a kit: the kit decides the element', async () => {
        startShippingExtensions([kitEntry({ tag: 'vendor-note' })]);
        await flush();
        const host = await renderHost();
        expect(host.querySelector('hc-delivery-note')).not.toBeNull();
        expect(host.querySelector('vendor-note')).toBeNull();
        expect(importer).not.toHaveBeenCalled();
    });

    it('closes the gate of a required kit that fails to load with the load message and a Retry that loads it again', async () => {
        let fail = true;
        registerBuiltinModule('kit-delivery-date', () => (fail
            ? Promise.reject(new Error('chunk missing'))
            : import('../kits/delivery-date.js')));
        startShippingExtensions([kitEntry({
            id: 'hyperion_delivery_date',
            kit: 'delivery-date',
            required: true,
            sortOrder: 10,
            options: { required: true, days: [{ date: '2027-03-01', methods: null }], slots: [] },
        })]);
        await flush();
        expect(shippingExtensionsValid.get()).toBe(FAILED);
        const host = await renderHost();
        const retry = host.querySelector<HTMLButtonElement>('[data-shipping-extension-failed] button');
        expect(retry?.textContent?.trim()).toBe('Try again');

        fail = false;
        retry!.click();
        await vi.waitFor(() => expect(host.querySelector('hc-delivery-date')).not.toBeNull());
        expect(host.querySelector('[data-shipping-extension-failed]')).toBeNull();
        // Loaded, the kit holds the gate with its own message until a day is chosen.
        expect(shippingExtensionsValid.get()).toBe('Choose a delivery date.');
    });

    // Runs after the load failure above: the kits it mounts stay defined for the rest of the file.
    it.each([
        ['delivery-date', 'hc-delivery-date', { required: false, days: [{ date: '2027-03-01', methods: null }], slots: [] }],
        ['delivery-note', 'hc-delivery-note', { maxLength: 200, label: null, leaveSafe: false }],
    ] as const)('keeps the gate open for the optional %s kit after a switch of rate and back', async (kit, tag, kitOptions) => {
        store.availableShippingMethods.set([FLAT, TABLE]);
        startShippingExtensions([kitEntry({ id: `hyperion_${kit}`, kit, required: true, options: kitOptions })]);
        const host = await renderHost();
        await vi.waitFor(() => expect(host.querySelector(tag)).not.toBeNull());
        await flush();
        expect(shippingExtensionsValid.get()).toBeNull();

        store.selectedShippingMethod.set({ carrier_code: 'tablerate', method_code: 'bestway' });
        await flush();
        await host.updateComplete;
        expect(shippingExtensionsValid.get()).toBeNull();

        store.selectedShippingMethod.set({ carrier_code: 'flatrate', method_code: 'flatrate' });
        await flush();
        await host.updateComplete;
        await flush();
        expect(shippingExtensionsValid.get()).toBeNull();
    });
});
