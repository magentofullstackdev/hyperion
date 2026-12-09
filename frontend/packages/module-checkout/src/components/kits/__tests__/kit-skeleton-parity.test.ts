// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

import type { ShippingExtensionValue, ShippingMethodSnapshot } from '../../../../extension-api.js';
import { render } from 'lit';

import {
    CHECKOUT_TEMPLATE,
    NO_BOX,
    boxFacts,
    boxes,
    kitSkeletonSource,
    renderKitSkeleton,
    renderTemplateBlock,
    type KitRow,
} from '../../__tests__/kit-skeleton-template.js';
import { setCheckoutConfig } from '../../../bootstrap-config.js';
import type { Address } from '../../../types/address.js';
import type { CheckoutConfig } from '../../../types/config.js';
import { replacedAddressCard } from '../../replaced-address-card.js';
import { DELIVERY_DATE_TAG, DAY_LIST_LIMIT, SLOT_RADIO_LIMIT } from '../delivery-date.js';
import { DELIVERY_NOTE_TAG } from '../delivery-note.js';

interface KitElement extends HTMLElement {
    options: Readonly<Record<string, unknown>>;
    method: ShippingMethodSnapshot | null;
    value: ShippingExtensionValue | null;
    updateComplete: Promise<boolean>;
}

const FLAT: ShippingMethodSnapshot = {
    carrier_code: 'flatrate', method_code: 'flatrate', carrier_title: 'Flat Rate', method_title: 'Fixed', amount: 5, base_amount: 5,
};

/** `count` civil days from a Monday on, every day offered for every method. */
const days = (count: number): Array<{ date: string; methods: null }> => Array.from({ length: count }, (_v, i) => ({
    date: new Date(Date.UTC(2030, 0, 7 + i)).toISOString().slice(0, 10),
    methods: null,
}));

const SLOTS = [
    { code: 'am', label: 'Morning', weekdays: null, methods: null },
    { code: 'pm', label: 'Afternoon, after the lunch break of the courier', weekdays: null, methods: null },
];

const MANY_SLOTS = Array.from({ length: SLOT_RADIO_LIMIT + 1 }, (_v, i) => ({
    code: `slot${i + 1}`, label: `Slot ${i + 1}`, weekdays: null, methods: null,
}));

async function mountKit(tag: string, options: Record<string, unknown>, value: ShippingExtensionValue | null = null): Promise<KitElement> {
    const el = document.createElement(tag) as KitElement;
    el.options = options;
    el.method = FLAT;
    el.value = value;
    document.body.appendChild(el);
    await el.updateComplete;
    return el;
}

interface Scenario {
    readonly name: string;
    readonly row: KitRow;
    mount(): Promise<KitElement>;
}

const NOTE = 'hyperion_delivery_note';
const DATE = 'hyperion_delivery_date';

const SCENARIOS: Scenario[] = [
    {
        name: 'the courier note as it ships (no safe place row)',
        row: { id: NOTE, kit: 'delivery-note', label: '', leaveSafe: false },
        mount: () => mountKit(DELIVERY_NOTE_TAG, { maxLength: 250, label: null, leaveSafe: false }),
    },
    {
        name: 'the courier note with the safe place row',
        row: { id: NOTE, kit: 'delivery-note', label: '', leaveSafe: true },
        mount: () => mountKit(DELIVERY_NOTE_TAG, { maxLength: 250, label: null, leaveSafe: true }),
    },
    {
        name: 'the courier note with a label of the store',
        row: { id: NOTE, kit: 'delivery-note', label: 'Instructions for the delivery', leaveSafe: false },
        mount: () => mountKit(DELIVERY_NOTE_TAG, { maxLength: 250, label: 'Instructions for the delivery', leaveSafe: false }),
    },
    {
        name: 'a required delivery date over three days (the select)',
        row: { id: DATE, kit: 'delivery-date', slots: [], slotPicker: 'radios' },
        mount: () => mountKit(DELIVERY_DATE_TAG, { required: true, days: days(3), slots: [] }),
    },
    {
        name: 'an optional delivery date, "No preference" first',
        row: { id: DATE, kit: 'delivery-date', slots: [], slotPicker: 'radios' },
        mount: () => mountKit(DELIVERY_DATE_TAG, { required: false, days: days(3), slots: [] }),
    },
    {
        name: 'a delivery date above the list limit (the date input)',
        row: { id: DATE, kit: 'delivery-date', slots: [], slotPicker: 'radios' },
        mount: () => mountKit(DELIVERY_DATE_TAG, { required: false, days: days(DAY_LIST_LIMIT + 1), slots: [] }),
    },
    {
        name: 'a delivery date the quote holds, with the time slots of that day',
        row: { id: DATE, kit: 'delivery-date', slots: SLOTS.map((s) => s.label), slotPicker: 'radios' },
        mount: () => mountKit(DELIVERY_DATE_TAG, { required: false, days: days(3), slots: SLOTS },
            { information: { hyperion_delivery_date: days(3)[1]!.date, hyperion_delivery_slot: null } }),
    },
    {
        name: 'a delivery date the quote holds, with more time slots than the radio list takes (the select)',
        row: { id: DATE, kit: 'delivery-date', slots: MANY_SLOTS.map((s) => s.label), slotPicker: 'select' },
        mount: () => mountKit(DELIVERY_DATE_TAG, { required: false, days: days(3), slots: MANY_SLOTS },
            { information: { hyperion_delivery_date: days(3)[1]!.date, hyperion_delivery_slot: null } }),
    },
];

