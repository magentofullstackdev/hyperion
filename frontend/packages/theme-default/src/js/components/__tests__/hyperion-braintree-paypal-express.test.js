// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-braintree-paypal-express -- PayPal through Braintree in an express
// slot: nothing before engagement, the client token by GraphQL, one SDK per
// page in its own namespace, the exact lineItems / review bodies,
// the createPayment options, quiet cancel, teardown and retry.

import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import '../hyperion-braintree-paypal-express.js';
import {
    BUTTON_HEIGHT,
    HyperionBraintreePaypalExpress,
    PHRASES,
    createPaymentOptions,
    paypalExpressSdkUrl,
    reviewResult,
} from '../braintree-paypal-express.js';
import { createExpressContext } from '../../lib/express-context.js';
import { CLIENT_TOKEN_QUERY, resetBraintreeExpressForTests } from '../../lib/braintree-express.js';
import { resetScripts } from '../../lib/paypal-sdk.js';
import { resetBraintreeClientsForTests } from '@magentofullstackdev/hyperion-shared/payments/braintree/client';
import { resetPaypalSdkParamsForTests } from '@magentofullstackdev/hyperion-shared/payments/paypal-sdk-params';

const ORIGIN = location.origin;
const REST = `${ORIGIN}/rest/default/`;

const CART = {
    cartId: 'masked123',
    maskedId: 'masked123',
    isGuest: true,
    isVirtual: false,
    itemsCount: 2,
    display: { currency: 'USD', grandTotal: 99 },
    base: { currency: 'USD', grandTotal: 99 },
};

const LINES = {
    cartId: 'masked123',
    amount: '99.00',
    lineItems: [{ name: 'Fusion Backpack', kind: 'debit', quantity: '1.00', unitAmount: '59.00' }],
    amountBreakdown: { itemTotal: '59.00', shipping: '40.00' },
};

function options(overrides = {}) {
    return {
        environment: 'sandbox',
        currency: 'USD',
        locale: 'en_US',
        merchantName: 'Luma',
        countryCode: 'US',
        isGuestAllowed: true,
        requireLogin: false,
        loginUrl: `${ORIGIN}/customer/account/login/`,
        skipReview: false,
        shippingCallbackUrl: '',
        reviewUrl: `${ORIGIN}/braintree/paypal/review/`,
        successUrl: `${ORIGIN}/checkout/onepage/success/`,
        sendLineItems: true,
        contactPreference: 'NO_CONTACT_INFO',
        buyerCountry: 'US',
        restUrl: REST,
        graphqlUrl: `${ORIGIN}/graphql`,
        storeCode: 'default',
        fundings: [
            { funding: 'paypal', style: { layout: 'vertical', color: 'gold', shape: 'rect', label: 'paypal', height: 45 } },
            { funding: 'paylater', style: { layout: 'vertical', color: 'gold', shape: 'rect', label: 'paypal', height: 45 } },
        ],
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

/** The doubles of Braintree and PayPal: every script "loads" at once. */
function installSdk() {
    const buttons = [];
    const checkout = {
        getClientId: vi.fn().mockResolvedValue('paypal-client-id'),
        createPayment: vi.fn().mockResolvedValue('EC-TOKEN'),
        tokenizePayment: vi.fn().mockResolvedValue({
            nonce: 'paypal-nonce',
            type: 'PayPalAccount',
            details: {
                email: 'roni_cost@example.com',
                firstName: 'Veronica',
                lastName: 'Costello',
                payerId: 'PAYER1',
                phone: '(555) 229-3326',
                shippingAddress: {
                    recipientName: 'Veronica Costello',
                    line1: '6146 Honey Bluff Parkway',
                    line2: 'Suite 2',
                    city: 'Calder',
                    state: 'MI',
                    postalCode: '49628-7978',
                    countryCode: 'US',
                },
            },
        }),
        teardown: vi.fn().mockResolvedValue(undefined),
    };
    const paypalSdk = {
        FUNDING: { PAYPAL: 'paypal', CREDIT: 'credit', PAYLATER: 'paylater' },
        Buttons: vi.fn((config) => {
            const button = {
                config,
                isEligible: vi.fn().mockReturnValue(true),
                render: vi.fn().mockResolvedValue(undefined),
                close: vi.fn().mockResolvedValue(undefined),
            };
            buttons.push(button);
            return button;
        }),
    };
    const clientCreate = vi.fn().mockResolvedValue({});
    window.braintree = {
        client: { create: clientCreate },
        dataCollector: { create: vi.fn().mockResolvedValue({ deviceData: '{"device_session_id":"abc"}' }) },
        paypalCheckout: { create: vi.fn().mockResolvedValue(checkout) },
    };
    return { buttons, checkout, paypalSdk, clientCreate };
}

/** An express slot, its context (the real storefront members) and controllable waits. */
function makeContext(placement = 'cart') {
    const slot = document.createElement('hyperion-express-slot');
    slot.setAttribute('placement', placement);
    slot.setAttribute('base-url', `${ORIGIN}/`);
    document.body.appendChild(slot);
    const real = createExpressContext(slot, { id: 'braintree_paypal_express', phrases: {} });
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
            if (url.startsWith('https://www.paypal.com/sdk/js')) window.hyperionBraintreePaypal = sdk.paypalSdk;
        }),
    };
    return { slot, context, engage };
}

