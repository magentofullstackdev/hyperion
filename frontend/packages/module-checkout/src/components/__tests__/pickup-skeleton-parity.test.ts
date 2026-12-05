// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const flow = {
    setDeliveryMode: vi.fn().mockResolvedValue(undefined),
    scheduleShippingEstimate: vi.fn(),
    estimateShippingNow: vi.fn().mockResolvedValue(undefined),
    flushShippingForm: vi.fn(),
};
vi.mock('../../store/flow-actions.js', () => ({
    flowActions: () => flow,
}));

import type { ShippingExtensionConfig, ShippingExtensionValue } from '../../../extension-api.js';
import { createMockShippingContext, mountShippingElement, type MockShippingContext } from '../../../testing/index.js';
import guestFixture from '../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import enUS from '../../i18n/en_US.json' with { type: 'json' };
import { setCheckoutConfig } from '../../bootstrap-config.js';
import { createStore, setStoreForTests, type Store } from '../../store/index.js';
import type { CheckoutConfig } from '../../types/config.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import '../delivery-mode.js';
import { STORE_PICKUP_TAG, resetStorePickupAnswers, type StorePickupKit } from '../kits/store-pickup.js';
import { CHECKOUT_TEMPLATE, NO_BOX, boxes, renderTemplateBlock, templateBlock } from './kit-skeleton-template.js';

const CONTROL_BLOCK = "<?php if ($card === 'shipping' && $deliveryMode !== null): ?>";
const PANEL_BLOCK = "<?php if ($card === 'shipping' && $pickupPanel !== null): ?>";
const PICKUP_CARD_BLOCK = "<?php if ($card === 'shipping' && $deliveryMode === 'pickup'): ?>";
const EDGES = { edges: true } as const;

const PHRASES: Record<string, string> = {
    ...(enUS as Record<string, string>),
    'Hyperion_Checkout::delivery_mode_legend': 'Delivery method',
    'Hyperion_Checkout::delivery_mode_ship': 'Ship it',
    'Hyperion_Checkout::delivery_mode_pickup': 'Pick up in store',
    'Hyperion_Checkout::delivery_mode_pickup_selected': 'Pick up in store selected. Search for a store.',
};

const PICKUP_RATE = {
    carrier_code: 'instore', method_code: 'pickup', carrier_title: 'In-Store Pickup Delivery', method_title: 'In-Store Pickup',
    amount: 0, base_amount: 0, price_incl_tax: 0, price_excl_tax: 0,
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
    options: { available: true, rate: PICKUP_RATE, blockedPaymentMethods: [] },
    phrases: {},
    value: null,
};

/** The template's text of a block with the server's phrases, which `__()` of the interpreter returns unchanged. */
const control = (mode: 'ship' | 'pickup'): HTMLElement => renderTemplateBlock(CONTROL_BLOCK, { card: 'shipping', deliveryMode: mode });

