// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-braintree-googlepay-express -- Google Pay through Braintree in an
// express slot: nothing before engagement, isReadyToPay, the sheet request,
// address callbacks, 3D Secure for a card that is not network tokenized,
// the review form, quiet cancel and teardown.

import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import '../hyperion-braintree-googlepay-express.js';
import { HyperionBraintreeGooglepayExpress, PHRASES } from '../braintree-googlepay-express.js';
import { createExpressContext } from '../../lib/express-context.js';
import { resetBraintreeExpressForTests } from '../../lib/braintree-express.js';
import { resetScripts } from '../../lib/paypal-sdk.js';
import { resetBraintreeClientsForTests } from '@magentofullstackdev/hyperion-shared/payments/braintree/client';

const ORIGIN = location.origin;
const REST = `${ORIGIN}/rest/default/`;

const CART = {
    cartId: 'masked123',
    maskedId: 'masked123',
    isGuest: true,
    isVirtual: false,
    itemsCount: 1,
    display: { currency: 'USD', grandTotal: 45 },
    base: { currency: 'USD', grandTotal: 45 },
};

const TOTALS = {
    base_grand_total: 45,
    base_currency_code: 'USD',
    quote_currency_code: 'USD',
    base_tax_amount: 0,
    base_shipping_amount: 5,
    items: [{ name: 'Fusion Backpack', base_price: 40, qty: 1 }],
};

const SHIPPING = {
    name: 'Veronica Costello',
    address1: '6146 Honey Bluff Parkway',
    address2: '',
    address3: '',
    locality: 'Calder',
    administrativeArea: 'MI',
    postalCode: '49628',
    countryCode: 'US',
    phoneNumber: '+1 555-229-3326',
};

const BILLING = { ...SHIPPING, address1: '1 Office Road', locality: 'Detroit', postalCode: '48201' };

const PAYMENT_DATA = {
    apiVersion: 2,
    apiVersionMinor: 0,
    email: 'roni_cost@example.com',
    shippingAddress: SHIPPING,
    paymentMethodData: { type: 'CARD', info: { billingAddress: BILLING }, tokenizationData: { type: 'PAYMENT_GATEWAY', token: '{}' } },
};

function options(overrides = {}) {
    return {
        environment: 'TEST',
        currency: 'USD',
        countryCode: 'US',
        merchantId: 'BCR2',
        merchantName: 'Luma',
        cardTypes: ['VISA', 'MASTERCARD'],
        buttonColor: 'black',
        buttonType: 'buy',
        skipReview: false,
        reviewUrl: `${ORIGIN}/braintree/googlepay/review/`,
        successUrl: `${ORIGIN}/checkout/onepage/success/`,
        restUrl: REST,
        graphqlUrl: `${ORIGIN}/graphql`,
        storeCode: 'default',
        threeDSecure: null,
        requireLogin: false,
        loginUrl: `${ORIGIN}/customer/account/login/`,
        priceIncludesTax: false,
        ...overrides,
    };
}

let sdk;
let routes;
let fetchSpy;

function respond(status, body) {
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}

function installSdk() {
    const state = { clients: [], ready: true, parsed: { nonce: 'gp-nonce', details: { bin: '411111', isNetworkTokenized: false } } };
    const instance = {
        createPaymentDataRequest: vi.fn((overrides = {}) => ({
            apiVersion: 2,
            apiVersionMinor: 0,
            allowedPaymentMethods: [{ type: 'CARD', parameters: {}, tokenizationSpecification: { type: 'PAYMENT_GATEWAY' } }],
            ...overrides,
        })),
        parseResponse: vi.fn(async () => state.parsed),
        teardown: vi.fn().mockResolvedValue(undefined),
    };
    const threeDSecure = {
        verifyCard: vi.fn().mockResolvedValue({ nonce: '3ds-nonce', liabilityShifted: true, liabilityShiftPossible: true }),
        teardown: vi.fn().mockResolvedValue(undefined),
    };
    class PaymentsClient {
        constructor(config) {
            this.config = config;
            this.isReadyToPay = vi.fn(async () => ({ result: state.ready }));
            this.createButton = vi.fn((buttonOptions) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.id = 'gpay-button-online-api-id';
                button.addEventListener('click', (event) => buttonOptions.onClick(event));
                this.buttonOptions = buttonOptions;
                return button;
            });
            this.loadPaymentData = vi.fn(async () => {
                if (state.cancel) throw { statusCode: 'CANCELED' };
                const result = await this.config.paymentDataCallbacks.onPaymentAuthorized(PAYMENT_DATA);
                state.authorizedResult = result;
                return PAYMENT_DATA;
            });
            state.clients.push(this);
        }
    }
    window.braintree = {
        client: { create: vi.fn().mockResolvedValue({}) },
        dataCollector: { create: vi.fn().mockResolvedValue({ deviceData: '{"device_session_id":"abc"}' }) },
        googlePayment: { create: vi.fn().mockResolvedValue(instance) },
        threeDSecure: { create: vi.fn().mockResolvedValue(threeDSecure) },
    };
    return { state, instance, threeDSecure, PaymentsClient };
}