describe('the server placeholders of the shipping kits (checkout.phtml)', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    it('prints nothing without a record', () => {
        expect(renderKitSkeleton([])).toBeNull();
    });

    for (const scenario of SCENARIOS) {
        it(`draws the boxes of the kit's first render, in order, for ${scenario.name}`, async () => {
            const part = renderKitSkeleton([scenario.row]);
            const node = part?.querySelector<HTMLElement>(`[data-hyperion-skeleton-extension="${scenario.row.id}"]`);
            expect(node?.getAttribute('data-hyperion-skeleton-kit')).toBe(scenario.row.kit);
            const kit = await scenario.mount();
            const expected = boxes(kit);
            expect(expected.length).toBeGreaterThan(2);
            expect(boxes(node!)).toEqual(expected);
        });
    }

    it('lays the placeholders out like the kit elements: the node has no box of its own, the part keeps the margin and the spacing of the host', () => {
        const part = renderKitSkeleton([SCENARIOS[4]!.row, SCENARIOS[0]!.row])!;
        expect([...part.classList].sort()).toEqual(['mt-4', 'space-y-3']);
        const nodes = [...part.children];
        expect(nodes.map((n) => n.getAttribute('data-hyperion-skeleton-extension'))).toEqual([DATE, NOTE]);
        for (const node of nodes) {
            expect([...node.classList]).toEqual([NO_BOX]);
            expect(node.children).toHaveLength(1);
        }
    });

    it('is hidden from assistive technology at every level the application moves, made of div and span only, with nothing focusable', () => {
        const part = renderKitSkeleton(SCENARIOS.map((s) => s.row))!;
        expect(part.getAttribute('aria-hidden')).toBe('true');
        for (const node of part.children) {
            expect(node.getAttribute('aria-hidden')).toBe('true');
            expect(node.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
        }
        for (const el of part.querySelectorAll('*')) {
            expect(['div', 'span']).toContain(el.localName);
            expect(el.hasAttribute('tabindex')).toBe(false);
        }
    });

    it('prints the texts whose wrapping decides a height in the transparent ink of the template', () => {
        const part = renderKitSkeleton([
            { id: NOTE, kit: 'delivery-note', label: 'Instructions <b>for</b> the delivery', leaveSafe: true },
            SCENARIOS[6]!.row,
        ])!;
        const leaves = [...part.querySelectorAll('span')].filter((s) => s.children.length === 0 && (s.textContent ?? '').trim() !== '');
        expect(leaves.map((s) => s.textContent?.trim())).toEqual([
            'Instructions <b>for</b> the delivery',
            'Leave in a safe place if nobody is home',
            'Choose a delivery day',
            'Time slot',
            'No preference',
            'Morning',
            'Afternoon, after the lunch break of the courier',
        ]);
        expect(part.querySelector('b')).toBeNull();
        // The ink is the only difference with a visible text: the text keeps the typography of the kit.
        const ink = ['text', 'transparent'].join('-');
        for (const leaf of leaves) expect(leaf.classList.contains(ink)).toBe(true);
    });

    it('reads the block of the template the application hands over', () => {
        const source = readFileSync(CHECKOUT_TEMPLATE, 'utf8');
        expect(source).toContain('$shippingKitRows = $skeleton->getShippingKitRows($config);');
        // Under the method list, before the shipping policy line.
        const block = source.indexOf(kitSkeletonSource(source));
        expect(block).toBeGreaterThan(source.indexOf('data-hyperion-skeleton-part="shipping-methods"'));
        expect(block).toBeLessThan(source.lastIndexOf('$skeleton->hasShippingPolicy($config)'));
    });
});

