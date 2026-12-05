// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const flow = {
    setDeliveryMode: vi.fn().mockResolvedValue(undefined),
    saveShippingAndEstimateTotals: vi.fn().mockResolvedValue(undefined),
    estimateShippingNow: vi.fn().mockResolvedValue(undefined),
    estimateShipping: vi.fn().mockResolvedValue(undefined),
    scheduleShippingEstimate: vi.fn(),
    refreshPaymentInformation: vi.fn().mockResolvedValue(undefined),
    invalidateBillingSync: vi.fn(),
    flushShippingForm: vi.fn(),
};
vi.mock('../../store/flow-actions.js', () => ({
    flowActions: () => flow,
}));

/** The chunk of the control: held until the test lets it load, and refused once on demand. */
const control = vi.hoisted(() => {
    let open = (): void => undefined;
    const opened = new Promise<void>((resolve) => { open = resolve; });
    return { opened, open, refuse: false };
});
vi.mock('../delivery-mode.js', async (importOriginal) => {
    await control.opened;
    if (control.refuse) throw new Error('blocked by the network');
    return importOriginal();
});

import type { ShippingExtensionConfig, ShippingExtensionValue } from '../../../extension-api.js';
import guestFixture from '../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import enUS from '../../i18n/en_US.json' with { type: 'json' };
import { setCheckoutConfig } from '../../bootstrap-config.js';
import { resetCheckoutContextForTests } from '../../extension/context.js';
import { resetGatesForTests } from '../../extension/gates.js';
import { registerBuiltinModule, resetExtensionLoaderForTests, setModuleImporterForTests } from '../../extension/loader.js';
import { resetFiltersForTests } from '../../extension/request-filters.js';
import { restoredShippingExtensions } from '../../store/drafts.js';
import { resetFlowSelectorsForTests } from '../../store/flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../../store/index.js';
import { resetValidationRequestsForTests } from '../../store/validation-request.js';
import type { CheckoutConfig } from '../../types/config.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import '../checkout-shipping.js';
import { installShippingExtensions, resetShippingExtensionsForTests } from '../shipping-extension-host.js';
import {
    holdExtensionSkeletons,
    releaseSkeletons,
    shippingExtensionsUnavailable,
    skeletonNode,
    skeletonPart,
} from '../shipping-extension-view.js';
import { renderTemplateBlock } from './kit-skeleton-template.js';

const ORIGIN = 'https://shop.example';
const CONTROL_BLOCK = "<?php if ($card === 'shipping' && $deliveryMode !== null): ?>";
const PANEL_BLOCK = "<?php if ($card === 'shipping' && $pickupPanel !== null): ?>";

const PICKUP_RATE = {
    carrier_code: 'instore', method_code: 'pickup', carrier_title: 'In-Store Pickup Delivery', method_title: 'In-Store Pickup',
    amount: 0, base_amount: 0, price_incl_tax: 0, price_excl_tax: 0,
};

const VALUE: ShippingExtensionValue = {
    address: { pickup_location_code: 'store_milano' },
    summary: { label: 'Pick up at', lines: ['Store Milano', 'Via Dante 7, 20121 Milano'] },
    state: { location: { pickup_location_code: 'store_milano', name: 'Store Milano' }, contact: { firstname: 'Anna', lastname: 'Rossi' } },
};

function pickupEntry(overrides: Partial<ShippingExtensionConfig> = {}): ShippingExtensionConfig {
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
        options: { available: true, rate: PICKUP_RATE, blockedPaymentMethods: [] },
        phrases: {},
        value: null,
        ...overrides,
    };
}

/** Stands for the kit: its first render is synchronous once it has its value, as the restored kit's is. */
class FakeStorePickup extends HTMLElement {
    public static hyperionApi = '1';
    public context: unknown = null;
    public options: unknown = null;
    public method: unknown = null;
    private _value: ShippingExtensionValue | null = null;

    public get value(): ShippingExtensionValue | null { return this._value; }
    public set value(next: ShippingExtensionValue | null) {
        this._value = next;
        if (this.isConnected) this._render();
    }

    public connectedCallback(): void {
        this._render();
    }

    private _render(): void {
        if (this.querySelector('[data-fake-panel]') === null) this.innerHTML = '<div data-fake-panel>Pick up in store</div>';
    }
}

