// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { html } from 'lit';
import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';
import { getBraintreeClient, getDeviceData } from '@magentofullstackdev/hyperion-shared/payments/braintree/client';
import { loadBraintreeModule } from '@magentofullstackdev/hyperion-shared/payments/braintree/sdk';
import { describeFailure, isClosedWindow } from '@magentofullstackdev/hyperion-shared/payments/failure';
import { BRAINTREE_PAYPAL_NAMESPACE, loadPaypalSdkFromParams } from '@magentofullstackdev/hyperion-shared/payments/paypal-sdk-params';
import { productForm, productFormProblem } from '../lib/express-context.js';
import {
    HandledError,
    PAYPAL_METHOD,
    REPEAT_GAP_MS,
    braintreeClientToken,
    cartIdOf,
    cartChanged,
    cartPath,
    digits,
    oneClickLosesChoice,
    parseLineItemsAnswer,
    productFormEntries,
    regionIdOf,
    rest,
    submitReviewForm,
    text,
} from '../lib/braintree-express.js';

/** Height of one PayPal button, reserved by the server for each funding source. */
export const BUTTON_HEIGHT = 45;

const SDK_URL = 'https://www.paypal.com/sdk/js';
const FUNDINGS = ['paypal', 'credit', 'paylater'];
const DEFAULT_PHONE = '0000000000';

/** The `data-page-type` of the PayPal SDK per placement, as PayPal_Braintree sets it. */
const PAGE_TYPES = Object.freeze({
    product: 'product-details',
    cart: 'cart',
    minicart: 'mini-cart',
    'checkout-top': 'checkout',
});

/** English sources of the element's sentences, read through `context.t()`. */
export const PHRASES = Object.freeze({
    name: 'PayPal',
    signIn: 'To check out, please sign in with your email address.',
    options: 'You need to choose options for your item.',
    emptyCart: 'You have no items in your shopping cart.',
    canceled: 'Express Checkout has been canceled.',
    busy: 'Submitting order information...',
    failed: 'Something went wrong with your PayPal payment. Please try again later.',
});

/**
 * The PayPal SDK script of the express buttons: the parameters
 * PayPal_Braintree's `paypal/button.js` hands to `loadPayPalSDK()`, plus
 * the ones Braintree's loader adds itself (`intent=authorize`, the
 * merchant's PayPal client id).
 */
export function paypalExpressSdkUrl(clientId, options) {
    const url = new URL(SDK_URL);
    const fundings = Array.isArray(options?.fundings) ? options.fundings.map((entry) => entry?.funding) : [];
    url.searchParams.set('components', 'buttons,funding-eligibility');
    url.searchParams.set('enable-funding', fundings.includes('credit') ? 'credit' : 'paylater');
    url.searchParams.set('currency', text(options?.currency));
    url.searchParams.set('commit', options?.skipReview ? 'true' : 'false');
    if (/^[a-z]{2}_[A-Z]{2}$/.test(text(options?.locale))) url.searchParams.set('locale', options.locale);
    if (text(options?.buyerCountry) !== '') url.searchParams.set('buyer-country', options.buyerCountry);
    url.searchParams.set('intent', 'authorize');
    url.searchParams.set('client-id', clientId);
    return url.href;
}

/** The shipping callback URL of a cart (`braintree/shipping/callback?cart_id=<masked id>`). */
function callbackUrl(base, cartId) {
    const url = new URL(base, window.location.href);
    url.searchParams.set('cart_id', cartId);
    return url.href;
}

/**
 * The options of `paypalCheckout.createPayment()`, built like
 * PayPal_Braintree's `paypal/button.js` `createOrder()`: the amount of the
 * line items answer, the shipping callback only on the skip-review path,
 * the line items only when the store sends them.
 */
export function createPaymentOptions(options, lines, skipReview) {
    const payment = {
        amount: lines.amount,
        locale: options.locale,
        currency: options.currency,
        flow: 'checkout',
        enableShippingAddress: true,
        displayName: options.merchantName,
    };
    if (skipReview) {
        payment.shippingCallbackUrl = callbackUrl(options.shippingCallbackUrl, lines.cartId);
        payment.callbackEvents = ['SHIPPING_ADDRESS', 'SHIPPING_OPTIONS'];
    }
    if (options.sendLineItems) {
        payment.lineItems = lines.lineItems;
        payment.amountBreakdown = lines.amountBreakdown;
    }
    payment.contactPreference = options.contactPreference === 'UPDATE_CONTACT_INFO' ? 'UPDATE_CONTACT_INFO' : 'NO_CONTACT_INFO';
    return payment;
}

