// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const flow = {
    saveShippingAndEstimateTotals: vi.fn().mockResolvedValue(undefined),
    estimateShippingNow: vi.fn().mockResolvedValue(undefined),
    estimateShipping: vi.fn().mockResolvedValue(undefined),
    scheduleShippingEstimate: vi.fn(),
    invalidateBillingSync: vi.fn(),
    flushShippingForm: vi.fn(),
};
vi.mock('../../store/flow-actions.js', () => ({
    flowActions: () => flow,
}));

import type { ShippingExtensionConfig } from '../../../extension-api.js';
import guestFixture from '../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import enUS from '../../i18n/en_US.json' with { type: 'json' };
import { setCheckoutConfig } from '../../bootstrap-config.js';
import { resetCheckoutContextForTests } from '../../extension/context.js';
import { resetGatesForTests } from '../../extension/gates.js';
import { resetExtensionLoaderForTests, setModuleImporterForTests } from '../../extension/loader.js';
import { resetFiltersForTests } from '../../extension/request-filters.js';
import { restoredShippingExtensions } from '../../store/drafts.js';
import { resetFlowSelectorsForTests } from '../../store/flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../../store/index.js';
import { resetValidationRequestsForTests } from '../../store/validation-request.js';
import type { CheckoutConfig } from '../../types/config.js';
import type { ShippingMethod } from '../../types/shipping.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import { DeliveryNoteKit } from '../kits/delivery-note.js';
import '../checkout-shipping.js';
import {
    installShippingExtensions,
    resetShippingExtensionsForTests,
    startShippingExtensions,
    type ShippingExtensionHost,
} from '../shipping-extension-host.js';
import { holdExtensionSkeletons, releaseSkeletons, skeletonNode, skeletonPart } from '../shipping-extension-view.js';
import { boxFacts, renderKitSkeleton, type KitRow } from './kit-skeleton-template.js';

const ORIGIN = 'https://shop.example';

const rate = (carrier: string, method: string): ShippingMethod => ({
    carrier_code: carrier, method_code: method, carrier_title: carrier, method_title: method,
    amount: 5, base_amount: 5, available: true, error_message: '', price_excl_tax: 5, price_incl_tax: 5,
});
const FLAT = rate('flatrate', 'flatrate');
const TABLE = rate('tablerate', 'bestway');
const PICKUP = rate('instore', 'pickup');

/** A gate the test opens: the module of an entry loads when it is opened. */
interface Gate { readonly opened: Promise<void>; open(): void }
function gate(): Gate {
    let open = (): void => undefined;
    const opened = new Promise<void>((resolve) => { open = resolve; });
    return { opened, open };
}

let tags = 0;
const gates = new Map<string, Gate>();

/**
 * An entry drawn like the courier note: the element is the kit's class under
 * a tag of its own, defined when the gate of its module opens, so every test
 * starts with an element that is not loaded yet.
 */
function slowNote(overrides: Partial<ShippingExtensionConfig> = {}): { entry: ShippingExtensionConfig; tag: string; gate: Gate } {
    const tag = `test-slow-note-${++tags}`;
    const moduleUrl = `${ORIGIN}/static/Vendor_Note/js/${tag}.js`;
    const opened = gate();
    gates.set(moduleUrl, opened);
    const entry = {
        id: 'hyperion_delivery_note',
        match: { carrier: '/(?!instore$).*/', method: null },
        slot: 'after-methods',
        tag,
        moduleUrl,
        kit: null,
        apiVersion: '1',
        required: false,
        sortOrder: 20,
        options: { maxLength: 250, label: null, leaveSafe: false },
        phrases: {},
        value: null,
        ...overrides,
    } as ShippingExtensionConfig;
    return { entry, tag, gate: opened };
}

const importer = vi.fn((url: string) => {
    const key = url.split('?')[0]!;
    const opened = gates.get(key);
    if (opened === undefined) return Promise.reject(new Error(`no module at ${url}`));
    const tag = key.slice(key.lastIndexOf('/') + 1, -3);
    return opened.opened.then(() => {
        if (tag.startsWith('test-broken')) throw new Error('blocked by the network');
        if (!customElements.get(tag)) customElements.define(tag, class extends DeliveryNoteKit {});
        return {};
    });
});

const NOTE_ROW: KitRow = { id: 'hyperion_delivery_note', kit: 'delivery-note', label: '', leaveSafe: false };

