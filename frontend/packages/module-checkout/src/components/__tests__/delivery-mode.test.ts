// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const flow = {
    setDeliveryMode: vi.fn().mockResolvedValue(undefined),
    scheduleShippingEstimate: vi.fn(),
    estimateShippingNow: vi.fn().mockResolvedValue(undefined),
    flushShippingForm: vi.fn(),
    selectShippingMethod: vi.fn().mockResolvedValue(undefined),
};
vi.mock('../../store/flow-actions.js', () => ({
    flowActions: () => flow,
}));

import guestFixture from '../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import enUS from '../../i18n/en_US.json' with { type: 'json' };
import type { ShippingExtensionConfig } from '../../../extension-api.js';
import { setCheckoutConfig } from '../../bootstrap-config.js';
import { createStore, setStoreForTests, type Store } from '../../store/index.js';
import type { CheckoutConfig } from '../../types/config.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import '../delivery-mode.js';
import { pickupPriceLabel } from '../delivery-mode.js';
import '../checkout-shipping.js';

const PHRASES: Record<string, string> = {
    ...(enUS as Record<string, string>),
    'Hyperion_Checkout::delivery_mode_legend': 'Delivery method',
    'Hyperion_Checkout::delivery_mode_ship': 'Ship it',
    'Hyperion_Checkout::delivery_mode_pickup': 'Pick up in store',
    'Hyperion_Checkout::delivery_mode_pickup_selected': 'Pick up in store selected. Search for a store.',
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
        rate: { carrier_code: 'instore', method_code: 'pickup', amount: 0, base_amount: 0, price_incl_tax: 0, price_excl_tax: 0 },
        blockedPaymentMethods: [],
    },
    phrases: {},
    value: null,
};

