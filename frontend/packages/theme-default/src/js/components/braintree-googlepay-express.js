// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { html } from 'lit';
import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';
import { getBraintreeClient, getDeviceData } from '@magentofullstackdev/hyperion-shared/payments/braintree/client';
import { formatAmount } from '@magentofullstackdev/hyperion-shared/payments/braintree/format';
import { buildGooglePayDisplayItems } from '@magentofullstackdev/hyperion-shared/payments/braintree/line-items';
import { loadBraintreeModule, loadGooglePayLibrary } from '@magentofullstackdev/hyperion-shared/payments/braintree/sdk';
import { verifyThreeDSecure } from '@magentofullstackdev/hyperion-shared/payments/braintree/three-d-secure';
import { describeFailure, isExpectedFailure } from '@magentofullstackdev/hyperion-shared/payments/failure';
import { productForm, productFormProblem } from '../lib/express-context.js';
import {
    GOOGLE_PAY_METHOD,
    HandledError,
    REPEAT_GAP_MS,
    braintreeClientToken,
    cartPath,
    digits,
    regionIdOf,
    rest,
    splitName,
    submitReviewForm,
    text,
} from '../lib/braintree-express.js';

/** Height of the Google Pay button, reserved by the server. */
export const BUTTON_HEIGHT = 45;

const DEFAULT_PHONE = '00000000000';
const SHIPPING_TRIGGERS = ['INITIALIZE', 'SHIPPING_ADDRESS', 'SHIPPING_OPTION'];
const UNSELECTED_OPTION = 'shipping_option_unselected';

/** English sources of the element's sentences, read through `context.t()`. */
export const PHRASES = Object.freeze({
    name: 'Google Pay',
    signIn: 'To check out, please sign in with your email address.',
    options: 'You need to choose options for your item.',
    emptyCart: 'You have no items in your shopping cart.',
    busy: 'Submitting order information...',
    failed: 'The Google Pay payment could not be completed. Please try again.',
    verifyFailed: 'Your card could not be verified. Please try again with another form of payment.',
    addressTooLong: 'Each address line must be shorter than 50 characters for card verification. Please update the address and try again.',
    noShipping: 'There are no shipping methods available for the selected address.',
    total: 'Total',
});

function isCancellation(error) {
    return typeof error === 'object' && error !== null && error.statusCode === 'CANCELED';
}

/**
 * The payment data request of the sheet, as PayPal_Braintree's
 * `googlepay/api.js` `getPaymentRequest()` builds it: the base grand total
 * (estimated until the sheet knows the address), the cart lines, a full
 * billing address with a phone number, the email, and the shipping address
 * and options asked inside the sheet.
 */
export function paymentDataRequest(options, totals, cart, t) {
    const addShipping = cart?.isVirtual !== true;
    const showOptions = addShipping && Boolean(options.skipReview);
    const callbackIntents = ['PAYMENT_AUTHORIZATION'];
    if (addShipping) callbackIntents.push('SHIPPING_ADDRESS');
    if (showOptions) callbackIntents.push('SHIPPING_OPTION');
    const request = {
        transactionInfo: {
            totalPriceStatus: 'ESTIMATED',
            totalPrice: formatAmount(totals?.base_grand_total ?? cart?.base?.grandTotal),
            currencyCode: options.currency,
            displayItems: buildGooglePayDisplayItems(totals?.items ?? [], totals ?? null, Boolean(options.priceIncludesTax), t),
            totalPriceLabel: t(PHRASES.total),
        },
        allowedPaymentMethods: [{
            type: 'CARD',
            parameters: {
                allowedCardNetworks: Array.isArray(options.cardTypes) ? options.cardTypes : [],
                billingAddressRequired: true,
                billingAddressParameters: { format: 'FULL', phoneNumberRequired: true },
            },
        }],
        shippingAddressRequired: addShipping,
        shippingOptionRequired: showOptions,
        shippingAddressParameters: { phoneNumberRequired: true },
        emailRequired: true,
        callbackIntents,
    };
    if (options.environment !== 'TEST') request.merchantInfo = { merchantId: options.merchantId };
    return request;
}