async function settle(rounds = 10) {
    for (let i = 0; i < rounds; i++) await new Promise((resolve) => setTimeout(resolve, 0));
}

async function mount({ placement = 'cart', opts = options(), engaged = true } = {}) {
    const { slot, context, engage } = makeContext(placement);
    const element = document.createElement('hyperion-braintree-paypal-express');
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

function actions() {
    return { resolve: vi.fn(() => 'resolved'), reject: vi.fn(() => 'rejected') };
}

function statusText(element) {
    return element.querySelector('[role="status"]').textContent.trim();
}

describe('hyperion-braintree-paypal-express', () => {
    let errorSpy;
    let submitSpy;

    beforeEach(() => {
        sdk = installSdk();
        routes = {
            graphql: () => respond(200, { data: { createBraintreeClientToken: 'client-token' } }),
            'hyperion/cart/summary': () => respond(200, CART),
            'V1/paypal/lineItems': () => respond(200, JSON.stringify(JSON.stringify(LINES))),
            'V1/paypal/oneClick': () => respond(200, JSON.stringify(JSON.stringify(LINES))),
        };
        fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
            const key = Object.keys(routes).find((path) => String(url).includes(path));
            return key ? routes[key]() : respond(404, { message: 'not found' });
        });
        errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        submitSpy = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
        document.cookie = 'form_key=KEY123; path=/';
    });

    afterEach(() => {
        vi.restoreAllMocks();
        resetBraintreeClientsForTests();
        resetPaypalSdkParamsForTests();
        resetBraintreeExpressForTests();
        resetScripts();
        document.body.replaceChildren();
        delete window.braintree;
        delete window.hyperionBraintreePaypal;
    });

    test('is registered and declares the extension API major', () => {
        expect(customElements.get('hyperion-braintree-paypal-express')).toBe(HyperionBraintreePaypalExpress);
        expect(HyperionBraintreePaypalExpress.hyperionApi).toBe('1');
    });

    test('makes no request and loads no script before the shopper engages', async () => {
        const { element, context, engage, events } = await mount({ engaged: false });
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(context.loadScript).not.toHaveBeenCalled();
        expect(element.querySelectorAll('[data-hyperion-braintree-paypal-funding]')).toHaveLength(2);
        expect(element.querySelector('[role="status"]').textContent).toBe('');

        engage();
        await settle();
        expect(requestsTo('graphql')).toHaveLength(1);
        expect(events.map((event) => event.name)).toEqual(['ready']);
    });

    test('asks the client token without cookies, so the answer cannot replace the session of a cart just opened', async () => {
        await mount();
        const [[url, init]] = requestsTo('graphql');
        expect(url).toBe(`${ORIGIN}/graphql`);
        expect(init.credentials).toBe('omit');
        expect(init.headers.Store).toBe('default');
        expect(init.method).toBe('POST');
        expect(init.headers['X-Requested-With']).toBe('XMLHttpRequest');
        expect(init.body).toBe(JSON.stringify({ query: CLIENT_TOKEN_QUERY }));
        expect(CLIENT_TOKEN_QUERY).toBe('mutation { createBraintreeClientToken }');
        expect(sdk.clientCreate).toHaveBeenCalledWith({ authorization: 'client-token' });
    });

    test('loads the PayPal SDK in its own namespace with the page nonce and renders one 45 px button per funding source', async () => {
        const accessed = vi.fn();
        Object.defineProperty(window, 'paypal', { configurable: true, get: accessed, set: accessed });
        const { element, context, events } = await mount();
        const sdkCalls = context.loadScript.mock.calls.filter(([url]) => url.startsWith('https://www.paypal.com/sdk/js'));
        expect(sdkCalls).toHaveLength(1);
        const [[src, attributes]] = sdkCalls;
        expect(src).toBe(paypalExpressSdkUrl('paypal-client-id', options()));
        const params = new URL(src).searchParams;
        expect(Object.fromEntries(params)).toEqual({
            components: 'buttons,funding-eligibility',
            'enable-funding': 'paylater',
            currency: 'USD',
            commit: 'false',
            locale: 'en_US',
            'buyer-country': 'US',
            intent: 'authorize',
            'client-id': 'paypal-client-id',
        });
        expect(attributes).toEqual({
            'data-page-type': 'cart',
            'data-namespace': 'hyperionBraintreePaypal',
            'data-csp-nonce': 'page-nonce',
        });
        expect(sdk.buttons.map((button) => button.config.fundingSource)).toEqual(['paypal', 'paylater']);
        expect(sdk.buttons.every((button) => button.config.style.height === BUTTON_HEIGHT)).toBe(true);
        expect(sdk.buttons[0].render).toHaveBeenCalledWith(element.querySelector('[data-hyperion-braintree-paypal-funding="paypal"]'));
        expect(element.querySelector('[role="group"]').getAttribute('aria-label')).toBe(PHRASES.name);
        expect(events.map((event) => event.name)).toEqual(['ready']);
        expect(accessed).not.toHaveBeenCalled();
        delete window.paypal;
    });

    test('cart: the click reads the cart, createOrder sends the exact lineItems body and createPayment options', async () => {
        await mount();
        const [button] = sdk.buttons;
        const click = actions();
        await expect(button.config.onClick({ fundingSource: 'paypal' }, click)).resolves.toBe('resolved');
        await expect(button.config.createOrder()).resolves.toBe('EC-TOKEN');

        const [[url, init]] = requestsTo('V1/paypal/lineItems');
        expect(url).toBe(`${REST}V1/paypal/lineItems`);
        expect(init.method).toBe('POST');
        expect(init.headers['X-Requested-With']).toBe('XMLHttpRequest');
        expect(init.body).toBe('{"method":"braintree_paypal","cartId":"masked123"}');
        expect(sdk.checkout.createPayment).toHaveBeenCalledWith({
            amount: '99.00',
            locale: 'en_US',
            currency: 'USD',
            flow: 'checkout',
            enableShippingAddress: true,
            displayName: 'Luma',
            lineItems: LINES.lineItems,
            amountBreakdown: LINES.amountBreakdown,
            contactPreference: 'NO_CONTACT_INFO',
        });
    });

    test('skip review adds the shipping callback of the cart, never for a virtual cart', () => {
        const skip = options({ skipReview: true, shippingCallbackUrl: 'https://shop.example.com/braintree/shipping/callback/', sendLineItems: false });
        expect(createPaymentOptions(skip, LINES, true)).toEqual({
            amount: '99.00',
            locale: 'en_US',
            currency: 'USD',
            flow: 'checkout',
            enableShippingAddress: true,
            displayName: 'Luma',
            shippingCallbackUrl: 'https://shop.example.com/braintree/shipping/callback/?cart_id=masked123',
            callbackEvents: ['SHIPPING_ADDRESS', 'SHIPPING_OPTIONS'],
            contactPreference: 'NO_CONTACT_INFO',
        });
        expect(createPaymentOptions(skip, LINES, false)).not.toHaveProperty('shippingCallbackUrl');
    });

    test('skip review is left out for a virtual cart', async () => {
        routes['hyperion/cart/summary'] = () => respond(200, { ...CART, isVirtual: true });
        await mount({ opts: options({ skipReview: true, shippingCallbackUrl: 'https://shop.example.com/braintree/shipping/callback/' }) });
        const [button] = sdk.buttons;
        await button.config.onClick({}, actions());
        await button.config.createOrder();
        expect(sdk.checkout.createPayment.mock.calls[0][0]).not.toHaveProperty('shippingCallbackUrl');
    });

    test('an empty cart rejects the click with a message', async () => {
        routes['hyperion/cart/summary'] = () => respond(200, 'null');
        const { events } = await mount();
        const click = actions();
        await expect(sdk.buttons[0].config.onClick({}, click)).resolves.toBe('rejected');
        expect(events.filter((event) => event.name === 'error').map((event) => event.detail.message)).toEqual([PHRASES.emptyCart]);
        expect(requestsTo('V1/paypal/lineItems')).toHaveLength(0);
    });

    test('a guest where guest checkout is off is refused with the sign-in sentence', async () => {
        const { events } = await mount({ opts: options({ requireLogin: true }) });
        const click = actions();
        expect(sdk.buttons[0].config.onClick({}, click)).toBe('rejected');
        expect(requestsTo('hyperion/cart/summary')).toHaveLength(0);
        expect(events.at(-1).detail.message).toBe(PHRASES.signIn);
    });

    test('product: missing options reject the click before PayPal opens, and nothing is posted', async () => {
        document.body.insertAdjacentHTML('beforeend', '<form id="product_addtocart_form" action="/checkout/cart/add/">'
            + '<input name="product" value="1"><input name="super_attribute[93]" data-hyperion-super value=""></form>');
        const { events } = await mount({ placement: 'product' });
        const click = actions();
        expect(sdk.buttons[0].config.onClick({}, click)).toBe('rejected');
        expect(click.resolve).not.toHaveBeenCalled();
        expect(events.at(-1).detail.message).toBe(PHRASES.options);
        expect(requestsTo('V1/paypal/oneClick')).toHaveLength(0);
    });

    test('product: the click adds the product through the page and pays for the cart, which keeps what it held', async () => {
        document.body.insertAdjacentHTML('beforeend', '<form id="product_addtocart_form" action="/checkout/cart/add/">'
            + '<input name="product" value="1"><input name="form_key" value="KEY123">'
            + '<input name="super_attribute[93]" data-hyperion-super value="49"><input name="qty" value="2"></form>');
        const { context } = await mount({ placement: 'product' });
        context.addCurrentProductToCart.mockResolvedValue({ ok: true });
        const [button] = sdk.buttons;
        expect(button.config.onClick({}, actions())).toBe('resolved');
        await expect(button.config.createOrder()).resolves.toBe('EC-TOKEN');
        expect(context.addCurrentProductToCart).toHaveBeenCalledTimes(1);
        // The gateway module's one click request replaces the cart with the product: never sent.
        expect(requestsTo('V1/paypal/oneClick')).toHaveLength(0);
        expect(JSON.parse(requestsTo('V1/paypal/lineItems')[0][1].body)).toEqual({ method: 'braintree_paypal', cartId: 'masked123' });
    });

    test('product: a custom option goes the same way', async () => {
        document.body.insertAdjacentHTML('beforeend', '<form id="product_addtocart_form" action="/checkout/cart/add/">'
            + '<input name="product" value="7"><input name="options[3]" value="Engraved"></form>');
        const { context } = await mount({ placement: 'product' });
        context.addCurrentProductToCart.mockResolvedValue({ ok: true });
        const [button] = sdk.buttons;
        expect(button.config.onClick({}, actions())).toBe('resolved');
        await button.config.createOrder();
        expect(context.addCurrentProductToCart).toHaveBeenCalledTimes(1);
        expect(requestsTo('V1/paypal/oneClick')).toHaveLength(0);
        expect(JSON.parse(requestsTo('V1/paypal/lineItems')[0][1].body)).toEqual({ method: 'braintree_paypal', cartId: 'masked123' });
    });

    test('product: a refused add shows its reason and asks PayPal for nothing', async () => {
        document.body.insertAdjacentHTML('beforeend', '<form id="product_addtocart_form" action="/checkout/cart/add/">'
            + '<input name="product" value="1"><input name="qty" value="900"></form>');
        const { context, events } = await mount({ placement: 'product' });
        context.addCurrentProductToCart.mockResolvedValue({ ok: false, message: 'The requested qty is not available' });
        const [button] = sdk.buttons;
        expect(button.config.onClick({}, actions())).toBe('resolved');
        await expect(button.config.createOrder()).rejects.toBeTruthy();
        expect(events.filter((event) => event.name === 'error').map((event) => event.detail.message)).toEqual(['The requested qty is not available']);
        expect(requestsTo('V1/paypal/lineItems')).toHaveLength(0);
        expect(sdk.checkout.createPayment).not.toHaveBeenCalled();
    });

    test('product: a refused add whose reason the page already shows adds no second message', async () => {
        document.body.insertAdjacentHTML('beforeend', '<form id="product_addtocart_form" action="/checkout/cart/add/">'
            + '<input name="product" value="1"></form>');
        const { context, events } = await mount({ placement: 'product' });
        context.addCurrentProductToCart.mockResolvedValue({ ok: false });
        const [button] = sdk.buttons;
        expect(button.config.onClick({}, actions())).toBe('resolved');
        await expect(button.config.createOrder()).rejects.toBeTruthy();
        expect(events.filter((event) => event.name === 'error')).toHaveLength(0);
        expect(requestsTo('V1/paypal/lineItems')).toHaveLength(0);
    });

    test('product: no cart after the add is refused with the empty cart sentence', async () => {
        document.body.insertAdjacentHTML('beforeend', '<form id="product_addtocart_form" action="/checkout/cart/add/">'
            + '<input name="product" value="1"></form>');
        routes['hyperion/cart/summary'] = () => respond(200, 'null');
        const { context, events } = await mount({ placement: 'product' });
        context.addCurrentProductToCart.mockResolvedValue({ ok: true });
        const [button] = sdk.buttons;
        expect(button.config.onClick({}, actions())).toBe('resolved');
        await expect(button.config.createOrder()).rejects.toBeTruthy();
        expect(events.filter((event) => event.name === 'error').map((event) => event.detail.message)).toEqual([PHRASES.emptyCart]);
        expect(requestsTo('V1/paypal/lineItems')).toHaveLength(0);
    });

    test('approval posts the review form PayPal_Braintree builds, with the form key', async () => {
        const { element } = await mount();
        const [button] = sdk.buttons;
        await button.config.onClick({}, actions());
        await button.config.createOrder();
        await button.config.onApprove({ orderID: 'EC-TOKEN', payerID: 'PAYER1' });

        expect(submitSpy).toHaveBeenCalledTimes(1);
        const form = document.querySelector('form[data-hyperion-braintree-review]');
        expect(form.method.toLowerCase()).toBe('post');
        expect(form.action).toBe(`${ORIGIN}/braintree/paypal/review/`);
        expect([...form.elements].map((input) => input.name)).toEqual(['result', 'form_key']);
        expect(form.elements.namedItem('form_key').value).toBe('KEY123');
        expect(JSON.parse(form.elements.namedItem('result').value)).toEqual({
            nonce: 'paypal-nonce',
            type: 'PayPalAccount',
            details: {
                email: 'roni_cost@example.com',
                firstName: 'Veronica',
                lastName: 'Costello',
                payerId: 'PAYER1',
                phone: '(555) 229-3326',
                shippingAddress: {
                    streetAddress: '6146 Honey Bluff Parkway Suite 2',
                    locality: 'Calder',
                    postalCode: '49628-7978',
                    countryCodeAlpha2: 'US',
                    email: 'roni_cost@example.com',
                    recipientFirstName: 'Veronica',
                    recipientLastName: 'Costello',
                    telephone: '5552293326',
                    region: 'MI',
                },
            },
        });
        expect(statusText(element)).toBe(PHRASES.busy);
        expect(element.querySelector('[role="group"]').getAttribute('aria-busy')).toBe('true');
    });

    test('the product review form carries the add to cart form', () => {
        const payload = { nonce: 'n', details: { email: 'a@b.c', shippingAddress: { line1: 'x' } } };
        expect(reviewResult(payload, options(), 'product=1&qty=2').additionalData).toBe('product=1&qty=2');
        expect(reviewResult(payload, options())).not.toHaveProperty('additionalData');
    });

    test('a canceled payment is quiet and leaves the button usable', async () => {
        const { element, events } = await mount();
        const [button] = sdk.buttons;
        await button.config.onClick({}, actions());
        button.config.onCancel({});
        await element.updateComplete;
        expect(events.filter((event) => event.name === 'error')).toEqual([]);
        expect(statusText(element)).toBe(PHRASES.canceled);
        expect(element.querySelector('[role="group"]').getAttribute('aria-busy')).toBe('false');
        await expect(button.config.onClick({}, actions())).resolves.toBe('resolved');
    });

    test('a generic PayPal error never replaces a precise message', async () => {
        routes['V1/paypal/lineItems'] = () => respond(400, { message: 'The cart %1 is not active.', parameters: ['masked123'] });
        const { events } = await mount();
        const [button] = sdk.buttons;
        await button.config.onClick({}, actions());
        await expect(button.config.createOrder()).rejects.toMatchObject({ handled: true });
        button.config.onError(new Error('wrapped'));
        const messages = events.filter((event) => event.name === 'error').map((event) => event.detail.message);
        expect(messages).toEqual(['The cart masked123 is not active.']);
    });

    test('a window closed while PayPal still loads is a cancellation, not an error', async () => {
        const { element, events } = await mount();
        const [button] = sdk.buttons;
        await button.config.onClick({}, actions());
        button.config.onError(new Error('Window is closed, can not determine type\n    at https://www.paypal.com/sdk/js'));
        await settle();
        expect(events.filter((event) => event.name === 'error')).toHaveLength(0);
        expect(errorSpy).not.toHaveBeenCalled();
        expect(statusText(element)).toBe('Express Checkout has been canceled.');
    });

    test('two buttons of a page share one token, one client and one SDK script', async () => {
        await mount();
        const second = await mount({ placement: 'minicart' });
        expect(requestsTo('graphql')).toHaveLength(1);
        expect(sdk.clientCreate).toHaveBeenCalledTimes(1);
        const allLoads = [...document.querySelectorAll('hyperion-braintree-paypal-express')]
            .flatMap((element) => element.context.loadScript.mock.calls)
            .filter(([url]) => url.startsWith('https://www.paypal.com/sdk/js'));
        expect(allLoads).toHaveLength(1);
        expect(second.events.map((event) => event.name)).toEqual(['ready']);
    });

    test('a store behind HTTP authentication gets the token request again with credentials', async () => {
        routes.graphql = vi.fn()
            .mockImplementationOnce(() => respond(401, {}))
            .mockImplementation(() => respond(200, { data: { createBraintreeClientToken: 'client-token' } }));
        const { events } = await mount();
        expect(requestsTo('graphql').map(([, init]) => init.credentials)).toEqual(['omit', 'same-origin']);
        expect(events.map((event) => event.name)).toEqual(['ready']);
    });

    test('a failed token leaves the button unavailable and a later button asks again', async () => {
        routes.graphql = () => respond(500, '{}');
        const first = await mount();
        expect(first.events.map((event) => event.name)).toEqual(['unavailable']);
        expect(errorSpy).toHaveBeenCalledTimes(1);

        routes.graphql = () => respond(200, { data: { createBraintreeClientToken: 'client-token' } });
        const second = await mount({ placement: 'minicart' });
        expect(requestsTo('graphql')).toHaveLength(2);
        expect(second.events.map((event) => event.name)).toEqual(['ready']);
    });

    test('options without a funding source leave the button unavailable at once', async () => {
        const { events } = await mount({ opts: options({ fundings: [] }), engaged: false });
        expect(events.map((event) => event.name)).toEqual(['unavailable']);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    test('disconnecting closes the buttons and tears the PayPal component down', async () => {
        const { element } = await mount();
        element.remove();
        await settle();
        expect(sdk.buttons.every((button) => button.close.mock.calls.length === 1)).toBe(true);
        expect(sdk.checkout.teardown).toHaveBeenCalledTimes(1);
    });
});
