// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * <hc-payment-braintree-lpm> -- local payment methods through Braintree
 * (`braintree_local_payment`: Bancontact, EPS, iDEAL, MyBank, P24, BLIK).
 *
 * The method owns Place Order, like core's `method-renderer/lpm.js`: each
 * bank method the quote qualifies for is a button that pays and orders.
 *   1. On selection the Braintree client and the `local-payment` component
 *      load and the instance is created, so a click has nothing to wait
 *      for: the bank opens in a window, and a browser lets a page open one
 *      only inside the click. The buttons stay `aria-disabled` until the
 *      instance exists and while the quote is being updated; once pressed
 *      they are busy (`aria-busy` only: the pressed button holds the focus
 *      and must not be read as unavailable).
 *   2. The buttons are the methods of `allowedMethods` that fit the quote
 *      as core filters them (billing country, the shipping country when
 *      the method checks it, the base currency, the base grand total within
 *      the method's bounds). Pay upon invoice is not offered. When none fits
 *      the row says so.
 *   3. A click reads the checkout's gate as it stands (agreements
 *      included): closed, the click saves what is pending and names what is
 *      missing, and the next click pays. Open, `startPayment()` runs in the
 *      same task with the base amount and currency, the shopper's email,
 *      names and phone digits, and the shipping address (only the country
 *      on a virtual quote).
 *   4. The nonce Braintree answers with goes to the order at once
 *      (`context.placeOrder()`). The payment was made for the amount and the
 *      address of the click: when either changed while the bank window was
 *      open, the order does not go out (`validate()` compares them on the
 *      quote the order pipeline settled) and the shopper pays again.
 * One payment at a time; closing the bank window is not an error. Nothing
 * of the payment is stored in the browser. Core checks no reCAPTCHA form
 * on a local payment order.
 */
import { LitElement, html, nothing } from 'lit';
import { state } from 'lit/decorators.js';
import { SignalWatcher } from '@lit-labs/signals';

import type {
    CheckoutSnapshot,
    PaymentContext,
    PaymentMethodInfo,
    Unsubscribe,
    VaultTokenInfo,
} from '../../../../extension-api.js';
import { firstPartyOf, type FirstPartyQuote, type FirstPartyServices } from '../first-party.js';
import { getBraintreeClient } from '@magentofullstackdev/hyperion-shared/payments/braintree/client';
import { describeFailure } from '@magentofullstackdev/hyperion-shared/payments/failure';
import { digitsOnly } from '@magentofullstackdev/hyperion-shared/payments/braintree/format';
import { loadBraintreeModule } from '@magentofullstackdev/hyperion-shared/payments/braintree/sdk';
import type {
    LocalPaymentAddress,
    LocalPaymentInstance,
    LocalPaymentStartOptions,
    LocalPaymentTokenizePayload,
} from '@magentofullstackdev/hyperion-shared/payments/braintree/types';
import {
    BRAINTREE_LPM_CODE,
    getBraintreeLpmConfig,
    type BraintreeLpmConfig,
    type LocalPaymentMethodConfig,
} from './config.js';
import { getBaseCurrencyCode, getBaseGrandTotal } from './quote.js';
import { focusMethodAfterRetry, liveLine, writeLine } from '../live-line.js';

type Status = 'idle' | 'loading' | 'ready' | 'error';

/** The method the checkout never offers as a button: it needs a form of its own. */
const PAY_UPON_INVOICE = 'pay_upon_invoice';

function isWithinThreshold(total: number, method: LocalPaymentMethodConfig): boolean {
    if (method.threshold.min !== undefined && total < method.threshold.min) return false;
    if (method.threshold.max !== undefined && total > method.threshold.max) return false;
    return true;
}

function isValidIn(list: readonly string[], value: string | undefined): boolean {
    return list.length === 0 || (value !== undefined && list.includes(value));
}

/**
 * The methods a button is drawn for, filtered as core's renderer filters
 * them (`isValidCountryAndCurrency()`): none without a billing address.
 */
export function localPaymentMethodsFor(config: BraintreeLpmConfig, quote: FirstPartyQuote): LocalPaymentMethodConfig[] {
    const billing = quote.billingAddress;
    if (!billing) return [];
    const total = Number(quote.totals?.base_grand_total ?? NaN);
    const currency = getBaseCurrencyCode(quote);
    return config.allowedMethods.filter((method) => method.method !== PAY_UPON_INVOICE
        && Number.isFinite(total) && isWithinThreshold(total, method)
        && isValidIn(method.currencies, currency)
        && isValidIn(method.countries, billing.country_id)
        && (!method.checkShipping || isValidIn(method.countries, quote.shippingAddress?.country_id)));
}

