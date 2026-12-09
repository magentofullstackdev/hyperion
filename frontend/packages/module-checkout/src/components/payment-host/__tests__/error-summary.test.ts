// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'lit';

import type { DeliveryDateKitOptions, ShippingMethodSnapshot } from '../../../../extension-api.js';
import { createMockShippingContext, mountShippingElement } from '../../../../testing/index.js';
import { DELIVERY_DATE_TAG, type DeliveryDateKit } from '../../kits/delivery-date.js';
import { invalidFieldsOf, renderErrorSummary } from '../row-view.js';

const FLAT: ShippingMethodSnapshot = {
    carrier_code: 'flatrate', method_code: 'flatrate', carrier_title: 'Flat Rate', method_title: 'Fixed', amount: 5, base_amount: 5,
};

function field(id: string, label: string): HTMLInputElement {
    const wrap = document.createElement('div');
    wrap.innerHTML = `<label for="${id}">${label} <span aria-hidden="true">*</span></label><input id="${id}" aria-invalid="true">`;
    document.body.appendChild(wrap);
    return wrap.querySelector('input')!;
}

function summary(invalid: ReadonlyArray<{ id: string; label: string }>): HTMLElement {
    const container = document.createElement('div');
    document.body.appendChild(container);
    render(renderErrorSummary(invalid), container);
    return container;
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('the error summary under Place Order', () => {
    it('draws each link as a target at least 24 px tall, so stacked links are not 20 px slivers', () => {
        const fields = [field('first', 'First Name'), field('city', 'City')];
        const container = summary(invalidFieldsOf(fields));
        const links = Array.from(container.querySelectorAll('[data-place-order-errors] a'));
        expect(links.map((link) => link.textContent?.trim())).toEqual(['First Name', 'City']);
        for (const link of links) {
            // `min-h-6` is 1.5rem: the box a 14 px line gets inside an inline flex container.
            expect(link.classList.contains('min-h-6')).toBe(true);
            expect(link.classList.contains('inline-flex')).toBe(true);
            expect(link.classList.contains('items-center')).toBe(true);
        }
    });

    it('names a required delivery day by the label of its select and links to it, like any other field', async () => {
        const options: DeliveryDateKitOptions = {
            required: true,
            days: [{ date: '2027-03-01', methods: null }, { date: '2027-03-02', methods: null }],
            slots: [],
        };
        const mounted = mountShippingElement<DeliveryDateKit>(DELIVERY_DATE_TAG, {
            context: createMockShippingContext({ snapshot: { locale: 'en_US' } }),
            options: { ...options },
            method: FLAT,
            value: null,
        });
        await mounted.element.updateComplete;
        await expect(mounted.element.validate()).resolves.toBe(false);
        await mounted.element.updateComplete;

        const marked = Array.from(document.querySelectorAll<HTMLSelectElement>('[aria-invalid="true"]'));
        expect(marked).toHaveLength(1);
        expect(marked[0]!.localName).toBe('select');
        const invalid = invalidFieldsOf(marked);
        expect(invalid).toEqual([{ id: marked[0]!.id, label: 'Choose a delivery day' }]);

        const container = summary(invalid);
        const link = container.querySelector<HTMLAnchorElement>('[data-place-order-errors] a')!;
        expect(link.textContent?.trim()).toBe('Choose a delivery day');
        (document.activeElement as HTMLElement | null)?.blur();
        link.click();
        expect(document.activeElement).toBe(marked[0]);

        // A day chosen: the select is no longer invalid and leaves the summary.
        marked[0]!.value = '2027-03-02';
        marked[0]!.dispatchEvent(new Event('change', { bubbles: true }));
        await mounted.element.updateComplete;
        expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(0);
        expect(summary(invalid).querySelector('[data-place-order-errors]')).toBeNull();
    });
});
