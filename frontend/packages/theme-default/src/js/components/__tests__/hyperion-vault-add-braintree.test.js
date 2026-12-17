// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-vault-add-braintree -- the account form that stores a Braintree
// card or PayPal account: nothing loaded before the form opens, the exact
// requests, 3D Secure of a card add, quiet PayPal cancel, one save at a
// time, the time limit, teardown, focus and Escape, live lines.

import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import '../hyperion-vault-add-braintree.js';
import '../hyperion-vault-add.js';
import {
    HyperionVaultAddBraintree,
    PHRASES,
    SAVE_TIMEOUT_MS,
    paypalVaultSdkUrl,
    tokenizeBillingAddress,
} from '../vault-add-braintree.js';
import { resetScripts } from '../../lib/paypal-sdk.js';
import { resetBraintreeClientsForTests } from '@magentofullstackdev/hyperion-shared/payments/braintree/client';
import { resetPaypalSdkParamsForTests } from '@magentofullstackdev/hyperion-shared/payments/paypal-sdk-params';

const VAULT_URL = `${location.origin}/rest/default/V1/braintree/mine/payment/vault`;

const HOME = {
    firstname: 'Veronica',
    lastname: 'Costello',
    telephone: '(555) 229-3326',
    street: ['6146 Honey Bluff Parkway', 'Suite 2', ''],
    city: 'Calder',
    region_code: 'MI',
    postcode: '49628-7978',
    country_id: 'US',
};

const OFFICE = { ...HOME, street: ['1 Office Road'], city: 'Detroit', postcode: '48201' };

function cardOptions(overrides = {}) {
    return {
        mode: 'card',
        clientToken: 'client-token',
        environment: 'sandbox',
        availableCardTypes: ['VI', 'MC'],
        ccTypesMapper: { visa: 'VI', 'master-card': 'MC', 'american-express': 'AE' },
        merchantAccountId: '',
        vaultUrl: VAULT_URL,
        threeDSecure: null,
        addresses: [
            { id: '2', label: 'Office, Detroit', isDefault: false, address: OFFICE },
            { id: '1', label: 'Home, Calder', isDefault: true, address: HOME },
        ],
        newAddressUrl: `${location.origin}/customer/address/new/`,
        email: 'roni_cost@example.com',
        ...overrides,
    };
}

function paypalOptions(overrides = {}) {
    return {
        mode: 'paypal',
        clientToken: 'client-token',
        environment: 'sandbox',
        locale: 'en_US',
        currency: 'USD',
        merchantName: 'Luma',
        vaultUrl: VAULT_URL,
        ...overrides,
    };
}

let sdk;

/** The Braintree and PayPal doubles; every script "loads" at once. */
function installSdk() {
    const handlers = {};
    const hostedFields = {
        on: vi.fn((name, handler) => {
            handlers[name] = handler;
        }),
        tokenize: vi.fn().mockResolvedValue({ nonce: 'card-nonce', details: { bin: '411111' } }),
        setAttribute: vi.fn().mockResolvedValue(undefined),
        removeAttribute: vi.fn().mockResolvedValue(undefined),
        setMessage: vi.fn(),
        teardown: vi.fn().mockResolvedValue(undefined),
        focus: vi.fn(),
    };
    const threeDSecure = {
        verifyCard: vi.fn().mockResolvedValue({ nonce: '3ds-nonce', liabilityShifted: true, liabilityShiftPossible: true }),
        teardown: vi.fn().mockResolvedValue(undefined),
    };
    const button = {
        isEligible: vi.fn().mockReturnValue(true),
        render: vi.fn().mockResolvedValue(undefined),
        close: vi.fn().mockResolvedValue(undefined),
    };
    const paypalSdk = { FUNDING: { PAYPAL: 'paypal' }, Buttons: vi.fn().mockReturnValue(button) };
    const checkout = {
        getClientId: vi.fn().mockResolvedValue('paypal-client-id'),
        createPayment: vi.fn().mockResolvedValue('billing-token'),
        tokenizePayment: vi.fn().mockResolvedValue({ nonce: 'paypal-nonce', details: { email: 'roni_cost@example.com' } }),
        teardown: vi.fn().mockResolvedValue(undefined),
    };
    const created = {
        handlers,
        hostedFields,
        threeDSecure,
        button,
        paypalSdk,
        checkout,
        hostedFieldsCreate: vi.fn().mockResolvedValue(hostedFields),
        threeDSecureCreate: vi.fn().mockResolvedValue(threeDSecure),
        paypalCheckoutCreate: vi.fn().mockResolvedValue(checkout),
    };
    window.braintree = {
        client: { create: vi.fn().mockResolvedValue({}) },
        hostedFields: { create: created.hostedFieldsCreate },
        dataCollector: { create: vi.fn().mockResolvedValue({ deviceData: '{"device_session_id":"abc"}' }) },
        threeDSecure: { create: created.threeDSecureCreate },
        paypalCheckout: { create: created.paypalCheckoutCreate },
    };
    return created;
}