/** The address a local payment carries: the shipping address, or only the country on a virtual quote. */
export function localPaymentAddress(quote: FirstPartyQuote): LocalPaymentAddress {
    const shipping = quote.shippingAddress;
    if (!shipping) return { countryCode: quote.billingAddress?.country_id ?? '' };
    const [streetAddress = '', extendedAddress] = shipping.street;
    const region = shipping.region?.region ?? '';
    return {
        streetAddress,
        ...(extendedAddress ? { extendedAddress } : {}),
        locality: shipping.city,
        postalCode: shipping.postcode ?? '',
        ...(region !== '' ? { region } : {}),
        countryCode: shipping.country_id,
    };
}

/** What `startPayment()` receives, the start callback apart. */
export function buildStartPaymentOptions(
    paymentType: string,
    config: BraintreeLpmConfig,
    quote: FirstPartyQuote,
    email: string
): Omit<LocalPaymentStartOptions, 'onPaymentStart'> {
    const billing = quote.billingAddress;
    return {
        paymentType,
        amount: getBaseGrandTotal(quote),
        currencyCode: getBaseCurrencyCode(quote),
        email,
        givenName: billing?.firstname ?? '',
        surname: billing?.lastname ?? '',
        phone: digitsOnly(billing?.telephone),
        address: localPaymentAddress(quote),
        fallback: { url: config.fallbackUrl, buttonText: config.fallbackButtonText },
    };
}

/** What a payment is bound to: the amount, the currency and the address it was started with. */
export function paymentFingerprint(quote: FirstPartyQuote): string {
    return JSON.stringify([getBaseGrandTotal(quote), getBaseCurrencyCode(quote), localPaymentAddress(quote)]);
}

/** Braintree's codes for a bank window the shopper closed. */
const CLOSED_CODES: readonly string[] = ['LOCAL_PAYMENT_POPUP_CLOSED', 'LOCAL_PAYMENT_WINDOW_CLOSED'];

export class PaymentBraintreeLpm extends SignalWatcher(LitElement) {
    public static readonly hyperionApi = '1';

    /**
     * Offered with a client token and at least one bank method (pay upon
     * invoice apart) that accepts the base currency.
     */
    public static canMakePayment(args: { config: Readonly<Record<string, unknown>>; snapshot?: CheckoutSnapshot }): boolean {
        const config = getBraintreeLpmConfig({ payment: { [BRAINTREE_LPM_CODE]: { ...args.config } } });
        if (!config?.clientToken) return false;
        const base = args.snapshot?.currency.base ?? '';
        return config.allowedMethods.some((method) => method.method !== PAY_UPON_INVOICE
            && (method.currencies.length === 0 || method.currencies.includes(base)));
    }

    /** Core checks no reCAPTCHA form on a local payment order. */
    public static hyperionRecaptchaAction(): null {
        return null;
    }

    public context!: PaymentContext;
    public options: Readonly<Record<string, unknown>> = {};
    public method!: PaymentMethodInfo;
    public config: Readonly<Record<string, unknown>> = {};
    public token: VaultTokenInfo | null = null;
    /** The bank buttons complete the order, like core's renderer. */
    public readonly ownsPlaceOrder = true;

    @state() private _status: Status = 'idle';
    @state() private _note: string | null = null;
    @state() private _alert: string | null = null;
    /** A bank window is open or the order is on its way: the buttons ignore clicks. */
    @state() private _paying = false;
    /** The checkout is saving what a click found pending: the buttons wait. */
    @state() private _checking = false;
    @state() private _settling = false;
    @state() private _orderUnderWay = false;

    private _instance: LocalPaymentInstance | null = null;
    /** The nonce on its way to the order and what its payment was made for; memory only. */
    private _payment: { nonce: string; fingerprint: string } | null = null;
    private _generation = 0;
    private _initQueued = false;
    private _unsubscribe: Unsubscribe | null = null;

    public override createRenderRoot(): HTMLElement { return this; }

    private get _services(): FirstPartyServices {
        const services = firstPartyOf(this.context);
        if (services === null) throw new Error('the Braintree local payment renderer needs the first-party context');
        return services;
    }

    private _config(): BraintreeLpmConfig | null {
        return getBraintreeLpmConfig(this._services.config());
    }

    public override connectedCallback(): void {
        super.connectedCallback();
        const follow = (snapshot: CheckoutSnapshot): void => {
            this._settling = snapshot.isSettling;
            this._orderUnderWay = snapshot.isPlacingOrder;
        };
        follow(this.context.snapshot());
        this._unsubscribe = this.context.subscribe(follow);
        this.dispatchEvent(new CustomEvent('hyperion-payment:ready', { bubbles: true, composed: true, detail: {} }));
    }

