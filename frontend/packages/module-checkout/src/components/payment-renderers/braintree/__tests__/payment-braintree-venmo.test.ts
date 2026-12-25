// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../../../i18n/en_US.json' with { type: 'json' };
import type { Store } from '../../../../store/index.js';
import { setActiveCatalogForTests } from '../../../../utils/i18n.js';
import { PaymentBraintreeVenmo } from '../payment-braintree-venmo.js';
import {
    DEVICE_DATA,
    installBraintreeDouble,
    installCheckoutConfig,
    installStore,
    mountBraintreeElement,
    uninstallBraintreeDouble,
    type BraintreeDouble,
} from './helpers.js';

let store: Store;
let sdk: BraintreeDouble;
let mounted: { element: PaymentBraintreeVenmo; events: Array<{ type: string; detail: unknown }> } | null = null;

async function mountVenmo(): Promise<PaymentBraintreeVenmo> {
    mounted = mountBraintreeElement<PaymentBraintreeVenmo>('hc-payment-braintree-venmo', 'braintree_venmo', store);
    await vi.waitFor(() => expect(sdk.venmoCreate).toHaveBeenCalled());
    await vi.waitFor(() => expect(button(mounted?.element)?.getAttribute('aria-disabled')).toBeNull());
    return mounted.element;
}

function button(el: PaymentBraintreeVenmo | undefined): HTMLButtonElement | null {
    return el?.querySelector<HTMLButtonElement>('[data-venmo-button] button') ?? null;
}

async function authorize(el: PaymentBraintreeVenmo): Promise<void> {
    button(el)?.click();
    await vi.waitFor(() => expect(el.querySelector('[data-venmo-approved]')).not.toBeNull());
}

function lastReport(): string | undefined {
    return (mounted?.events ?? []).filter((event) => event.type === 'valid' || event.type === 'invalid').at(-1)?.type;
}