function contactOf(payload, address, contactPreference) {
    const details = payload?.details ?? {};
    let phone = typeof details.phone === 'string' ? details.phone : DEFAULT_PHONE;
    let email = text(details.email);
    if (contactPreference === 'UPDATE_CONTACT_INFO') {
        if (typeof address?.phone === 'string') phone = address.phone;
        if (typeof address?.recipientEmail === 'string') email = address.recipientEmail;
    }
    return { phone, email };
}

function streetLine(address) {
    return typeof address?.line2 === 'string' && address.line2 !== ''
        ? `${text(address.line1)} ${address.line2}`
        : text(address?.line1);
}

/**
 * `details.shippingAddress` of the review form, as PayPal_Braintree's
 * `getShippingAddressData()` maps the PayPal address: the recipient's name
 * split once, the account name when the recipient has a single word.
 */
export function reviewShippingAddress(payload, contactPreference) {
    const details = payload?.details ?? {};
    const address = details.shippingAddress ?? {};
    const { phone, email } = contactOf(payload, address, contactPreference);
    let firstName = text(details.firstName);
    let lastName = text(details.lastName);
    if (typeof address.recipientName === 'string') {
        const [first, ...rest] = address.recipientName.trim().split(' ').filter((part) => part !== '');
        if (rest.length > 0) {
            firstName = first;
            lastName = rest.join(' ');
        }
    }
    return {
        streetAddress: streetLine(address),
        locality: text(address.city),
        postalCode: address.postalCode,
        countryCodeAlpha2: address.countryCode,
        email,
        recipientFirstName: firstName,
        recipientLastName: lastName,
        telephone: digits(phone),
        region: text(address.state),
    };
}

/**
 * The `result` of the review form: the tokenized payment with its
 * addresses in the shape `Model/Paypal/Helper/QuoteUpdater` reads, and on
 * the product page the add to cart form (`additionalData`).
 */
export function reviewResult(payload, options, additionalData = null) {
    const details = { ...(payload?.details ?? {}) };
    const shipping = reviewShippingAddress(payload, options.contactPreference);
    const billing = details.billingAddress;
    details.shippingAddress = shipping;
    if (options.requiredBillingAddress && billing && typeof billing === 'object' && text(billing.line1) !== '') {
        const { phone, email } = contactOf(payload, payload?.details?.shippingAddress, options.contactPreference);
        details.billingAddress = {
            streetAddress: streetLine(billing),
            locality: text(billing.city),
            postalCode: billing.postalCode,
            countryCodeAlpha2: billing.countryCode,
            email,
            telephone: digits(phone),
            region: text(billing.state),
        };
    } else if (options.requiredBillingAddress && billing) {
        details.billingAddress = shipping;
    } else {
        delete details.billingAddress;
    }
    const result = { ...payload, details };
    if (additionalData !== null) result.additionalData = additionalData;
    return result;
}

/** A REST address of the skip-review path (PayPal_Braintree `map-paypal-*-information.js`). */
async function restAddress(options, payload, address) {
    const details = payload?.details ?? {};
    const { phone, email } = contactOf(payload, details.shippingAddress, options.contactPreference);
    let firstname = text(details.firstName);
    let lastname = text(details.lastName);
    if (typeof address?.recipientName === 'string') {
        const [first = '', ...rest] = address.recipientName.split(' ');
        firstname = first;
        lastname = rest.join(' ');
    }
    const street = typeof address?.line2 === 'string' && address.line2 !== ''
        ? [text(address.line1), address.line2]
        : [text(address?.line1)];
    return {
        email,
        telephone: digits(phone),
        firstname,
        lastname,
        street,
        city: text(address?.city),
        region: text(address?.state),
        region_id: await regionIdOf(options, text(address?.countryCode), text(address?.state)),
        region_code: null,
        country_id: address?.countryCode,
        postcode: address?.postalCode,
        same_as_billing: 0,
        customer_address_id: 0,
        save_in_address_book: 0,
    };
}