function makeContext(placement = 'cart') {
    const slot = document.createElement('hyperion-express-slot');
    slot.setAttribute('placement', placement);
    slot.setAttribute('base-url', `${ORIGIN}/`);
    document.body.appendChild(slot);
    const real = createExpressContext(slot, { id: 'braintree_googlepay_express', phrases: {} });
    let engage;
    const engaged = new Promise((resolve) => {
        engage = resolve;
    });
    const context = {
        apiVersion: real.apiVersion,
        placement,
        t: real.t,
        storefront: real.storefront,
        getCart: real.getCart,
        addCurrentProductToCart: vi.fn(),
        notify: vi.fn(),
        redirect: vi.fn(),
        cspNonce: 'page-nonce',
        whenWanted: () => Promise.resolve(),
        whenEngaged: () => engaged,
        whenPageIdle: () => Promise.resolve(),
        loadScript: vi.fn(async (url) => {
            if (url === 'https://pay.google.com/gp/p/js/pay.js') {
                window.google = { payments: { api: { PaymentsClient: sdk.PaymentsClient } } };
            }
        }),
    };
    return { slot, context, engage };
}

async function settle(rounds = 12) {
    for (let i = 0; i < rounds; i++) await new Promise((resolve) => setTimeout(resolve, 0));
}

async function mount({ placement = 'cart', opts = options(), engaged = true } = {}) {
    const { slot, context, engage } = makeContext(placement);
    const element = document.createElement('hyperion-braintree-googlepay-express');
    element.context = context;
    element.options = Object.freeze(opts);
    element.placement = placement;
    const events = [];
    for (const name of ['ready', 'unavailable', 'error']) {
        element.addEventListener(`hyperion-express:${name}`, (event) => events.push({ name, detail: event.detail }));
    }
    slot.appendChild(element);
    await element.updateComplete;
    if (engaged) engage();
    await settle();
    return { slot, element, context, events, engage };
}

function requestsTo(path) {
    return fetchSpy.mock.calls.filter(([url]) => String(url).includes(path));
}

function client() {
    return sdk.state.clients.at(-1);
}

async function press(element) {
    element.querySelector('[data-hyperion-braintree-googlepay-button] button').click();
    await settle(20);
}