async function settle(root: Element): Promise<void> {
    for (let i = 0; i < 3; i += 1) {
        await Promise.all(Array.from(root.querySelectorAll('*'))
            .map((child) => (child as unknown as { updateComplete?: Promise<unknown> }).updateComplete ?? Promise.resolve()));
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
}

function configure(entries: readonly ShippingExtensionConfig[], extra: Record<string, unknown> = {}): void {
    const base = guestFixture as unknown as CheckoutConfig;
    setCheckoutConfig({ ...base, ...extra, hyperion: { ...base.hyperion, shippingExtensions: entries } } as unknown as CheckoutConfig);
}

async function mount(tag: 'delivery-mode' | 'checkout-shipping'): Promise<HTMLElement> {
    const el = document.createElement(tag);
    document.body.appendChild(el);
    await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    await settle(el);
    return el;
}


const SHARED = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../shared/src');
const TOKENS = readFileSync(resolve(SHARED, 'tokens/colors.css'), 'utf8');
const PRESET = readFileSync(resolve(SHARED, 'tailwind/preset.ts'), 'utf8');

type Rgb = [number, number, number];

/** The value of the custom property `name` in the shared tokens, following `var()` references. */
function token(name: string): Rgb {
    const value = new RegExp(`${name}:\\s*([^;]+);`).exec(TOKENS)?.[1]?.trim();
    if (value === undefined) throw new Error(`no token ${name}`);
    const ref = /^var\((--[\w-]+)\)$/.exec(value);
    if (ref !== null) return token(ref[1]!);
    return value.split(/\s+/).map(Number) as Rgb;
}

/** The color of a text utility of the preset (`text-<name>`). */
function textColor(cls: string): Rgb {
    const name = cls.slice('text-'.length);
    const property = new RegExp(`(?:'${name}'|\\b${name}):\\s*'rgb\\(var\\((--[\\w-]+)\\)`).exec(PRESET)?.[1];
    if (property === undefined) throw new Error(`no color ${cls}`);
    return token(property);
}

function luminance([r, g, b]: Rgb): number {
    const channel = (c: number): number => {
        const v = c / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: Rgb, b: Rgb): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
    return (hi + 0.05) / (lo + 0.05);
}

/** The background of a segment: the checkout's accent (the primary color) at 5% over the surface when checked, the surface otherwise. */
function segmentBackground(label: Element): Rgb {
    const surface = token('--color-surface');
    if (label.classList.contains('bg-surface')) return surface;
    if (!label.classList.contains('bg-accent/5')) throw new Error(`unknown segment background: ${label.className}`);
    const primary = token('--color-primary');
    return surface.map((c, i) => c * 0.95 + primary[i]! * 0.05) as Rgb;
}

const SIZE = /^text-(xs|sm|base|lg|xl|\d?xl|left|right|center|start|end)$/;

describe('<delivery-mode>', () => {
    let store: Store;

    beforeEach(() => {
        for (const fn of Object.values(flow)) fn.mockClear();
        setActiveCatalogForTests(PHRASES, 'en_US');
        configure([PICKUP_ENTRY]);
        store = createStore();
        setStoreForTests(store);
    });

    afterEach(() => {
        document.body.innerHTML = '';
        setStoreForTests(null);
    });

    it('is a fieldset with its legend and two native radios of one group, the pickup one with its price', async () => {
        const el = await mount('delivery-mode');
        const fieldsets = el.querySelectorAll('fieldset');
        expect(fieldsets).toHaveLength(1);
        expect(el.children).toHaveLength(1);
        expect(fieldsets[0]!.querySelector('legend')?.textContent?.trim()).toBe('Delivery method');
        const radios = Array.from(el.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
        expect(radios.map((r) => [r.name, r.value, r.checked])).toEqual([['delivery_mode', 'ship', true], ['delivery_mode', 'pickup', false]]);
        expect(radios.map((r) => r.closest('label')?.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['Ship it', 'Pick up in store Free']);
        const status = el.querySelector('[role="status"]');
        expect(status).not.toBeNull();
        expect(status?.textContent?.trim()).toBe('');
    });

    it('switches to pickup, says what comes next, and leaves the focus on the radio', async () => {
        const el = await mount('delivery-mode');
        const pickup = el.querySelector<HTMLInputElement>('input[value="pickup"]')!;
        pickup.focus();
        pickup.click();
        store.deliveryMode.set('pickup');
        await settle(el);

        expect(flow.setDeliveryMode).toHaveBeenCalledWith('pickup');
        expect(el.querySelector('[role="status"]')?.textContent?.trim()).toBe('Pick up in store selected. Search for a store.');
        expect(document.activeElement).toBe(el.querySelector('input[value="pickup"]'));
        expect(el.querySelector<HTMLInputElement>('input[value="pickup"]')?.checked).toBe(true);

        el.querySelector<HTMLInputElement>('input[value="ship"]')!.click();
        await settle(el);
        expect(flow.setDeliveryMode).toHaveBeenLastCalledWith('ship');
        expect(el.querySelector('[role="status"]')?.textContent?.trim()).toBe('');
    });

    it('writes the label and the price of both segments at 4.5:1 or more on the checked and the unchecked background', async () => {
        for (const mode of ['ship', 'pickup'] as const) {
            store.deliveryMode.set(mode);
            const el = await mount('delivery-mode');
            const ratios: Array<[string, number]> = [];
            for (const label of el.querySelectorAll('label')) {
                const background = segmentBackground(label);
                for (const text of label.querySelectorAll('span > span')) {
                    const color = [...text.classList].find((cls) => cls.startsWith('text-') && !SIZE.test(cls));
                    expect(color, text.outerHTML).toBeDefined();
                    ratios.push([`${mode} ${text.textContent?.trim()}`, contrast(textColor(color!), background)]);
                }
            }
            expect(ratios).toHaveLength(3);
            for (const [what, ratio] of ratios) expect(ratio, what).toBeGreaterThanOrEqual(4.5);
            el.remove();
        }
    });

    it('keeps the segments\' geometry to their classes: one grid row of two equal columns, a fixed minimum block size', async () => {
        const el = await mount('delivery-mode');
        expect(el.querySelector('fieldset')?.className).toContain('mb-4');
        expect(el.querySelector('fieldset > div')?.className).toContain('grid-cols-2');
        for (const label of el.querySelectorAll('label')) expect(label.className).toContain('min-h-14');
    });

    it('closes the pickup segment while the store cannot serve the cart, and every segment while the order is placed', async () => {
        configure([{ ...PICKUP_ENTRY, options: { ...PICKUP_ENTRY.options, available: false } }]);
        const el = await mount('delivery-mode');
        expect(el.querySelector<HTMLInputElement>('input[value="pickup"]')?.disabled).toBe(true);
        expect(el.querySelector<HTMLInputElement>('input[value="ship"]')?.disabled).toBe(false);

        store.isPlacingOrder.set(true);
        await settle(el);
        expect(el.querySelector<HTMLInputElement>('input[value="ship"]')?.disabled).toBe(true);
    });

    it('hides the express buttons above the checkout in pickup mode and shows them again for delivery', async () => {
        const slot = document.createElement('hyperion-express-slot');
        slot.setAttribute('placement', 'checkout-top');
        document.body.appendChild(slot);
        const el = await mount('delivery-mode');

        store.deliveryMode.set('pickup');
        await settle(el);
        expect(slot.style.display).toBe('none');

        store.deliveryMode.set('ship');
        await settle(el);
        expect(slot.style.display).toBe('');
    });

    it('shows again, on a switch to delivery, the express buttons the server printed hidden for a pickup start', async () => {
        const slot = document.createElement('hyperion-express-slot');
        slot.setAttribute('placement', 'checkout-top');
        // As `express/slot.phtml` prints it with `start_hidden`.
        slot.setAttribute('style', 'min-height: 48px; display: none');
        slot.setAttribute('data-hyperion-hidden-for-pickup', '');
        document.body.appendChild(slot);
        store.deliveryMode.set('pickup');
        const el = await mount('delivery-mode');
        expect(slot.style.display).toBe('none');

        store.deliveryMode.set('ship');
        await settle(el);
        expect(slot.style.display).toBe('');
        expect(slot.style.minHeight).toBe('48px');
        expect(slot.hasAttribute('data-hyperion-hidden-for-pickup')).toBe(false);
    });

    it('leaves hidden, on a switch to delivery, express buttons that hid themselves', async () => {
        const slot = document.createElement('hyperion-express-slot');
        slot.setAttribute('placement', 'checkout-top');
        // None of its buttons could be offered: the slot hid itself.
        slot.style.display = 'none';
        document.body.appendChild(slot);
        const el = await mount('delivery-mode');
        store.deliveryMode.set('pickup');
        await settle(el);
        expect(slot.hasAttribute('data-hyperion-hidden-for-pickup')).toBe(false);
        store.deliveryMode.set('ship');
        await settle(el);
        expect(slot.style.display).toBe('none');
    });

    it('prices the pickup rate as the shipping tax display asks', () => {
        const rate = { amount: 5, price_excl_tax: 5, price_incl_tax: 6.1 };
        configure([PICKUP_ENTRY], { isDisplayShippingPriceExclTax: false, isDisplayShippingBothPrices: false });
        expect(pickupPriceLabel(rate)).toContain('6.10');
        configure([PICKUP_ENTRY], { isDisplayShippingPriceExclTax: true, isDisplayShippingBothPrices: false });
        expect(pickupPriceLabel(rate)).toContain('5.00');
        expect(pickupPriceLabel(null)).toBeNull();
    });
});

describe('<checkout-shipping> and the delivery mode', () => {
    let store: Store;

    beforeEach(() => {
        for (const fn of Object.values(flow)) fn.mockClear();
        setActiveCatalogForTests(PHRASES, 'en_US');
        store = createStore();
        setStoreForTests(store);
    });

    afterEach(() => {
        document.body.innerHTML = '';
        setStoreForTests(null);
    });

    it('draws no delivery mode control without the in-store pickup entry, or when it cannot serve the cart', async () => {
        configure([]);
        let el = await mount('checkout-shipping');
        expect(el.querySelector('delivery-mode')).toBeNull();
        document.body.innerHTML = '';

        configure([{ ...PICKUP_ENTRY, options: { ...PICKUP_ENTRY.options, available: false } }]);
        el = await mount('checkout-shipping');
        expect(el.querySelector('delivery-mode')).toBeNull();
    });

    it('draws the control first, and in pickup mode neither the address form nor the rate list', async () => {
        configure([PICKUP_ENTRY]);
        const el = await mount('checkout-shipping');
        const control = el.querySelector('delivery-mode');
        expect(control).not.toBeNull();
        expect(control?.className).toBe('contents');
        expect(el.firstElementChild?.firstElementChild).toBe(control);
        expect(el.querySelector('address-form')).not.toBeNull();
        expect(el.querySelector('shipping-method-list')).not.toBeNull();

        store.deliveryMode.set('pickup');
        await settle(el);

        expect(el.querySelector('address-form')).toBeNull();
        expect(el.querySelector('shipping-method-list')).toBeNull();
        expect(el.querySelector('hc-section-status[section="shipping-methods"]')).not.toBeNull();
        expect(el.querySelector('hc-slot-outlet[name="after-shipping-methods"]')).not.toBeNull();
    });

    it('keeps the control and the focus on "Ship it" when a pickup quote can no longer be collected, the pickup segment closed', async () => {
        configure([{ ...PICKUP_ENTRY, options: { ...PICKUP_ENTRY.options, available: false } }]);
        store.deliveryMode.set('pickup');
        const el = await mount('checkout-shipping');
        const control = el.querySelector('delivery-mode');
        expect(control).not.toBeNull();
        const ship = el.querySelector<HTMLInputElement>('input[name="delivery_mode"][value="ship"]')!;
        ship.focus();
        ship.click();
        expect(flow.setDeliveryMode).toHaveBeenCalledWith('ship');
        store.deliveryMode.set('ship');
        await settle(el);
        expect(el.querySelector('delivery-mode')).toBe(control);
        expect(document.activeElement).toBe(ship);
        expect(ship.checked).toBe(true);
        const pickup = el.querySelector<HTMLInputElement>('input[name="delivery_mode"][value="pickup"]')!;
        expect(pickup.disabled).toBe(true);
    });
});