/** The `[carrier, method]` of PayPal's selected shipping option (`<carrier>_<method>`). */
function shippingMethodOf(optionId) {
    const value = text(optionId);
    const cut = value.indexOf('_');
    return cut > 0
        ? { carrier_code: value.slice(0, cut), method_code: value.slice(cut + 1) }
        : { carrier_code: value, method_code: value };
}

/**
 * PayPal through Braintree on the product page, the cart, the mini-cart and
 * at the top of the checkout: the first-party `braintree_paypal_express`
 * entry of the express button pool, created by `<hyperion-express-slot>`,
 * which sets `context`, `options` and `placement` before connecting it.
 *
 * Nothing loads before the shopper engages with the page (the context's
 * loading policy). Then the client token is asked with the GraphQL mutation
 * `createBraintreeClientToken` (the cached HTML never carries one), the
 * Braintree `client` and `paypal-checkout` components load, and the PayPal
 * SDK is loaded under its own namespace (`hyperionBraintreePaypal`, never
 * `window.paypal`, which Magento_Paypal's buttons may own on the same page)
 * with the page's CSP nonce. One token and one SDK per page for every
 * element; the Braintree and PayPal instances belong to the element and are
 * torn down on disconnect. A failed token or SDK leaves the button
 * unavailable and is asked again by the next element.
 *
 * One PayPal button per funding source of `options.fundings` (`paypal`,
 * `credit`, `paylater`), each in its own 45 px box.
 *
 *   click        guest checkout refused (`options.requireLogin`): rejected
 *                with the sign-in sentence. Product page: the add to cart
 *                form is checked first (missing options are shown by the
 *                form and reject the click before PayPal opens), then
 *                `POST V1/paypal/oneClick` `{ method, productData }` makes
 *                the product the cart; a form whose choice that request
 *                would lose (a chosen file, a custom option, several values
 *                of one bundle option) is added through the page's own add
 *                to cart request instead. Elsewhere: the visitor's cart,
 *                an empty one rejects the click.
 *   createOrder  `POST V1/paypal/lineItems` `{ method, cartId }` (the masked
 *                id), then `createPayment()` as PayPal_Braintree builds it.
 *   approve      `tokenizePayment()`, then by default the review page
 *                (`options.reviewUrl`, a hidden form with `result` and the
 *                form key: a real navigation). With `options.skipReview`
 *                (never for a virtual cart) the shipping callback rides on
 *                the payment, and the approval saves the shipping and
 *                payment information through the web API, then opens
 *                `options.successUrl`.
 *   cancel       quiet: a sentence in the status line, the button works
 *                again, nothing else on the page changes.
 *
 * Failures reach the page toast through `hyperion-express:error`; a generic
 * PayPal error never replaces a precise sentence already shown.
 *
 * Light DOM: a named group with the funding boxes, and a visually hidden
 * `role="status"` line that exists empty from the first render and speaks
 * the busy and cancel sentences. While busy the group is `aria-busy` and
 * ignores the pointer; nothing changes size inside the reserved box.
 *
 * @summary Braintree PayPal express checkout buttons of an express slot.
 *
 * @attr placement - `product`, `cart` (default), `minicart` or `checkout-top`; set by the express slot.
 *
 * @fires hyperion-express:ready - Bubbles and is composed; empty detail. Sent once the buttons are rendered; the express slot marks the box ready.
 * @fires hyperion-express:unavailable - Bubbles and is composed; empty detail. Sent when nothing can be rendered (bad options, no client token, the SDK failed, no eligible funding source); the express slot collapses the box.
 * @fires hyperion-express:error - Bubbles and is composed; `detail: { message }`. Sent when a payment fails or a click is refused; the express slot shows the message in the page toast.
 *
 * @example
 * <hyperion-express-slot placement="cart"
 *     data-hyperion-express='[{"id":"braintree_paypal_express","tag":"hyperion-braintree-paypal-express","builtin":"hyperion-braintree-paypal-express","options":{"currency":"USD","restUrl":"https://example.com/rest/default/","reviewUrl":"https://example.com/braintree/paypal/review/","fundings":[{"funding":"paypal","style":{"height":45}}]}}]'>
 *     <div data-hyperion-express-button="braintree_paypal_express" style="min-height: 45px"></div>
 * </hyperion-express-slot>
 */
export class HyperionBraintreePaypalExpress extends HyperionLightElement {
    /** Major of the extension API this element was written for. */
    static hyperionApi = '1';