/** A storefront context double: phrases are the sources, scripts load at once. */
function makeContext() {
    return {
        apiVersion: '1.0-beta',
        t: (source, params) => String(source).replace(/\{(\w+)\}/g, (match, name) => (params?.[name] ?? match)),
        storefront: vi.fn(),
        notify: vi.fn(),
        redirect: vi.fn(),
        cspNonce: 'page-nonce',
        loadScript: vi.fn(async (url) => {
            if (url.startsWith('https://www.paypal.com/sdk/js')) window.hyperionBraintreePaypal = sdk.paypalSdk;
        }),
    };
}

async function settle(rounds = 8) {
    for (let i = 0; i < rounds; i++) await new Promise((resolve) => setTimeout(resolve, 0));
}

async function create(options, context = makeContext()) {
    const element = document.createElement('hyperion-vault-add-braintree');
    element.context = context;
    element.options = Object.freeze(options);
    const events = [];
    for (const name of ['ready', 'added', 'error']) {
        element.addEventListener(`hyperion-vault:${name}`, () => events.push(name));
    }
    document.body.appendChild(element);
    await element.updateComplete;
    await settle();
    return { element, context, events };
}

function respond(status, body = '') {
    return new Response(body, { status, headers: { 'Content-Type': 'application/json' } });
}

function alertText(element) {
    return element.querySelector('[role="alert"]').textContent.trim();
}

function statusText(element) {
    return element.querySelector('[role="status"]').textContent.trim();
}

function save(element) {
    element.querySelector('[data-hyperion-vault-save]').click();
}

