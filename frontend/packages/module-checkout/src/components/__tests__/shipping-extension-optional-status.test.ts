// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nothing, render } from 'lit';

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
import { resetGatesForTests } from '../../extension/gates.js';
import { resetExtensionLoaderForTests, setModuleImporterForTests } from '../../extension/loader.js';
import { resetFiltersForTests } from '../../extension/request-filters.js';
import { PICKUP_RATE } from '../../store/delivery-mode-actions.js';
import { restoredShippingExtensions } from '../../store/drafts.js';
import { resetFlowSelectorsForTests } from '../../store/flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../../store/index.js';
import { resetValidationRequestsForTests } from '../../store/validation-request.js';
import type { CheckoutConfig } from '../../types/config.js';
import type { ShippingMethod } from '../../types/shipping.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import { shippingExtensionView } from '../shipping-extension-view.js';
import { installShippingExtensions, renderAddressStep, resetShippingExtensionsForTests } from '../shipping-extension-host.js';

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

function entry(overrides: Partial<ShippingExtensionConfig>): ShippingExtensionConfig {
    return {
        id: 'vendor_note',
        match: null,
        slot: 'after-methods',
        tag: 'test-announced-note',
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

describe('the status line of the shipping extension host for an entry that is not required', () => {
    let store: Store;
    let container: HTMLElement;

    /** The address step as `<checkout-shipping>` draws it, drawn again in the same place. */
    function statusLine(): HTMLElement {
        render(renderAddressStep(nothing), container);
        return container.querySelector<HTMLElement>('[data-shipping-extension-status]')!;
    }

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
            for (const tag of ['test-announced-note', 'test-announced-day']) {
                if (!customElements.get(tag)) customElements.define(tag, class extends TestElement {});
            }
            return Promise.resolve({});
        });
        resetGatesForTests();
        resetFiltersForTests();
        resetValidationRequestsForTests();
        restoredShippingExtensions.set({});
        container = document.createElement('div');
        document.body.appendChild(container);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(async () => {
        render(nothing, container);
        document.body.innerHTML = '';
        resetShippingExtensionsForTests();
        setModuleImporterForTests(null);
        resetFiltersForTests();
        resetGatesForTests();
        await flush();
        setStoreForTests(null);
        vi.restoreAllMocks();
    });

    it('says the refusal of an optional entry politely when it happens, once, in a line that was there before', async () => {
        installShippingExtensions([entry({})]);
        await flush();
        const line = statusLine();
        expect(line.getAttribute('role')).toBe('status');
        expect(line.textContent).toBe('');

        emit(created[0]!, 'hyperion-shipping:invalid', { message: 'No markup, please.' });
        await flush();
        expect(statusLine()).toBe(line);
        expect(line.textContent).toBe('No markup, please.');

        // The same refusal reported again (another blur) changes nothing.
        emit(created[0]!, 'hyperion-shipping:invalid', { message: 'No markup, please.' });
        await flush();
        expect(statusLine().textContent).toBe('No markup, please.');

        // A corrected value empties the line; a new refusal is said again.
        emit(created[0]!, 'hyperion-shipping:data', { information: { delivery_note: 'plain' } });
        emit(created[0]!, 'hyperion-shipping:valid');
        await flush();
        expect(statusLine().textContent).toBe('');
        emit(created[0]!, 'hyperion-shipping:invalid', { message: 'No markup, please.' });
        await flush();
        expect(statusLine().textContent).toBe('No markup, please.');
    });

    it('empties the line when the entry it spoke for is no longer active for the selected rate', async () => {
        store.availableShippingMethods.set([rate('flatrate', 'flatrate'), rate('tablerate', 'bestway')]);
        installShippingExtensions([entry({ match: { carrier: 'flatrate', method: null } })]);
        await flush();
        const line = statusLine();
        emit(created[0]!, 'hyperion-shipping:invalid', { message: 'No markup, please.' });
        await flush();
        expect(statusLine().textContent).toBe('No markup, please.');

        store.selectedShippingMethod.set({ carrier_code: 'tablerate', method_code: 'bestway' });
        await flush();
        expect(statusLine()).toBe(line);
        expect(line.textContent).toBe('');
    });

    it('empties the line when the order is collected in store and the entry is no longer drawn', async () => {
        installShippingExtensions([entry({})]);
        await flush();
        emit(created[0]!, 'hyperion-shipping:invalid', { message: 'No markup, please.' });
        await flush();
        expect(statusLine().textContent).toBe('No markup, please.');

        store.deliveryMode.set('pickup');
        store.selectedShippingMethod.set({ carrier_code: PICKUP_RATE.carrier_code, method_code: PICKUP_RATE.method_code });
        await flush();
        expect(statusLine().textContent).toBe('');
    });

    it('leaves a required entry to the gate of Place Order', async () => {
        installShippingExtensions([entry({ id: 'vendor_day', tag: 'test-announced-day', required: true })]);
        await flush();
        emit(created[0]!, 'hyperion-shipping:invalid', { message: 'Choose a day.' });
        await flush();
        expect(statusLine().textContent).toBe('');
    });

    it('stays silent while a press of Place Order asks the elements, which names what is missing itself', async () => {
        installShippingExtensions([entry({})]);
        await flush();
        const el = created[0]! as TestElement & { validate?: () => boolean };
        el.validate = () => {
            emit(el, 'hyperion-shipping:invalid', { message: 'No markup, please.' });
            return false;
        };
        await expect(shippingExtensionView.get()!.validate()).resolves.toBe(false);
        await flush();
        expect(statusLine().textContent).toBe('');
    });
});