const REPLACED_BLOCK = '<?php if ($replacedAddress !== null): ?>';

/** A point's address as the store holds it after the override, and the lines the server view model gives for it. */
const REPLACED: Array<{ name: string; address: Address; lines: string[] }> = [
    {
        name: 'a point with its name on the Company line, two street lines and a telephone',
        address: {
            firstname: 'Locker', lastname: 'Checker', company: 'Lamar Boulevard Pickup Shop',
            street: ['1000 N Lamar Blvd', 'Unit 2'], city: 'Austin', postcode: '78703', country_id: 'US',
            region_id: '57', region: { region: 'Texas', region_code: 'TX', region_id: 57 }, telephone: '5552293326',
        },
        lines: ['Locker Checker', 'Lamar Boulevard Pickup Shop', '1000 N Lamar Blvd, Unit 2', 'Austin, Texas, 78703', 'United States', '5552293326'],
    },
    {
        name: 'an address without a company, a region or a telephone',
        address: {
            firstname: 'Veronica', lastname: 'Costello', street: ['Riverside Drive 4'], city: 'Calder', postcode: '49628',
            country_id: 'US', telephone: '',
        },
        lines: ['Veronica Costello', 'Riverside Drive 4', 'Calder, 49628', 'United States'],
    },
];

describe('the server placeholder of the address a pickup point put in place of the typed one (checkout.phtml)', () => {
    const EDGES = { edges: true } as const;

    afterEach(() => {
        document.body.innerHTML = '';
        setCheckoutConfig(null as unknown as CheckoutConfig);
    });

    async function drawn(address: Address): Promise<HTMLElement> {
        setCheckoutConfig({ directoryData: { US: { name: 'United States' } }, hyperion: { locale: 'en_US' } } as unknown as CheckoutConfig);
        const holder = document.createElement('div');
        document.body.appendChild(holder);
        render(replacedAddressCard(address), holder);
        await holder.querySelector('address-card')!.updateComplete;
        return holder.querySelector<HTMLElement>('[data-shipping-address-replaced]')!;
    }

    it('prints nothing without a record', () => {
        expect(renderTemplateBlock(REPLACED_BLOCK, { replacedAddress: null }).innerHTML.trim()).toBe('');
    });

    for (const scenario of REPLACED) {
        it(`draws the boxes and the lines of the card the application starts with, for ${scenario.name}`, async () => {
            const card = await drawn(scenario.address);
            const printed = renderTemplateBlock(REPLACED_BLOCK, { replacedAddress: { id: 'vendor_locker_kit', lines: scenario.lines, separateBilling: true } });
            const node = printed.querySelector('[data-hyperion-skeleton-replaced-address]')!;
            expect(boxFacts(node, EDGES)).toEqual(boxFacts(card, EDGES));
            // The card's element lays out no box of its own: its content against the node's.
            const expected = boxes(card.querySelector('address-card')!);
            expect(expected.length).toBe(scenario.lines.length + 1);
            expect(boxes(node)).toEqual(expected);
            expect([...card.querySelectorAll('p')].map((line) => line.textContent?.trim())).toEqual(scenario.lines);
            const ink = ['text', 'transparent'].join('-');
            const leaves = [...node.firstElementChild!.children];
            expect(leaves.map((line) => line.textContent?.trim())).toEqual(scenario.lines);
            for (const leaf of leaves) expect(leaf.classList.contains(ink)).toBe(true);
        });
    }

    it('is made of div only, with nothing focusable, and escapes the lines', () => {
        const printed = renderTemplateBlock(REPLACED_BLOCK, { replacedAddress: { id: 'x', lines: ['<b>Shop</b>', 'Street'], separateBilling: false } });
        for (const el of printed.querySelectorAll('*')) {
            expect(el.localName).toBe('div');
            expect(el.hasAttribute('tabindex')).toBe(false);
        }
        expect(printed.querySelector('b')).toBeNull();
        expect(printed.textContent).toContain('<b>Shop</b>');
    });
});