    public override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._unsubscribe?.();
        this._unsubscribe = null;
        this._generation++;
        this._status = 'idle';
        this._paying = false;
        this._checking = false;
        this._payment = null;
        void this._teardown();
    }

    public override render(): unknown {
        const config = this._config();
        const methods = config === null ? [] : localPaymentMethodsFor(config, this._services.quote());
        const ready = this._status === 'ready' && this._instance !== null;
        const busy = this._paying || this._orderUnderWay;
        const working = this._checking || busy;
        const blocked = (!ready || this._settling) && !working;
        const status = this._status === 'loading'
            ? this.context.t('Loading the payment methods...')
            : busy ? this.context.t('Processing your order…') : this._note;
        return html`
            <div>
                ${liveLine('status', status, 'mb-3 text-sm text-muted')}
                ${liveLine('alert', this._alert, 'mb-3 text-sm text-danger')}
                <div class="space-y-3">
                    ${this._status === 'error'
                        ? html`<button type="button" class="text-sm text-primary-strong hover:underline" @click=${this._onRetry}>
                              ${this.context.t('Try again')}
                          </button>`
                        : nothing}
                    ${methods.length === 0
                        ? html`<p class="text-sm text-muted" data-lpm-none>
                              ${this.context.t('There are currently no available payment methods with your selected shipping/billing address or cart total.')}
                          </p>`
                        : html`<p class="text-sm text-muted">${this.context.t('Choose your bank method. Your order is placed as soon as the payment is confirmed.')}</p>
                              <div class="flex flex-wrap gap-3">
                                  ${methods.map((method) => this._renderButton(config as BraintreeLpmConfig, method, blocked, working))}
                              </div>`}
                </div>
            </div>
        `;
    }

    private _renderButton(config: BraintreeLpmConfig, method: LocalPaymentMethodConfig, blocked: boolean, working: boolean): unknown {
        const icon = config.paymentIcons[method.method];
        return html`<button type="button"
                class="inline-flex min-h-11 items-center gap-3 rounded-md border border-field bg-surface px-4 py-2 text-sm font-semibold text-brand hover:bg-surface-raised focus:outline-none focus:ring-2 focus:ring-accent aria-disabled:cursor-not-allowed aria-disabled:opacity-60 aria-busy:cursor-wait aria-busy:opacity-60"
                aria-disabled=${blocked ? 'true' : 'false'}
                aria-busy=${working ? 'true' : 'false'}
                data-lpm-method=${method.method}
                @click=${(event: Event) => this._onPay(method.method, event)}>
            ${icon ? html`<img src=${icon} alt="" class="h-6 w-auto" />` : nothing}
            <span>${this.context.t('Pay with {method}', { method: method.label })}</span>
        </button>`;
    }

    protected override updated(): void {
        if (this._initQueued || !this.isConnected || this._status !== 'idle') return;
        this._initQueued = true;
        queueMicrotask(() => {
            this._initQueued = false;
            if (this.isConnected && this._status === 'idle') void this._init();
        });
    }

    private async _init(): Promise<void> {
        const generation = ++this._generation;
        const stale = (): boolean => generation !== this._generation || !this.isConnected;
        this._status = 'loading';
        this._alert = null;
        const config = this._config();
        let client;
        let localPayment;
        try {
            if (!config?.clientToken) throw new Error('missing Braintree client token');
            [client, localPayment] = await Promise.all([
                getBraintreeClient(this.context, config.clientToken),
                loadBraintreeModule(this.context, 'local-payment'),
            ]);
        } catch (err) {
            if (stale()) return;
            console.error(`[hyperion-checkout] Braintree local payments could not be loaded: ${describeFailure(err)}`);
            this._status = 'error';
            this._alert = this.context.t('The payment methods could not be loaded. Try again or choose another payment method.');
            return;
        }
        if (stale()) return;
        try {
            const instance = await localPayment.create({
                client,
                ...(config.merchantAccountId ? { merchantAccountId: config.merchantAccountId } : {}),
                redirectUrl: false,
            });
            if (stale()) {
                void instance.teardown().catch(() => undefined);
                return;
            }
            this._instance = instance;
            this._status = 'ready';
        } catch (err) {
            if (stale()) return;
            this._status = 'error';
            console.error(`[hyperion-checkout] Braintree local payments are not available: ${describeFailure(err)}`);
            this.dispatchEvent(new CustomEvent('hyperion-payment:error', {
                bubbles: true,
                composed: true,
                detail: { message: '', fatal: true },
            }));
        }
    }

    private async _teardown(): Promise<void> {
        const instance = this._instance;
        this._instance = null;
        if (!instance) return;
        try {
            await instance.teardown();
        } catch (err) {
            console.error(`[hyperion-checkout] Braintree local payment teardown failed: ${describeFailure(err)}`);
        }
    }

    /**
     * The click of a bank button. Synchronous up to `startPayment()`: the
     * bank window may only open inside the click.
     */
    private _onPay(paymentType: string, event: Event): void {
        event.preventDefault();
        if (this._paying || this._checking) return;
        const instance = this._instance;
        const config = this._config();
        const snapshot = this.context.snapshot();
        if (instance === null || config === null || this._status !== 'ready' || snapshot.isSettling || snapshot.isPlacingOrder) return;
        const blocker = snapshot.blocker;
        if (blocker !== null) {
            // Put the pending edits on the quote for the next click and name
            // what is missing; a save that went through leaves the message,
            // because the shopper has to press again.
            this.context.setError(blocker);
            this._checking = true;
            void this.context.requestCheckoutValidation().then((ok) => {
                if (ok) this.context.setError(blocker);
            }, () => undefined).finally(() => {
                this._checking = false;
            });
            return;
        }
        const quote = this._services.quote();
        const fingerprint = paymentFingerprint(quote);
        const options: LocalPaymentStartOptions = {
            ...buildStartPaymentOptions(paymentType, config, quote, snapshot.email),
            onPaymentStart: (_data, start) => start(),
        };
        this.context.setError(null);
        this._note = null;
        this._alert = null;
        this._paying = true;
        let started: Promise<LocalPaymentTokenizePayload>;
        try {
            started = instance.startPayment(options);
        } catch (err) {
            this._paying = false;
            this._paymentFailed(err);
            return;
        }
        void this._complete(started, fingerprint, this._generation);
    }

    private async _complete(started: Promise<LocalPaymentTokenizePayload>, fingerprint: string, generation: number): Promise<void> {
        const stale = (): boolean => generation !== this._generation || !this.isConnected;
        let nonce: string;
        try {
            nonce = (await started).nonce;
        } catch (err) {
            if (stale()) return;
            this._paying = false;
            this._paymentFailed(err);
            return;
        }
        if (stale()) return;
        this._payment = { nonce, fingerprint };
        let placed = false;
        try {
            const outcome = await this.context.placeOrder({ additional_data: { payment_method_nonce: nonce } });
            placed = outcome.status === 'placed' || outcome.status === 'redirect';
        } catch (err) {
            console.error(`[hyperion-checkout] the local payment order failed: ${describeFailure(err)}`);
        } finally {
            // Once the order exists the buttons stay busy until the browser leaves the page.
            if (!placed && !stale()) {
                this._payment = null;
                this._paying = false;
            }
        }
    }

    /** What the bank window or the SDK answered instead of a nonce, shown without the SDK's own text. */
    private _paymentFailed(err: unknown): void {
        const code = String((err as { code?: unknown } | null)?.code ?? '');
        if (code === 'LOCAL_PAYMENT_ALREADY_IN_PROGRESS') return;
        if (CLOSED_CODES.includes(code)) {
            writeLine(this, () => this._note, this.context.t('The payment window was closed. Your order was not placed.'), (text) => { this._note = text; });
            return;
        }
        let message: string;
        if (code === 'LOCAL_PAYMENT_WINDOW_OPEN_FAILED') {
            message = this.context.t('The payment window could not be opened. Allow pop-up windows for this site and try again.');
        } else if (code === 'LOCAL_PAYMENT_START_PAYMENT_FAILED') {
            message = this.context.t('The payment could not be started. Please try again or choose another payment method.');
        } else {
            console.error(`[hyperion-checkout] the local payment failed: ${describeFailure(err)}`);
            message = this.context.t('The payment could not be completed. Please try again or choose another payment method.');
        }
        writeLine(this, () => this._alert, message, (text) => { this._alert = text; });
    }

    private _onRetry = (): void => {
        this._status = 'idle';
        this._alert = null;
        focusMethodAfterRetry(this);
    };

    /**
     * Asked by the order pipeline on the quote it settled: the payment on
     * its way must have been made for this amount and this address.
     */
    public validate(): boolean {
        const payment = this._payment;
        if (payment === null) return true;
        if (payment.fingerprint === paymentFingerprint(this._services.quote())) return true;
        this._payment = null;
        writeLine(this, () => this._alert, this.context.t('Your order total or shipping address changed during the payment. Please pay again.'), (text) => {
            this._alert = text;
        });
        return false;
    }

    /** The nonce was spent on an order that failed: the shopper pays again. */
    public orderFailed(): void {
        this._payment = null;
    }
}

if (!customElements.get('hc-payment-braintree-lpm')) {
    customElements.define('hc-payment-braintree-lpm', PaymentBraintreeLpm);
}

declare global {
    interface HTMLElementTagNameMap { 'hc-payment-braintree-lpm': PaymentBraintreeLpm; }
}
