// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-braintree-lpm-return -- the page a Braintree local payment comes
// back to: the nonce from the page address, the terms the shopper accepts
// by hand, one order request, a lost answer resolved by reading the cart.

import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import '../hyperion-braintree-lpm-return.js';
import { HyperionBraintreeLpmReturn } from '../braintree-lpm-return.js';
import { resetScripts } from '../../lib/paypal-sdk.js';
import { resetBraintreeClientsForTests } from '@magentofullstackdev/hyperion-shared/payments/braintree/client';
import { mount } from './helpers.js';

const MESSAGES = {
    processing: 'Processing your payment...',
    ready: 'Accept the terms to place your order.',
    failed: 'Your payment could not be completed.',
    invalid: 'This payment link is not valid.',
    unavailable: 'Local payments are not available.',
};

const BASE_CONFIG = {
    clientToken: 'client-token',
    merchantAccountId: 'eur_account',
    restUrl: '/rest/default/V1/',
    cartId: 'masked-cart',
    isLoggedIn: false,
    email: 'roni_cost@example.com',
    agreementIds: ['1'],
    hasManualAgreements: false,
    successUrl: '/checkout/onepage/success/',
    checkoutUrl: '/checkout/',
    messages: MESSAGES,
};

let sdk;

/** Every script the element adds "loads" and installs the Braintree double. */
function installSdk() {
    const instance = {
        hasTokenizationParams: vi.fn().mockReturnValue(true),
        tokenize: vi.fn().mockResolvedValue({ nonce: 'lpm-nonce' }),
        teardown: vi.fn().mockResolvedValue(undefined),
    };
    const created = {
        instance,
        localPaymentCreate: vi.fn().mockResolvedValue(instance),
        clientCreate: vi.fn().mockResolvedValue({}),
    };
    window.braintree = {
        client: { create: created.clientCreate },
        localPayment: { create: created.localPaymentCreate },
    };
    // The script tags stay out of the document (happy-dom would fetch them) and "load" at once.
    const append = document.head.appendChild.bind(document.head);
    vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
        if (!(node instanceof HTMLScriptElement)) return append(node);
        setTimeout(() => node.onload?.(new Event('load')), 0);
        return node;
    });
    return created;
}

function fixture(config, { manual = false } = {}) {
    const el = document.createElement('hyperion-braintree-lpm-return');
    el.setAttribute('data-config', JSON.stringify(config));
    el.innerHTML = `
        <p data-lpm-status role="status"></p>
        <p data-lpm-error role="alert"></p>
        <form data-lpm-form hidden>
            ${manual ? '<label><input type="checkbox" name="agreement[7]" required> Terms</label>' : ''}
            <button type="submit" data-lpm-submit>Place Order</button>
        </form>
        <a data-lpm-back href="/checkout/">Back to checkout</a>
    `;
    return el;
}

