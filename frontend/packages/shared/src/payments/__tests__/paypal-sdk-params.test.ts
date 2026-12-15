// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    BRAINTREE_PAYPAL_NAMESPACE,
    loadPaypalSdkFromParams,
    PAYMENT_SERVICES_APPLE_PAY_NAMESPACE,
    PAYMENT_SERVICES_BUTTONS_NAMESPACE,
    PAYMENT_SERVICES_GOOGLE_PAY_NAMESPACE,
    PAYMENT_SERVICES_MESSAGES_NAMESPACE,
    PAYPAL_EXPRESS_NAMESPACE,
    resetPaypalSdkParamsForTests,
} from '../paypal-sdk-params.js';

const SRC = 'https://www.paypal.com/sdk/js?client-id=test&components=buttons';
const globals = window as unknown as Record<string, unknown>;

const PARAMS = [
    { name: 'src', value: SRC },
    { name: 'data-partner-attribution-id', value: 'Magento_2_Community' },
    { name: 'data-page-type', value: 'checkout' },
];

/** A loader that "runs" the script by defining what the SDK would define under its namespace. */
function loaderDefining(sdk: unknown) {
    return vi.fn(async (_url: string, attributes?: Readonly<Record<string, string>>) => {
        const namespace = attributes?.['data-namespace'];
        if (namespace && sdk !== undefined) globals[namespace] = sdk;
    });
}

describe('loadPaypalSdkFromParams', () => {
    beforeEach(() => resetPaypalSdkParamsForTests());
    afterEach(() => {
        for (const name of [PAYPAL_EXPRESS_NAMESPACE, PAYMENT_SERVICES_BUTTONS_NAMESPACE, PAYMENT_SERVICES_MESSAGES_NAMESPACE]) {
            delete globals[name];
        }
    });

    it('exports one distinct namespace per PayPal configuration', () => {
        const names = [
            PAYPAL_EXPRESS_NAMESPACE,
            BRAINTREE_PAYPAL_NAMESPACE,
            PAYMENT_SERVICES_BUTTONS_NAMESPACE,
            PAYMENT_SERVICES_MESSAGES_NAMESPACE,
            PAYMENT_SERVICES_GOOGLE_PAY_NAMESPACE,
            PAYMENT_SERVICES_APPLE_PAY_NAMESPACE,
        ];
        expect(names).toEqual([
            'hyperionPaypalExpress',
            'hyperionBraintreePaypal',
            'hyperionPsButtons',
            'hyperionPsMessages',
            'hyperionPsGooglePay',
            'hyperionPsApplePay',
        ]);
    });

    it('loads one script with the data attributes, the namespace and the nonce, and resolves with the namespace global', async () => {
        const sdk = { Buttons: vi.fn() };
        const loadScript = loaderDefining(sdk);
        const result = await loadPaypalSdkFromParams(PARAMS, {
            namespace: PAYMENT_SERVICES_BUTTONS_NAMESPACE,
            loadScript,
            nonce: 'n0nce',
        });
        expect(result).toBe(sdk);
        expect(loadScript).toHaveBeenCalledTimes(1);
        expect(loadScript).toHaveBeenCalledWith(SRC, {
            'data-partner-attribution-id': 'Magento_2_Community',
            'data-page-type': 'checkout',
            'data-namespace': 'hyperionPsButtons',
            'data-csp-nonce': 'n0nce',
        });
        expect(globals['paypal']).toBeUndefined();
    });

    it('shares one promise per namespace', async () => {
        const loadScript = loaderDefining({});
        const options = { namespace: PAYPAL_EXPRESS_NAMESPACE, loadScript };
        const first = loadPaypalSdkFromParams(PARAMS, options);
        const second = loadPaypalSdkFromParams(PARAMS, options);
        expect(second).toBe(first);
        await first;
        expect(loadScript).toHaveBeenCalledTimes(1);
    });

    it('keeps two namespaces of one page apart', async () => {
        const buttons = { name: 'buttons' };
        const messages = { name: 'messages' };
        const loadScript = vi.fn(async (_url: string, attributes?: Readonly<Record<string, string>>) => {
            const namespace = attributes?.['data-namespace'] ?? '';
            globals[namespace] = namespace === PAYMENT_SERVICES_BUTTONS_NAMESPACE ? buttons : messages;
        });
        const [a, b] = await Promise.all([
            loadPaypalSdkFromParams(PARAMS, { namespace: PAYMENT_SERVICES_BUTTONS_NAMESPACE, loadScript }),
            loadPaypalSdkFromParams(
                [{ name: 'src', value: `${SRC}&components=messages` }],
                { namespace: PAYMENT_SERVICES_MESSAGES_NAMESPACE, loadScript }
            ),
        ]);
        expect(a).toBe(buttons);
        expect(b).toBe(messages);
        expect(loadScript).toHaveBeenCalledTimes(2);
        expect(globals[PAYMENT_SERVICES_BUTTONS_NAMESPACE]).toBe(buttons);
        expect(globals[PAYMENT_SERVICES_MESSAGES_NAMESPACE]).toBe(messages);
    });

    it('forgets a script that failed to load, so the next call requests it again', async () => {
        const loadScript = vi.fn()
            .mockRejectedValueOnce(new Error('network'))
            .mockImplementation(loaderDefining({ ok: true }));
        const options = { namespace: PAYPAL_EXPRESS_NAMESPACE, loadScript };
        await expect(loadPaypalSdkFromParams(PARAMS, options)).rejects.toThrow('network');
        await expect(loadPaypalSdkFromParams(PARAMS, options)).resolves.toEqual({ ok: true });
        expect(loadScript).toHaveBeenCalledTimes(2);
    });

    it('forgets a script that loaded without defining its namespace', async () => {
        const loadScript = vi.fn()
            .mockImplementationOnce(async () => undefined)
            .mockImplementation(loaderDefining({ ok: true }));
        const options = { namespace: PAYPAL_EXPRESS_NAMESPACE, loadScript };
        await expect(loadPaypalSdkFromParams(PARAMS, options)).rejects.toThrow('window.hyperionPaypalExpress');
        await expect(loadPaypalSdkFromParams(PARAMS, options)).resolves.toEqual({ ok: true });
        expect(loadScript).toHaveBeenCalledTimes(2);
    });

    it('refuses a list without src, with two, with another name, or with a URL that is not https', async () => {
        const loadScript = loaderDefining({});
        const options = { namespace: PAYPAL_EXPRESS_NAMESPACE, loadScript };
        await expect(loadPaypalSdkFromParams([{ name: 'data-x', value: 'y' }], options)).rejects.toThrow('no src');
        await expect(loadPaypalSdkFromParams([...PARAMS, { name: 'src', value: SRC }], options)).rejects.toThrow('more than one src');
        await expect(loadPaypalSdkFromParams([...PARAMS, { name: 'onload', value: 'alert(1)' }], options)).rejects.toThrow('neither src');
        await expect(loadPaypalSdkFromParams([{ name: 'src', value: 'http://www.paypal.com/sdk/js' }], options)).rejects.toThrow('https');
        await expect(loadPaypalSdkFromParams([{ name: 'src', value: '/sdk/js' }], options)).rejects.toThrow('absolute');
        await expect(loadPaypalSdkFromParams(PARAMS, { namespace: 'not a name', loadScript })).rejects.toThrow('namespace');
        expect(loadScript).not.toHaveBeenCalled();
    });
});