describe('<hc-payment-braintree-venmo>', () => {
    beforeEach(() => {
        setActiveCatalogForTests(enUS);
        installCheckoutConfig();
        store = installStore();
        sdk = installBraintreeDouble();
        mounted = null;
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        uninstallBraintreeDouble();
        vi.restoreAllMocks();
    });

    it('is offered with a client token where the merchant country allows Venmo', () => {
        expect(PaymentBraintreeVenmo.canMakePayment({ config: { isAllowed: true, clientToken: 'token' } })).toBe(true);
        expect(PaymentBraintreeVenmo.canMakePayment({ config: { isAllowed: true, clientToken: '' } })).toBe(false);
        expect(PaymentBraintreeVenmo.canMakePayment({ config: { isAllowed: false, clientToken: 'token' } })).toBe(false);
        expect(PaymentBraintreeVenmo.hyperionRecaptchaAction()).toBeNull();
    });

    it('loads Venmo and the data collector once mounted and creates the instance with core options', async () => {
        expect(sdk.loader).not.toHaveBeenCalled();
        await mountVenmo();
        expect(sdk.loader.mock.calls.some(([url]) => url.endsWith('/venmo.min.js'))).toBe(true);
        expect(sdk.dataCollectorCreate).toHaveBeenCalledWith(expect.objectContaining({ paypal: true }));
        expect(sdk.venmoCreate).toHaveBeenCalledWith(expect.objectContaining({
            allowDesktop: true,
            allowDesktopWebLogin: true,
            mobileWebFallBack: true,
            paymentMethodUsage: 'single_use',
            allowNewBrowserTab: false,
        }));
    });

    it('blocks the order until Venmo authorized, then sends the nonce, the device data and the vault choice', async () => {
        const el = await mountVenmo();
        expect(lastReport()).toBe('invalid');
        await expect(el.getPaymentData()).rejects.toMatchObject({ reason: 'incomplete' });

        button(el)?.click();
        // Venmo opens inside the click.
        expect(sdk.venmo.tokenize).toHaveBeenCalledTimes(1);
        await vi.waitFor(() => expect(el.querySelector('[data-venmo-approved]')?.textContent).toContain('@roni-cost'));
        await el.updateComplete;
        expect(lastReport()).toBe('valid');
        await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('[data-venmo-approved]')));

        expect(await el.getPaymentData()).toEqual({
            additional_data: {
                payment_method_nonce: 'venmo-nonce',
                device_data: DEVICE_DATA,
                is_active_payment_token_enabler: false,
            },
        });
    });

    it('creates the instance again for an account kept on file and drops an authorization of the other usage', async () => {
        const el = await mountVenmo();
        const save = el.querySelector<HTMLInputElement>('hc-checkbox[name="braintree_venmo_save"] input');
        if (!save) throw new Error('no save box');
        save.checked = true;
        save.dispatchEvent(new Event('change'));
        await vi.waitFor(() => expect(sdk.venmoCreate).toHaveBeenLastCalledWith(expect.objectContaining({ paymentMethodUsage: 'multi_use' })));
        expect(sdk.venmo.teardown).toHaveBeenCalled();
        await vi.waitFor(() => expect(button(el)?.getAttribute('aria-disabled')).toBeNull());
        await authorize(el);
        expect((await el.getPaymentData()).additional_data?.['is_active_payment_token_enabler']).toBe(true);

        // The shopper changes account and unticks "save": the multi use nonce no longer counts.
        el.querySelector<HTMLButtonElement>('[data-venmo-approved] + button')?.click();
        await el.updateComplete;
        save.checked = false;
        save.dispatchEvent(new Event('change'));
        await el.updateComplete;
        await expect(el.getPaymentData()).rejects.toMatchObject({ reason: 'incomplete' });
        await vi.waitFor(() => expect(sdk.venmoCreate).toHaveBeenLastCalledWith(expect.objectContaining({ paymentMethodUsage: 'single_use' })));
    });

    it.each(['VENMO_CANCELED', 'VENMO_APP_CANCELED', 'VENMO_DESKTOP_CANCELED', 'FRAME_SERVICE_FRAME_CLOSED'])('takes %s as a closed Venmo: a note, no alert, no console error', async (code) => {
        const el = await mountVenmo();
        sdk.venmo.tokenize.mockRejectedValue(Object.assign(new Error('raw sdk text'), { code }));
        button(el)?.click();
        await vi.waitFor(() => expect(el.querySelector('[role="status"]')?.textContent).toMatch(/canceled/));
        expect(el.querySelector('[role="alert"]')?.textContent?.trim()).toBe('');
        expect(console.error).not.toHaveBeenCalled();
        expect(el.textContent).not.toContain('raw sdk text');
    });

    it('shows a failed authorization in its own words', async () => {
        const el = await mountVenmo();
        sdk.venmo.tokenize.mockRejectedValue(Object.assign(new Error('raw sdk text'), { code: 'VENMO_TOKENIZATION_FAILED' }));
        button(el)?.click();
        await vi.waitFor(() => expect(el.querySelector('[role="alert"]')?.textContent).toContain('The Venmo payment could not be authorized.'));
        expect(el.textContent).not.toContain('raw sdk text');
    });

    it('drops the single use nonce when the order failed', async () => {
        const el = await mountVenmo();
        await authorize(el);
        el.orderFailed();
        await el.updateComplete;
        await expect(el.getPaymentData()).rejects.toMatchObject({ reason: 'incomplete' });
        expect(lastReport()).toBe('invalid');
        expect(el.querySelector('[data-venmo-approved]')).toBeNull();
    });

    it('retires the row in a browser Venmo does not support', async () => {
        sdk.venmo.isBrowserSupported.mockReturnValue(false);
        mounted = mountBraintreeElement<PaymentBraintreeVenmo>('hc-payment-braintree-venmo', 'braintree_venmo', store);
        await vi.waitFor(() => expect(mounted?.events.find((event) => event.type === 'error')?.detail).toEqual({ message: '', fatal: true }));
        expect(sdk.venmo.teardown).toHaveBeenCalled();
    });

    it('tears Venmo down on disconnect, also when the instance arrives after', async () => {
        const el = await mountVenmo();
        el.remove();
        await vi.waitFor(() => expect(sdk.venmo.teardown).toHaveBeenCalledTimes(1));

        let resolve: (value: unknown) => void = () => undefined;
        sdk.venmoCreate.mockReturnValue(new Promise((r) => { resolve = r; }));
        sdk.venmo.teardown.mockClear();
        const late = mountBraintreeElement<PaymentBraintreeVenmo>('hc-payment-braintree-venmo', 'braintree_venmo', store).element;
        await vi.waitFor(() => expect(sdk.venmoCreate).toHaveBeenCalledTimes(2));
        late.remove();
        resolve(sdk.venmo);
        await vi.waitFor(() => expect(sdk.venmo.teardown).toHaveBeenCalledTimes(1));
    });

    it('keeps the button inert without a client token', async () => {
        installCheckoutConfig({ braintree_venmo: { clientToken: '' } });
        mounted = mountBraintreeElement<PaymentBraintreeVenmo>('hc-payment-braintree-venmo', 'braintree_venmo', store);
        const el = mounted.element;
        await vi.waitFor(() => expect(el.querySelector('[role="alert"]')?.textContent).toContain('Venmo could not be loaded'));
        button(el)?.click();
        expect(sdk.venmo.tokenize).not.toHaveBeenCalled();
    });
});