function json(body, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('hyperion-braintree-lpm-return', () => {
    let navigate;
    let fetchSpy;

    beforeEach(() => {
        resetScripts();
        resetBraintreeClientsForTests();
        sdk = installSdk();
        navigate = vi.spyOn(HyperionBraintreeLpmReturn.prototype, 'navigate').mockImplementation(() => undefined);
        fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json('100001'));
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        delete window.braintree;
    });

    test('registers the custom element tag', () => {
        expect(customElements.get('hyperion-braintree-lpm-return')).toBeTypeOf('function');
    });

    test('places a guest order with the nonce, the email and the automatic terms, then goes to the success page', async () => {
        const el = await mount(fixture(BASE_CONFIG));
        await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/checkout/onepage/success/'));

        expect(sdk.localPaymentCreate).toHaveBeenCalledWith(expect.objectContaining({ merchantAccountId: 'eur_account' }));
        expect(sdk.instance.tokenize).toHaveBeenCalledTimes(1);
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        const [url, init] = fetchSpy.mock.calls[0];
        expect(url).toBe('/rest/default/V1/guest-carts/masked-cart/payment-information');
        expect(init.method).toBe('POST');
        expect(init.credentials).toBe('same-origin');
        expect(init.headers['X-Requested-With']).toBe('XMLHttpRequest');
        expect(JSON.parse(init.body)).toEqual({
            email: 'roni_cost@example.com',
            paymentMethod: {
                method: 'braintree_local_payment',
                additional_data: { payment_method_nonce: 'lpm-nonce' },
                extension_attributes: { agreement_ids: ['1'] },
            },
        });
        expect(el.querySelector('[data-lpm-status]').textContent).toBe(MESSAGES.processing);
    });

    test('a signed-in customer orders through the own cart, without an email', async () => {
        await mount(fixture({ ...BASE_CONFIG, isLoggedIn: true, cartId: null, email: '' }));
        await vi.waitFor(() => expect(navigate).toHaveBeenCalled());
        const [url, init] = fetchSpy.mock.calls[0];
        expect(url).toBe('/rest/default/V1/carts/mine/payment-information');
        expect(JSON.parse(init.body).email).toBeUndefined();
    });

    test('waits for the terms the shopper accepts by hand and sends their ids with the automatic ones', async () => {
        const el = await mount(fixture({ ...BASE_CONFIG, hasManualAgreements: true }, { manual: true }));
        const form = el.querySelector('[data-lpm-form]');
        await vi.waitFor(() => expect(form.hidden).toBe(false));
        expect(el.querySelector('[data-lpm-status]').textContent).toBe(MESSAGES.ready);
        expect(document.activeElement).toBe(form.querySelector('input[name="agreement[7]"]'));
        expect(fetchSpy).not.toHaveBeenCalled();

        // Unticked: the required box keeps the order back.
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(fetchSpy).not.toHaveBeenCalled();

        form.querySelector('input[name="agreement[7]"]').checked = true;
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        await vi.waitFor(() => expect(navigate).toHaveBeenCalled());
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(JSON.parse(fetchSpy.mock.calls[0][1].body).paymentMethod.extension_attributes.agreement_ids).toEqual(['1', '7']);
        // The pressed button holds the focus: busy, never read as unavailable.
        const submit = el.querySelector('[data-lpm-submit]');
        expect(submit.getAttribute('aria-busy')).toBe('true');
        expect(submit.hasAttribute('aria-disabled')).toBe(false);
        expect(submit.disabled).toBe(false);
    });

    test('an address without a payment is an invalid return, with no order', async () => {
        sdk.instance.hasTokenizationParams.mockReturnValue(false);
        const el = await mount(fixture(BASE_CONFIG));
        await vi.waitFor(() => expect(el.querySelector('[data-lpm-error]').textContent).toBe(MESSAGES.invalid));
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(el.querySelector('[data-lpm-back]')).not.toBeNull();
    });

    test('says the method is unavailable without loading anything', async () => {
        const el = await mount(fixture({ ...BASE_CONFIG, unavailable: true }));
        expect(el.querySelector('[data-lpm-error]').textContent).toBe(MESSAGES.unavailable);
        expect(sdk.clientCreate).not.toHaveBeenCalled();
    });

    test('shows its own message when Braintree refuses the payment, never the SDK text', async () => {
        sdk.instance.tokenize.mockRejectedValue(Object.assign(new Error('raw sdk text'), { code: 'LOCAL_PAYMENT_TOKENIZATION_FAILED' }));
        const el = await mount(fixture(BASE_CONFIG));
        await vi.waitFor(() => expect(el.querySelector('[data-lpm-error]').textContent).toBe(MESSAGES.failed));
        expect(el.textContent).not.toContain('raw sdk text');
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    test('a refused order leaves the message in the alert line and the way back', async () => {
        fetchSpy.mockResolvedValue(json({ message: 'raw server text' }, 400));
        const el = await mount(fixture(BASE_CONFIG));
        await vi.waitFor(() => expect(el.querySelector('[data-lpm-error]').textContent).toBe(MESSAGES.failed));
        expect(navigate).not.toHaveBeenCalled();
        expect(el.querySelector('[data-lpm-status]').textContent).toBe('');
        expect(el.querySelector('[data-lpm-back]')).not.toBeNull();
    });

    test('a lost answer is resolved by reading the guest cart: no longer active means placed', async () => {
        fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(json({ id: 5, is_active: false }));
        await mount(fixture(BASE_CONFIG));
        await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/checkout/onepage/success/'));
        expect(fetchSpy.mock.calls[1][0]).toBe('/rest/default/V1/guest-carts/masked-cart');
        expect(fetchSpy.mock.calls[1][1].method).toBe('GET');
    });

    test('a lost answer of a customer is placed when the cart is gone, an error otherwise', async () => {
        fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(json({ message: 'No such entity' }, 404));
        await mount(fixture({ ...BASE_CONFIG, isLoggedIn: true }));
        await vi.waitFor(() => expect(navigate).toHaveBeenCalled());
        expect(fetchSpy.mock.calls[1][0]).toBe('/rest/default/V1/carts/mine');

        navigate.mockClear();
        fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(json({ id: 5, is_active: true }));
        const el = await mount(fixture({ ...BASE_CONFIG, isLoggedIn: true }));
        await vi.waitFor(() => expect(el.querySelector('[data-lpm-error]').textContent).toBe(MESSAGES.failed));
        expect(navigate).not.toHaveBeenCalled();
    });

    test('never logs the page address', async () => {
        sdk.instance.tokenize.mockRejectedValue(new Error('failed'));
        const el = await mount(fixture(BASE_CONFIG));
        await vi.waitFor(() => expect(el.querySelector('[data-lpm-error]').textContent).toBe(MESSAGES.failed));
        for (const call of console.error.mock.calls) {
            expect(String(call[0])).not.toContain(window.location.search || '?');
        }
    });
});
