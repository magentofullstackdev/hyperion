// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import enUS from '../../../../i18n/en_US.json' with { type: 'json' };
import { resetFlowSelectorsForTests } from '../../../../store/flow-selectors.js';
import type { Store } from '../../../../store/index.js';
import { setActiveCatalogForTests, t } from '../../../../utils/i18n.js';
import { SNAPSHOT, type MockContext } from '../../__tests__/mock-context.js';
import type { FirstPartyQuote } from '../../first-party.js';
import { getBraintreeLpmConfig } from '../config.js';
import { PaymentBraintreeLpm, localPaymentMethodsFor } from '../payment-braintree-lpm.js';
import {
    ITALIAN_ADDRESS,
    installBraintreeDouble,
    installCheckoutConfig,
    installStore,
    mountBraintreeElement,
    setBaseGrandTotal,
    uninstallBraintreeDouble,
    type BraintreeDouble,
} from './helpers.js';

let store: Store;
let sdk: BraintreeDouble;
let mock: MockContext;
let placeOrder: Mock;
let prepareCheckout: Mock;
let mounted: { element: PaymentBraintreeLpm; events: Array<{ type: string; detail: unknown }> } | null = null;

async function mountLpm(): Promise<PaymentBraintreeLpm> {
    mounted = mountBraintreeElement<PaymentBraintreeLpm>('hc-payment-braintree-lpm', 'braintree_local_payment', store);
    mock = (mounted as unknown as { mock: MockContext }).mock;
    placeOrder = mock.spies.placeOrder;
    placeOrder.mockResolvedValue({ status: 'placed', orderId: 42 });
    prepareCheckout = mock.spies.requestCheckoutValidation;
    prepareCheckout.mockResolvedValue(true);
    const el = mounted.element;
    await vi.waitFor(() => expect(button(el)?.getAttribute('aria-disabled')).toBe('false'));
    return el;
}

function button(el: PaymentBraintreeLpm, method = 'mybank'): HTMLButtonElement | null {
    return el.querySelector<HTMLButtonElement>(`[data-lpm-method="${method}"]`);
}

function quote(patch: Partial<FirstPartyQuote> = {}): FirstPartyQuote {
    return {
        items: [],
        totals: { base_grand_total: 50, base_currency_code: 'EUR' } as never,
        shippingAddress: ITALIAN_ADDRESS,
        billingAddress: ITALIAN_ADDRESS,
        ...patch,
    };
}

const LPM_CONFIG = {
    clientToken: 'token',
    merchantAccountId: '',
    paymentIcons: {},
    fallbackUrl: '',
    fallbackButtonText: '',
    allowedMethods: [
        { method: 'mybank', label: 'MyBank', countries: ['IT'], currencies: ['EUR'], threshold: { min: 1, max: 100 }, checkShipping: false },
        { method: 'ideal', label: 'iDEAL', countries: ['NL'], currencies: ['EUR'], threshold: {}, checkShipping: true },
        { method: 'p24', label: 'P24', countries: [], currencies: ['PLN'], threshold: {}, checkShipping: false },
        { method: 'pay_upon_invoice', label: 'Pay upon Invoice', countries: [], currencies: [], threshold: {}, checkShipping: false },
    ],
};

