// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, describe, expect, it } from 'vitest';

import guestFixture from '../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import { setCheckoutConfig } from '../../bootstrap-config.js';
import type { CheckoutConfig } from '../../types/config.js';
import type { CartItem } from '../../types/quote.js';
import '../summary-item.js';
import type { SummaryItem } from '../summary-item.js';

function item(id: string): CartItem {
    return {
        item_id: id,
        sku: '24-WB04',
        name: 'Overnight Duffle',
        qty: 2,
        price: '45',
        price_incl_tax: '45',
        row_total: '90',
        row_total_incl_tax: '90',
        tax_amount: '0',
        discount_amount: '0',
        product_id: '1',
        product_type: 'simple',
        is_virtual: '0',
    } as unknown as CartItem;
}

async function mount(itemMessages: unknown, line: CartItem): Promise<SummaryItem> {
    const base = guestFixture as unknown as CheckoutConfig;
    const hyperion = itemMessages === undefined ? base.hyperion : { ...base.hyperion, itemMessages };
    setCheckoutConfig({ ...base, hyperion } as CheckoutConfig);
    const el = document.createElement('summary-item') as SummaryItem;
    el.item = line;
    document.body.appendChild(el);
    await el.updateComplete;
    return el;
}

function messages(el: Element): string[] {
    return Array.from(el.querySelectorAll('[data-hyperion-item-message]')).map((node) => node.textContent?.trim() ?? '');
}

describe('item messages of the order summary', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    it('prints the messages of its own item under the line, in order', async () => {
        const el = await mount({
            11: ['We don\'t have as many quantity as you requested.', 'Backordered items will ship when they are back in stock.'],
            12: ['Another line'],
        }, item('11'));

        expect(messages(el)).toEqual([
            'We don\'t have as many quantity as you requested.',
            'Backordered items will ship when they are back in stock.',
        ]);
    });

    it('prints a message as plain text, never as markup', async () => {
        const el = await mount({ 11: ['<b>Back</b>ordered <img src=x onerror=alert(1)>'] }, item('11'));

        const node = el.querySelector('[data-hyperion-item-message]')!;
        expect(node.textContent?.trim()).toBe('<b>Back</b>ordered <img src=x onerror=alert(1)>');
        expect(node.querySelector('b, img')).toBeNull();
    });

    it.each([
        ['an empty map', {}],
        ['no entry for the item', { 99: ['Other'] }],
        ['the key missing from the configuration', undefined],
        ['an entry that is not a list', { 11: 'Backordered' }],
    ])('prints nothing for %s', async (_title, itemMessages) => {
        const el = await mount(itemMessages, item('11'));
        expect(el.querySelector('[data-hyperion-item-message]')).toBeNull();
    });
});