    static properties = {
        context: { attribute: false },
        options: { attribute: false },
        placement: { type: String },
        _busy: { state: true },
        _status: { state: true },
    };

    constructor() {
        super();
        this.context = null;
        this.options = null;
        this.placement = 'cart';
        this._busy = false;
        this._status = '';
        this._connection = 0;
        this._checkout = null;
        this._buttons = [];
        this._token = '';
        this._flow = null;
        this._approval = null;
        this._failureShown = false;
    }

    render() {
        return html`
            <div role="group" aria-label=${this._t(PHRASES.name)} aria-busy=${this._busy ? 'true' : 'false'}
                 class="grid gap-2 ${this._busy ? 'pointer-events-none opacity-60' : ''}">
                ${this._fundings().map((entry) => html`<div class="min-h-[45px] leading-[0]" data-hyperion-braintree-paypal-funding=${entry.funding}></div>`)}
            </div>
            <p role="status" class="sr-only">${this._status}</p>
        `;
    }

    connectedCallback() {
        super.connectedCallback();
        const connection = ++this._connection;
        const problem = this._optionsProblem();
        if (problem !== null) {
            console.error(`[hyperion-braintree-paypal-express] the button cannot start: ${problem}`);
            this._signal('hyperion-express:unavailable');
            return;
        }
        Promise.resolve()
            .then(() => this.context.whenWanted())
            .then(() => this.context.whenEngaged())
            .then(() => this.context.whenPageIdle())
            .then(() => (connection === this._connection ? this._init(connection) : null))
            .catch((error) => {
                if (connection !== this._connection) return;
                console.error(`[hyperion-braintree-paypal-express] PayPal could not be loaded: ${describeFailure(error)}`);
                this._signal('hyperion-express:unavailable');
            });
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._connection++;
        this._busy = false;
        this._flow = null;
        this._approval = null;
        void this._teardown();
    }

    // Setup ---------------------------------------------------------------

    _optionsProblem() {
        const options = this.options;
        if (!this.context) return 'no context';
        if (!options || typeof options !== 'object') return 'no options';
        if (text(options.restUrl) === '') return 'no REST URL';
        if (text(options.reviewUrl) === '') return 'no review URL';
        if (text(options.currency) === '') return 'no currency';
        if (this._fundings().length === 0) return 'no funding source';
        return null;
    }

    _fundings() {
        const list = Array.isArray(this.options?.fundings) ? this.options.fundings : [];
        return list.filter((entry) => entry && FUNDINGS.includes(entry.funding));
    }

    async _init(connection) {
        const stale = () => connection !== this._connection || !this.isConnected;
        const token = await braintreeClientToken(this.options);
        if (stale()) return;
        const [client, paypalCheckout] = await Promise.all([
            getBraintreeClient(this.context, token),
            loadBraintreeModule(this.context, 'paypal-checkout'),
        ]);
        void getDeviceData(this.context, token, { paypal: true });
        if (stale()) return;
        const checkout = await paypalCheckout.create({ client });
        if (stale()) {
            void checkout.teardown().catch(() => undefined);
            return;
        }
        this._checkout = checkout;
        this._token = token;
        if (typeof checkout.getClientId !== 'function') throw new Error('the PayPal component gives no client id');
        const clientId = await checkout.getClientId();
        if (stale()) return;
        const sdk = await loadPaypalSdkFromParams(
            [
                { name: 'src', value: paypalExpressSdkUrl(clientId, this.options) },
                { name: 'data-page-type', value: PAGE_TYPES[this.placement] ?? 'cart' },
            ],
            {
                namespace: BRAINTREE_PAYPAL_NAMESPACE,
                loadScript: (url, attributes) => this.context.loadScript(url, attributes),
                nonce: this.context.cspNonce,
            }
        );
        if (stale()) return;
        if (typeof sdk?.Buttons !== 'function') throw new Error('the PayPal SDK has no buttons');
        await this.updateComplete;
        const renders = [];
        for (const entry of this._fundings()) {
            const box = this.querySelector(`[data-hyperion-braintree-paypal-funding="${entry.funding}"]`);
            const button = sdk.Buttons(this._buttonOptions(sdk, checkout, entry));
            if (!box || (typeof button.isEligible === 'function' && !button.isEligible())) {
                box?.setAttribute('hidden', '');
                continue;
            }
            this._buttons.push(button);
            renders.push(button.render(box));
        }
        if (renders.length === 0) {
            if (!stale()) this._signal('hyperion-express:unavailable');
            return;
        }
        await Promise.all(renders);
        if (!stale()) this._signal('hyperion-express:ready');
    }

