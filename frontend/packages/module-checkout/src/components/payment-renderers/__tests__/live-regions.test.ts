// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The status and alert lines of the payment section are in the page from
 * the first render of their component, empty, and only their text changes:
 * a live region created together with its text is often not announced.
 */
import { render } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../../i18n/en_US.json' with { type: 'json' };
import { setActiveCatalogForTests } from '../../../utils/i18n.js';
import { renderOrderPlaced, renderRowBody } from '../../payment-host/row-view.js';
import { patchRow, resetPaymentRowsForTests } from '../../payment-host/row-state.js';
import type { PaymentRow } from '../../payment-host/payment-rows.js';
import {
    installBraintreeDouble,
    installCheckoutConfig,
    installStore,
    mountBraintreeElement,
    uninstallBraintreeDouble,
} from '../braintree/__tests__/helpers.js';
import type { PaymentElement } from '../../../../extension-api.js';
import { createMockContext, mountPaymentElement } from './mock-context.js';
import { REPEAT_GAP_MS, writeLine } from '../live-line.js';
import '../braintree/payment-braintree-card.js';
import '../braintree/payment-braintree-googlepay.js';
import '../braintree/payment-braintree-paypal.js';
import '../paypal/payment-paypal-express.js';

type Rendered = PaymentElement & { updateComplete: Promise<boolean> };

/** The one status line and the one alert line of `root`. */
function lines(root: ParentNode): { status: Element; alert: Element } {
    const status = root.querySelectorAll('[role="status"]');
    const alert = root.querySelectorAll('[role="alert"]');
    expect(status).toHaveLength(1);
    expect(alert).toHaveLength(1);
    for (const line of [...status, ...alert]) expect(line.hasAttribute('aria-live')).toBe(false);
    return { status: status[0] as Element, alert: alert[0] as Element };
}

function text(element: Element): string {
    return (element.textContent ?? '').replace(/\s+/g, ' ').trim();
}

