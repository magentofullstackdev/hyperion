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
import type { SelectedShippingMethod, ShippingMethod } from '../../types/shipping.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import { registerKitBuiltins } from '../kits/builtins.js';
import type { DeliveryDateKit } from '../kits/delivery-date.js';
import type { DeliveryNoteKit } from '../kits/delivery-note.js';
import { shippingExtensionView } from '../shipping-extension-view.js';
import {
    installShippingExtensions,
    resetShippingExtensionsForTests,
    SHIPPING_EXTENSION_SAVE_DELAY_MS,
    type ShippingExtensionHost,
} from '../shipping-extension-host.js';

const ORIGIN = 'https://shop.example';
const INCOMPLETE = 'Complete the delivery options.';
const FAILED = 'This delivery option could not be loaded.';
const NOTE_WAIT_MS = 600;

const rate = (carrier: string, method: string, amount: number): ShippingMethod => ({
    carrier_code: carrier, method_code: method, carrier_title: carrier, method_title: method,
    amount, base_amount: amount, available: true, error_message: '', price_excl_tax: amount, price_incl_tax: amount,
});

const FLAT = rate('flatrate', 'flatrate', 5);
const TABLE = rate('tablerate', 'bestway', 7);
const INSTORE = rate('instore', 'pickup', 0);

/** 2027-03-01 is a Monday, offered by every method; 2027-03-03 only by the flat rate. */
const EVERY_METHOD_DAY = '2027-03-01';
const FLAT_ONLY_DAY = '2027-03-03';

const HOME_DELIVERY = { carrier: '/(?!instore$).+/', method: null };

function entry(overrides: Partial<ShippingExtensionConfig>): ShippingExtensionConfig {
    return {
        id: 'hyperion_delivery_date',
        match: HOME_DELIVERY,
        slot: 'after-methods',
        tag: null,
        moduleUrl: null,
        kit: 'delivery-date',
        apiVersion: '1',
        required: true,
        sortOrder: 10,
        options: {
            required: false,
            days: [{ date: EVERY_METHOD_DAY, methods: null }, { date: FLAT_ONLY_DAY, methods: ['flatrate_flatrate'] }],
            slots: [],
        },
        phrases: {},
        value: null,
        ...overrides,
    };
}

const noteEntry = (overrides: Partial<ShippingExtensionConfig> = {}): ShippingExtensionConfig => entry({
    id: 'hyperion_delivery_note',
    kit: 'delivery-note',
    required: false,
    sortOrder: 20,
    options: { maxLength: 200, label: null, leaveSafe: false },
    ...overrides,
});