/** An address of the Google Pay sheet in the shape `Model/GooglePay/Helper/QuoteUpdater` reads. */
export function reviewAddress(address, email) {
    if (!address || typeof address !== 'object') return null;
    return {
        streetAddress: [text(address.address1), text(address.address2), text(address.address3)]
            .filter((line) => line !== '').join('\n'),
        locality: text(address.locality),
        postalCode: text(address.postalCode),
        countryCodeAlpha2: text(address.countryCode),
        email,
        name: text(address.name),
        telephone: digits(address.phoneNumber),
        region: text(address.administrativeArea),
    };
}

/** An address of the sheet as the REST address of the 3D Secure lookup. */
function threeDSecureAddress(address) {
    if (!address || typeof address !== 'object') return null;
    const { first, last } = splitName(address.name);
    return {
        firstname: first,
        lastname: last,
        street: [text(address.address1), text(address.address2)].filter((line) => line !== ''),
        city: text(address.locality),
        country_id: text(address.countryCode),
        postcode: text(address.postalCode),
        telephone: text(address.phoneNumber),
        region: { region_code: text(address.administrativeArea) },
    };
}

/** A REST address of the skip-review path (PayPal_Braintree `map-googlepay-*-information.js`). */
async function restAddress(options, address, email) {
    const { first, last } = splitName(address?.name);
    return {
        email,
        telephone: digits(address?.phoneNumber) || DEFAULT_PHONE,
        firstname: first,
        lastname: last,
        street: [text(address?.address1), text(address?.address2), text(address?.address3)].filter((line) => line !== ''),
        city: text(address?.locality),
        region: text(address?.administrativeArea),
        region_id: await regionIdOf(options, text(address?.countryCode), text(address?.administrativeArea)),
        region_code: null,
        country_id: text(address?.countryCode),
        postcode: text(address?.postalCode),
        same_as_billing: 0,
        customer_address_id: 0,
        save_in_address_book: 0,
    };
}

/**
 * Google Pay through Braintree on the product page, the cart, the mini-cart
 * and at the top of the checkout: the first-party
 * `braintree_googlepay_express` entry of the express button pool, created
 * by `<hyperion-express-slot>`, which sets `context`, `options` and
 * `placement` before connecting it.
 *
 * Nothing loads before the shopper engages with the page. Then the client
 * token (the GraphQL mutation `createBraintreeClientToken`, shared with the
 * other Braintree buttons of the page), the Braintree `client` and
 * `google-payment` components and Google's `pay.js` load; `isReadyToPay`
 * false leaves the button unavailable, true renders Google's own button
 * (`createButton`, 45 px high). The instances belong to the element and are
 * torn down on disconnect.
 *
 *   click      guest checkout refused (`options.requireLogin`): rejected
 *              with the sign-in sentence. Product page: the add to cart
 *              form is checked (missing options are shown by the form),
 *              then posted like its own button. Every placement then reads
 *              the visitor's cart (an empty one is refused) and its totals,
 *              and opens the sheet.
 *   sheet      the shipping address and, on the skip-review path, the
 *              shipping options are asked inside the sheet
 *              (`paymentDataCallbacks`, core REST `estimate-shipping-methods`
 *              and `totals-information`, as PayPal_Braintree's `api.js`).
 *   authorize  Braintree `parseResponse()` gives the nonce; a card that is
 *              not network tokenized goes through 3D Secure when
 *              `options.threeDSecure` asks for it. By default the review
 *              page follows (`options.reviewUrl`, a hidden form with
 *              `result` and the form key: a real navigation); with
 *              `options.skipReview` the shipping and payment information
 *              are saved through the web API and `options.successUrl` opens.
 *   cancel     closing the sheet is quiet: the button works again.
 *
 * Failures reach the page toast through `hyperion-express:error`.
 *
 * Light DOM: a named group holding Google's button, and a visually hidden
 * `role="status"` line that exists empty from the first render and speaks
 * the busy sentence. While busy the group is `aria-busy` and ignores the
 * pointer; nothing changes size inside the reserved box.
 *
 * @summary Braintree Google Pay express checkout button of an express slot.
 *
 * @attr placement - `product`, `cart` (default), `minicart` or `checkout-top`; set by the express slot.
 *
 * @fires hyperion-express:ready - Bubbles and is composed; empty detail. Sent once the button is rendered; the express slot marks the box ready.
 * @fires hyperion-express:unavailable - Bubbles and is composed; empty detail. Sent when nothing can be rendered (bad options, no client token, a script failed, Google Pay not ready in this browser); the express slot collapses the box.
 * @fires hyperion-express:error - Bubbles and is composed; `detail: { message }`. Sent when a payment fails or a click is refused; the express slot shows the message in the page toast.
 *
 * @example
 * <hyperion-express-slot placement="cart"
 *     data-hyperion-express='[{"id":"braintree_googlepay_express","tag":"hyperion-braintree-googlepay-express","builtin":"hyperion-braintree-googlepay-express","options":{"environment":"TEST","currency":"USD","cardTypes":["VISA","MASTERCARD"],"restUrl":"https://example.com/rest/default/","reviewUrl":"https://example.com/braintree/googlepay/review/"}}]'>
 *     <div data-hyperion-express-button="braintree_googlepay_express" style="min-height: 45px"></div>
 * </hyperion-express-slot>
 */