    _buttonOptions(sdk, checkout, entry) {
        const style = entry.style && typeof entry.style === 'object' ? { ...entry.style } : {};
        return {
            fundingSource: sdk.FUNDING?.[entry.funding.toUpperCase()] ?? entry.funding,
            style: { ...style, height: BUTTON_HEIGHT },
            onClick: (data, actions) => this._onClick(actions),
            createOrder: () => this._createOrder(checkout),
            onApprove: (data) => this._onApprove(checkout, data),
            onCancel: () => this._onCancel(),
            onError: (error) => this._onError(error),
        };
    }

    async _teardown() {
        const buttons = this._buttons;
        const checkout = this._checkout;
        this._buttons = [];
        this._checkout = null;
        for (const button of buttons) {
            try {
                await button.close?.();
            } catch {
                // The button went with its box.
            }
        }
        if (checkout) {
            try {
                await checkout.teardown();
            } catch (error) {
                console.error(`[hyperion-braintree-paypal-express] PayPal teardown failed: ${describeFailure(error)}`);
            }
        }
    }

    // Click -----------------------------------------------------------------

    /**
     * Everything that can be refused without the server is refused here,
     * before PayPal opens its window. The cart placements ask for the cart
     * (PayPal waits for the answer); the product page starts the request
     * that makes the product the cart, and `createOrder` waits for it.
     */
    _onClick(actions) {
        this._failureShown = false;
        this._flow = null;
        this._approval = null;
        if (this._busy) return actions.reject();
        if (this.options.requireLogin) {
            this._fail(this._t(PHRASES.signIn));
            return actions.reject();
        }
        if (this.placement === 'product') {
            const form = productForm(this.closest('hyperion-express-slot'));
            const problem = productFormProblem(form);
            if (problem !== null) {
                this._fail(this._t(problem === 'options' ? PHRASES.options : PHRASES.failed));
                return actions.reject();
            }
            this._flow = this._productFlow(form);
            this._flow.catch(() => undefined);
            return actions.resolve();
        }
        return this.context.getCart().then(
            (cart) => {
                if (!cart || !(Number(cart.itemsCount) > 0)) {
                    this._fail(this._t(PHRASES.emptyCart));
                    return actions.reject();
                }
                this._flow = Promise.resolve({ cart, lines: null, additionalData: null });
                return actions.resolve();
            },
            (error) => {
                this._fail(this._t(PHRASES.failed), error);
                return actions.reject();
            }
        );
    }

    /** The product as the cart: `oneClick`, or the page's add to cart request when that would lose a choice. */
    async _productFlow(form) {
        const entries = productFormEntries(form);
        const additionalData = new URLSearchParams(entries.map(({ name, value }) => [name, value])).toString();
        if (oneClickLosesChoice(form, entries)) {
            const added = await this.context.addCurrentProductToCart();
            if (!added?.ok) {
                if (added?.message) throw this._fail(added.message);
                // The refusal and its reason are on screen already.
                this._failureShown = true;
                throw new HandledError();
            }
            const cart = await this.context.getCart();
            if (!cart) throw this._fail(this._t(PHRASES.emptyCart));
            return { cart, lines: null, additionalData };
        }
        const answer = await rest(this.options, 'V1/paypal/oneClick', {
            method: 'POST',
            body: { method: PAYPAL_METHOD, productData: JSON.stringify(entries) },
        });
        const lines = parseLineItemsAnswer(answer);
        // The visitor's cart is now this product: the header badge follows.
        cartChanged();
        return { cart: null, lines, additionalData };
    }

    // createOrder -------------------------------------------------------------

