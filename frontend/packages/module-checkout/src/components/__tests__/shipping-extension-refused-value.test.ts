// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const flow = {
    saveShippingAndEstimateTotals: vi.fn().mockResolvedValue(undefined),
    estimateShippingNow: vi.fn().mockResolvedValue(undefined),
    estimateShipping: vi.fn().mockResolvedValue(undefined),
    refreshPaymentInformation: vi.fn().mockResolvedValue(undefined),
    invalidateBillingSync: vi.fn(),
    flushShippingForm: vi.fn(),
};
vi.mock('../../store/flow-actions.js', () => ({
    flowActions: () => flow,
}));

import type { ShippingExtensionConfig, ShippingExtensionValue } from '../../../extension-api.js';
import { setCheckoutConfig } from '../../bootstrap-config.js';
import { resetCheckoutContextForTests } from '../../extension/context.js';
import { applyFilters } from '../../extension/filters.js';
import { resetGatesForTests, shippingExtensionsValid } from '../../extension/gates.js';
import { resetExtensionLoaderForTests, setModuleImporterForTests } from '../../extension/loader.js';
import { resetFiltersForTests } from '../../extension/request-filters.js';
import { restoredShippingExtensions } from '../../store/drafts.js';
import { resetFlowSelectorsForTests } from '../../store/flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../../store/index.js';
import { resetValidationRequestsForTests } from '../../store/validation-request.js';
import type { CheckoutConfig } from '../../types/config.js';
import type { ShippingMethod } from '../../types/shipping.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import { shippingExtensionView } from '../shipping-extension-view.js';
import { installShippingExtensions, resetShippingExtensionsForTests } from '../shipping-extension-host.js';

const ORIGIN = 'https://shop.example';

const created: TestElement[] = [];

class TestElement extends HTMLElement {
    public static hyperionApi = '1';
    public context: unknown = null;
    public options: unknown = null;
    public method: unknown = null;
    public value: ShippingExtensionValue | null = null;

    public constructor() {
        super();
        created.push(this);
    }
}

const rate = (carrier: string, method: string): ShippingMethod => ({
    carrier_code: carrier, method_code: method, carrier_title: carrier, method_title: method,
    amount: 5, base_amount: 5, available: true, error_message: '', price_excl_tax: 5, price_incl_tax: 5,
});

const PICKUP_RATE = { carrier_code: 'instore', method_code: 'pickup', carrier_title: 'In store', method_title: 'Pickup', amount: 0, base_amount: 0 };

function entry(overrides: Partial<ShippingExtensionConfig>): ShippingExtensionConfig {
    return {
        id: 'vendor_note',
        match: null,
        slot: 'after-methods',
        tag: 'test-refused-note',
        moduleUrl: `${ORIGIN}/static/Vendor_Note/js/note.js`,
        kit: null,
        apiVersion: '1',
        required: false,
        sortOrder: 10,
        options: {},
        phrases: {},
        value: null,
        ...overrides,
    };
}