describe('hyperion-braintree-googlepay-express', () => {
    let submitSpy;

    beforeEach(() => {
        sdk = installSdk();
        routes = {
            graphql: () => respond(200, { data: { createBraintreeClientToken: 'client-token' } }),
            'hyperion/cart/summary': () => respond(200, CART),
            'guest-carts/masked123/totals-information': () => respond(200, { ...TOTALS, base_grand_total: 50 }),
            'guest-carts/masked123/totals': () => respond(200, TOTALS),
            'guest-carts/masked123/estimate-shipping-methods': () => respond(200, [
                { carrier_code: 'flatrate', method_code: 'flatrate', method_title: 'Fixed', carrier_title: 'Flat Rate', price_incl_tax: 5, available: true },
            ]),
            'V1/directory/countries/US': () => respond(200, { available_regions: [{ id: 33, code: 'MI', name: 'Michigan' }] }),
        };
        fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
            const key = Object.keys(routes).find((path) => String(url).includes(path));
            return key ? routes[key]() : respond(404, { message: 'not found' });
        });
        vi.spyOn(console, 'error').mockImplementation(() => {});
        submitSpy = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
        document.cookie = 'form_key=KEY123; path=/';
        document.documentElement.lang = 'en';
    });

    afterEach(() => {
        vi.restoreAllMocks();
        resetBraintreeClientsForTests();
        resetBraintreeExpressForTests();
        resetScripts();
        document.body.replaceChildren();
        delete window.braintree;
        delete window.google;
    });

    test('is registered and declares the extension API major', () => {
        expect(customElements.get('hyperion-braintree-googlepay-express')).toBe(HyperionBraintreeGooglepayExpress);
        expect(HyperionBraintreeGooglepayExpress.hyperionApi).toBe('1');
    });

    test('makes no request and loads no script before the shopper engages', async () => {
        const { context, engage, events, element } = await mount({ engaged: false });
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(context.loadScript).not.toHaveBeenCalled();
        expect(element.querySelector('[role="status"]').textContent).toBe('');
        engage();
        await settle();
        expect(requestsTo('graphql')).toHaveLength(1);
        expect(context.loadScript.mock.calls.map(([url]) => url)).toEqual(expect.arrayContaining([
            'https://pay.google.com/gp/p/js/pay.js',
            expect.stringMatching(/\/google-payment\.min\.js$/),
        ]));
        expect(events.map((event) => event.name)).toEqual(['ready']);
    });

    test('renders Google\'s button in the named 45 px box once Google Pay is ready', async () => {
        const { element } = await mount();
        expect(client().config.environment).toBe('TEST');
        expect(client().isReadyToPay).toHaveBeenCalledWith({
            apiVersion: 2,
            apiVersionMinor: 0,
            allowedPaymentMethods: sdk.instance.createPaymentDataRequest().allowedPaymentMethods,
        });
        expect(client().buttonOptions).toMatchObject({ buttonColor: 'black', buttonType: 'buy', buttonSizeMode: 'fill', buttonLocale: 'en' });
        const group = element.querySelector('[role="group"]');
        expect(group.getAttribute('aria-label')).toBe(PHRASES.name);
        expect(group.classList.contains('h-[45px]')).toBe(true);
    });

    test('isReadyToPay false leaves the button unavailable', async () => {
        sdk.state.ready = false;
        const { element, events } = await mount();
        expect(events.map((event) => event.name)).toEqual(['unavailable']);
        expect(client().createButton).not.toHaveBeenCalled();
        expect(element.querySelector('[data-hyperion-braintree-googlepay-button] button')).toBeNull();
    });

    test('the button is styled in the root it lives in and carries no id', async () => {
        const { element } = await mount();
        // Google writes its style sheet into the root it is given: the mini cart is a shadow root.
        expect(client().buttonOptions.buttonRootNode).toBe(element.getRootNode());
        expect(element.querySelector('[data-hyperion-braintree-googlepay-button] button').hasAttribute('id')).toBe(false);
    });

    test('a press opens the sheet with the cart totals and the shipping callbacks', async () => {
        const { element } = await mount();
        await press(element);
        expect(requestsTo('hyperion/cart/summary')).toHaveLength(1);
        expect(requestsTo(`${REST}V1/guest-carts/masked123/totals`)).not.toHaveLength(0);
        const request = client().loadPaymentData.mock.calls[0][0];
        expect(request).toMatchObject({
            transactionInfo: {
                totalPriceStatus: 'ESTIMATED',
                totalPrice: '45.00',
                currencyCode: 'USD',
                totalPriceLabel: 'Total',
                displayItems: [
                    { type: 'LINE_ITEM', label: 'Fusion Backpack', price: '40.00' },
                    { type: 'LINE_ITEM', label: 'Shipping', price: '5.00' },
                ],
            },
            allowedPaymentMethods: [{
                type: 'CARD',
                parameters: {
                    allowedCardNetworks: ['VISA', 'MASTERCARD'],
                    billingAddressRequired: true,
                    billingAddressParameters: { format: 'FULL', phoneNumberRequired: true },
                },
            }],
            shippingAddressRequired: true,
            shippingOptionRequired: false,
            emailRequired: true,
            callbackIntents: ['PAYMENT_AUTHORIZATION', 'SHIPPING_ADDRESS'],
        });
        expect(request).not.toHaveProperty('merchantInfo');
    });

    test('the sheet gets rates and totals for the address it reports', async () => {
        const { element } = await mount({ opts: options({ skipReview: true }) });
        let update;
        client().loadPaymentData.mockImplementation(async () => {
            update = await client().config.paymentDataCallbacks.onPaymentDataChanged({
                callbackTrigger: 'INITIALIZE',
                shippingAddress: SHIPPING,
                shippingOptionData: { id: 'shipping_option_unselected' },
            });
            throw { statusCode: 'CANCELED' };
        });
        await press(element);
        expect(JSON.parse(requestsTo('estimate-shipping-methods')[0][1].body)).toEqual({
            address: { city: 'Calder', region: 'MI', country_id: 'US', postcode: '49628', save_in_address_book: 0 },
        });
        expect(JSON.parse(requestsTo('totals-information')[0][1].body)).toEqual({
            addressInformation: {
                address: { countryId: 'US', region: 'MI', regionId: 33, postcode: '49628' },
                shipping_method_code: 'flatrate',
                shipping_carrier_code: 'flatrate',
            },
        });
        expect(update.newTransactionInfo).toMatchObject({ totalPrice: '50.00', totalPriceStatus: 'FINAL', currencyCode: 'USD' });
        expect(update.newShippingOptionParameters).toEqual({
            defaultSelectedOptionId: 'flatrate_flatrate',
            shippingOptions: [{ id: 'flatrate_flatrate', label: '$5.00: Fixed', description: 'Flat Rate' }],
        });

        routes['guest-carts/masked123/estimate-shipping-methods'] = () => respond(200, []);
        client().loadPaymentData.mockImplementation(async () => {
            update = await client().config.paymentDataCallbacks.onPaymentDataChanged({ callbackTrigger: 'SHIPPING_ADDRESS', shippingAddress: SHIPPING });
            throw { statusCode: 'CANCELED' };
        });
        await press(element);
        expect(update.error).toEqual({
            reason: 'SHIPPING_ADDRESS_UNSERVICEABLE',
            message: PHRASES.noShipping,
            intent: 'SHIPPING_ADDRESS',
        });
    });

    test('a card that is not network tokenized goes through 3D Secure, then the review form', async () => {
        const threeDSecure = { enabled: true, challengeRequested: false, thresholdAmount: 0, specificCountries: [], useCvvVault: false, ipAddress: '' };
        const { element } = await mount({ opts: options({ threeDSecure }) });
        await press(element);
        expect(sdk.state.authorizedResult).toEqual({ transactionState: 'SUCCESS' });
        expect(sdk.threeDSecure.verifyCard).toHaveBeenCalledTimes(1);
        expect(sdk.threeDSecure.verifyCard.mock.calls[0][0]).toMatchObject({
            amount: '45.00',
            nonce: 'gp-nonce',
            bin: '411111',
            email: 'roni_cost@example.com',
            billingAddress: { givenName: 'Veronica', surname: 'Costello', locality: 'Detroit', region: 'MI', countryCodeAlpha2: 'US' },
        });
        expect(submitSpy).toHaveBeenCalledTimes(1);
        const form = document.querySelector('form[data-hyperion-braintree-review]');
        expect(form.action).toBe(`${ORIGIN}/braintree/googlepay/review/`);
        expect(form.elements.namedItem('form_key').value).toBe('KEY123');
        expect(JSON.parse(form.elements.namedItem('result').value)).toEqual({
            details: {
                shippingAddress: {
                    streetAddress: '6146 Honey Bluff Parkway',
                    locality: 'Calder',
                    postalCode: '49628',
                    countryCodeAlpha2: 'US',
                    email: 'roni_cost@example.com',
                    name: 'Veronica Costello',
                    telephone: '15552293326',
                    region: 'MI',
                },
                billingAddress: {
                    streetAddress: '1 Office Road',
                    locality: 'Detroit',
                    postalCode: '48201',
                    countryCodeAlpha2: 'US',
                    email: 'roni_cost@example.com',
                    name: 'Veronica Costello',
                    telephone: '15552293326',
                    region: 'MI',
                },
                name: 'Veronica Costello',
            },
            nonce: '3ds-nonce',
            isNetworkTokenized: false,
            deviceData: '{"device_session_id":"abc"}',
        });
        expect(element.querySelector('[role="status"]').textContent).toBe(PHRASES.busy);
    });

    test('a network tokenized card skips 3D Secure', async () => {
        sdk.state.parsed = { nonce: 'gp-nonce', details: { bin: '411111', isNetworkTokenized: true } };
        const threeDSecure = { enabled: true, challengeRequested: true, thresholdAmount: 0, specificCountries: [], useCvvVault: false, ipAddress: '' };
        const { element } = await mount({ opts: options({ threeDSecure }) });
        await press(element);
        expect(sdk.threeDSecure.verifyCard).not.toHaveBeenCalled();
        const result = JSON.parse(document.querySelector('form[data-hyperion-braintree-review]').elements.namedItem('result').value);
        expect(result).toMatchObject({ nonce: 'gp-nonce', isNetworkTokenized: true });
    });

    test('closing the sheet is quiet and the button works again', async () => {
        sdk.state.cancel = true;
        const { element, events } = await mount();
        await press(element);
        expect(events.filter((event) => event.name === 'error')).toEqual([]);
        expect(submitSpy).not.toHaveBeenCalled();
        expect(element.querySelector('[role="group"]').getAttribute('aria-busy')).toBe('false');
        await press(element);
        expect(client().loadPaymentData).toHaveBeenCalledTimes(2);
    });

    test('an empty cart is refused with a message and no sheet', async () => {
        routes['hyperion/cart/summary'] = () => respond(200, 'null');
        const { element, events } = await mount();
        await press(element);
        expect(client().loadPaymentData).not.toHaveBeenCalled();
        expect(events.filter((event) => event.name === 'error').map((event) => event.detail.message)).toEqual([PHRASES.emptyCart]);
    });

    test('product: missing options are refused before any request or sheet', async () => {
        document.body.insertAdjacentHTML('beforeend', '<form id="product_addtocart_form" action="/checkout/cart/add/">'
            + '<input name="product" value="1"><input name="super_attribute[93]" data-hyperion-super value=""></form>');
        const { element, context, events } = await mount({ placement: 'product' });
        await press(element);
        expect(context.addCurrentProductToCart).not.toHaveBeenCalled();
        expect(requestsTo('hyperion/cart/summary')).toHaveLength(0);
        expect(client().loadPaymentData).not.toHaveBeenCalled();
        expect(events.at(-1).detail.message).toBe(PHRASES.options);
    });

    test('product: the product is added to the cart before the sheet opens', async () => {
        document.body.insertAdjacentHTML('beforeend', '<form id="product_addtocart_form" action="/checkout/cart/add/">'
            + '<input name="product" value="1"></form>');
        const { element, context } = await mount({ placement: 'product' });
        context.addCurrentProductToCart.mockResolvedValue({ ok: true });
        sdk.state.cancel = true;
        await press(element);
        expect(context.addCurrentProductToCart).toHaveBeenCalledTimes(1);
        expect(client().loadPaymentData).toHaveBeenCalledTimes(1);
    });

    test('a guest where guest checkout is off is refused with the sign-in sentence', async () => {
        const { element, events } = await mount({ opts: options({ requireLogin: true }) });
        await press(element);
        expect(fetchSpy.mock.calls.filter(([url]) => String(url).includes('cart'))).toHaveLength(0);
        expect(events.at(-1).detail.message).toBe(PHRASES.signIn);
    });

    test('disconnecting tears the Google Pay component down', async () => {
        const { element } = await mount();
        element.remove();
        await settle();
        expect(sdk.instance.teardown).toHaveBeenCalledTimes(1);
    });
});
