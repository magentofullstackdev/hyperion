// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * How many presses of Place Order an order takes once a payment element that
 * refused `validate()` is valid again. The button, the pipeline, the flow
 * actions and the events of the row are the real ones.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../utils/navigate.js', () => ({ navigateTo: vi.fn() }));

import type { PaymentElement } from '../../../../extension-api.js';
import paymentRenderers from '../../../fixtures/payment-renderers.json' with { type: 'json' };
import { navigateTo } from '../../../utils/navigate.js';
import '../../place-order-button.js';
import type { PlaceOrderButton } from '../../place-order-button.js';
import type { PaymentEntry } from '../entries.js';
import { loadPaymentHost } from '../host.js';
import { attach } from '../mount.js';
import { closeOrderPage, hostElement, json, openOrderPage, SUCCESS, type OrderPage } from './order-page.js';

const CODE = 'vendor_fields';
const ORDER = 'POST guest-carts/masked-1/payment-information';
const ENTRY: PaymentEntry = {
    ...(paymentRenderers[0] as unknown as PaymentEntry),
    id: CODE,
    method: CODE,
    pattern: null,
    tag: 'vendor-fields',
    builtin: null,
    moduleUrl: `${window.location.origin}/static/Vendor_Fields/js/fields.js`,
};

describe('Place Order after a payment element refused validate() once', () => {
    let page: OrderPage;
    let element: PaymentElement;
    let button: PlaceOrderButton;
    let valid: boolean;
    let reports: boolean;
    let validate: ReturnType<typeof vi.fn>;

    const emit = (name: string): void => {
        element.dispatchEvent(new CustomEvent(`hyperion-payment:${name}`, { bubbles: true, composed: true, detail: {} }));
    };

    async function press(): Promise<void> {
        button.querySelector<HTMLButtonElement>('[data-hyperion-place-order] button')!.click();
        await new Promise((resolve) => setTimeout(resolve, 20));
        await button.updateComplete;
    }

    beforeEach(async () => {
        await loadPaymentHost();
        page = openOrderPage(ENTRY);
        page.server[ORDER] = json(100001);
        valid = false;
        reports = false;
        element = document.createElement('div') as unknown as PaymentElement;
        validate = vi.fn(() => {
            if (!valid && reports) emit('invalid');
            return valid;
        });
        element.validate = validate as unknown as () => boolean;
        hostElement(ENTRY, element);
        const body = document.createElement('div');
        document.body.appendChild(body);
        attach(body, CODE, element);
        button = document.createElement('place-order-button') as PlaceOrderButton;
        document.body.appendChild(button);
        await button.updateComplete;
        vi.mocked(navigateTo).mockClear();
    });

    afterEach(() => {
        closeOrderPage();
        vi.restoreAllMocks();
    });

    it.each([
        ['without an event of the element', false],
        ['with an invalid event, then a valid one', true],
    ])('one press is enough once the element is valid again, %s', async (_label, withEvents) => {
        reports = withEvents;
        await press();
        expect(validate).toHaveBeenCalledTimes(1);
        expect(page.requests).toEqual([]);
        expect(page.store.orderOutcome.get()).toBe('none');

        valid = true;
        if (withEvents) emit('valid');
        await button.updateComplete;
        await press();

        expect(validate).toHaveBeenCalledTimes(2);
        expect(page.requests).toEqual([ORDER]);
        expect(vi.mocked(navigateTo).mock.calls).toEqual([[SUCCESS]]);
    });
});
