// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const flow = {
    scheduleShippingEstimate: vi.fn(),
    estimateShippingNow: vi.fn().mockResolvedValue(undefined),
    flushShippingForm: vi.fn(),
    selectShippingMethod: vi.fn().mockResolvedValue(undefined),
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
import { resetFlowSelectorsForTests } from '../../store/flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../../store/index.js';
import type { CheckoutConfig } from '../../types/config.js';
import type { ShippingMethod } from '../../types/shipping.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import { installShippingExtensions, resetShippingExtensionsForTests } from '../shipping-extension-host.js';
import { shippingExtensionView } from '../shipping-extension-view.js';
import '../checkout-shipping.js';
import '../shipping-method-row.js';
import type { ShippingMethodRow } from '../shipping-method-row.js';

const LOCKER: ShippingMethod = {
    carrier_code: 'locker',
    method_code: 'standard',
    carrier_title: 'Locker',
    method_title: 'Standard',
    amount: 3,
    base_amount: 3,
    available: true,
    error_message: '',
    price_excl_tax: 3,
    price_incl_tax: 3,
};

function extension(overrides: Partial<ShippingExtensionConfig>): ShippingExtensionConfig {
    return {
        id: 'vendor_locker',
        match: { carrier: 'locker', method: null },
        slot: 'below-method',
        tag: 'vendor-locker-picker',
        moduleUrl: 'https://shop.example/static/locker.js',
        kit: null,
        apiVersion: '1',
        required: true,
        sortOrder: 10,
        options: {},
        phrases: {},
        value: null,
        ...overrides,
    };
}

function installConfig(shippingExtensions: readonly ShippingExtensionConfig[]): void {
    const base = guestFixture as unknown as CheckoutConfig;
    setCheckoutConfig({ ...base, hyperion: { ...base.hyperion, shippingExtensions, extensions: [] } } as unknown as CheckoutConfig);
}