async function flush(): Promise<void> {
    for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

function emit(el: HTMLElement, name: string, detail: unknown = {}): void {
    el.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
}

function sent(): { addressInformation: Record<string, unknown> } {
    return applyFilters('shippingInformation', {
        addressInformation: {
            shipping_address: { country_id: 'US', street: ['1 Main'] } as Record<string, unknown>,
            shipping_method_code: 'flatrate',
            shipping_carrier_code: 'flatrate',
        } as Record<string, unknown>,
    });
}

describe('the values the shipping extension host sends after an element called its value invalid', () => {
    let store: Store;

    beforeEach(() => {
        for (const fn of Object.values(flow)) fn.mockClear();
        created.length = 0;
        setActiveCatalogForTests({ 'Hyperion_Checkout::shipping_extension_incomplete': 'Complete the delivery options.' });
        setCheckoutConfig({ storeCode: 'default', hyperion: { enabled: true, extensionApi: '1.0-beta' } } as unknown as CheckoutConfig);
        store = createStore();
        setStoreForTests(store);
        store.availableShippingMethods.set([rate('flatrate', 'flatrate')]);
        store.estimateState.set('ready');
        store.selectedShippingMethod.set({ carrier_code: 'flatrate', method_code: 'flatrate' });
        resetFlowSelectorsForTests();
        resetCheckoutContextForTests();
        resetExtensionLoaderForTests(() => ORIGIN);
        setModuleImporterForTests(() => {
            for (const tag of ['test-refused-note', 'test-refused-pickup']) {
                if (!customElements.get(tag)) customElements.define(tag, class extends TestElement {});
            }
            return Promise.resolve({});
        });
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

    it('leaves out a restored draft value the element calls invalid, until the element reports a new value or its validity', async () => {
        restoredShippingExtensions.set({ vendor_note: { information: { delivery_note: '<b>draft</b>' } } });
        installShippingExtensions([entry({})]);
        await flush();
        expect(sent().addressInformation.extension_attributes).toEqual({ delivery_note: '<b>draft</b>' });

        emit(created[0]!, 'hyperion-shipping:invalid', { message: 'No markup, please.' });
        await flush();
        expect(sent().addressInformation.extension_attributes).toBeUndefined();
        // The state the draft and the summary read keeps the value.
        expect(store.shippingExtensionData.get().vendor_note?.value).toEqual({ information: { delivery_note: '<b>draft</b>' } });

        emit(created[0]!, 'hyperion-shipping:valid');
        await flush();
        expect(sent().addressInformation.extension_attributes).toEqual({ delivery_note: '<b>draft</b>' });

        emit(created[0]!, 'hyperion-shipping:invalid', { message: 'No markup, please.' });
        emit(created[0]!, 'hyperion-shipping:data', { information: { delivery_note: 'plain' } });
        await flush();
        expect(sent().addressInformation.extension_attributes).toEqual({ delivery_note: 'plain' });
    });

    it('leaves out a new value reported with an invalid validity in the same turn', async () => {
        installShippingExtensions([entry({})]);
        await flush();
        emit(created[0]!, 'hyperion-shipping:data', { information: { delivery_note: '<i>x</i>' } });
        emit(created[0]!, 'hyperion-shipping:invalid', { message: 'No markup, please.' });
        await flush();
        expect(sent().addressInformation.extension_attributes).toBeUndefined();
    });

    it('sends the store chosen after the host cleared a refused one, and keeps the gate of the required entry', async () => {
        const pickup = entry({
            id: 'store_pickup',
            match: { carrier: 'instore', method: 'pickup' },
            slot: 'replaces-address',
            tag: 'test-refused-pickup',
            required: true,
            options: { rate: PICKUP_RATE },
            value: { address: { pickup_location_code: 'old' } },
        });
        store.selectedShippingMethod.set({ carrier_code: 'instore', method_code: 'pickup' });
        installShippingExtensions([pickup]);
        await flush();
        const el = created[0]!;
        expect(JSON.stringify(sent())).toContain('"pickup_location_code":"old"');

        shippingExtensionView.get()!.clearValue!('store_pickup');
        await flush();
        expect(el.value).toBeNull();
        emit(el, 'hyperion-shipping:invalid', { message: 'Choose a store to collect your order.' });
        await flush();
        expect(JSON.stringify(sent())).not.toContain('pickup_location_code');
        expect(shippingExtensionsValid.get()).toBe('Choose a store to collect your order.');
        expect(shippingExtensionView.get()!.holdsSave({ carrier_code: 'instore', method_code: 'pickup' })).toBe(true);

        emit(el, 'hyperion-shipping:data', { address: { pickup_location_code: 'new' } });
        emit(el, 'hyperion-shipping:valid');
        await flush();
        expect(JSON.stringify(sent())).toContain('"pickup_location_code":"new"');
        expect(shippingExtensionsValid.get()).toBeNull();
        expect(shippingExtensionView.get()!.holdsSave({ carrier_code: 'instore', method_code: 'pickup' })).toBe(false);
    });
});