export class HyperionBraintreeGooglepayExpress extends HyperionLightElement {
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
        this._instance = null;
        this._client = null;
        this._token = '';
        this._sheet = null;
    }

    render() {
        return html`
            <div role="group" aria-label=${this._t(PHRASES.name)} aria-busy=${this._busy ? 'true' : 'false'}
                 class="h-[45px] ${this._busy ? 'pointer-events-none opacity-60' : ''}"
                 data-hyperion-braintree-googlepay-button></div>
            <p role="status" class="sr-only">${this._status}</p>
        `;
    }

    connectedCallback() {
        super.connectedCallback();
        const connection = ++this._connection;
        const problem = this._optionsProblem();
        if (problem !== null) {
            console.error(`[hyperion-braintree-googlepay-express] the button cannot start: ${problem}`);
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
                console.error(`[hyperion-braintree-googlepay-express] Google Pay could not be loaded: ${describeFailure(error)}`);
                this._signal('hyperion-express:unavailable');
            });
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._connection++;
        this._busy = false;
        this._sheet = null;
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
        if (options.environment !== 'TEST' && options.environment !== 'PRODUCTION') return 'no environment';
        return null;
    }

    async _init(connection) {
        const stale = () => connection !== this._connection || !this.isConnected;
        const token = await braintreeClientToken(this.options);
        if (stale()) return;
        const [client, googlePayment, google] = await Promise.all([
            getBraintreeClient(this.context, token),
            loadBraintreeModule(this.context, 'google-payment'),
            loadGooglePayLibrary(this.context),
        ]);
        void getDeviceData(this.context, token);
        if (stale()) return;
        const production = this.options.environment === 'PRODUCTION';
        const instance = await googlePayment.create({
            client,
            googlePayVersion: 2,
            ...(production && text(this.options.merchantId) !== '' ? { googleMerchantId: this.options.merchantId } : {}),
        });
        if (stale()) {
            void instance.teardown?.().catch(() => undefined);
            return;
        }
        this._instance = instance;
        this._token = token;
        const paymentsClient = new google.payments.api.PaymentsClient({
            environment: this.options.environment,
            paymentDataCallbacks: {
                onPaymentAuthorized: (paymentData) => this._onPaymentAuthorized(paymentData),
                onPaymentDataChanged: (data) => this._onPaymentDataChanged(data),
            },
        });
        this._client = paymentsClient;
        const allowedPaymentMethods = instance.createPaymentDataRequest().allowedPaymentMethods;
        const ready = await paymentsClient.isReadyToPay({ apiVersion: 2, apiVersionMinor: 0, allowedPaymentMethods });
        if (stale()) return;
        if (!ready?.result) {
            this._signal('hyperion-express:unavailable');
            return;
        }
        await this.updateComplete;
        const box = this.querySelector('[data-hyperion-braintree-googlepay-button]');
        if (!box) throw new Error('the Google Pay box is missing');
        const language = (document.documentElement.lang || '').slice(0, 2);
        const button = paymentsClient.createButton({
            onClick: (event) => this._onPay(event),
            buttonColor: this.options.buttonColor === 'black' ? 'black' : 'white',
            buttonType: text(this.options.buttonType) || 'buy',
            buttonSizeMode: 'fill',
            ...(language ? { buttonLocale: language } : {}),
            allowedPaymentMethods,
            // Google writes the button's style sheet into this root: the mini cart is a shadow root.
            buttonRootNode: this.getRootNode(),
        });
        // Google gives every button the same id, and a page can hold two.
        button.removeAttribute('id');
        button.querySelector('[id="gpay-button-online-api-id"]')?.removeAttribute('id');
        box.replaceChildren(button);
        this._signal('hyperion-express:ready');
    }

    async _teardown() {
        const instance = this._instance;
        this._instance = null;
        this._client = null;
        this.querySelector('[data-hyperion-braintree-googlepay-button]')?.replaceChildren();
        if (!instance?.teardown) return;
        try {
            await instance.teardown();
        } catch (error) {
            console.error(`[hyperion-braintree-googlepay-express] Google Pay teardown failed: ${describeFailure(error)}`);
        }
    }

    // Click -----------------------------------------------------------------

    /** The button: checks, the cart, the sheet, then the nonce, 3D Secure and the review page. */
    async _onPay(event) {
        event?.preventDefault?.();
        const instance = this._instance;
        const client = this._client;
        if (this._busy || !instance || !client) return;
        if (this.options.requireLogin) {
            this._fail(this._t(PHRASES.signIn));
            return;
        }
        if (this.placement === 'product') {
            const problem = productFormProblem(productForm(this.closest('hyperion-express-slot')));
            if (problem !== null) {
                this._fail(this._t(problem === 'options' ? PHRASES.options : PHRASES.failed));
                return;
            }
        }
        const connection = this._connection;
        const stale = () => connection !== this._connection || !this.isConnected;
        this._busy = true;
        let leaving = false;
        try {
            if (this.placement === 'product') {
                const added = await this.context.addCurrentProductToCart();
                if (!added?.ok) {
                    // Without a message the refusal and its reason are on screen already.
                    if (added?.message) this._fail(added.message);
                    return;
                }
            }
            const cart = await this.context.getCart();
            if (stale()) return;
            if (!cart || !(Number(cart.itemsCount) > 0)) {
                this._fail(this._t(PHRASES.emptyCart));
                return;
            }
            const totals = await rest(this.options, cartPath(cart, 'totals'));
            if (stale()) return;
            this._sheet = { cart, totals, methods: new Map(), selected: null, last: null, authorized: null };
            const request = instance.createPaymentDataRequest(
                paymentDataRequest(this.options, totals, cart, (source) => this._t(source))
            );
            try {
                await client.loadPaymentData(request);
            } catch (error) {
                if (isCancellation(error)) return;
                throw error;
            }
            if (stale()) return;
            const authorized = this._sheet?.authorized;
            if (!authorized) throw new Error('the sheet closed without a payment');
            leaving = await this._complete(authorized);
        } catch (error) {
            if (stale()) return;
            if (!error?.handled) {
                const known = isExpectedFailure(error) ? error.message : '';
                this._fail(error?.serverMessage || known || this._t(PHRASES.failed), isExpectedFailure(error) ? null : error);
            }
        } finally {
            if (!stale() && !leaving) {
                this._busy = false;
                this._say('');
                this._sheet = null;
            }
        }
    }

    // Sheet callbacks ---------------------------------------------------------

    /** Keep the authorized payment for the flow after the sheet; refuse one Braintree cannot read. */
    async _onPaymentAuthorized(paymentData) {
        const sheet = this._sheet;
        const instance = this._instance;
        if (!sheet || !instance) {
            return { transactionState: 'ERROR', error: { reason: 'OTHER_ERROR', message: this._t(PHRASES.failed), intent: 'PAYMENT_AUTHORIZATION' } };
        }
        try {
            const parsed = await instance.parseResponse(paymentData);
            sheet.authorized = { paymentData, parsed };
            return { transactionState: 'SUCCESS' };
        } catch (error) {
            console.error(`[hyperion-braintree-googlepay-express] the payment could not be read: ${describeFailure(error)}`);
            return {
                transactionState: 'ERROR',
                error: { reason: 'PAYMENT_DATA_INVALID', message: this._t(PHRASES.failed), intent: 'PAYMENT_AUTHORIZATION' },
            };
        }
    }

    /** The address or the shipping option changed in the sheet: rates and totals for it. */
    async _onPaymentDataChanged(data) {
        const sheet = this._sheet;
        if (!sheet) return {};
        try {
            const addShipping = sheet.cart.isVirtual !== true;
            if (!addShipping || !SHIPPING_TRIGGERS.includes(data?.callbackTrigger)) {
                const totals = await rest(this.options, cartPath(sheet.cart, 'totals'));
                return this._update(sheet, totals);
            }
            const address = data?.shippingAddress ?? {};
            const estimate = await rest(this.options, cartPath(sheet.cart, 'estimate-shipping-methods'), {
                method: 'POST',
                body: {
                    address: {
                        city: address.locality,
                        region: address.administrativeArea,
                        country_id: address.countryCode,
                        postcode: address.postalCode,
                        save_in_address_book: 0,
                    },
                },
            });
            const methods = (Array.isArray(estimate) ? estimate : []).filter((method) => method?.available);
            if (methods.length === 0) {
                return {
                    ...(sheet.last ?? {}),
                    error: { reason: 'SHIPPING_ADDRESS_UNSERVICEABLE', message: this._t(PHRASES.noShipping), intent: 'SHIPPING_ADDRESS' },
                };
            }
            let selected = null;
            if (this.options.skipReview) {
                const wanted = data?.shippingOptionData?.id;
                selected = wanted && wanted !== UNSELECTED_OPTION
                    ? methods.find((method) => this._optionId(method) === wanted) ?? methods[0]
                    : methods[0];
            }
            sheet.selected = selected;
            const regionId = await regionIdOf(this.options, text(address.countryCode), text(address.administrativeArea));
            const totals = await rest(this.options, cartPath(sheet.cart, 'totals-information'), {
                method: 'POST',
                body: {
                    addressInformation: {
                        address: {
                            countryId: address.countryCode,
                            region: address.administrativeArea,
                            regionId,
                            postcode: address.postalCode,
                        },
                        shipping_method_code: selected?.method_code,
                        shipping_carrier_code: selected?.carrier_code,
                    },
                },
            });
            return this._update(sheet, totals, methods, selected);
        } catch (error) {
            console.error(`[hyperion-braintree-googlepay-express] the sheet could not be updated: ${describeFailure(error)}`);
            return {
                ...(sheet.last ?? {}),
                error: { reason: 'OTHER_ERROR', message: error?.serverMessage || this._t(PHRASES.failed), intent: data?.callbackTrigger === 'SHIPPING_OPTION' ? 'SHIPPING_OPTION' : 'SHIPPING_ADDRESS' },
            };
        }
    }

    _optionId(method) {
        return `${text(method?.carrier_code)}_${text(method?.method_code)}`;
    }

    /** The sheet update of PayPal_Braintree's `formatPaymentData()`. */
    _update(sheet, totals, methods = null, selected = null) {
        sheet.totals = totals;
        const update = {
            newTransactionInfo: {
                currencyCode: totals?.base_currency_code || this.options.currency,
                displayItems: buildGooglePayDisplayItems(totals?.items ?? [], totals ?? null, Boolean(this.options.priceIncludesTax), (source) => this._t(source)),
                totalPrice: formatAmount(totals?.base_grand_total),
                totalPriceLabel: this._t(PHRASES.total),
                totalPriceStatus: 'FINAL',
            },
        };
        if (methods) {
            sheet.methods = new Map(methods.map((method) => [this._optionId(method), method]));
        }
        if (methods && selected) {
            const format = new Intl.NumberFormat(document.documentElement.lang || undefined, {
                style: 'currency',
                currency: totals?.quote_currency_code || this.options.currency,
            });
            update.newShippingOptionParameters = {
                defaultSelectedOptionId: this._optionId(selected),
                shippingOptions: methods.map((method) => {
                    const price = format.format(Number(method.price_incl_tax ?? method.amount ?? 0));
                    return {
                        id: this._optionId(method),
                        label: method.method_title ? `${price}: ${method.method_title}` : price,
                        description: text(method.carrier_title),
                    };
                }),
            };
        }
        sheet.last = update;
        return update;
    }

    // After the sheet -----------------------------------------------------------

    /**
     * The nonce (3D Secure first for a card that is not network tokenized),
     * then the review page or, on the skip-review path, the order. Answers
     * true when the page is about to leave.
     */
    async _complete({ paymentData, parsed }) {
        const sheet = this._sheet;
        this._say(this._t(PHRASES.busy));
        const email = text(paymentData?.email);
        const shippingSource = paymentData?.shippingAddress ?? null;
        const billingSource = paymentData?.paymentMethodData?.info?.billingAddress ?? null;
        const isNetworkTokenized = parsed?.details?.isNetworkTokenized === true;
        let nonce = parsed.nonce;
        if (!isNetworkTokenized) {
            nonce = await verifyThreeDSecure({
                loader: this.context,
                authorization: this._token,
                nonce,
                bin: text(parsed?.details?.bin),
                storedCard: false,
                savingCard: false,
                config: this.options.threeDSecure && typeof this.options.threeDSecure === 'object' ? this.options.threeDSecure : null,
                amount: formatAmount(sheet?.totals?.base_grand_total ?? sheet?.cart?.base?.grandTotal),
                billing: threeDSecureAddress(billingSource),
                shipping: threeDSecureAddress(shippingSource),
                email,
                messages: { failed: this._t(PHRASES.verifyFailed), addressTooLong: this._t(PHRASES.addressTooLong) },
            });
        }
        const deviceData = await getDeviceData(this.context, this._token);
        if (!this.options.skipReview) {
            const shippingAddress = reviewAddress(shippingSource, email);
            const billingAddress = reviewAddress(billingSource, email);
            submitReviewForm(this.options.reviewUrl, {
                details: {
                    shippingAddress,
                    billingAddress,
                    name: shippingAddress?.name || billingAddress?.name,
                },
                nonce,
                isNetworkTokenized,
                deviceData: deviceData ?? '',
            });
            return true;
        }
        await this._placeWithoutReview(sheet, { email, shippingSource, billingSource, nonce, deviceData });
        return true;
    }

    /** Skip-review path: shipping and payment information through the web API, then the success page. */
    async _placeWithoutReview(sheet, { email, shippingSource, billingSource, nonce, deviceData }) {
        const cart = sheet.cart;
        let shipping = null;
        if (cart.isVirtual !== true) {
            const method = sheet.selected;
            if (!method) throw new Error('no shipping method was chosen in the sheet');
            shipping = await restAddress(this.options, shippingSource, email);
            await rest(this.options, cartPath(cart, 'shipping-information'), {
                method: 'POST',
                body: {
                    addressInformation: {
                        shipping_method_code: method.method_code,
                        shipping_carrier_code: method.carrier_code,
                        shipping_address: shipping,
                    },
                },
            });
        }
        const billing = text(billingSource?.address1) !== ''
            ? await restAddress(this.options, billingSource, email)
            : shipping;
        if (!billing) throw new Error('the sheet gave no billing address');
        await rest(this.options, cartPath(cart, 'payment-information'), {
            method: 'POST',
            body: {
                email,
                paymentMethod: {
                    method: GOOGLE_PAY_METHOD,
                    additional_data: {
                        payment_method_nonce: nonce,
                        ...(typeof deviceData === 'string' && deviceData !== '' ? { device_data: deviceData } : {}),
                    },
                },
                billing_address: billing,
            },
        });
        this.context.redirect(this.options.successUrl);
    }

    // Feedback -----------------------------------------------------------------

    _t(source) {
        return this.context && typeof this.context.t === 'function' ? this.context.t(source) : source;
    }

    _signal(type, detail = {}) {
        this.dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true, detail }));
    }

    /** Show `message` in the page toast; an unexpected `error` is logged once. */
    _fail(message, error = null) {
        if (error && !error.handled && error.name !== 'AbortError') {
            console.error(`[hyperion-braintree-googlepay-express] the payment failed: ${describeFailure(error)}`);
        }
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