async function settle(root: Element): Promise<void> {
    for (let i = 0; i < 5; i += 1) {
        await Promise.all(Array.from(root.querySelectorAll('*'))
            .map((child) => (child as unknown as { updateComplete?: Promise<unknown> }).updateComplete ?? Promise.resolve()));
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
}

async function mountShipping(): Promise<HTMLElement> {
    const el = document.createElement('checkout-shipping');
    document.body.appendChild(el);
    await settle(el);
    return el;
}

async function mountRow(selected: boolean): Promise<ShippingMethodRow> {
    const row = document.createElement('shipping-method-row') as ShippingMethodRow;
    row.method = LOCKER;
    row.selected = selected;
    document.body.appendChild(row);
    await row.updateComplete;
    return row;
}

describe('shipping step wiring of the extensions', () => {
    let store: Store;

    beforeEach(() => {
        setActiveCatalogForTests(enUS as Record<string, string>, 'en_US');
        store = createStore();
        setStoreForTests(store);
        resetFlowSelectorsForTests();
        resetCheckoutContextForTests();
        resetExtensionLoaderForTests(() => 'https://shop.example');
        setModuleImporterForTests(() => Promise.reject(new Error('not served in this test')));
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(async () => {
        document.body.innerHTML = '';
        resetShippingExtensionsForTests();
        resetFiltersForTests();
        resetGatesForTests();
        setModuleImporterForTests(null);
        await new Promise((resolve) => setTimeout(resolve, 0));
        setStoreForTests(null);
        vi.restoreAllMocks();
    });

    it('without shipping extensions installs nothing, prints no host and keeps both slot outlets hidden', async () => {
        installConfig([]);
        const el = await mountShipping();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(shippingExtensionView.get()).toBeNull();
        expect(el.querySelector('shipping-extension-host')).toBeNull();
        expect(el.querySelector('[data-shipping-address-status]')).toBeNull();
        const outlets = Array.from(el.querySelectorAll('hc-slot-outlet'));
        expect(outlets.map((outlet) => outlet.getAttribute('name'))).toEqual(['after-shipping-address', 'after-shipping-methods']);
        expect(outlets.every((outlet) => (outlet as HTMLElement).hidden)).toBe(true);

        const row = await mountRow(true);
        expect(row.querySelector('shipping-extension-host')).toBeNull();
    });

    it('draws the hosts of the placements once the chunk installed its view', async () => {
        const entries = [extension({}), extension({ id: 'vendor_note', match: null, slot: 'after-methods', tag: 'vendor-note' })];
        installConfig(entries);
        installShippingExtensions(entries);
        const el = await mountShipping();
        expect(shippingExtensionView.get()).not.toBeNull();
        expect(el.querySelector('shipping-extension-host[placement="after-methods"]')).not.toBeNull();
        expect(el.querySelector('address-form')).not.toBeNull();
        expect(el.querySelector('[data-shipping-address-status]')?.textContent).toBe('');

        const selected = await mountRow(true);
        const below = selected.querySelector('shipping-extension-host[data-shipping-method-extension]');
        expect(below).not.toBeNull();
        expect(below?.closest('label')).toBeNull();
        expect(below?.getAttribute('placement')).toBe('below-method');
        const other = await mountRow(false);
        expect(other.querySelector('shipping-extension-host')).toBeNull();
    });

    it('puts the host in place of the editor while an entry that replaces the address is active', async () => {
        installConfig([extension({ slot: 'replaces-address' })]);
        installShippingExtensions([extension({ slot: 'replaces-address' })]);
        store.selectedShippingMethod.set({ carrier_code: 'locker', method_code: 'standard' });
        const el = await mountShipping();
        expect(el.querySelector('shipping-extension-host[placement="replaces-address"]')).not.toBeNull();
        expect(el.querySelector('address-form')).toBeNull();
    });

    it('shows the address an extension put in place of the typed one read only and announces it', async () => {
        installConfig([extension({})]);
        installShippingExtensions([extension({})]);
        store.selectedShippingMethod.set({ carrier_code: 'locker', method_code: 'standard' });
        store.shippingAddressOverride.set({
            extensionId: 'vendor_locker',
            address: {
                firstname: 'Locker',
                lastname: 'L1',
                street: ['1 Station Road'],
                city: 'Calder',
                postcode: '49629',
                country_id: 'US',
                region_id: '33',
                telephone: '5552293326',
            },
            keepContact: false,
            separateBilling: false,
        });
        const el = await mountShipping();
        expect(el.querySelector('address-form')).toBeNull();
        expect(el.querySelector('[data-shipping-address-replaced] address-card')).not.toBeNull();
        expect(el.querySelector('[data-shipping-address-status]')?.textContent).not.toBe('');
    });

    it('announces nothing for the replaced address a reloaded page starts with, and speaks again for the next one', async () => {
        const override = {
            extensionId: 'vendor_locker',
            address: {
                firstname: 'Locker', lastname: 'L1', street: ['1 Station Road'], city: 'Calder', postcode: '49629',
                country_id: 'US', region_id: '33', telephone: '5552293326',
            },
            keepContact: false,
            separateBilling: false,
        };
        installConfig([extension({})]);
        store.selectedShippingMethod.set({ carrier_code: 'locker', method_code: 'standard' });
        // Hydrated before the chunk starts, as `store/hydrate.ts` does for a quote that ships to a point.
        store.shippingAddressOverride.set(override);
        installShippingExtensions([extension({})]);
        const el = await mountShipping();
        const status = el.querySelector('[data-shipping-address-status]');
        expect(el.querySelector('[data-shipping-address-replaced] address-card')).not.toBeNull();
        expect(status?.textContent).toBe('');
        // The kit sends the same override again at its restore: still no news.
        store.shippingAddressOverride.set({ ...override });
        await settle(el);
        expect(el.querySelector('[data-shipping-address-status]')?.textContent).toBe('');
        store.shippingAddressOverride.set(null);
        await settle(el);
        store.shippingAddressOverride.set({ ...override });
        await settle(el);
        expect(el.querySelector('[data-shipping-address-status]')).toBe(status);
        expect(status?.textContent).not.toBe('');
    });

    describe('an address put in place of the typed one that keeps the shopper\'s contact', () => {
        const POINT = {
            firstname: '',
            lastname: '',
            company: 'Station Locker',
            street: ['1 Station Road'],
            city: 'Calder',
            postcode: '49629',
            country_id: 'US',
            region_id: '33',
        };
        const TYPED = {
            firstname: 'Veronica',
            lastname: 'Costello',
            street: ['6146 Honey Bluff Parkway'],
            city: 'Calder',
            postcode: '49628',
            country_id: 'US',
            region_id: '33',
        };

        async function mountWithPoint(typed: Record<string, unknown>): Promise<HTMLElement> {
            installConfig([extension({ required: false })]);
            installShippingExtensions([extension({ required: false })]);
            store.selectedShippingMethod.set({ carrier_code: 'locker', method_code: 'standard' });
            store.shippingAddress.set(typed as never);
            store.shippingAddressOverride.set({ extensionId: 'vendor_locker', address: POINT as never, keepContact: true, separateBilling: false });
            return mountShipping();
        }

        function typeInto(input: HTMLInputElement, value: string): void {
            input.value = value;
            input.dispatchEvent(new Event('input', { bubbles: true }));
        }

        const telephone = (el: Element): HTMLInputElement | null => el.querySelector<HTMLInputElement>('address-form input[name="telephone"]');

        it('keeps the editor and the focus while the shopper types the last missing contact field, and shows the card once the focus left', async () => {
            const el = await mountWithPoint(TYPED);
            const input = telephone(el)!;
            expect(input).not.toBeNull();
            input.focus();
            typeInto(input, '5');
            await settle(el);
            expect(el.querySelector('[data-shipping-address-replaced]')).toBeNull();
            expect(telephone(el)).toBe(input);
            expect(document.activeElement).toBe(input);
            typeInto(input, '5552293326');
            await settle(el);
            expect(telephone(el)).toBe(input);
            expect(document.activeElement).toBe(input);
            const next = document.createElement('button');
            document.body.appendChild(next);
            next.focus();
            await settle(el);
            expect(el.querySelector('[data-shipping-address-replaced] address-card')).not.toBeNull();
            expect(el.querySelector('address-form')).toBeNull();
            expect(store.shippingAddress.get()?.telephone).toBe('5552293326');
            expect(document.activeElement).toBe(next);
        });

        function pointer(target: Element, type: string, init: PointerEventInit = {}): void {
            target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'mouse', ...init }));
        }

        /** A radio below the address, in the same column, that records whether the editor was there when it got the click. */
        function controlBelow(el: Element): { radio: HTMLInputElement; clicks: boolean[] } {
            const radio = document.createElement('input');
            radio.type = 'radio';
            radio.name = 'below';
            document.body.appendChild(radio);
            const clicks: boolean[] = [];
            radio.addEventListener('click', () => clicks.push(el.querySelector('address-form') !== null));
            return { radio, clicks };
        }

        it('keeps the editor in place between the press and the release of a pointer on a control below, so the click lands on it', async () => {
            const el = await mountWithPoint(TYPED);
            const input = telephone(el)!;
            input.focus();
            typeInto(input, '5552293326');
            await settle(el);
            const { radio, clicks } = controlBelow(el);
            // A mouse press moves the focus at once; the release comes later.
            pointer(radio, 'pointerdown', { buttons: 1 });
            radio.focus();
            await settle(el);
            expect(el.querySelector('[data-shipping-address-replaced]')).toBeNull();
            expect(el.querySelector('address-form')).not.toBeNull();
            // The step draws again before the release (an answer of the estimate, the flush of the blurred field).
            store.shippingAddress.set({ ...store.shippingAddress.get()! });
            await settle(el);
            expect(el.querySelector('address-form')).not.toBeNull();
            pointer(radio, 'pointerup');
            radio.click();
            expect(clicks).toEqual([true]);
            expect(radio.checked).toBe(true);
            await settle(el);
            expect(el.querySelector('[data-shipping-address-replaced] address-card')).not.toBeNull();
            expect(el.querySelector('address-form')).toBeNull();
            expect(store.shippingAddress.get()?.telephone).toBe('5552293326');
            expect(document.activeElement).toBe(radio);
        });

        it('shows the card once a pointer gesture that started outside the editor is canceled', async () => {
            const el = await mountWithPoint(TYPED);
            const input = telephone(el)!;
            input.focus();
            typeInto(input, '5552293326');
            await settle(el);
            const { radio } = controlBelow(el);
            pointer(radio, 'pointerdown', { buttons: 1 });
            radio.focus();
            await settle(el);
            expect(el.querySelector('address-form')).not.toBeNull();
            pointer(radio, 'pointercancel');
            await settle(el);
            expect(el.querySelector('[data-shipping-address-replaced] address-card')).not.toBeNull();
        });

        it('shows the card once the pointer moves again without a pressed button after a release the page did not see', async () => {
            const el = await mountWithPoint(TYPED);
            const input = telephone(el)!;
            input.focus();
            typeInto(input, '5552293326');
            await settle(el);
            const { radio } = controlBelow(el);
            pointer(radio, 'pointerdown', { buttons: 1 });
            radio.focus();
            await settle(el);
            expect(el.querySelector('address-form')).not.toBeNull();
            pointer(document.body, 'pointermove', { buttons: 1 });
            await settle(el);
            expect(el.querySelector('address-form')).not.toBeNull();
            pointer(document.body, 'pointermove', { buttons: 0 });
            await settle(el);
            expect(el.querySelector('[data-shipping-address-replaced] address-card')).not.toBeNull();
        });

        it('keeps the editor through a touch scroll that starts in it and ends in a cancel', async () => {
            const el = await mountWithPoint(TYPED);
            const input = telephone(el)!;
            input.focus();
            typeInto(input, '5552293326');
            await settle(el);
            pointer(input, 'pointerdown', { pointerType: 'touch', pointerId: 7, buttons: 1 });
            pointer(input, 'pointercancel', { pointerType: 'touch', pointerId: 7 });
            await settle(el);
            expect(telephone(el)).toBe(input);
            expect(document.activeElement).toBe(input);
        });

        describe('page listeners', () => {
            type Listener = readonly [EventTarget, string, EventListenerOrEventListenerObject | null];

            function recordListeners(): { added: Listener[]; removed: Listener[] } {
                const added: Listener[] = [];
                const removed: Listener[] = [];
                for (const target of [document, window] as EventTarget[]) {
                    const add = target.addEventListener.bind(target);
                    const remove = target.removeEventListener.bind(target);
                    vi.spyOn(target, 'addEventListener').mockImplementation((type, listener, options) => {
                        added.push([target, type, listener]);
                        add(type, listener, options);
                    });
                    vi.spyOn(target, 'removeEventListener').mockImplementation((type, listener, options) => {
                        removed.push([target, type, listener]);
                        remove(type, listener, options);
                    });
                }
                return { added, removed };
            }

            const pointerListeners = (list: readonly Listener[]): Listener[] => list.filter(([, type]) => type.startsWith('pointer'));
            const stillAttached = (added: readonly Listener[], removed: readonly Listener[]): Listener[] => added
                .filter(([target, type, fn]) => !removed.some(([t2, type2, fn2]) => t2 === target && type2 === type && fn2 === fn));

            it('listens to pointer gestures on the page only while the editor holds the focus, and stops once it let the editor go', async () => {
                const el = await mountWithPoint(TYPED);
                const { added, removed } = recordListeners();
                const input = telephone(el)!;
                input.focus();
                typeInto(input, '5552293326');
                await settle(el);
                expect(pointerListeners(added).map(([, type]) => type)).toEqual(expect.arrayContaining(['pointerdown', 'pointerup', 'pointercancel']));
                const { radio } = controlBelow(el);
                pointer(radio, 'pointerdown', { buttons: 1 });
                radio.focus();
                pointer(radio, 'pointerup');
                radio.click();
                await settle(el);
                expect(el.querySelector('[data-shipping-address-replaced] address-card')).not.toBeNull();
                expect(pointerListeners(stillAttached(added, removed))).toEqual([]);
            });

            it('stops listening to the page when the shipping step leaves it while the editor holds the focus', async () => {
                const el = await mountWithPoint(TYPED);
                const { added, removed } = recordListeners();
                telephone(el)!.focus();
                await settle(el);
                expect(pointerListeners(added).length).toBeGreaterThan(0);
                el.remove();
                expect(pointerListeners(stillAttached(added, removed))).toEqual([]);
            });
        });

        it('keeps the editor while the window loses the focus with the cursor in it', async () => {
            const el = await mountWithPoint(TYPED);
            const input = telephone(el)!;
            input.focus();
            typeInto(input, '5552293326');
            // The window loses the focus: the field stays the active element.
            input.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
            await settle(el);
            expect(telephone(el)).toBe(input);
            expect(document.activeElement).toBe(input);
        });

        it('shows the card at once when the address was already complete before the override arrived', async () => {
            installConfig([extension({ required: false })]);
            installShippingExtensions([extension({ required: false })]);
            store.selectedShippingMethod.set({ carrier_code: 'locker', method_code: 'standard' });
            store.shippingAddress.set({ ...TYPED, telephone: '5552293326' } as never);
            const el = await mountShipping();
            telephone(el)!.focus();
            store.shippingAddressOverride.set({ extensionId: 'vendor_locker', address: POINT as never, keepContact: true, separateBilling: false });
            await settle(el);
            expect(el.querySelector('[data-shipping-address-replaced] address-card')).not.toBeNull();
        });
    });
});