async function flush(): Promise<void> {
    for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function emit(el: HTMLElement, name: string, detail: unknown = {}): void {
    el.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
}

function selection(method: ShippingMethod): SelectedShippingMethod {
    return { carrier_code: method.carrier_code, method_code: method.method_code };
}

/** The `addressInformation.extension_attributes` a shipping save would carry now. */
function sentInformation(): Record<string, unknown> {
    const sent = applyFilters('shippingInformation', {
        addressInformation: {
            shipping_address: { country_id: 'US', street: ['1 Main'] },
            shipping_method_code: 'any',
            shipping_carrier_code: 'any',
        } as Record<string, unknown>,
    });
    return (sent.addressInformation.extension_attributes ?? {}) as Record<string, unknown>;
}

function holdsSave(method: ShippingMethod): boolean {
    return shippingExtensionView.get()?.holdsSave(selection(method)) ?? false;
}

async function renderHost(): Promise<ShippingExtensionHost> {
    const host = document.createElement('shipping-extension-host') as ShippingExtensionHost;
    host.placement = 'after-methods';
    document.body.appendChild(host);
    await host.updateComplete;
    return host;
}

/** Every node removed under `root` from now on. */
function watchRemovals(root: Node): () => Node[] {
    const removed: Node[] = [];
    const observer = new MutationObserver((records) => {
        for (const record of records) removed.push(...record.removedNodes);
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => {
        for (const record of observer.takeRecords()) removed.push(...record.removedNodes);
        return removed;
    };
}

function dayRadios(kit: HTMLElement): HTMLInputElement[] {
    return [...kit.querySelectorAll<HTMLInputElement>('[data-delivery-date-days] input[type="radio"]')];
}

function pickDay(kit: HTMLElement, date: string): void {
    const radio = dayRadios(kit).find((input) => input.value === date);
    if (radio === undefined) throw new Error(`no radio for ${date}`);
    radio.checked = true;
    radio.dispatchEvent(new Event('change', { bubbles: true }));
}

function checkedDay(kit: HTMLElement): string | null {
    return dayRadios(kit).find((input) => input.checked)?.value ?? null;
}

function typeNote(kit: HTMLElement, text: string, blur: boolean): void {
    const field = kit.querySelector('textarea')!;
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    if (blur) field.dispatchEvent(new Event('blur'));
}

interface Probe extends HTMLElement {
    method: { carrier_code: string; method_code: string } | null;
    value: ShippingExtensionValue | null;
}

const constructed: Record<string, Probe[]> = {};

/** A test element class; `keep` declares `keepAcrossMethods` (a getter that throws when 'throws'). */
function probeClass(tag: string, keep: boolean | 'throws' | null): CustomElementConstructor {
    const list: Probe[] = [];
    constructed[tag] = list;
    class ProbeElement extends HTMLElement {
        public static hyperionApi = '1';
        public context: unknown = null;
        public options: unknown = null;
        public method: unknown = null;
        public value: unknown = null;
        public constructor() {
            super();
            list.push(this as unknown as Probe);
        }
    }
    if (keep !== null) {
        Object.defineProperty(ProbeElement, 'keepAcrossMethods', keep === 'throws'
            ? { get: () => { throw new Error('not readable'); } }
            : { value: keep });
    }
    return ProbeElement;
}

describe('shipping extension host: one element across the rates of an entry', () => {
    let store: Store;

    beforeEach(() => {
        for (const fn of Object.values(flow)) fn.mockClear();
        setActiveCatalogForTests({
            'Hyperion_Checkout::shipping_extension_incomplete': INCOMPLETE,
            'Hyperion_Checkout::shipping_extension_failed': FAILED,
            'Hyperion_Checkout::retry': 'Try again',
        });
        setCheckoutConfig({ storeCode: 'default', hyperion: { enabled: true, extensionApi: '1.0-beta' } } as unknown as CheckoutConfig);
        store = createStore();
        setStoreForTests(store);
        store.availableShippingMethods.set([FLAT, TABLE, INSTORE]);
        store.estimateState.set('ready');
        store.selectedShippingMethod.set(selection(FLAT));
        resetFlowSelectorsForTests();
        resetCheckoutContextForTests();
        resetExtensionLoaderForTests(() => ORIGIN);
        registerKitBuiltins();
        setModuleImporterForTests(() => Promise.resolve({}));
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

    async function mountKit<T extends HTMLElement>(list: ShippingExtensionConfig[], tag: string): Promise<{ host: ShippingExtensionHost; kit: T }> {
        installShippingExtensions(list);
        const host = await renderHost();
        await vi.waitFor(() => expect(host.querySelector(tag)).not.toBeNull());
        await flush();
        return { host, kit: host.querySelector(tag) as T };
    }

    it('keeps a chosen day through a switch to another rate that offers it, on the same element', async () => {
        const { host, kit } = await mountKit<DeliveryDateKit>([entry({})], 'hc-delivery-date');
        pickDay(kit, EVERY_METHOD_DAY);
        await flush();
        expect(sentInformation()).toMatchObject({ hyperion_delivery_date: EVERY_METHOD_DAY });
        const removed = watchRemovals(host);

        store.selectedShippingMethod.set(selection(TABLE));
        // What the flow reads in the same turn as the selection.
        expect(holdsSave(TABLE)).toBe(false);
        expect(sentInformation()).toMatchObject({ hyperion_delivery_date: EVERY_METHOD_DAY });
        await flush();
        await host.updateComplete;

        expect(host.querySelector('hc-delivery-date')).toBe(kit);
        expect(removed()).not.toContain(kit);
        expect(kit.method).toMatchObject({ carrier_code: 'tablerate', method_code: 'bestway', amount: 7 });
        expect(checkedDay(kit)).toBe(EVERY_METHOD_DAY);
        expect(store.shippingExtensionData.get().hyperion_delivery_date).toMatchObject({
            valid: true,
            message: null,
            value: {
                information: { hyperion_delivery_date: EVERY_METHOD_DAY, hyperion_delivery_slot: null },
                summary: { label: 'Delivery date', lines: [expect.stringContaining('1')] },
            },
        });
        expect(shippingExtensionsValid.get()).toBeNull();
        expect(sentInformation()).toMatchObject({ hyperion_delivery_date: EVERY_METHOD_DAY });
    });

    it('clears a day the new rate does not offer, and the save carries no date', async () => {
        const { host, kit } = await mountKit<DeliveryDateKit>([entry({})], 'hc-delivery-date');
        pickDay(kit, FLAT_ONLY_DAY);
        await flush();
        expect(sentInformation()).toMatchObject({ hyperion_delivery_date: FLAT_ONLY_DAY });
        store.shippingDirty.set(false);
        flow.flushShippingForm.mockClear();

        store.selectedShippingMethod.set(selection(TABLE));
        await flush();
        await host.updateComplete;

        expect(host.querySelector('hc-delivery-date')).toBe(kit);
        expect(checkedDay(kit)).toBe('');
        expect(store.shippingExtensionData.get().hyperion_delivery_date).toEqual({ value: { information: {} }, valid: true, message: null });
        expect(sentInformation()).not.toHaveProperty('hyperion_delivery_date');
        expect(store.shippingDirty.get()).toBe(true);
        await wait(SHIPPING_EXTENSION_SAVE_DELAY_MS + 20);
        expect(flow.flushShippingForm).toHaveBeenCalled();
    });

    it('asks for one save when a day is picked, although the pick closes and opens the gate of the entry in one turn', async () => {
        const { kit } = await mountKit<DeliveryDateKit>([entry({})], 'hc-delivery-date');
        await wait(SHIPPING_EXTENSION_SAVE_DELAY_MS + 20);
        flow.flushShippingForm.mockClear();
        flow.saveShippingAndEstimateTotals.mockClear();
        // A save the flow starts is running from then on, as on the page.
        flow.flushShippingForm.mockImplementation(() => store.isSavingShipping.set(true));
        try {
            pickDay(kit, EVERY_METHOD_DAY);
            await flush();
            await wait(SHIPPING_EXTENSION_SAVE_DELAY_MS + 20);
            expect(shippingExtensionsValid.get()).toBeNull();
            expect(sentInformation()).toMatchObject({ hyperion_delivery_date: EVERY_METHOD_DAY });
            expect(flow.flushShippingForm.mock.calls.length + flow.saveShippingAndEstimateTotals.mock.calls.length).toBe(1);
        } finally {
            flow.flushShippingForm.mockReset();
        }
    });

    it('asks the save that replaces a running one only after the validity the element reports with its new value', async () => {
        const { host, kit } = await mountKit<DeliveryDateKit>([entry({})], 'hc-delivery-date');
        pickDay(kit, FLAT_ONLY_DAY);
        await flush();
        const heldWhenAsked: boolean[] = [];
        flow.saveShippingAndEstimateTotals.mockImplementation(() => {
            heldWhenAsked.push(holdsSave(TABLE));
            return Promise.resolve();
        });
        try {
            // The save of the new rate runs, with the day the kit is about to clear.
            store.isSavingShipping.set(true);
            store.selectedShippingMethod.set(selection(TABLE));
            await flush();
            await host.updateComplete;
            expect(checkedDay(kit)).toBe('');
            expect(heldWhenAsked).toEqual([false]);
        } finally {
            flow.saveShippingAndEstimateTotals.mockResolvedValue(undefined);
        }
    });

    it('keeps a typed note in the text area and in the save after a switch of rate', async () => {
        const { host, kit } = await mountKit<DeliveryNoteKit>([noteEntry()], 'hc-delivery-note');
        typeNote(kit, 'Gate 4', true);
        await flush();

        store.selectedShippingMethod.set(selection(TABLE));
        expect(sentInformation()).toMatchObject({ hyperion_courier_note: 'Gate 4' });
        await flush();
        await host.updateComplete;
        expect(host.querySelector('hc-delivery-note')).toBe(kit);
        expect(kit.querySelector('textarea')?.value).toBe('Gate 4');
        expect(store.shippingExtensionData.get().hyperion_delivery_note?.value).toEqual({
            information: { hyperion_courier_note: 'Gate 4', hyperion_leave_safe: false },
        });

        // Typed under one rate, reported after the switch: the host takes it.
        typeNote(kit, 'Gate 4, side door', false);
        store.selectedShippingMethod.set(selection(FLAT));
        await wait(NOTE_WAIT_MS);
        await flush();
        expect(store.shippingExtensionData.get().hyperion_delivery_note?.value).toEqual({
            information: { hyperion_courier_note: 'Gate 4, side door', hyperion_leave_safe: false },
        });
        expect(sentInformation()).toMatchObject({ hyperion_courier_note: 'Gate 4, side door' });
    });

    it('gives the note back after a rate the entry does not match, with what was typed before the switch', async () => {
        const { host, kit } = await mountKit<DeliveryNoteKit>([noteEntry()], 'hc-delivery-note');
        typeNote(kit, 'Gate 4', true);
        await flush();
        typeNote(kit, 'Gate 4, ring twice', false);

        store.selectedShippingMethod.set(selection(INSTORE));
        await flush();
        await host.updateComplete;
        expect(host.querySelector('hc-delivery-note')).toBeNull();
        expect(store.shippingExtensionData.get()).toEqual({});
        expect(sentInformation()).not.toHaveProperty('hyperion_courier_note');

        store.selectedShippingMethod.set(selection(TABLE));
        await flush();
        await host.updateComplete;
        await flush();
        expect(host.querySelector('hc-delivery-note')).toBe(kit);
        expect(kit.querySelector('textarea')?.value).toBe('Gate 4, ring twice');
        expect(store.shippingExtensionData.get().hyperion_delivery_note).toEqual({
            value: { information: { hyperion_courier_note: 'Gate 4, ring twice', hyperion_leave_safe: false } },
            valid: true,
            message: null,
        });
        expect(sentInformation()).toMatchObject({ hyperion_courier_note: 'Gate 4, ring twice' });
    });

    it('gives the chosen day back after a rate the entry does not match', async () => {
        const { host, kit } = await mountKit<DeliveryDateKit>([entry({})], 'hc-delivery-date');
        pickDay(kit, EVERY_METHOD_DAY);
        await flush();

        store.selectedShippingMethod.set(selection(INSTORE));
        await flush();
        await host.updateComplete;
        expect(host.querySelector('hc-delivery-date')).toBeNull();
        expect(sentInformation()).not.toHaveProperty('hyperion_delivery_date');
        // Inactive, the element keeps the method it served: nothing is cleared meanwhile.
        expect(kit.method).toMatchObject({ carrier_code: 'flatrate' });

        store.selectedShippingMethod.set(selection(TABLE));
        await flush();
        await host.updateComplete;
        await flush();
        expect(host.querySelector('hc-delivery-date')).toBe(kit);
        expect(kit.method).toMatchObject({ carrier_code: 'tablerate' });
        expect(checkedDay(kit)).toBe(EVERY_METHOD_DAY);
        expect(store.shippingExtensionData.get().hyperion_delivery_date).toMatchObject({
            valid: true,
            value: { information: { hyperion_delivery_date: EVERY_METHOD_DAY } },
        });
        expect(shippingExtensionsValid.get()).toBeNull();
        expect(sentInformation()).toMatchObject({ hyperion_delivery_date: EVERY_METHOD_DAY });
    });

    it('ends a switch of rate made while the element loads with one element serving the new rate', async () => {
        let release: () => void = () => undefined;
        const arrived = new Promise<void>((resolve) => { release = resolve; });
        setModuleImporterForTests(() => arrived.then(() => {
            customElements.define('test-kept-loading', probeClass('test-kept-loading', true));
            return {};
        }));
        const server = { information: { vendor_note: 'Gate 4' } };
        installShippingExtensions([entry({
            id: 'vendor_note', kit: null, tag: 'test-kept-loading', required: false,
            moduleUrl: `${ORIGIN}/static/Vendor_Note/js/note.js`, options: {}, value: server,
        })]);
        const host = await renderHost();
        await flush();
        store.selectedShippingMethod.set(selection(TABLE));
        await flush();
        store.shippingDirty.set(false);
        flow.flushShippingForm.mockClear();

        release();
        await flush();
        await host.updateComplete;

        expect(constructed['test-kept-loading']).toHaveLength(1);
        const probe = constructed['test-kept-loading']![0]!;
        expect(host.querySelector('test-kept-loading')).toBe(probe);
        expect(probe.method).toMatchObject({ carrier_code: 'tablerate', method_code: 'bestway' });
        expect(probe.value).toEqual(server);
        expect(store.shippingExtensionData.get().vendor_note).toEqual({ value: server, valid: true, message: null });
        expect(sentInformation()).toEqual({ vendor_note: 'Gate 4' });
        // The save the switch sent without the value is sent again with it.
        expect(store.shippingDirty.get()).toBe(true);
        await wait(SHIPPING_EXTENSION_SAVE_DELAY_MS + 20);
        expect(flow.flushShippingForm).toHaveBeenCalled();

        store.selectedShippingMethod.set(selection(FLAT));
        await flush();
        expect(constructed['test-kept-loading']).toHaveLength(1);
        expect(probe.method).toMatchObject({ carrier_code: 'flatrate' });
    });

    it.each([
        ['without the member', 'test-plain-rates', null],
        ['whose member cannot be read', 'test-throwing-rates', 'throws'],
    ] as const)('keeps one element and one value per rate for an element %s', async (_label, tag, keep) => {
        customElements.define(tag, probeClass(tag, keep));
        installShippingExtensions([entry({ id: 'vendor_note', kit: null, tag, required: false, options: {},
            moduleUrl: `${ORIGIN}/static/Vendor_Note/js/note.js` })]);
        const host = await renderHost();
        await flush();
        const first = constructed[tag]![0]!;
        emit(first, 'hyperion-shipping:data', { information: { vendor_note: 'Gate 4' } });
        emit(first, 'hyperion-shipping:valid');
        await flush();
        expect(store.shippingExtensionData.get().vendor_note?.value).toEqual({ information: { vendor_note: 'Gate 4' } });

        store.selectedShippingMethod.set(selection(TABLE));
        expect(sentInformation()).toEqual({});
        await flush();
        await host.updateComplete;
        expect(constructed[tag]).toHaveLength(2);
        const second = constructed[tag]![1]!;
        expect(second.value).toBeNull();
        expect(host.querySelector(tag)).toBe(second);
        expect(store.shippingExtensionData.get().vendor_note).toEqual({ value: null, valid: false, message: null });

        store.selectedShippingMethod.set(selection(FLAT));
        await flush();
        await host.updateComplete;
        expect(constructed[tag]).toHaveLength(2);
        expect(host.querySelector(tag)).toBe(first);
        expect(store.shippingExtensionData.get().vendor_note).toEqual({
            value: { information: { vendor_note: 'Gate 4' } }, valid: true, message: null,
        });
        expect(sentInformation()).toEqual({ vendor_note: 'Gate 4' });
    });

    it('holds the save and the gate of a required day across rates until a day is chosen', async () => {
        const { host, kit } = await mountKit<DeliveryDateKit>([entry({
            options: { required: true, days: [{ date: EVERY_METHOD_DAY, methods: null }], slots: [] },
        })], 'hc-delivery-date');
        expect(holdsSave(FLAT)).toBe(true);
        expect(shippingExtensionsValid.get()).toBe('Choose a delivery date.');

        store.selectedShippingMethod.set(selection(TABLE));
        expect(holdsSave(TABLE)).toBe(true);
        await flush();
        await host.updateComplete;
        expect(host.querySelector('hc-delivery-date')).toBe(kit);
        expect(holdsSave(TABLE)).toBe(true);
        expect(shippingExtensionsValid.get()).toBe('Choose a delivery date.');
        expect(holdsSave(INSTORE)).toBe(false);

        pickDay(kit, EVERY_METHOD_DAY);
        await flush();
        expect(shippingExtensionsValid.get()).toBeNull();
        expect(holdsSave(TABLE)).toBe(false);
        // One value for the entry: every rate it matches is complete.
        expect(holdsSave(FLAT)).toBe(false);
    });
});