function configure(entries: ShippingExtensionConfig[]): void {
    const base = guestFixture as unknown as CheckoutConfig;
    setCheckoutConfig({
        ...base,
        storeCode: 'default',
        hyperion: { ...base.hyperion, enabled: true, extensionApi: '1.0-beta', shippingExtensions: entries },
    } as unknown as CheckoutConfig);
}

/** The page as the server printed it for `mode`, handed to the holder, then replaced (as `bootstrap.ts` does). */
function serverSkeleton(mode: 'ship' | 'pickup', withPanel: boolean): { control: Element; panel: Element | null } {
    const root = document.createElement('div');
    root.id = 'checkout-root';
    const card = document.createElement('div');
    card.append(...renderTemplateBlock(CONTROL_BLOCK, { card: 'shipping', deliveryMode: mode }).childNodes);
    if (withPanel) {
        const panel = renderTemplateBlock(PANEL_BLOCK, {
            card: 'shipping',
            pickupPanel: {
                id: 'hyperion_store_pickup', kit: 'store-pickup', contact: true, card: ['Store Milano', 'Via Dante 7, 20121 Milano'],
                phone: '', description: false, map: false, directions: false,
            },
        });
        card.append(...panel.childNodes);
    }
    root.appendChild(card);
    document.body.appendChild(root);
    const nodes = {
        control: card.querySelector('[data-hyperion-skeleton-part="delivery-mode"]')!,
        panel: card.querySelector('[data-hyperion-skeleton-extension="hyperion_store_pickup"]'),
    };
    holdExtensionSkeletons(root);
    root.remove();
    return nodes;
}

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

async function flush(): Promise<void> {
    for (let i = 0; i < 8; i += 1) await tick();
}

async function mountShipping(): Promise<HTMLElement & { updateComplete: Promise<boolean> }> {
    const shipping = document.createElement('checkout-shipping') as HTMLElement & { updateComplete: Promise<boolean> };
    document.body.appendChild(shipping);
    await shipping.updateComplete;
    return shipping;
}