describe('<hc-payment-braintree-lpm>', () => {
    beforeEach(() => {
        setActiveCatalogForTests(enUS);
        installCheckoutConfig();
        store = installStore();
        // The quote carries a confirmed flat rate and offers the method: the gate is open.
        store.availableShippingMethods.set([{
            carrier_code: 'flatrate',
            method_code: 'flatrate',
            carrier_title: 'Flat Rate',
            method_title: 'Fixed',
            amount: 5,
            base_amount: 5,
            available: true,
            error_message: '',
            price_excl_tax: 5,
            price_incl_tax: 5,
        }]);
        store.selectedShippingMethod.set({ carrier_code: 'flatrate', method_code: 'flatrate' });
        store.appliedShippingMethod.set({ carrier_code: 'flatrate', method_code: 'flatrate' });
        store.availablePaymentMethods.set([{ code: 'braintree_local_payment', title: 'Local Payments' }]);
        store.selectedPaymentMethod.set('braintree_local_payment');
        resetFlowSelectorsForTests();
        sdk = installBraintreeDouble();
        mounted = null;
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        uninstallBraintreeDouble();
        resetFlowSelectorsForTests();
        vi.restoreAllMocks();
    });

    it('is offered with a client token and a bank method for the base currency, pay upon invoice apart', () => {
        expect(PaymentBraintreeLpm.canMakePayment({ config: LPM_CONFIG, snapshot: SNAPSHOT })).toBe(true);
        expect(PaymentBraintreeLpm.canMakePayment({ config: { ...LPM_CONFIG, clientToken: '' }, snapshot: SNAPSHOT })).toBe(false);
        const usd = { ...SNAPSHOT, currency: { display: 'USD', base: 'USD', rate: 1 } };
        expect(PaymentBraintreeLpm.canMakePayment({ config: LPM_CONFIG, snapshot: usd })).toBe(false);
        expect(PaymentBraintreeLpm.canMakePayment({
            config: { ...LPM_CONFIG, allowedMethods: [{ ...LPM_CONFIG.allowedMethods[0], currencies: [] }] },
            snapshot: usd,
        })).toBe(true);
        expect(PaymentBraintreeLpm.canMakePayment({
            config: { ...LPM_CONFIG, allowedMethods: [LPM_CONFIG.allowedMethods[3]] },
            snapshot: SNAPSHOT,
        })).toBe(false);
        expect(PaymentBraintreeLpm.hyperionRecaptchaAction()).toBeNull();
    });

    it('filters the bank methods like core: billing country, shipping country when checked, base currency, total bounds', () => {
        const config = getBraintreeLpmConfig({ payment: { braintree_local_payment: LPM_CONFIG } });
        if (!config) throw new Error('no config');
        const names = (q: FirstPartyQuote): string[] => localPaymentMethodsFor(config, q).map((m) => m.method);
        expect(names(quote())).toEqual(['mybank']);
        expect(names(quote({ totals: { base_grand_total: 150, base_currency_code: 'EUR' } as never }))).toEqual([]);
        expect(names(quote({ totals: { base_grand_total: 0.5, base_currency_code: 'EUR' } as never }))).toEqual([]);
        const dutch = { ...ITALIAN_ADDRESS, country_id: 'NL' };
        expect(names(quote({ billingAddress: dutch, shippingAddress: dutch }))).toEqual(['ideal']);
        expect(names(quote({ billingAddress: dutch }))).toEqual([]);
        expect(names(quote({ totals: { base_grand_total: 50, base_currency_code: 'PLN' } as never }))).toEqual(['p24']);
        expect(names(quote({ billingAddress: null }))).toEqual([]);
    });

    it('creates the client and the local payment instance on selection, with no redirect', async () => {
        expect(sdk.loader).not.toHaveBeenCalled();
        await mountLpm();
        expect(sdk.loader.mock.calls.some(([url]) => url.endsWith('/local-payment.min.js'))).toBe(true);
        expect(sdk.localPaymentCreate).toHaveBeenCalledWith(expect.objectContaining({ merchantAccountId: 'hyperion_eur', redirectUrl: false }));
        expect(sdk.dataCollectorCreate).not.toHaveBeenCalled();
    });

    it('draws a native button per fitting method with its icon and name, and a note when none fits', async () => {
        const el = await mountLpm();
        const mybank = button(el);
        expect(mybank?.tagName).toBe('BUTTON');
        expect(mybank?.textContent).toContain('MyBank');
        expect(mybank?.querySelector('img')?.getAttribute('alt')).toBe('');
        expect(el.querySelectorAll('[data-lpm-method]')).toHaveLength(1);

        store.shippingAddress.set({ ...ITALIAN_ADDRESS, country_id: 'US' });
        await el.updateComplete;
        expect(el.querySelector('[data-lpm-none]')?.textContent).toContain('There are currently no available payment methods');
    });

    it('starts the payment inside the click with the base amount, the shopper and the shipping address, then places the order', async () => {
        setBaseGrandTotal(store, '36.8100');
        const el = await mountLpm();
        button(el)?.click();
        // Still in the task of the click: the browser accepts the bank window.
        expect(sdk.localPayment.startPayment).toHaveBeenCalledTimes(1);
        const options = sdk.localPayment.startPayment.mock.calls[0]?.[0] as Record<string, unknown> & { onPaymentStart: (data: unknown, start: () => void) => void };
        expect(options).toMatchObject({
            paymentType: 'mybank',
            amount: '36.81',
            currencyCode: 'EUR',
            email: 'roni_cost@example.com',
            givenName: 'Veronica',
            surname: 'Costello',
            phone: '39021234567',
            address: {
                streetAddress: 'Via Roma 1',
                extendedAddress: 'Interno 4',
                locality: 'Milano',
                postalCode: '20121',
                region: 'Milano',
                countryCode: 'IT',
            },
            fallback: { url: 'http://localhost:3000/braintree/lpm/fallback/', buttonText: 'Complete Payment' },
        });
        const start = vi.fn();
        options.onPaymentStart({ paymentId: 'PAY-1' }, start);
        expect(start).toHaveBeenCalledTimes(1);

        await vi.waitFor(() => expect(placeOrder).toHaveBeenCalledWith({ additional_data: { payment_method_nonce: 'lpm-nonce' } }));
        expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
    });

    it('carries only the billing country for a virtual quote', async () => {
        store.isVirtual.set(true);
        store.billingAddress.set(ITALIAN_ADDRESS);
        store.billingSynced.set(true);
        const el = await mountLpm();
        button(el)?.click();
        expect(store.globalError.get()).toBeNull();
        expect((sdk.localPayment.startPayment.mock.calls[0]?.[0] as { address: unknown }).address).toEqual({ countryCode: 'IT' });
    });

    it('opens no bank window while the checkout is incomplete, names the missing piece and saves the pending edits', async () => {
        const el = await mountLpm();
        store.selectedShippingMethod.set(null);
        await el.updateComplete;
        button(el)?.click();
        expect(sdk.localPayment.startPayment).not.toHaveBeenCalled();
        expect(store.globalError.get()).toBe(t('Hyperion_Checkout::checkout_incomplete_shipping_method'));
        expect(prepareCheckout).toHaveBeenCalledTimes(1);
        expect(placeOrder).not.toHaveBeenCalled();
    });

    it('keeps the buttons aria-disabled and inert while the quote is being updated', async () => {
        const el = await mountLpm();
        mock.publish({ isSettling: true });
        await el.updateComplete;
        expect(button(el)?.getAttribute('aria-disabled')).toBe('true');
        mock.publish({ isSettling: false });
        await el.updateComplete;
        expect(button(el)?.getAttribute('aria-disabled')).toBe('false');
    });

    it('runs one payment at a time', async () => {
        const el = await mountLpm();
        sdk.localPayment.startPayment.mockReturnValue(new Promise(() => undefined));
        button(el)?.click();
        button(el)?.click();
        expect(sdk.localPayment.startPayment).toHaveBeenCalledTimes(1);
        await el.updateComplete;
        // The pressed button holds the focus: busy, never unavailable under it.
        expect(button(el)?.getAttribute('aria-busy')).toBe('true');
        expect(button(el)?.getAttribute('aria-disabled')).toBe('false');
    });

    it.each(['LOCAL_PAYMENT_POPUP_CLOSED', 'LOCAL_PAYMENT_WINDOW_CLOSED'])('takes %s as a closed window: a note, no alert, no console error', async (code) => {
        const el = await mountLpm();
        sdk.localPayment.startPayment.mockRejectedValue(Object.assign(new Error('raw sdk text'), { code }));
        button(el)?.click();
        await vi.waitFor(() => expect(el.querySelector('[role="status"]')?.textContent).toContain('The payment window was closed.'));
        expect(el.querySelector('[role="alert"]')?.textContent?.trim()).toBe('');
        expect(console.error).not.toHaveBeenCalled();
        expect(placeOrder).not.toHaveBeenCalled();
        expect(button(el)?.getAttribute('aria-disabled')).toBe('false');
    });

    it.each([
        ['LOCAL_PAYMENT_WINDOW_OPEN_FAILED', 'Allow pop-up windows'],
        ['LOCAL_PAYMENT_START_PAYMENT_FAILED', 'The payment could not be started.'],
    ])('explains %s in its own words', async (code, words) => {
        const el = await mountLpm();
        sdk.localPayment.startPayment.mockRejectedValue(Object.assign(new Error('raw sdk text'), { code }));
        button(el)?.click();
        await vi.waitFor(() => expect(el.querySelector('[role="alert"]')?.textContent).toContain(words));
        expect(el.textContent).not.toContain('raw sdk text');
    });

    it('refuses an order whose amount changed while the bank window was open, and drops the nonce', async () => {
        const el = await mountLpm();
        let pay: (value: unknown) => void = () => undefined;
        sdk.localPayment.startPayment.mockReturnValue(new Promise((resolve) => { pay = resolve; }));
        // The pipeline asks validate() on the settled quote before it orders.
        placeOrder.mockImplementation(async () => (el.validate() ? { status: 'placed', orderId: 1 } : { status: 'failed' }));
        button(el)?.click();
        setBaseGrandTotal(store, '99.0000');
        pay({ nonce: 'lpm-nonce' });
        await vi.waitFor(() => expect(placeOrder).toHaveBeenCalled());
        await vi.waitFor(() => expect(el.querySelector('[role="alert"]')?.textContent).toContain('Please pay again.'));
        expect(el.validate()).toBe(true);
        expect(button(el)?.getAttribute('aria-disabled')).toBe('false');
    });

    it('drops the nonce when the order failed and lets the shopper pay again', async () => {
        const el = await mountLpm();
        placeOrder.mockResolvedValue({ status: 'failed' });
        button(el)?.click();
        await vi.waitFor(() => expect(placeOrder).toHaveBeenCalledTimes(1));
        await vi.waitFor(() => expect(button(el)?.getAttribute('aria-busy')).toBe('false'));
        el.orderFailed();
        expect((el as unknown as { _payment: unknown })._payment).toBeNull();
        button(el)?.click();
        expect(sdk.localPayment.startPayment).toHaveBeenCalledTimes(2);
    });

    it('keeps the buttons busy once the order exists', async () => {
        const el = await mountLpm();
        button(el)?.click();
        await vi.waitFor(() => expect(placeOrder).toHaveBeenCalled());
        await el.updateComplete;
        expect(button(el)?.getAttribute('aria-busy')).toBe('true');
        expect(button(el)?.getAttribute('aria-disabled')).toBe('false');
    });

    it('retires the row when Braintree refuses the local payment component', async () => {
        sdk.localPaymentCreate.mockRejectedValue(new Error('not enabled'));
        mounted = mountBraintreeElement<PaymentBraintreeLpm>('hc-payment-braintree-lpm', 'braintree_local_payment', store);
        await vi.waitFor(() => expect(mounted?.events.find((event) => event.type === 'error')?.detail).toEqual({ message: '', fatal: true }));
    });

    it('tears the instance down on disconnect, also when it arrives after', async () => {
        const el = await mountLpm();
        el.remove();
        await vi.waitFor(() => expect(sdk.localPayment.teardown).toHaveBeenCalledTimes(1));

        let resolve: (value: unknown) => void = () => undefined;
        sdk.localPaymentCreate.mockReturnValue(new Promise((r) => { resolve = r; }));
        sdk.localPayment.teardown.mockClear();
        const late = mountBraintreeElement<PaymentBraintreeLpm>('hc-payment-braintree-lpm', 'braintree_local_payment', store).element;
        await vi.waitFor(() => expect(sdk.localPaymentCreate).toHaveBeenCalledTimes(2));
        late.remove();
        resolve(sdk.localPayment);
        await vi.waitFor(() => expect(sdk.localPayment.teardown).toHaveBeenCalledTimes(1));
    });

    it('keeps the buttons inert without a client token', async () => {
        installCheckoutConfig({ braintree_local_payment: { clientToken: '' } });
        mounted = mountBraintreeElement<PaymentBraintreeLpm>('hc-payment-braintree-lpm', 'braintree_local_payment', store);
        const el = mounted.element;
        await vi.waitFor(() => expect(el.querySelector('[role="alert"]')?.textContent).toContain('could not be loaded'));
        button(el)?.click();
        expect(sdk.localPayment.startPayment).not.toHaveBeenCalled();
    });
});
