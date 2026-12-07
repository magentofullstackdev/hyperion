// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const flow = {
    scheduleShippingEstimate: vi.fn(),
    estimateShippingNow: vi.fn().mockResolvedValue(undefined),
    flushShippingForm: vi.fn(),
    selectShippingMethod: vi.fn().mockResolvedValue(undefined),
    invalidateBillingSync: vi.fn(),
};
vi.mock('../../store/flow-actions.js', () => ({
    flowActions: () => flow,
}));
// The chunk of the shipping extension host never arrives in this file: the step draws what it holds until then.
vi.mock('../shipping-extension-host.js', () => new Promise(() => undefined));

import type { ShippingExtensionConfig } from '../../../extension-api.js';
import guestFixture from '../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import enUS from '../../i18n/en_US.json' with { type: 'json' };
import { setCheckoutConfig } from '../../bootstrap-config.js';
import { billingFollowsShipping } from '../../extension/address-override.js';
import { createStore, setStoreForTests, type Store } from '../../store/index.js';
import type { Address } from '../../types/address.js';
import type { CheckoutConfig } from '../../types/config.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import '../checkout-shipping.js';
import type { CheckoutShipping } from '../checkout-shipping.js';
import { shippingExtensionsUnavailable } from '../shipping-extension-view.js';

const TYPED: Address = {
    firstname: 'Locker', lastname: 'Checker', street: ['1 Locker Street'], city: 'Calder', postcode: '49628',
    country_id: 'US', region_id: '33', region: { region: 'Michigan', region_code: 'MI', region_id: 33 }, telephone: '5552293326',
    save_in_address_book: false,
};
const POINT: Address = {
    firstname: 'Locker', lastname: 'Checker', company: 'Lamar Boulevard Pickup Shop', street: ['1000 N Lamar Blvd'],
    city: 'Austin', postcode: '78703', country_id: 'US', region_id: '57', region: { region: 'Texas', region_code: 'TX', region_id: 57 },
    telephone: '5552293326',
};
const KIT_ENTRY: ShippingExtensionConfig = {
    id: 'vendor_locker_kit',
    match: { carrier: 'hyperionlocker', method: 'locker_kit' },
    slot: 'below-method',
    tag: null,
    moduleUrl: null,
    kit: 'pickup-points',
    apiVersion: '1',
    required: true,
    sortOrder: 10,
    options: { overrideAddress: true, separateBilling: true },
    phrases: {},
    value: null,
};

async function settle(root: Element): Promise<void> {
    for (let i = 0; i < 3; i += 1) {
        await Promise.all(
            Array.from(root.querySelectorAll('*'))
                .map((child) => (child as unknown as { updateComplete?: Promise<unknown> }).updateComplete ?? Promise.resolve())
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
}

async function mount(): Promise<CheckoutShipping> {
    const el = document.createElement('checkout-shipping') as CheckoutShipping;
    document.body.appendChild(el);
    await el.updateComplete;
    await settle(el);
    return el;
}

describe('<checkout-shipping> on a page that starts on a replaced address, before the shipping extension host', () => {
    let store: Store;

    beforeEach(() => {
        for (const fn of Object.values(flow)) fn.mockClear();
        setActiveCatalogForTests(enUS as Record<string, string>, 'en_US');
        const base = guestFixture as unknown as CheckoutConfig;
        setCheckoutConfig({ ...base, hyperion: { ...base.hyperion, shippingExtensions: [KIT_ENTRY] } } as unknown as CheckoutConfig);
        store = createStore();
        setStoreForTests(store);
        store.shippingAddress.set(TYPED);
        store.selectedShippingMethod.set({ carrier_code: 'hyperionlocker', method_code: 'locker_kit' });
        store.shippingAddressOverride.set({ extensionId: 'vendor_locker_kit', address: POINT, keepContact: true, separateBilling: true });
    });

    afterEach(() => {
        document.body.innerHTML = '';
        setStoreForTests(null);
    });

    it('draws the read-only card of the point with the typed name, not the address form, and asks nothing', async () => {
        const el = await mount();
        const card = el.querySelector('[data-shipping-address-replaced] address-card');
        expect(card).not.toBeNull();
        const lines = [...card!.querySelectorAll('p')].map((p) => p.textContent?.trim());
        expect(lines).toEqual(['Locker Checker', 'Lamar Boulevard Pickup Shop', '1000 N Lamar Blvd', 'Austin, Texas, 78703', 'United States', '5552293326']);
        expect(el.querySelector('address-form, address-selector')).toBeNull();
        expect(flow.scheduleShippingEstimate).not.toHaveBeenCalled();
        expect(flow.estimateShippingNow).not.toHaveBeenCalled();
    });

    it('gives the typed address back in the form once the override goes', async () => {
        const el = await mount();
        store.shippingAddressOverride.set(null);
        await el.updateComplete;
        await settle(el);
        expect(el.querySelector('[data-shipping-address-replaced]')).toBeNull();
        expect(el.querySelector('address-form')).not.toBeNull();
    });

    it('drops the override when the shipping extensions cannot be loaded: the form shows the address, the billing step follows the box again', async () => {
        const el = await mount();
        expect(billingFollowsShipping(store)).toBe(false);
        shippingExtensionsUnavailable();
        el.requestUpdate();
        await el.updateComplete;
        await settle(el);
        expect(store.shippingAddressOverride.get()).toBeNull();
        expect(billingFollowsShipping(store)).toBe(true);
        expect(el.querySelector('[data-shipping-address-replaced]')).toBeNull();
        expect(el.querySelector('address-form')).not.toBeNull();
    });
});