/** The page as the server printed it: the skeleton with the placeholders, handed to the holder, then replaced. */
function serverSkeleton(rows: readonly KitRow[]): HTMLElement {
    const root = document.createElement('div');
    root.id = 'checkout-root';
    const part = renderKitSkeleton(rows);
    if (part !== null) root.appendChild(part);
    document.body.appendChild(root);
    holdExtensionSkeletons(root);
    root.replaceChildren();
    return part!;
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

function configure(entries: ShippingExtensionConfig[]): void {
    const base = guestFixture as unknown as CheckoutConfig;
    setCheckoutConfig({ ...base, storeCode: 'default', hyperion: { ...base.hyperion, enabled: true, extensionApi: '1.0-beta', shippingExtensions: entries } } as unknown as CheckoutConfig);
}

describe('the placeholders of the server skeleton for the shipping extensions', () => {
    let store: Store;

    beforeEach(() => {
        for (const fn of Object.values(flow)) fn.mockClear();
        importer.mockClear();
        setActiveCatalogForTests(enUS as Record<string, string>, 'en_US');
        configure([]);
        store = createStore();
        setStoreForTests(store);
        store.availableShippingMethods.set([FLAT, TABLE, PICKUP]);
        store.estimateState.set('ready');
        store.selectedShippingMethod.set({ carrier_code: 'flatrate', method_code: 'flatrate' });
        resetFlowSelectorsForTests();
        resetCheckoutContextForTests();
        resetExtensionLoaderForTests(() => ORIGIN);
        setModuleImporterForTests(importer);
        resetGatesForTests();
        resetFiltersForTests();
        resetValidationRequestsForTests();
        restoredShippingExtensions.set({});
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(async () => {
        // The loads still waiting end before the next test starts.
        for (const opened of gates.values()) opened.open();
        await flush();
        await flush();
        gates.clear();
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

    it('keeps the server nodes by entry id and their part by name once the skeleton left the page', () => {
        const part = serverSkeleton([
            { id: 'hyperion_delivery_date', kit: 'delivery-date', slots: [], slotPicker: 'radios' },
            NOTE_ROW,
        ]);
        expect(part.isConnected).toBe(false);
        expect(skeletonPart('shipping-extensions')).toBe(part);
        expect(skeletonNode('hyperion_delivery_note')).toBe(part.querySelector('[data-hyperion-skeleton-extension="hyperion_delivery_note"]'));
        expect(skeletonNode('hyperion_delivery_date')).toBe(part.firstElementChild);
        releaseSkeletons('hyperion_delivery_note');
        expect(skeletonNode('hyperion_delivery_note')).toBeNull();
        expect(skeletonNode('hyperion_delivery_date')).not.toBeNull();
        releaseSkeletons();
        expect(skeletonNode('hyperion_delivery_date')).toBeNull();
        expect(skeletonPart('shipping-extensions')).toBeNull();
    });

    it('draws the server node of a loading entry where its element will be, under one wrapper with the margin of the host', async () => {
        const part = serverSkeleton([NOTE_ROW]);
        const node = skeletonNode('hyperion_delivery_note')!;
        const { entry } = slowNote();
        startShippingExtensions([entry]);
        const host = await renderHost();
        const wrapper = host.querySelector('[data-shipping-extensions="after-methods"]')!;
        expect(node.parentElement).toBe(wrapper);
        expect(node.getAttribute('aria-hidden')).toBe('true');
        expect(boxFacts(wrapper)).toEqual(boxFacts(part));
        expect(host.querySelector('[data-hyperion-skeleton-part]')).toBeNull();
    });

    it('keeps two extensions 20px apart, in the application and in the server placeholders alike', async () => {
        const part = serverSkeleton([NOTE_ROW]);
        const { entry } = slowNote();
        startShippingExtensions([entry]);
        const host = await renderHost();
        const wrapper = host.querySelector('[data-shipping-extensions="after-methods"]')!;
        expect([...wrapper.classList]).toContain('space-y-5');
        expect([...part.classList].filter((name) => name.startsWith('space-y-'))).toEqual(['space-y-5']);
    });

    it('swaps the node for the element in one turn: no frame holds neither or both', async () => {
        serverSkeleton([NOTE_ROW]);
        const node = skeletonNode('hyperion_delivery_note')!;
        const { entry, tag, gate: opened } = slowNote();
        startShippingExtensions([entry]);
        const host = await renderHost();
        // A frame can only be painted between two tasks: the state is read at every task boundary.
        const samples: Array<{ node: boolean; element: boolean; rendered: boolean }> = [];
        const sample = (): void => {
            samples.push({
                node: node.isConnected,
                element: host.querySelector(tag) !== null,
                rendered: host.querySelector(`${tag} textarea[name="hyperion_courier_note"]`) !== null,
            });
        };
        sample();
        await new Promise((resolve) => setTimeout(resolve, 0));
        sample();
        opened.open();
        for (let i = 0; i < 12; i += 1) {
            await new Promise((resolve) => setTimeout(resolve, 0));
            sample();
        }
        expect(samples[0]).toEqual({ node: true, element: false, rendered: false });
        expect(samples[samples.length - 1]).toEqual({ node: false, element: true, rendered: true });
        for (const s of samples) {
            expect(s.node !== s.rendered, JSON.stringify(samples)).toBe(true);
            expect(s.element, JSON.stringify(samples)).toBe(s.rendered);
        }
        expect(skeletonNode('hyperion_delivery_note')).toBeNull();
    });

    it('drops at once the node of an entry that is not active in the first state, and does not draw it when the entry becomes active', async () => {
        serverSkeleton([NOTE_ROW]);
        const node = skeletonNode('hyperion_delivery_note')!;
        store.selectedShippingMethod.set({ carrier_code: 'instore', method_code: 'pickup' });
        const { entry } = slowNote();
        startShippingExtensions([entry]);
        expect(skeletonNode('hyperion_delivery_note')).toBeNull();
        const host = await renderHost();
        store.selectedShippingMethod.set({ carrier_code: 'flatrate', method_code: 'flatrate' });
        await flush();
        await host.updateComplete;
        expect(node.isConnected).toBe(false);
        expect(host.querySelector('[data-shipping-extensions]')).toBeNull();
    });

    it('draws nothing for a loading entry the server printed no node for', async () => {
        serverSkeleton([]);
        const { entry, tag, gate: opened } = slowNote({ id: 'vendor_gift_wrap' });
        startShippingExtensions([entry]);
        const host = await renderHost();
        expect(host.querySelector('[data-shipping-extensions]')).toBeNull();
        opened.open();
        await vi.waitFor(() => expect(host.querySelector(`${tag} textarea`)).not.toBeNull());
    });

    it('puts the failure row in the place of the node when the element cannot be loaded', async () => {
        serverSkeleton([NOTE_ROW]);
        const node = skeletonNode('hyperion_delivery_note')!;
        const moduleUrl = `${ORIGIN}/static/Vendor_Note/js/test-broken-${++tags}.js`;
        const opened = gate();
        gates.set(moduleUrl, opened);
        const { entry } = slowNote({ moduleUrl, tag: `test-broken-${tags}` });
        startShippingExtensions([entry]);
        const host = await renderHost();
        expect(node.isConnected).toBe(true);
        opened.open();
        await vi.waitFor(() => expect(host.querySelector('[data-shipping-extension-failed="hyperion_delivery_note"]')).not.toBeNull());
        expect(node.isConnected).toBe(false);
        expect(skeletonNode('hyperion_delivery_note')).toBeNull();
    });

    it('keeps the node in place through a change to another rate the entry matches, and drops it for a rate it does not', async () => {
        serverSkeleton([NOTE_ROW]);
        const node = skeletonNode('hyperion_delivery_note')!;
        const { entry, tag, gate: opened } = slowNote();
        startShippingExtensions([entry]);
        const host = await renderHost();
        store.selectedShippingMethod.set({ carrier_code: 'tablerate', method_code: 'bestway' });
        await flush();
        await host.updateComplete;
        expect(node.isConnected).toBe(true);
        expect(node.parentElement?.matches('[data-shipping-extensions="after-methods"]')).toBe(true);

        store.selectedShippingMethod.set({ carrier_code: 'instore', method_code: 'pickup' });
        await flush();
        await host.updateComplete;
        expect(node.isConnected).toBe(false);
        expect(skeletonNode('hyperion_delivery_note')).toBeNull();

        // Back on a delivery rate before the element arrived: the node does not come back.
        store.selectedShippingMethod.set({ carrier_code: 'flatrate', method_code: 'flatrate' });
        await flush();
        await host.updateComplete;
        expect(node.isConnected).toBe(false);
        opened.open();
        await vi.waitFor(() => expect(host.querySelector(`${tag} textarea`)).not.toBeNull());
        expect(host.querySelectorAll(tag)).toHaveLength(1);
    });

    it('hands the part of the first frame over to the host: one wrapper with the margin at any time, the same node moved into it', async () => {
        const part = serverSkeleton([NOTE_ROW]);
        const node = skeletonNode('hyperion_delivery_note')!;
        const { entry, tag, gate: opened } = slowNote();
        configure([entry]);
        const shipping = document.createElement('checkout-shipping');
        document.body.appendChild(shipping);
        await shipping.updateComplete;
        // The first frame: the part sits under the method list, where the host will be.
        const list = shipping.querySelector('shipping-method-list')!;
        expect(list.nextElementSibling).toBe(part);
        expect(part.firstElementChild).toBe(node);
        const margins = (): number => {
            let count = 0;
            for (let el = node.parentElement; el !== null && el !== list.parentElement; el = el.parentElement) {
                if (boxFacts(el).mt === '16') count += 1;
            }
            return count;
        };
        expect(margins()).toBe(1);

        installShippingExtensions([entry]);
        await flush();
        const host = shipping.querySelector<ShippingExtensionHost>('shipping-extension-host[placement="after-methods"]')!;
        await host.updateComplete;
        expect(part.isConnected).toBe(false);
        expect(node.parentElement?.matches('[data-shipping-extensions="after-methods"]')).toBe(true);
        expect(margins()).toBe(1);

        opened.open();
        await vi.waitFor(() => expect(host.querySelector(`${tag} textarea`)).not.toBeNull());
        expect(node.isConnected).toBe(false);
        expect(host.querySelectorAll('[data-shipping-extensions]')).toHaveLength(1);
    });
});