describe('the hand-over of the delivery mode control and the pickup panel of the server skeleton', () => {
    let store: Store;

    beforeEach(() => {
        for (const fn of Object.values(flow)) fn.mockClear();
        setActiveCatalogForTests(enUS as Record<string, string>, 'en_US');
        configure([pickupEntry()]);
        store = createStore();
        setStoreForTests(store);
        store.availableShippingMethods.set([]);
        store.estimateState.set('ready');
        resetFlowSelectorsForTests();
        resetCheckoutContextForTests();
        resetExtensionLoaderForTests(() => ORIGIN);
        setModuleImporterForTests(() => Promise.resolve({}));
        resetGatesForTests();
        resetFiltersForTests();
        resetValidationRequestsForTests();
        restoredShippingExtensions.set({});
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(async () => {
        await flush();
        document.body.innerHTML = '';
        resetShippingExtensionsForTests();
        releaseSkeletons();
        setModuleImporterForTests(null);
        resetFiltersForTests();
        resetGatesForTests();
        await flush();
        setStoreForTests(null);
        vi.restoreAllMocks();
    });

    // Runs first: the chunk of the control is imported once per file.
    it('drops the control placeholder when the chunk of the control cannot be loaded', async () => {
        const nodes = serverSkeleton('ship', false);
        const shipping = await mountShipping();
        expect(nodes.control.isConnected).toBe(true);
        expect(nodes.control.nextElementSibling?.localName).toBe('delivery-mode');
        control.refuse = true;
        control.open();
        await flush();
        await shipping.updateComplete;
        expect(nodes.control.isConnected).toBe(false);
        expect(skeletonPart('delivery-mode')).toBeNull();
        control.refuse = false;
    });

    it('draws the control placeholder before <delivery-mode> and swaps it for the control in one turn', async () => {
        const nodes = serverSkeleton('ship', false);
        const shipping = await mountShipping();
        // A frame can only be painted between two tasks: the state is read at every task boundary.
        const samples: Array<{ placeholder: boolean; rendered: boolean }> = [];
        const sample = (): void => {
            samples.push({
                placeholder: nodes.control.isConnected,
                rendered: shipping.querySelector('delivery-mode fieldset input[type="radio"]') !== null,
            });
        };
        sample();
        expect(nodes.control.nextElementSibling?.localName).toBe('delivery-mode');
        // Until the control rendered (the chunk loads in its own time), then a few more tasks.
        for (let i = 0, after = 0; after < 5 && i < 2000; i += 1) {
            await tick();
            sample();
            if (samples.at(-1)!.rendered) after += 1;
        }
        expect(samples.at(-1)).toEqual({ placeholder: false, rendered: true });
        for (const s of samples) expect(s.placeholder !== s.rendered, JSON.stringify(samples)).toBe(true);
        expect(skeletonPart('delivery-mode')).toBeNull();
    });

    it('drops the control placeholder at once when the page has no control', async () => {
        configure([pickupEntry({ options: { available: false, rate: PICKUP_RATE } })]);
        const nodes = serverSkeleton('ship', false);
        const shipping = await mountShipping();
        expect(skeletonPart('delivery-mode')).toBeNull();
        expect(nodes.control.isConnected).toBe(false);
        expect(shipping.querySelector('delivery-mode')).toBeNull();
    });

    it('keeps the control placeholder when the shipping extensions cannot be loaded, and drops their nodes', () => {
        const nodes = serverSkeleton('pickup', true);
        expect(skeletonNode('hyperion_store_pickup')).toBe(nodes.panel);
        shippingExtensionsUnavailable();
        expect(skeletonNode('hyperion_store_pickup')).toBeNull();
        expect(skeletonPart('delivery-mode')).toBe(nodes.control);
    });

    it('draws the pickup panel node in the place of the address, moves it into the host, then swaps it for the kit in one turn', async () => {
        const entry = pickupEntry({ value: VALUE });
        configure([entry]);
        store.deliveryMode.set('pickup');
        store.selectedShippingMethod.set({ carrier_code: 'instore', method_code: 'pickup' });
        const nodes = serverSkeleton('pickup', true);
        const panel = nodes.panel!;
        let loadKit = (): void => undefined;
        const kitLoaded = new Promise<void>((resolve) => { loadKit = resolve; });
        // The kit is defined by its chunk: until it loads, the host draws the server node.
        registerBuiltinModule('kit-store-pickup', () => kitLoaded.then(() => {
            if (!customElements.get('hc-store-pickup')) customElements.define('hc-store-pickup', FakeStorePickup);
            return {};
        }));
        const shipping = await mountShipping();

        // The first frame: the control (or its placeholder), then the panel; no address form, no method list.
        expect(panel.isConnected).toBe(true);
        expect(shipping.querySelector('address-form, address-selector, shipping-method-list')).toBeNull();
        const order = [...shipping.querySelectorAll('[data-hyperion-skeleton-part="delivery-mode"], delivery-mode, [data-hyperion-skeleton-extension]')];
        expect(order.at(-1)).toBe(panel);

        // The host installs: the same node, moved into the `replaces-address` host.
        installShippingExtensions([entry]);
        await flush();
        const host = shipping.querySelector('shipping-extension-host[placement="replaces-address"]');
        expect(host).not.toBeNull();
        expect(panel.isConnected).toBe(true);
        expect(host!.contains(panel)).toBe(true);
        expect(shipping.querySelectorAll('[data-hyperion-skeleton-extension]')).toHaveLength(1);

        const samples: Array<{ node: boolean; rendered: boolean }> = [];
        const sample = (): void => {
            samples.push({ node: panel.isConnected, rendered: shipping.querySelector('hc-store-pickup [data-fake-panel]') !== null });
        };
        sample();
        loadKit();
        for (let i = 0, after = 0; after < 5 && i < 2000; i += 1) {
            await tick();
            sample();
            if (samples.at(-1)!.rendered) after += 1;
        }
        expect(samples[0]).toEqual({ node: true, rendered: false });
        expect(samples.at(-1)).toEqual({ node: false, rendered: true });
        for (const s of samples) expect(s.node !== s.rendered, JSON.stringify(samples)).toBe(true);
        expect(skeletonNode('hyperion_store_pickup')).toBeNull();
    });

    it('prints no panel when the value of a pickup quote restores no store, and the app draws none either', async () => {
        const entry = pickupEntry({ value: { address: { pickup_location_code: 'gone' } } });
        configure([entry]);
        store.deliveryMode.set('pickup');
        serverSkeleton('pickup', false);
        expect(skeletonNode('hyperion_store_pickup')).toBeNull();
        const shipping = await mountShipping();
        expect(shipping.querySelector('[data-hyperion-skeleton-extension], address-form, address-selector, shipping-method-list')).toBeNull();
    });
});