    async _createOrder(checkout) {
        try {
            if (!this._flow) throw new HandledError();
            const flow = await this._flow;
            let lines = flow.lines;
            if (lines === null) {
                lines = parseLineItemsAnswer(await rest(this.options, 'V1/paypal/lineItems', {
                    method: 'POST',
                    body: { method: PAYPAL_METHOD, cartId: cartIdOf(flow.cart) },
                }));
            }
            // A virtual cart has no shipping step: it always goes through the review page.
            const skipReview = Boolean(this.options.skipReview) && text(this.options.shippingCallbackUrl) !== ''
                && flow.cart?.isVirtual !== true;
            this._approval = {
                skipReview,
                additionalData: this.placement === 'product' ? flow.additionalData : null,
            };
            return await checkout.createPayment(createPaymentOptions(this.options, lines, skipReview));
        } catch (error) {
            if (error?.handled) throw error;
            throw this._fail(error?.serverMessage || this._t(PHRASES.failed), error);
        }
    }

    // Approve, cancel, error ---------------------------------------------------

    async _onApprove(checkout, data) {
        const connection = this._connection;
        this._busy = true;
        this._say(this._t(PHRASES.busy));
        try {
            const payload = await checkout.tokenizePayment(data);
            if (connection !== this._connection) return;
            const approval = this._approval ?? { skipReview: false, additionalData: null };
            if (!approval.skipReview) {
                // A real navigation: the button stays busy until the page goes.
                submitReviewForm(this.options.reviewUrl, reviewResult(payload, this.options, approval.additionalData));
                return;
            }
            await this._placeWithoutReview(payload);
        } catch (error) {
            if (connection !== this._connection) return;
            this._busy = false;
            this._say('');
            if (!error?.handled) this._fail(error?.serverMessage || this._t(PHRASES.failed), error);
        }
    }

    /** Skip-review path: shipping and payment information through the web API, then the success page. */
    async _placeWithoutReview(payload) {
        const cart = await this.context.getCart();
        if (!cart) throw this._fail(this._t(PHRASES.emptyCart));
        const shippingAddress = payload?.details?.shippingAddress ?? {};
        const shipping = await restAddress(this.options, payload, shippingAddress);
        await rest(this.options, cartPath(cart, 'shipping-information'), {
            method: 'POST',
            body: {
                addressInformation: {
                    ...shippingMethodOf(payload?.shippingOptionId),
                    shipping_address: shipping,
                },
            },
        });
        const billingSource = this.options.requiredBillingAddress && text(payload?.details?.billingAddress?.line1) !== ''
            ? payload.details.billingAddress
            : shippingAddress;
        const billing = await restAddress(this.options, payload, billingSource);
        const deviceData = await getDeviceData(this.context, this._token, { paypal: true });
        await rest(this.options, cartPath(cart, 'payment-information'), {
            method: 'POST',
            body: {
                email: billing.email,
                paymentMethod: {
                    method: PAYPAL_METHOD,
                    additional_data: {
                        payment_method_nonce: payload.nonce,
                        ...(typeof deviceData === 'string' && deviceData !== '' ? { device_data: deviceData } : {}),
                    },
                },
                billing_address: billing,
            },
        });
        this.context.redirect(this.options.successUrl);
    }

    _onCancel() {
        this._busy = false;
        this._flow = null;
        this._say(this._t(PHRASES.canceled));
    }

    _onError(error) {
        this._busy = false;
        this._say('');
        // PayPal wraps what createOrder threw: a sentence already shown stays the only one.
        if (this._failureShown || error?.handled) return;
        if (isClosedWindow(error)) {
            this._onCancel();
            return;
        }
        this._fail(this._t(PHRASES.failed), error);
    }

    // Feedback -----------------------------------------------------------------

    _t(source) {
        return this.context && typeof this.context.t === 'function' ? this.context.t(source) : source;
    }

    _signal(type, detail = {}) {
        this.dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true, detail }));
    }

    /** Show `message` in the page toast and return the error to throw; an unexpected `error` is logged once. */
    _fail(message, error = null) {
        if (error && !error.handled && error.name !== 'AbortError') {
            console.error(`[hyperion-braintree-paypal-express] the payment failed: ${describeFailure(error)}`);
        }
        this._failureShown = true;
        this._signal('hyperion-express:error', { message });
        return new HandledError(message);
    }

    /** Write the status line; the same sentence again is emptied first, so a reader speaks it again. */
    _say(sentence) {
        const next = sentence || '';
        if (next === '' || next !== this._status) {
            this._status = next;
            return;
        }
        this._status = '';
        const connection = this._connection;
        setTimeout(() => {
            if (this.isConnected && connection === this._connection && this._status === '') this._status = next;
        }, REPEAT_GAP_MS);
    }
}