describe('payment live regions', () => {
    beforeEach(() => {
        setActiveCatalogForTests(enUS);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    });

    afterEach(() => {
        uninstallBraintreeDouble();
        resetPaymentRowsForTests();
        vi.restoreAllMocks();
    });

    it('the row body keeps its busy status line and its failure alert in place, empty until they speak', () => {
        const row = {
            method: { code: 'braintree', title: 'Card' },
            token: null,
            entry: { id: 'braintree_card', awaitsReady: false },
        } as unknown as PaymentRow;
        const container = document.createElement('div');
        document.body.appendChild(container);
        const draw = (): void => { render(renderRowBody(row, () => undefined), container); };

        draw();
        const first = lines(container);
        expect(text(first.status)).toBe('');
        expect(text(first.alert)).toBe('');

        patchRow('braintree', { busy: true, busyLabel: 'Checking the card' });
        draw();
        const busy = lines(container);
        expect(busy.status).toBe(first.status);
        expect(text(busy.status)).toBe('Checking the card');

        patchRow('braintree', { busy: false, failure: 'create-failed' });
        draw();
        const failed = lines(container);
        expect(failed.alert).toBe(first.alert);
        expect(text(failed.alert)).not.toBe('');
        expect(text(failed.status)).toBe('');
    });

    it('the placed order line is in the page before the order exists and only gets its text', () => {
        const container = document.createElement('div');
        render(renderOrderPlaced('/checkout/onepage/success/', false), container);
        const line = container.querySelector('[role="status"]');
        expect(line).not.toBeNull();
        expect(text(line as Element)).toBe('');

        render(renderOrderPlaced('/checkout/onepage/success/', true), container);
        expect(container.querySelector('[role="status"]')).toBe(line);
        expect(line?.hasAttribute('aria-live')).toBe(false);
        expect(text(line as Element)).not.toBe('');
    });

    it('Google Pay says it is not available in the alert line that was there from the start', async () => {
        const store = installStore();
        installCheckoutConfig();
        const sdk = installBraintreeDouble();
        sdk.googlePay.isReadyToPay.mockResolvedValue({ result: false });
        const { element } = mountBraintreeElement<Rendered>('hc-payment-braintree-googlepay', 'braintree_googlepay', store);
        await element.updateComplete;
        const first = lines(element);

        await vi.waitFor(() => expect(text(first.alert)).toContain('Google Pay is not available'));
        expect(lines(element).alert).toBe(first.alert);
        expect(lines(element).status).toBe(first.status);
    });

    it('Braintree PayPal reports a failed load in the alert line that was there from the start', async () => {
        const store = installStore();
        installCheckoutConfig();
        const sdk = installBraintreeDouble();
        sdk.paypalCheckout.loadPayPalSDK.mockRejectedValue(new Error('blocked'));
        const { element } = mountBraintreeElement<Rendered>('hc-payment-braintree-paypal', 'braintree_paypal', store);
        await element.updateComplete;
        const first = lines(element);

        await vi.waitFor(() => expect(text(first.alert)).toContain('PayPal could not be loaded'));
        expect(lines(element).alert).toBe(first.alert);
        expect(text(lines(element).status)).toBe('');
    });

    it('the Braintree card form reports a failed load in the alert line that was there from the start', async () => {
        const store = installStore();
        installCheckoutConfig();
        const sdk = installBraintreeDouble();
        sdk.hostedFieldsCreate.mockRejectedValue(new Error('frames blocked'));
        const { element } = mountBraintreeElement<Rendered>('hc-payment-braintree-card', 'braintree', store);
        await element.updateComplete;
        const first = lines(element);

        await vi.waitFor(() => expect(text(first.alert)).toContain('could not be loaded'));
        expect(lines(element).alert).toBe(first.alert);
        expect(lines(element).status).toBe(first.status);
    });

    it('PayPal Express says it is loading and then that it failed in the lines that were there from the start', async () => {
        const mock = createMockContext();
        let fail: (error: Error) => void = () => undefined;
        mock.spies.loadScript.mockImplementation(() => new Promise<void>((_resolve, reject) => { fail = reject; }));
        const { element } = mountPaymentElement<Rendered>('hc-payment-paypal-express', {
            context: mock.context,
            method: { code: 'paypal_express', title: 'PayPal' },
            options: {
                paypalExpress: {
                    inContext: true,
                    sdkUrl: 'https://www.paypal.com/sdk/js?client-id=sandbox-client',
                    getTokenUrl: 'http://localhost:3000/paypal/express/getTokenData/',
                    onAuthorizeUrl: 'http://localhost:3000/paypal/express/onAuthorization/',
                    startUrls: { paypal_express: 'http://localhost:3000/paypal/express/start/' },
                },
            },
        });
        await element.updateComplete;
        const first = lines(element);

        await vi.waitFor(() => expect(text(first.status)).toBe('Loading PayPal...'));
        fail(new Error('blocked'));
        await vi.waitFor(() => expect(text(first.alert)).toContain('PayPal could not be loaded'));
        const after = lines(element);
        expect(after.status).toBe(first.status);
        expect(after.alert).toBe(first.alert);
        expect(text(after.status)).toBe('');
    });

    it('"Try again" hands the focus to the radio button of the method, and leaves a focus put elsewhere', async () => {
        const store = installStore();
        installCheckoutConfig();
        const sdk = installBraintreeDouble();
        sdk.hostedFieldsCreate.mockRejectedValue(new Error('frames blocked'));
        sdk.googlePay.isReadyToPay.mockRejectedValue(new Error('blocked'));
        sdk.paypalCheckout.loadPayPalSDK.mockRejectedValue(new Error('blocked'));
        for (const [tag, code] of [
            ['hc-payment-braintree-card', 'braintree'],
            ['hc-payment-braintree-googlepay', 'braintree_googlepay'],
            ['hc-payment-braintree-paypal', 'braintree_paypal'],
        ] as const) {
            const { element } = mountBraintreeElement<Rendered>(tag, code, store);
            const row = document.createElement('payment-method-row');
            const radio = document.createElement('input');
            radio.type = 'radio';
            radio.name = 'payment_method';
            row.append(radio);
            document.body.append(row);
            row.append(element);
            const retry = (): HTMLButtonElement | undefined => [...element.querySelectorAll('button')]
                .find((button) => text(button) === 'Try again');
            await vi.waitFor(() => expect(retry(), tag).toBeDefined());

            retry()?.focus();
            retry()?.click();
            await vi.waitFor(() => expect(document.activeElement, tag).toBe(radio));

            await vi.waitFor(() => expect(retry(), tag).toBeDefined());
            const elsewhere = document.createElement('input');
            document.body.append(elsewhere);
            elsewhere.focus();
            retry()?.click();
            await element.updateComplete;
            await Promise.resolve();
            expect(document.activeElement, tag).toBe(elsewhere);
            row.remove();
        }
    });

    it('a sentence written twice is emptied and comes back, unless a newer one took its place', async () => {
        vi.useFakeTimers();
        try {
            let line: string | null = 'Try again.';
            const host = { isConnected: true, updateComplete: Promise.resolve(true) } as never;
            const write = (text: string | null): void => { line = text; };
            writeLine(host, () => line, 'Try again.', write);
            expect(line).toBeNull();
            await Promise.resolve();
            await vi.advanceTimersByTimeAsync(REPEAT_GAP_MS);
            expect(line).toBe('Try again.');

            writeLine(host, () => line, 'Try again.', write);
            line = 'Something else.';
            await Promise.resolve();
            await vi.advanceTimersByTimeAsync(REPEAT_GAP_MS);
            expect(line).toBe('Something else.');
        } finally {
            vi.useRealTimers();
        }
    });
});