describe('hyperion-vault-add-braintree', () => {
    let fetchSpy;
    let errorSpy;

    beforeEach(() => {
        sdk = installSdk();
        fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond(200, 'true'));
        errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
        resetBraintreeClientsForTests();
        resetPaypalSdkParamsForTests();
        resetScripts();
        delete window.braintree;
        delete window.hyperionBraintreePaypal;
        delete window.paypal;
    });

    test('is registered and declares the extension API major', () => {
        expect(customElements.get('hyperion-vault-add-braintree')).toBe(HyperionVaultAddBraintree);
        expect(HyperionVaultAddBraintree.hyperionApi).toBe('1');
    });

    test('nothing of the gateway loads before the shopper opens the form through the host', async () => {
        const append = document.head.appendChild.bind(document.head);
        const scripts = [];
        vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
            if (!(node instanceof HTMLScriptElement)) return append(node);
            scripts.push(node.src);
            setTimeout(() => node.onload?.(new Event('load')), 0);
            return node;
        });
        const entry = {
            id: 'braintree_card', method: 'braintree', label: 'Add a card', url: null,
            tag: 'hyperion-vault-add-braintree', moduleUrl: null, builtin: 'hyperion-vault-add-braintree',
            apiVersion: '1', sortOrder: 10, options: cardOptions(), phrases: {},
        };
        const holder = document.createElement('div');
        holder.innerHTML = '<hyperion-vault-add base-url="/" error-message="The form could not be loaded.">'
            + '<button type="button" data-hyperion-vault-open aria-expanded="false" aria-controls="m1">Add a card</button>'
            + '<p data-hyperion-vault-error role="alert"></p><div id="m1" data-hyperion-vault-mount hidden></div>'
            + '</hyperion-vault-add>';
        const host = holder.firstElementChild;
        host.setAttribute('data-hyperion-vault', JSON.stringify(entry));
        document.body.appendChild(holder);
        await settle();
        expect(scripts).toEqual([]);
        expect(sdk.hostedFieldsCreate).not.toHaveBeenCalled();
        expect(fetchSpy).not.toHaveBeenCalled();

        const button = host.querySelector('[data-hyperion-vault-open]');
        button.click();
        await settle(20);
        const element = host.querySelector('hyperion-vault-add-braintree');
        expect(element).not.toBeNull();
        expect(button.getAttribute('aria-expanded')).toBe('true');
        expect(scripts.some((src) => src.endsWith('/hosted-fields.min.js'))).toBe(true);
        expect(sdk.hostedFieldsCreate).toHaveBeenCalledTimes(1);
        // The focus goes to the first field of the form: the billing address.
        expect(document.activeElement).toBe(element.querySelector('[data-hyperion-vault-address]'));

        // Escape closes the form, tears the fields down and gives the focus back.
        const focus = vi.spyOn(button, 'focus');
        element.querySelector('[data-hyperion-vault-address]')
            .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        await settle();
        expect(element.isConnected).toBe(false);
        expect(sdk.hostedFields.teardown).toHaveBeenCalledTimes(1);
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(button.getAttribute('aria-expanded')).toBe('false');

        // Reopening starts clean: a new element, new fields.
        button.click();
        await settle(20);
        const again = host.querySelector('hyperion-vault-add-braintree');
        expect(again).not.toBe(element);
        expect(sdk.hostedFieldsCreate).toHaveBeenCalledTimes(2);
        expect(alertText(again)).toBe('');
    });

    describe('card', () => {
        test('reports ready, then mounts named hosted fields in boxes of fixed height', async () => {
            const { element, events } = await create(cardOptions());
            expect(events).toEqual(['ready']);
            const [options] = sdk.hostedFieldsCreate.mock.calls[0];
            expect(Object.keys(options.fields)).toEqual(['number', 'expirationDate', 'cvv']);
            for (const name of ['number', 'expirationDate', 'cvv']) {
                const box = element.querySelector(`[data-hosted-field="${name}"]`);
                expect(options.fields[name].container).toBe(box);
                expect(box.className).toContain('h-[42px]');
                expect(box.getAttribute('role')).toBe('group');
                const label = element.querySelector(`#${box.getAttribute('aria-labelledby')}`);
                expect(label.textContent).toContain(options.fields[name].internalLabel);
                expect(options.fields[name].iframeTitle).toBe(options.fields[name].internalLabel);
            }
            expect(statusText(element)).toBe('');
        });

        test('the live lines exist empty from the first render, before any sentence', async () => {
            const element = document.createElement('hyperion-vault-add-braintree');
            element.context = makeContext();
            element.options = Object.freeze(cardOptions());
            document.body.appendChild(element);
            await element.updateComplete;
            const status = element.querySelector('[role="status"]');
            const alert = element.querySelector('[role="alert"]');
            expect(status.textContent).toBe('');
            expect(alert.textContent).toBe('');
            expect(status.className).toBe('sr-only');
            await element.updateComplete;
            // The loading sentence is written into the same line.
            expect(element.querySelector('[role="status"]')).toBe(status);
            expect(status.textContent).toBe(PHRASES.cardLoading);
            await settle();
            expect(element.querySelector('[role="status"]')).toBe(status);
            expect(status.textContent).toBe('');
        });

        test('the default billing address is chosen and Save sends the exact requests', async () => {
            const { element, events } = await create(cardOptions());
            const select = element.querySelector('[data-hyperion-vault-address]');
            expect(select.value).toBe('1');
            expect(element.querySelector('[data-hyperion-vault-new-address]').getAttribute('href'))
                .toBe(`${location.origin}/customer/address/new/`);

            save(element);
            await settle();
            expect(sdk.hostedFields.tokenize).toHaveBeenCalledWith({
                vault: true,
                billingAddress: {
                    firstName: 'Veronica',
                    lastName: 'Costello',
                    streetAddress: '6146 Honey Bluff Parkway',
                    extendedAddress: 'Suite 2',
                    locality: 'Calder',
                    region: 'MI',
                    postalCode: '49628-7978',
                    countryCodeAlpha2: 'US',
                },
            });
            expect(sdk.threeDSecureCreate).not.toHaveBeenCalled();
            expect(fetchSpy).toHaveBeenCalledTimes(1);
            const [url, init] = fetchSpy.mock.calls[0];
            expect(url).toBe(VAULT_URL);
            expect(init.method).toBe('POST');
            expect(init.credentials).toBe('same-origin');
            expect(init.headers).toEqual({
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
            });
            expect(init.body).toBe('{"payment":{"payment_method_code":"braintree","payment_method_nonce":"card-nonce","device_data":"{\\"device_session_id\\":\\"abc\\"}"}}');
            expect(init.signal).toBeInstanceOf(AbortSignal);
            expect(events).toEqual(['ready', 'added']);
        });

        test('another chosen address goes into the tokenization; no device data leaves it out of the body', async () => {
            window.braintree.dataCollector.create = vi.fn().mockRejectedValue(new Error('collector down'));
            const { element } = await create(cardOptions());
            const select = element.querySelector('[data-hyperion-vault-address]');
            select.value = '2';
            select.dispatchEvent(new Event('change'));
            save(element);
            await settle();
            expect(sdk.hostedFields.tokenize.mock.calls[0][0].billingAddress).toEqual({
                firstName: 'Veronica',
                lastName: 'Costello',
                streetAddress: '1 Office Road',
                locality: 'Detroit',
                region: 'MI',
                postalCode: '48201',
                countryCodeAlpha2: 'US',
            });
            expect(fetchSpy.mock.calls[0][1].body).toBe('{"payment":{"payment_method_code":"braintree","payment_method_nonce":"card-nonce"}}');
        });

        test('3D Secure runs with the card add parameters and its nonce is stored', async () => {
            const threeDSecure = {
                enabled: true, challengeRequested: false, thresholdAmount: 50, specificCountries: ['IT'],
                useCvvVault: false, ipAddress: '203.0.113.7',
            };
            const { element, events } = await create(cardOptions({ threeDSecure }));
            save(element);
            await settle();
            const [options] = sdk.threeDSecure.verifyCard.mock.calls[0];
            const { onLookupComplete, ...rest } = options;
            expect(rest).toEqual({
                amount: '0.00',
                nonce: 'card-nonce',
                bin: '411111',
                collectDeviceData: true,
                cardAddChallengeRequested: true,
                vault: true,
                additionalInformation: { ipAddress: '203.0.113.7' },
            });
            expect(typeof onLookupComplete).toBe('function');
            expect(sdk.threeDSecureCreate).toHaveBeenCalledWith({ client: {}, version: 2 });
            expect(JSON.parse(fetchSpy.mock.calls[0][1].body).payment.payment_method_nonce).toBe('3ds-nonce');
            expect(sdk.threeDSecure.teardown).toHaveBeenCalled();
            expect(events).toEqual(['ready', 'added']);
        });

        test('a refused authentication stores nothing and says so', async () => {
            sdk.threeDSecure.verifyCard.mockResolvedValue({ nonce: 'x', liabilityShifted: false, liabilityShiftPossible: true });
            const { element, events } = await create(cardOptions({ threeDSecure: { enabled: true, ipAddress: '' } }));
            save(element);
            await settle();
            expect(fetchSpy).not.toHaveBeenCalled();
            expect(alertText(element)).toBe(PHRASES.verifyFailed);
            expect(events).toEqual(['ready']);
            expect(element.querySelector('[data-hyperion-vault-save]').hasAttribute('aria-disabled')).toBe(false);
            expect(errorSpy).not.toHaveBeenCalled();
        });

        test('a canceled authentication stores nothing, says so and gives the focus its window took back to Save', async () => {
            sdk.threeDSecure.verifyCard.mockImplementation(async () => {
                document.activeElement?.blur();
                throw Object.assign(new Error('closed'), { code: 'THREEDS_CARDINAL_SDK_CANCELED' });
            });
            const { element } = await create(cardOptions({ threeDSecure: { enabled: true, ipAddress: '' } }));
            save(element);
            await settle();
            expect(document.activeElement).toBe(element.querySelector('[data-hyperion-vault-save]'));
            expect(fetchSpy).not.toHaveBeenCalled();
            expect(alertText(element)).toBe(PHRASES.verifyCanceled);
            expect(errorSpy).not.toHaveBeenCalled();
        });

        test('a second press while a save runs is ignored, the busy button keeps the focus', async () => {
            let finish;
            sdk.hostedFields.tokenize.mockReturnValue(new Promise((resolve) => {
                finish = resolve;
            }));
            const { element } = await create(cardOptions());
            const button = element.querySelector('[data-hyperion-vault-save]');
            button.focus();
            save(element);
            await element.updateComplete;
            expect(button.getAttribute('aria-disabled')).toBe('true');
            expect(button.getAttribute('aria-busy')).toBe('true');
            expect(button.disabled).toBe(false);
            expect(statusText(element)).toBe(PHRASES.cardSaving);
            save(element);
            element.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
            sdk.handlers.inputSubmitRequest();
            expect(sdk.hostedFields.tokenize).toHaveBeenCalledTimes(1);
            expect(document.activeElement).toBe(button);
            finish({ nonce: 'card-nonce', details: { bin: '411111' } });
            await settle();
            expect(fetchSpy).toHaveBeenCalledTimes(1);
        });

        test('empty fields are marked and explained, nothing is logged', async () => {
            sdk.hostedFields.tokenize.mockRejectedValue(Object.assign(new Error('empty'), { code: 'HOSTED_FIELDS_FIELDS_EMPTY' }));
            const { element } = await create(cardOptions());
            save(element);
            await settle();
            expect(alertText(element)).toBe('Enter your card details to continue.');
            for (const name of ['number', 'expirationDate', 'cvv']) {
                const box = element.querySelector(`[data-hosted-field="${name}"]`);
                expect(box.className).toContain('border-error');
                const error = element.querySelector(`#${box.getAttribute('aria-describedby')}`);
                expect(error.textContent.trim()).not.toBe('');
            }
            expect(fetchSpy).not.toHaveBeenCalled();
            expect(errorSpy).not.toHaveBeenCalled();
        });

        test('the input inside each frame gets the error state and its sentence, and loses both when it is fine', async () => {
            const { element } = await create(cardOptions());
            expect(sdk.hostedFields.setMessage).not.toHaveBeenCalled();
            const field = { isValid: false, isPotentiallyValid: false, isEmpty: false };
            sdk.handlers.validityChange({ emittedBy: 'cvv', fields: { cvv: field } });
            await element.updateComplete;
            const shown = element.querySelector(`#${element.querySelector('[data-hosted-field="cvv"]').getAttribute('aria-describedby')}`);
            expect(sdk.hostedFields.setAttribute).toHaveBeenCalledWith({ field: 'cvv', attribute: 'aria-invalid', value: 'true' });
            expect(sdk.hostedFields.setMessage.mock.calls).toEqual([[{ field: 'cvv', message: shown.textContent.trim() }]]);

            sdk.handlers.validityChange({ emittedBy: 'cvv', fields: { cvv: { ...field, isValid: true } } });
            await element.updateComplete;
            expect(sdk.hostedFields.removeAttribute).toHaveBeenCalledWith({ field: 'cvv', attribute: 'aria-invalid' });
            expect(sdk.hostedFields.setMessage).toHaveBeenLastCalledWith({ field: 'cvv', message: '' });
        });

        test('a brand the store does not take is refused before tokenization', async () => {
            const { element } = await create(cardOptions());
            sdk.handlers.cardTypeChange({ cards: [{ type: 'american-express', niceType: 'American Express' }] });
            await element.updateComplete;
            expect(element.querySelector('[data-card-brand]').textContent).toBe('American Express');
            save(element);
            await settle();
            expect(sdk.hostedFields.tokenize).not.toHaveBeenCalled();
            expect(alertText(element)).toBe('American Express cards are not accepted. Please use another card.');
        });

        test('the same failure twice leaves its line empty for a moment, so a reader speaks it again', async () => {
        sdk.hostedFields.tokenize.mockRejectedValue(Object.assign(new Error('empty'), { code: 'HOSTED_FIELDS_FIELDS_EMPTY' }));
        const { element } = await create(cardOptions());
        save(element);
        await settle();
        const alert = element.querySelector('[role="alert"]');
        const seen = [];
        const observer = new MutationObserver(() => seen.push(alert.textContent));
        observer.observe(alert, { childList: true, characterData: true, subtree: true });
        save(element);
        await new Promise((resolve) => setTimeout(resolve, 150));
        await element.updateComplete;
        observer.disconnect();
        expect(element.querySelector('[role="alert"]')).toBe(alert);
        expect(seen).toContain('');
        expect(alert.textContent).toBe('Enter your card details to continue.');
    });

    test('a sentence written again before the line was rendered empty is still emptied first', async () => {
        const { element } = await create(cardOptions());
        element._say('alert', 'Once.');
        await element.updateComplete;
        element._say('alert', '');
        element._say('alert', 'Once.');
        await element.updateComplete;
        expect(element.querySelector('[role="alert"]').textContent).toBe('');
        await new Promise((resolve) => setTimeout(resolve, 150));
        await element.updateComplete;
        expect(element.querySelector('[role="alert"]').textContent).toBe('Once.');
    });

    test('an expired session asks to sign in again; a failed answer never shows its body or status', async () => {
            fetchSpy.mockResolvedValueOnce(respond(401, '{"message":"The consumer isn\'t authorized to access %resources."}'));
            const { element, events } = await create(cardOptions());
            save(element);
            await settle();
            expect(alertText(element)).toBe(PHRASES.sessionExpired);

            fetchSpy.mockResolvedValueOnce(respond(500, '<html><body>Fatal error: gateway said no</body></html>'));
            save(element);
            await settle();
            await new Promise((resolve) => setTimeout(resolve, 150));
            expect(alertText(element)).toBe(PHRASES.saveFailed);
            expect(element.textContent).not.toContain('gateway said no');
            expect(element.textContent).not.toContain('500');
            expect(events).toEqual(['ready']);
        });

        test('the save request has a time limit', async () => {
            fetchSpy.mockImplementation((url, init) => new Promise((resolve, reject) => {
                init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
            }));
            const { element, events } = await create(cardOptions());
            vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
            save(element);
            await vi.advanceTimersByTimeAsync(SAVE_TIMEOUT_MS - 1);
            expect(alertText(element)).toBe('');
            await vi.advanceTimersByTimeAsync(2);
            vi.useRealTimers();
            await settle();
            expect(alertText(element)).toBe(PHRASES.saveFailed);
            expect(element.querySelector('[data-hyperion-vault-save]').hasAttribute('aria-busy')).toBe(false);
            expect(events).toEqual(['ready']);
        });

        test('without a saved address: a sentence and the link, no Save, nothing loaded', async () => {
            const { element, events } = await create(cardOptions({ addresses: [] }));
            expect(events).toEqual(['ready']);
            expect(element.querySelector('[data-hyperion-vault-no-address]').textContent).toBe(PHRASES.noAddress);
            expect(element.querySelector('[data-hyperion-vault-new-address]')).not.toBeNull();
            expect(element.querySelector('[data-hyperion-vault-save]')).toBeNull();
            expect(window.braintree.client.create).not.toHaveBeenCalled();
            expect(sdk.hostedFieldsCreate).not.toHaveBeenCalled();
        });

        test('a link to another origin is not printed', async () => {
            const { element } = await create(cardOptions({ newAddressUrl: 'javascript:alert(1)' }));
            expect(element.querySelector('[data-hyperion-vault-new-address]')).toBeNull();
        });

        test('fields that cannot load say so and offer another try', async () => {
            sdk.hostedFieldsCreate.mockRejectedValueOnce(new Error('frames blocked'));
            const { element } = await create(cardOptions());
            expect(alertText(element)).toBe(PHRASES.cardLoadFailed);
            expect(element.querySelector('[data-hyperion-vault-save]')).toBeNull();
            element.querySelector('[data-hyperion-vault-retry]').click();
            await settle();
            expect(sdk.hostedFieldsCreate).toHaveBeenCalledTimes(2);
            expect(alertText(element)).toBe('');
            expect(element.querySelector('[data-hyperion-vault-save]')).not.toBeNull();
        });

        test('removal tears the fields down and drops a save in flight', async () => {
            let finish;
            sdk.hostedFields.tokenize.mockReturnValue(new Promise((resolve) => {
                finish = resolve;
            }));
            const { element, events } = await create(cardOptions());
            save(element);
            element.remove();
            await settle();
            expect(sdk.hostedFields.teardown).toHaveBeenCalledTimes(1);
            finish({ nonce: 'card-nonce', details: { bin: '411111' } });
            await settle();
            expect(fetchSpy).not.toHaveBeenCalled();
            expect(events).toEqual(['ready']);
        });

        test('options it cannot use report an error instead of ready', async () => {
            const { events } = await create(cardOptions({ vaultUrl: 'https://evil.example/rest/V1/vault' }));
            expect(events).toEqual(['error']);
            expect(window.braintree.client.create).not.toHaveBeenCalled();
        });
    });

    describe('paypal', () => {
        test('loads the PayPal SDK in its own namespace with the vault parameters, never touching window.paypal', async () => {
            const other = { Buttons: vi.fn() };
            window.paypal = other;
            const { element, context, events } = await create(paypalOptions());
            expect(events).toEqual(['ready']);
            const call = context.loadScript.mock.calls.find(([url]) => url.startsWith('https://www.paypal.com/'));
            const url = new URL(call[0]);
            expect(Object.fromEntries(url.searchParams)).toEqual({
                'client-id': 'paypal-client-id',
                components: 'buttons',
                vault: 'true',
                intent: 'tokenize',
                locale: 'en_US',
            });
            expect(call[1]).toEqual({ 'data-namespace': 'hyperionBraintreePaypal', 'data-csp-nonce': 'page-nonce' });
            expect(window.paypal).toBe(other);
            expect(other.Buttons).not.toHaveBeenCalled();
            expect(sdk.paypalSdk.Buttons).toHaveBeenCalledTimes(1);
            const box = element.querySelector('[data-hyperion-vault-paypal-button]');
            expect(box.className).toContain('min-h-[45px]');
            expect(sdk.button.render).toHaveBeenCalledWith(box);
            expect(sdk.paypalSdk.Buttons.mock.calls[0][0].style).toEqual({ height: 45 });
            expect(statusText(element)).toBe('');
        });

        test('the billing agreement and the stored account are the exact requests', async () => {
            const { element, events } = await create(paypalOptions());
            const options = sdk.paypalSdk.Buttons.mock.calls[0][0];
            expect(options.fundingSource).toBe('paypal');
            await expect(options.createBillingAgreement()).resolves.toBe('billing-token');
            expect(sdk.checkout.createPayment).toHaveBeenCalledWith({
                flow: 'vault',
                enableShippingAddress: false,
                shippingAddressEditable: false,
                amount: '0',
                currency: 'USD',
                locale: 'en_US',
            });
            const approval = { billingToken: 'BA-1', payerID: 'P-1' };
            await options.onApprove(approval);
            await settle();
            expect(sdk.checkout.tokenizePayment).toHaveBeenCalledWith(approval);
            const [url, init] = fetchSpy.mock.calls[0];
            expect(url).toBe(VAULT_URL);
            expect(init.headers['X-Requested-With']).toBe('XMLHttpRequest');
            expect(init.body).toBe('{"payment":{"payment_method_code":"braintree_paypal","payment_method_nonce":"paypal-nonce","device_data":"{\\"device_session_id\\":\\"abc\\"}"}}');
            expect(window.braintree.dataCollector.create).toHaveBeenCalledWith({ client: {}, paypal: true });
            expect(events).toEqual(['ready', 'added']);
            expect(element.isConnected).toBe(true);
        });

        test('a closed PayPal window is a quiet status note', async () => {
            const { element, events } = await create(paypalOptions());
            sdk.paypalSdk.Buttons.mock.calls[0][0].onCancel({});
            await element.updateComplete;
            expect(statusText(element)).toBe(PHRASES.paypalCanceled);
            expect(alertText(element)).toBe('');
            expect(errorSpy).not.toHaveBeenCalled();
            expect(fetchSpy).not.toHaveBeenCalled();
            expect(events).toEqual(['ready']);
        });

        test('a second approval while one is stored is ignored, and the button refuses to open', async () => {
            let finish;
            fetchSpy.mockReturnValue(new Promise((resolve) => {
                finish = resolve;
            }));
            await create(paypalOptions());
            const options = sdk.paypalSdk.Buttons.mock.calls[0][0];
            void options.onApprove({ billingToken: 'BA-1' });
            await settle();
            await options.onApprove({ billingToken: 'BA-2' });
            const actions = { resolve: vi.fn(), reject: vi.fn() };
            options.onClick({}, actions);
            expect(actions.reject).toHaveBeenCalled();
            expect(sdk.checkout.tokenizePayment).toHaveBeenCalledTimes(1);
            finish(respond(200, 'true'));
            await settle();
            expect(fetchSpy).toHaveBeenCalledTimes(1);
        });

        test('a refused save says so without the server text', async () => {
            fetchSpy.mockResolvedValueOnce(respond(400, '{"message":"Failed to save Payment Details to vault"}'));
            const { element, events } = await create(paypalOptions());
            await sdk.paypalSdk.Buttons.mock.calls[0][0].onApprove({ billingToken: 'BA-1' });
            await settle();
            expect(alertText(element)).toBe(PHRASES.saveFailed);
            expect(element.textContent).not.toContain('Failed to save');
            expect(events).toEqual(['ready']);
        });

        test('removal closes the button and tears the PayPal component down', async () => {
            const { element } = await create(paypalOptions());
            element.remove();
            await settle();
            expect(sdk.button.close).toHaveBeenCalledTimes(1);
            expect(sdk.checkout.teardown).toHaveBeenCalledTimes(1);
        });
    });

    test('helpers: the SDK URL drops a malformed locale, the tokenization address drops empty values', () => {
        expect(paypalVaultSdkUrl('id', 'english')).toBe('https://www.paypal.com/sdk/js?client-id=id&components=buttons&vault=true&intent=tokenize');
        expect(tokenizeBillingAddress({ firstname: 'A', lastname: 'B', street: ['1 Road'], city: 'C', postcode: '', region_code: '', country_id: 'IT' }))
            .toEqual({ firstName: 'A', lastName: 'B', streetAddress: '1 Road', locality: 'C', countryCodeAlpha2: 'IT' });
    });
});