async function settle(root: Element): Promise<void> {
    for (let i = 0; i < 4; i += 1) {
        await Promise.all(Array.from(root.querySelectorAll('*'))
            .map((child) => (child as unknown as { updateComplete?: Promise<unknown> }).updateComplete ?? Promise.resolve()));
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
}

describe('the server placeholder of the delivery mode control (checkout.phtml)', () => {
    let store: Store;

    beforeEach(() => {
        setActiveCatalogForTests(PHRASES, 'en_US');
        const base = guestFixture as unknown as CheckoutConfig;
        setCheckoutConfig({ ...base, hyperion: { ...base.hyperion, shippingExtensions: [PICKUP_ENTRY] } } as unknown as CheckoutConfig);
        store = createStore();
        setStoreForTests(store);
    });

    afterEach(() => {
        document.body.innerHTML = '';
        setStoreForTests(null);
    });

    it('prints nothing without the control, and nothing outside the shipping card', () => {
        expect(renderTemplateBlock(CONTROL_BLOCK, { card: 'shipping', deliveryMode: null }).innerHTML.trim()).toBe('');
        expect(renderTemplateBlock(CONTROL_BLOCK, { card: 'payment', deliveryMode: 'ship' }).innerHTML.trim()).toBe('');
    });

    for (const mode of ['ship', 'pickup'] as const) {
        it(`draws the boxes of <delivery-mode> with the segment of the mode checked, in ${mode} mode`, async () => {
            store.deliveryMode.set(mode);
            const el = document.createElement('delivery-mode');
            el.className = NO_BOX;
            document.body.appendChild(el);
            await settle(el);
            const holder = control(mode);
            const expected = boxes(el, EDGES);
            expect(expected.length).toBeGreaterThan(6);
            expect(boxes(holder, EDGES)).toEqual(expected);

            const part = holder.querySelector('[data-hyperion-skeleton-part="delivery-mode"]')!;
            const checked = [...el.querySelectorAll<HTMLInputElement>('input[type="radio"]')].findIndex((radio) => radio.checked);
            const accented = [...part.firstElementChild!.children].findIndex((segment) => segment.classList.contains('border-accent'));
            expect(accented).toBe(checked);
            expect(checked).toBe(mode === 'ship' ? 0 : 1);
        });
    }

    it('prints the segment labels in transparent ink, as the control words them', async () => {
        const el = document.createElement('delivery-mode');
        document.body.appendChild(el);
        await settle(el);
        const ink = ['text', 'transparent'].join('-');
        const printed = [...control('ship').querySelectorAll(`span.${ink}`)].map((span) => span.textContent?.trim());
        const drawn = [...el.querySelectorAll('label span.font-medium')].map((span) => span.textContent?.trim());
        expect(printed).toEqual(drawn);
    });
});

const MILANO = {
    pickup_location_code: 'store_milano',
    name: 'Store Milano',
    description: '<p>Mon-Fri 9-18</p>',
    latitude: 45.4642,
    longitude: 9.19,
    country_id: 'IT',
    region_id: 739,
    region: 'Milano',
    city: 'Milano',
    street: 'Via Dante 7',
    postcode: '20121',
    phone: '02 0000000',
    extension_attributes: {},
};

const KIT_OPTIONS = {
    available: true,
    websiteCode: 'base',
    delimiter: ':',
    searchRadiusKm: 200,
    searchLimit: 20,
    defaultCountryId: 'IT',
    rate: PICKUP_RATE,
    nameOnAddress: 'collector',
    showAvailability: true,
    distanceUnit: 'km',
    directionsUrl: null as string | null,
    map: null as Record<string, unknown> | null,
    skus: [{ sku: '24-MB01', qty: 1 }],
};

interface Flags {
    readonly contact: boolean;
    readonly description: boolean;
    readonly map: boolean;
    readonly phone: boolean;
    readonly directions: boolean;
}

/** The record of `CheckoutSkeleton::getPickupPanelRow()` for the flags. */
function panelRow(flags: Flags): Record<string, unknown> {
    return {
        id: PICKUP_ENTRY.id,
        kit: 'store-pickup',
        contact: flags.contact,
        card: ['Store Milano', 'Via Dante 7, 20121 Milano'],
        phone: flags.phone ? MILANO.phone : '',
        description: flags.description,
        map: flags.map,
        directions: flags.directions,
    };
}

type Kit = StorePickupKit & HTMLElement;

/** The kit restored from a value of the quote with the flags, as the host mounts it. */
async function restoredKit(flags: Flags): Promise<Kit> {
    const location = {
        ...MILANO,
        description: flags.description ? MILANO.description : null,
        phone: flags.phone ? MILANO.phone : null,
    };
    const value: ShippingExtensionValue = {
        address: { pickup_location_code: 'store_milano' },
        summary: { label: 'Pick up at', lines: ['Store Milano', 'Via Dante 7', '20121 Milano'] },
        state: { location, contact: { firstname: 'Anna', lastname: 'Rossi', telephone: '' } },
    };
    const context: MockShippingContext = createMockShippingContext({ snapshot: { shippingMethod: PICKUP_RATE } });
    const mounted = mountShippingElement<Kit, MockShippingContext>(STORE_PICKUP_TAG, {
        context,
        options: {
            ...KIT_OPTIONS,
            nameOnAddress: flags.contact ? 'collector' : 'store',
            directionsUrl: flags.directions ? 'https://maps.example/?q={lat},{lng}' : null,
            map: flags.map ? { adapter: 'test', moduleUrl: 'https://shop.example/map.js', options: {} } : null,
        },
        method: PICKUP_RATE,
        value,
    });
    await mounted.element.updateComplete;
    expect(context.calls.rest).toHaveLength(0);
    return mounted.element;
}

/**
 * The boxes of the kit as it lays out: the details of a restored store are
 * collapsed, so the store's own description, which the placeholder cannot
 * know, takes no room.
 */
function kitBoxes(kit: Kit): ReturnType<typeof boxes> {
    return boxes(kit, EDGES);
}

const COMBINATIONS: Array<{ name: string; flags: Flags }> = [
    { name: 'the collector, a telephone, a description, a map and directions', flags: { contact: true, description: true, map: true, phone: true, directions: true } },
    { name: 'the collector and nothing else', flags: { contact: true, description: false, map: false, phone: false, directions: false } },
    { name: 'the name of the store on the address (no collector), with a description', flags: { contact: false, description: true, map: false, phone: true, directions: false } },
    { name: 'no collector, a map and directions', flags: { contact: false, description: false, map: true, phone: false, directions: true } },
];

describe('the server placeholder of the pickup panel (checkout.phtml)', () => {
    beforeEach(() => {
        resetStorePickupAnswers();
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        document.body.innerHTML = '';
        vi.restoreAllMocks();
    });

    it('prints nothing without a record', () => {
        expect(renderTemplateBlock(PANEL_BLOCK, { card: 'shipping', pickupPanel: null }).innerHTML.trim()).toBe('');
    });

    for (const { name, flags } of COMBINATIONS) {
        it(`draws the boxes of the kit's restored first render for ${name}`, async () => {
            const holder = renderTemplateBlock(PANEL_BLOCK, { card: 'shipping', pickupPanel: panelRow(flags) });
            const node = holder.querySelector<HTMLElement>(`[data-hyperion-skeleton-extension="${PICKUP_ENTRY.id}"]`)!;
            expect(node.getAttribute('data-hyperion-skeleton-kit')).toBe('store-pickup');
            const kit = await restoredKit(flags);
            // The kit lays out as a block (`hc-host`), the node too.
            expect(kit.classList.contains('hc-host')).toBe(true);
            expect(node.classList.contains(NO_BOX)).toBe(false);
            const details = kit.querySelector<HTMLDetailsElement>('[data-store-pickup-details]');
            expect(details === null ? null : details.open).toBe(flags.description ? false : null);
            if (flags.description) expect(details!.querySelector('[data-store-pickup-description]')).not.toBeNull();
            const expected = kitBoxes(kit);
            expect(expected.length).toBeGreaterThan(6);
            expect(boxes(node, EDGES)).toEqual(expected);
        });
    }

    it('prints the texts whose wrapping decides a height in transparent ink: the headings, the labels, the lines of the card, the buttons', () => {
        const holder = renderTemplateBlock(PANEL_BLOCK, {
            card: 'shipping',
            pickupPanel: { ...panelRow(COMBINATIONS[0]!.flags), card: ['Store <b>Milano</b>', 'Via Dante 7, 20121 Milano'] },
        });
        const ink = ['text', 'transparent'].join('-');
        const leaves = [...holder.querySelectorAll('div, span')].filter((el) => el.children.length === 0 && (el.textContent ?? '').trim() !== '');
        expect(leaves.map((el) => el.textContent?.trim())).toEqual([
            'Pick up in store',
            'Who collects the order',
            'First Name',
            'Last Name',
            'Phone Number',
            'Pick up at',
            'Store <b>Milano</b>',
            'Via Dante 7, 20121 Milano',
            '02 0000000',
            'Get directions',
            'Change store',
            'Opening hours and information',
            'Show map',
        ]);
        expect(holder.querySelector('b')).toBeNull();
        for (const leaf of leaves) expect(leaf.classList.contains(ink)).toBe(true);
    });

    it('is hidden from assistive technology, made of div and span only, with nothing focusable', () => {
        for (const holder of [
            renderTemplateBlock(PANEL_BLOCK, { card: 'shipping', pickupPanel: panelRow(COMBINATIONS[0]!.flags) }),
            control('pickup'),
        ]) {
            const top = holder.firstElementChild!;
            expect(top.getAttribute('aria-hidden')).toBe('true');
            for (const el of holder.querySelectorAll('*')) {
                expect(['div', 'span']).toContain(el.localName);
                expect(el.hasAttribute('tabindex')).toBe(false);
            }
        }
    });
});

describe('the shipping card of the server skeleton in pickup mode (checkout.phtml)', () => {
    const source = readFileSync(CHECKOUT_TEMPLATE, 'utf8');
    const skeleton = { hasShippingPolicy: (): boolean => true };

    it('prints the shipping policy line and no method list for a pickup start, the method list otherwise', () => {
        const pickup = renderTemplateBlock(PICKUP_CARD_BLOCK, {
            card: 'shipping', deliveryMode: 'pickup', skeleton, config: {}, shippingRows: ['rate'], shippingKitRows: [],
        });
        expect(pickup.querySelector('[data-hyperion-skeleton-part="shipping-methods"]')).toBeNull();
        expect(pickup.querySelector(':scope > .pt-3')).not.toBeNull();
        const ship = renderTemplateBlock(PICKUP_CARD_BLOCK, {
            card: 'shipping', deliveryMode: 'ship', skeleton, config: {}, shippingRows: ['rate'], shippingKitRows: [],
        });
        expect(ship.querySelector('[data-hyperion-skeleton-part="shipping-methods"]')).not.toBeNull();
    });

    it('prints the address rows only when the checkout does not start in pickup mode, after the control and the panel', () => {
        expect(source).toContain("<?php if ($card === $addressCard && $deliveryMode !== 'pickup'): ?>");
        const address = source.indexOf("<?php if ($card === $addressCard && $deliveryMode !== 'pickup'): ?>");
        expect(source.indexOf(templateBlock(CONTROL_BLOCK, source))).toBeLessThan(address);
        expect(source.indexOf(templateBlock(PANEL_BLOCK, source))).toBeLessThan(address);
        expect(source.indexOf(templateBlock(CONTROL_BLOCK, source))).toBeLessThan(source.indexOf(templateBlock(PANEL_BLOCK, source)));
    });

    it('prints the express buttons above the checkout first, hidden from the first byte when the page starts in pickup mode', () => {
        expect(source).toContain('$deliveryMode = $isVirtual ? null : $skeleton->getDeliveryMode($config);');
        expect(source).toContain("$expressTop->setData('start_hidden', $deliveryMode === $skeleton::DELIVERY_MODE_PICKUP);");
        const printed = source.indexOf("$block->getChildHtml('express_checkout_top')");
        expect(printed).toBeGreaterThan(source.indexOf('$expressTop->setData('));
        expect(printed).toBeLessThan(source.indexOf('<link rel="modulepreload"'));
        expect(printed).toBeLessThan(source.indexOf('<div id="checkout-root">'));
        const layout = readFileSync(CHECKOUT_TEMPLATE.replace('templates/checkout.phtml', 'layout/hyperion_checkout_index.xml'), 'utf8');
        const parent = layout.indexOf('name="hyperion.checkout"');
        const child = layout.indexOf('name="hyperion.express.checkout"');
        expect(child).toBeGreaterThan(parent);
        expect(layout.slice(parent, child)).not.toContain('</block>');
        expect(layout.slice(child)).toMatch(/^name="hyperion.express.checkout"\s+as="express_checkout_top"/);
        const slot = readFileSync(CHECKOUT_TEMPLATE.replace('checkout.phtml', 'express/slot.phtml'), 'utf8');
        expect(slot).toContain("$startHidden = $placement === 'checkout-top' && $block->getData('start_hidden') === true;");
        expect(slot).toContain("px<?= $startHidden ? '; display: none' : '' ?>\"<?php if ($startHidden): ?>");
        expect(slot).toMatch(/<\?php if \(\$startHidden\): \?>\s+data-hyperion-hidden-for-pickup<\?php endif; \?>/);
    });
});
