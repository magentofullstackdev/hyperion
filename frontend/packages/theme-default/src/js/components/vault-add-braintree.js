// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { html, nothing } from 'lit';
import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';
import { getBraintreeClient, getDeviceData } from '@magentofullstackdev/hyperion-shared/payments/braintree/client';
import { syncHostedFieldErrors } from '@magentofullstackdev/hyperion-shared/payments/braintree/hosted-field-errors';
import { resolveHostedFieldStyles } from '@magentofullstackdev/hyperion-shared/payments/braintree/hosted-field-styles';
import { loadBraintreeModule } from '@magentofullstackdev/hyperion-shared/payments/braintree/sdk';
import { verifyCardAddThreeDSecure } from '@magentofullstackdev/hyperion-shared/payments/braintree/three-d-secure';
import { describeFailure, isClosedWindow, isExpectedFailure } from '@magentofullstackdev/hyperion-shared/payments/failure';
import { BRAINTREE_PAYPAL_NAMESPACE, loadPaypalSdkFromParams } from '@magentofullstackdev/hyperion-shared/payments/paypal-sdk-params';
import { restoreLostFocus } from '../lib/focus-trap.js';

/** Time limit of the request that stores the method, body included. */
export const SAVE_TIMEOUT_MS = 20000;

/** How long a repeated sentence stays away from its live line, so a reader speaks it again. */
export const REPEAT_GAP_MS = 100;

/** Height of the PayPal button, reserved before it renders. */
export const PAYPAL_BUTTON_HEIGHT = 45;

const PAYPAL_SDK_URL = 'https://www.paypal.com/sdk/js';
/** The amount PayPal_Braintree sends with the vault flow of the account page. */
const PAYPAL_VAULT_AMOUNT = '0';

const FIELDS = ['number', 'expirationDate', 'cvv'];

/**
 * The Hosted Fields event of a field that loses the focus. Its name is also
 * a Tailwind utility, and the stylesheet build reads every word of this file
 * as a class candidate: the name is assembled so the utility stays out.
 */
const FIELD_LEFT_EVENT = ['bl', 'ur'].join('');

const FIELD_LABELS = {
    number: 'Card number',
    expirationDate: 'Expiry date',
    cvv: 'Security code (CVV)',
};

const FIELD_ERRORS = {
    number: 'Enter a valid card number.',
    expirationDate: 'Enter a valid expiry date.',
    cvv: 'Enter a valid security code.',
};

const TOKENIZE_ERRORS = {
    HOSTED_FIELDS_FIELDS_EMPTY: 'Enter your card details to continue.',
    HOSTED_FIELDS_FIELDS_INVALID: 'Some card details are not valid. Check the highlighted fields.',
    HOSTED_FIELDS_TOKENIZATION_FAIL_ON_DUPLICATE: 'This card is already stored in your account. Pick it from your stored cards or use another one.',
    HOSTED_FIELDS_TOKENIZATION_CVV_VERIFICATION_FAILED: 'The security code could not be verified. Check it and try again.',
    HOSTED_FIELDS_TOKENIZATION_NETWORK_ERROR: 'The payment service could not be reached. Check your connection and try again.',
};

/** Tokenization refusals that are the shopper's to fix: shown, not logged. */
const ROUTINE_TOKENIZE_CODES = new Set([
    'HOSTED_FIELDS_FIELDS_EMPTY',
    'HOSTED_FIELDS_FIELDS_INVALID',
    'HOSTED_FIELDS_TOKENIZATION_FAIL_ON_DUPLICATE',
    'HOSTED_FIELDS_TOKENIZATION_CVV_VERIFICATION_FAILED',
]);

/** English sources of the element's sentences, read through `context.t()`. */
export const PHRASES = Object.freeze({
    cardForm: 'Add a card',
    paypalForm: 'Add a PayPal account',
    billingAddress: 'Billing Address',
    newAddress: 'Add New Address',
    noAddress: 'Add a billing address to your address book before you save a card.',
    save: 'Save',
    tryAgain: 'Try again',
    cardLoading: 'Loading the secure card form...',
    cardLoadFailed: 'The secure payment form could not be loaded. Try again or choose another payment method.',
    paypalLoading: 'Loading PayPal...',
    paypalLoadFailed: 'PayPal could not be loaded. Try again or choose another payment method.',
    notReady: 'The payment form is still loading. Please wait a moment and try again.',
    notAccepted: '{type} cards are not accepted. Please use another card.',
    tokenizeFailed: 'Your card could not be processed. Check the details or use another card.',
    cardSaving: 'Saving your card...',
    verifyFailed: 'Your card could not be verified, so it was not saved. Please try another card.',
    verifyCanceled: 'The card verification was canceled, so the card was not saved.',
    paypalSaving: 'Saving your PayPal account...',
    paypalCanceled: 'The PayPal window was closed. Your PayPal account was not saved.',
    paypalFailed: 'Your PayPal account could not be saved. Please try again.',
    saveFailed: 'Something went wrong with your request. Please try again later.',
    sessionExpired: 'Your session has expired. Please sign in again.',
});

let instanceCount = 0;

/** The absolute URL of `value` when it is on the page's origin, null otherwise. */
function sameOriginUrl(value) {
    if (typeof value !== 'string' || value === '') return null;
    try {
        const url = new URL(value, window.location.href);
        return url.origin === window.location.origin ? url.href : null;
    } catch {
        return null;
    }
}

function text(value) {
    return typeof value === 'string' ? value : '';
}

/** The saved addresses the options carry, each with the fields tokenization reads. */
function readAddresses(value) {
    if (!Array.isArray(value)) return [];
    return value.filter((item) => item && typeof item === 'object' && typeof item.id === 'string' && item.id !== ''
        && item.address && typeof item.address === 'object');
}

/**
 * The billing address of Hosted Fields `tokenize()`, from an address of the
 * options (REST field names, `region_code` flat).
 */
export function tokenizeBillingAddress(address) {
    const street = Array.isArray(address?.street) ? address.street.map(text) : [];
    const values = {
        firstName: text(address?.firstname),
        lastName: text(address?.lastname),
        streetAddress: street[0] ?? '',
        extendedAddress: street.slice(1).filter((line) => line !== '').join(' '),
        locality: text(address?.city),
        region: text(address?.region_code),
        postalCode: text(address?.postcode),
        countryCodeAlpha2: text(address?.country_id),
    };
    // An empty value is left out: the gateway checks what it receives.
    return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''));
}

/**
 * The PayPal SDK script of the vault flow: the parameters Braintree's
 * `loadPayPalSDK({ vault: true })` puts in it (the buttons component, the
 * vault flag, the `tokenize` intent, the merchant's PayPal client id), plus
 * the PayPal locale the checkout passes too.
 */
export function paypalVaultSdkUrl(clientId, locale) {
    const url = new URL(PAYPAL_SDK_URL);
    url.searchParams.set('client-id', clientId);
    url.searchParams.set('components', 'buttons');
    url.searchParams.set('vault', 'true');
    url.searchParams.set('intent', 'tokenize');
    if (/^[a-z]{2}_[A-Z]{2}$/.test(locale)) url.searchParams.set('locale', locale);
    return url.href;
}

/** A failed request that stores the method: `unauthorized` for an expired session, else `failed`. */
class SaveError extends Error {
    constructor(kind, message) {
        super(message);
        this.name = 'SaveError';
        this.kind = kind;
    }
}

/**
 * The form that stores a Braintree card or PayPal account from the
 * account's "Stored Payment Methods" page, the first-party element of the
 * `braintree_card` and `braintree_paypal` entries of the vault management
 * pool. `<hyperion-vault-add>` creates it when the shopper opens the form,
 * hands it `context` (its storefront context) and `options`
 * (`HyperionCheckout\Model\Payment\Braintree\VaultAddConfig`), and removes
 * it when the form closes: nothing of the gateway loads before that press,
 * and every SDK instance is torn down on disconnect.
 *
 * `options.mode` `card`: a billing address chooser (the saved addresses,
 * the default billing address selected, and a link to a new address; no
 * address at all gives only a sentence and that link, and loads nothing),
 * then Braintree Hosted Fields for the number, the expiry date and the
 * security code, and Save. Save tokenizes once at a time with the billing
 * address and the vault flag, runs 3D Secure as PayPal_Braintree does for a
 * card added from the account when `threeDSecure.enabled` (a refused or
 * canceled authentication stores nothing and says so), then posts the
 * nonce to `vaultUrl`.
 *
 * `options.mode` `paypal`: the PayPal button of the vault flow, the SDK in
 * its own namespace (`hyperionBraintreePaypal`, never `window.paypal`, which
 * another PayPal integration of the page may own). A closed PayPal window
 * is a status note, not an error.
 *
 * The request to `vaultUrl` (Braintree's `POST /V1/braintree/mine/payment/vault`,
 * same origin) sends `{"payment":{"payment_method_code","payment_method_nonce","device_data"}}`
 * (the device data only when there is one) as JSON, with
 * `X-Requested-With: XMLHttpRequest` (the web API honors the session cookie
 * only then) and a time limit. A stored method dispatches
 * `hyperion-vault:added`; a failure shows a sentence of its own, never what
 * the server or the gateway answered.
 *
 * Status and errors are two live lines (`role="status"`, `role="alert"`)
 * that exist empty from the first render, in a box that keeps one line of
 * height, so a sentence that comes or goes moves nothing below the form.
 * The field boxes have fixed heights before the iframes arrive. The Save
 * button stays focusable while busy (`aria-disabled`, `aria-busy`).
 *
 * Light DOM: the page's Tailwind classes style it.
 *
 * @summary Stores a Braintree card or PayPal account from the customer account.
 *
 * @fires hyperion-vault:ready - Bubbles and is composed; no detail. Sent after the first render; the host shows the form and focuses its first control.
 * @fires hyperion-vault:added - Bubbles and is composed; no detail. The method is stored; the host reloads the page.
 * @fires hyperion-vault:error - Bubbles and is composed; no detail. Sent instead of `ready` when the options cannot be used; the host shows its generic message.
 *
 * @example
 * <!-- Created by <hyperion-vault-add> on the open press, `context` and `options` set before it connects. -->
 * <hyperion-vault-add-braintree></hyperion-vault-add-braintree>
 */
export class HyperionVaultAddBraintree extends HyperionLightElement {
    /** Major of the extension API this element was written for. */
    static hyperionApi = '1';

    static properties = {
        _phase: { state: true },
        _busy: { state: true },
        _statusText: { state: true },
        _alertText: { state: true },
        _addressId: { state: true },
        _fields: { state: true },
        _brand: { state: true },
    };

    constructor() {
        super();
        this.context = null;
        this.options = null;
        /** `loading`, `ready` or `failed`: the gateway's widgets. */
        this._phase = 'loading';
        this._busy = false;
        this._statusText = '';
        this._alertText = '';
        this._addressId = '';
        this._fields = this._freshFields();
        this._brand = null;
        this._ids = `hyperion-vault-braintree-${++instanceCount}`;
        this._generation = 0;
        this._abort = null;
        this._hostedFields = null;
        this._checkout = null;
        this._button = null;
        this._started = false;
    }

    get _mode() {
        return this.options?.mode === 'paypal' ? 'paypal' : 'card';
    }

    get _addresses() {
        return readAddresses(this.options?.addresses);
    }

    _t(source, params) {
        const t = this.context?.t;
        return typeof t === 'function' ? t(source, params) : source;
    }

    _freshFields() {
        return Object.fromEntries(FIELDS.map((name) => [name, { focused: false, invalid: false }]));
    }

    _emit(name) {
        this.dispatchEvent(new CustomEvent(`hyperion-vault:${name}`, { bubbles: true, composed: true }));
    }

    connectedCallback() {
        super.connectedCallback();
        this._generation++;
        this._abort = new AbortController();
        this._phase = 'loading';
        this._busy = false;
        this._statusText = '';
        this._alertText = '';
        this._fields = this._freshFields();
        this._brand = null;
        this._started = false;
        const addresses = this._addresses;
        this._addressId = (addresses.find((item) => item.isDefault === true) ?? addresses[0])?.id ?? '';
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._generation++;
        this._abort?.abort();
        this._abort = null;
        void this._teardown();
    }

    /** What the options lack for the mode, null when they can be used. */
    _optionsProblem() {
        const options = this.options;
        if (!this.context || !options || typeof options !== 'object') return 'no context or options';
        if (typeof options.clientToken !== 'string' || options.clientToken === '') return 'no client token';
        if (sameOriginUrl(options.vaultUrl) === null) return 'no vault URL on the page origin';
        return null;
    }

    updated() {
        if (this._hostedFields) {
            syncHostedFieldErrors(this._hostedFields, Object.fromEntries(FIELDS.map((name) => [name, this._fieldError(name)])));
        }
        if (this._started) return;
        this._started = true;
        const problem = this._optionsProblem();
        if (problem !== null) {
            console.error(`[hyperion-vault-add-braintree] the form cannot start: ${problem}`);
            this._emit('error');
            return;
        }
        this._emit('ready');
        if (this._mode === 'paypal') {
            void this._initPaypal();
        } else if (this._addresses.length > 0) {
            void this._initCard();
        } else {
            this._phase = 'ready';
        }
    }

    // Live lines ----------------------------------------------------------

    /**
     * Write a sentence in a live line: the same sentence again is emptied
     * first and written back a moment later, so a reader speaks it again.
     */
    _say(kind, sentence) {
        const key = kind === 'alert' ? '_alertText' : '_statusText';
        const next = sentence || '';
        // The line on screen counts too: a sentence emptied and written again before
        // the next render never left it.
        const shown = this.querySelector(`[role="${kind === 'alert' ? 'alert' : 'status'}"]`)?.textContent ?? '';
        if (next === '' || (next !== this[key] && next !== shown)) {
            this[key] = next;
            return;
        }
        this[key] = '';
        const generation = this._generation;
        void this.updateComplete.then(() => {
            setTimeout(() => {
                if (this.isConnected && generation === this._generation && this[key] === '') this[key] = next;
            }, REPEAT_GAP_MS);
        });
    }

    _liveLine(role, sentence, visibleClass) {
        const shown = sentence !== '';
        return html`<p role=${role} class=${shown ? visibleClass : 'sr-only'}>${shown ? sentence : ''}</p>`;
    }

    _messages() {
        return html`
            <div class="min-h-5">
                ${this._liveLine('status', this._statusText, 'text-sm text-muted')}
                ${this._liveLine('alert', this._alertText, 'text-sm text-error-strong')}
            </div>
        `;
    }

    // Rendering -----------------------------------------------------------

    render() {
        return this._mode === 'paypal' ? this._renderPaypal() : this._renderCard();
    }

    _renderPaypal() {
        const failed = this._phase === 'failed';
        return html`
            <form class="mt-4 max-w-xl space-y-4 rounded-xl border border-subtle bg-surface p-5"
                  aria-label=${this._t(PHRASES.paypalForm)}
                  data-hyperion-vault-braintree="paypal"
                  @submit=${(event) => event.preventDefault()}>
                <div class="min-h-[45px] max-w-sm ${failed ? 'hidden' : ''}" data-hyperion-vault-paypal-button></div>
                ${this._messages()}
                ${failed ? this._retryButton() : nothing}
            </form>
        `;
    }

    _renderCard() {
        const addresses = this._addresses;
        const newAddressUrl = sameOriginUrl(this.options?.newAddressUrl);
        const link = newAddressUrl === null
            ? nothing
            : html`<a href=${newAddressUrl}
                      class="inline-flex min-h-6 items-center text-sm font-medium text-primary-strong underline hover:no-underline"
                      data-hyperion-vault-new-address>${this._t(PHRASES.newAddress)}</a>`;
        if (addresses.length === 0) {
            return html`
                <div class="mt-4 max-w-xl space-y-2 rounded-xl border border-subtle bg-surface p-5"
                     role="group"
                     aria-label=${this._t(PHRASES.cardForm)}
                     data-hyperion-vault-braintree="card">
                    <p class="text-sm text-secondary" data-hyperion-vault-no-address>${this._t(PHRASES.noAddress)}</p>
                    ${link}
                </div>
            `;
        }
        const failed = this._phase === 'failed';
        const selectId = `${this._ids}-address`;
        return html`
            <form class="mt-4 max-w-xl space-y-4 rounded-xl border border-subtle bg-surface p-5"
                  novalidate
                  aria-label=${this._t(PHRASES.cardForm)}
                  data-hyperion-vault-braintree="card"
                  @submit=${this._onSubmit}>
                <div>
                    <label for=${selectId} class="mb-1 block text-sm font-medium text-secondary">${this._t(PHRASES.billingAddress)}</label>
                    <select id=${selectId}
                            class="w-full rounded-lg border border-field bg-surface px-4 py-2.5 text-sm text-secondary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary"
                            data-hyperion-vault-address
                            @change=${this._onAddressChange}>
                        ${addresses.map((item) => html`<option value=${item.id} ?selected=${item.id === this._addressId}>${text(item.label)}</option>`)}
                    </select>
                    <div class="mt-1">${link}</div>
                </div>
                <div class="space-y-3 ${failed ? 'hidden' : ''}">
                    ${this._renderField('number')}
                    <div class="grid grid-cols-2 gap-3">
                        ${this._renderField('expirationDate')}
                        ${this._renderField('cvv')}
                    </div>
                </div>
                ${this._messages()}
                ${failed
                    ? this._retryButton()
                    : html`<button type="submit"
                                   class="inline-flex min-h-11 md:min-h-0 items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold shadow-sm hover:bg-primary-hover hover:shadow-md transition-all focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 aria-disabled:cursor-wait aria-disabled:opacity-60"
                                   aria-disabled=${this._busy ? 'true' : nothing}
                                   aria-busy=${this._busy ? 'true' : nothing}
                                   data-hyperion-vault-save>${this._t(PHRASES.save)}</button>`}
            </form>
        `;
    }

    /** The sentence under a field in error, '' for a field that is fine. */
    _fieldError(name) {
        if (name === 'number' && this._brand !== null && !this._isBrandAccepted()) {
            return this._t(PHRASES.notAccepted, { type: this._brand.niceType ?? '' });
        }
        return this._fields[name].invalid ? this._t(FIELD_ERRORS[name]) : '';
    }

    _renderField(name) {
        const view = this._fields[name];
        const message = this._fieldError(name);
        const invalid = message !== '';
        const labelId = `${this._ids}-${name}-label`;
        const errorId = `${this._ids}-${name}-error`;
        return html`
            <div>
                <div class="flex items-center justify-between gap-2">
                    <label id=${labelId}
                           class="block text-sm font-medium text-secondary"
                           @click=${() => this._hostedFields?.focus(name)}>
                        ${this._t(FIELD_LABELS[name])}
                        <span aria-hidden="true" class="text-error">*</span>
                    </label>
                    ${name === 'number' && this._brand
                        ? html`<span class="text-xs font-medium text-muted" data-card-brand>${this._brand.niceType}</span>`
                        : nothing}
                </div>
                <div data-hosted-field=${name}
                     role="group"
                     aria-labelledby=${labelId}
                     aria-describedby=${invalid ? errorId : nothing}
                     class="mt-1 block h-[42px] w-full rounded-md border bg-surface px-3 ${invalid ? 'border-error' : 'border-field'} ${view.focused ? 'ring-2 ring-primary' : ''}"></div>
                ${invalid ? html`<p id=${errorId} class="mt-1 text-sm text-error-strong">${message}</p>` : nothing}
            </div>
        `;
    }

    _retryButton() {
        return html`<button type="button"
                            class="inline-flex min-h-6 items-center text-sm font-medium text-primary-strong underline hover:no-underline"
                            data-hyperion-vault-retry
                            @click=${this._onRetry}>${this._t(PHRASES.tryAgain)}</button>`;
    }

    // Card ----------------------------------------------------------------

    /** Literal colors and font for the iframes, read from the page (they cannot inherit it). */
    _designTokens() {
        const style = getComputedStyle(this);
        const color = (property) => {
            const parts = style.getPropertyValue(property).trim().split(/\s+/);
            return parts.length === 3 && parts.every((part) => /^\d{1,3}$/.test(part)) ? `rgb(${parts.join(', ')})` : '';
        };
        return {
            designTokens: {
                color: style.color || '',
                fontFamily: style.fontFamily || '',
                fontSize: '16px',
                colorMuted: color('--color-muted'),
                colorDanger: color('--color-error'),
            },
        };
    }

    _fieldOptions() {
        const fields = {};
        for (const name of FIELDS) {
            const container = this.querySelector(`[data-hosted-field="${name}"]`);
            if (!container) throw new Error(`hosted field container "${name}" is missing`);
            const label = this._t(FIELD_LABELS[name]);
            fields[name] = { container, iframeTitle: label, internalLabel: label };
        }
        fields.number.placeholder = '4111 1111 1111 1111';
        fields.expirationDate.placeholder = this._t('MM/YY');
        fields.cvv.placeholder = '123';
        return fields;
    }

    async _initCard() {
        const generation = this._generation;
        const stale = () => generation !== this._generation || !this.isConnected;
        this._phase = 'loading';
        this._say('alert', '');
        this._say('status', this._t(PHRASES.cardLoading));
        try {
            const token = this.options.clientToken;
            const [client, hostedFields] = await Promise.all([
                getBraintreeClient(this.context, token),
                loadBraintreeModule(this.context, 'hosted-fields'),
            ]);
            void getDeviceData(this.context, token);
            if (stale()) return;
            await this._teardown();
            if (stale()) return;
            const instance = await hostedFields.create({
                client,
                fields: this._fieldOptions(),
                styles: resolveHostedFieldStyles(this._designTokens()),
            });
            if (stale()) {
                void instance.teardown().catch(() => undefined);
                return;
            }
            instance.on('validityChange', (event) => this._onValidityChange(event));
            instance.on('cardTypeChange', (event) => this._onCardTypeChange(event));
            instance.on('focus', (event) => this._patchField(event.emittedBy, { focused: true }));
            instance.on(FIELD_LEFT_EVENT, (event) => this._onFieldLeft(event));
            // Enter in a card field submits the form, as in a field of the page.
            instance.on('inputSubmitRequest', () => this._submit());
            this._hostedFields = instance;
            this._phase = 'ready';
            this._say('status', '');
        } catch (error) {
            if (stale()) return;
            console.error(`[hyperion-vault-add-braintree] the card fields could not be loaded: ${describeFailure(error)}`);
            this._phase = 'failed';
            this._say('status', '');
            this._say('alert', this._t(PHRASES.cardLoadFailed));
        }
    }

    _patchField(name, patch) {
        if (!this._fields[name]) return;
        this._fields = { ...this._fields, [name]: { ...this._fields[name], ...patch } };
    }

    _onValidityChange(event) {
        const state = event.fields?.[event.emittedBy];
        if (!state) return;
        this._patchField(event.emittedBy, { invalid: !state.isValid && !state.isPotentiallyValid });
    }

    _onFieldLeft(event) {
        const state = event.fields?.[event.emittedBy];
        this._patchField(event.emittedBy, {
            focused: false,
            ...(state ? { invalid: !state.isValid && !state.isEmpty } : {}),
        });
    }

    _onCardTypeChange(event) {
        const card = event.cards?.length === 1 ? event.cards[0] : null;
        this._brand = card ? { type: card.type, niceType: card.niceType } : null;
    }

    /** PayPal_Braintree's check: the detected brand maps to a card type the merchant enabled. */
    _isBrandAccepted() {
        if (!this._brand) return true;
        const mapper = this.options?.ccTypesMapper;
        const available = Array.isArray(this.options?.availableCardTypes) ? this.options.availableCardTypes : [];
        const mageType = mapper && typeof mapper === 'object' ? mapper[this._brand.type] : undefined;
        return typeof mageType === 'string' && available.includes(mageType);
    }

    _onAddressChange(event) {
        this._addressId = event.target.value;
    }

    _onSubmit(event) {
        event.preventDefault();
        this._submit();
    }

    _onRetry() {
        if (this._mode === 'paypal') void this._initPaypal();
        else void this._initCard();
    }

    /** Save: one attempt at a time; a press while one runs is ignored. */
    _submit() {
        if (this._busy) return;
        void this._saveCard();
    }

    async _saveCard() {
        const instance = this._hostedFields;
        if (this._phase !== 'ready' || !instance) {
            this._say('alert', this._t(PHRASES.notReady));
            return;
        }
        if (!this._isBrandAccepted()) {
            this._say('alert', this._t(PHRASES.notAccepted, { type: this._brand?.niceType ?? '' }));
            return;
        }
        const chosen = this._addresses.find((item) => item.id === this._addressId);
        if (!chosen) return;
        const generation = this._generation;
        const signal = this._abort?.signal;
        const stale = () => generation !== this._generation || !this.isConnected;
        this._busy = true;
        this._say('alert', '');
        this._say('status', this._t(PHRASES.cardSaving));
        try {
            let payload;
            try {
                payload = await instance.tokenize({ vault: true, billingAddress: tokenizeBillingAddress(chosen.address) });
            } catch (error) {
                if (stale()) return;
                this._fail(this._explainTokenizeError(error), ROUTINE_TOKENIZE_CODES.has(error?.code) ? null : error);
                return;
            }
            if (stale()) return;

            let nonce = payload.nonce;
            const threeDSecure = this.options.threeDSecure;
            if (threeDSecure && typeof threeDSecure === 'object' && threeDSecure.enabled === true) {
                try {
                    nonce = await verifyCardAddThreeDSecure({
                        loader: this.context,
                        authorization: this.options.clientToken,
                        nonce: payload.nonce,
                        bin: text(payload.details?.bin),
                        ipAddress: text(threeDSecure.ipAddress),
                        messages: {
                            failed: this._t(PHRASES.verifyFailed),
                            canceled: this._t(PHRASES.verifyCanceled),
                        },
                        signal,
                    });
                } catch (error) {
                    if (stale()) return;
                    this._fail(error?.message || this._t(PHRASES.verifyFailed), isExpectedFailure(error) ? null : error);
                    return;
                }
                if (stale()) return;
            }

            const deviceData = await getDeviceData(this.context, this.options.clientToken);
            if (stale()) return;
            await this._store('braintree', nonce, deviceData, signal);
            if (stale()) return;
            this._emit('added');
        } catch (error) {
            if (stale()) return;
            this._failSave(error);
        }
    }

    _explainTokenizeError(error) {
        const code = typeof error?.code === 'string' ? error.code : '';
        if (code === 'HOSTED_FIELDS_FIELDS_EMPTY') {
            for (const name of FIELDS) this._patchField(name, { invalid: true });
        }
        if (code === 'HOSTED_FIELDS_FIELDS_INVALID') {
            const keys = Array.isArray(error?.details?.invalidFieldKeys) ? error.details.invalidFieldKeys : [];
            for (const name of FIELDS) {
                if (keys.includes(name)) this._patchField(name, { invalid: true });
            }
        }
        return this._t(TOKENIZE_ERRORS[code] ?? PHRASES.tokenizeFailed);
    }

    // PayPal --------------------------------------------------------------

    async _initPaypal() {
        const generation = this._generation;
        const stale = () => generation !== this._generation || !this.isConnected;
        this._phase = 'loading';
        this._say('alert', '');
        this._say('status', this._t(PHRASES.paypalLoading));
        try {
            const token = this.options.clientToken;
            const [client, paypalCheckout] = await Promise.all([
                getBraintreeClient(this.context, token),
                loadBraintreeModule(this.context, 'paypal-checkout'),
            ]);
            void getDeviceData(this.context, token, { paypal: true });
            if (stale()) return;
            await this._teardown();
            if (stale()) return;
            const checkout = await paypalCheckout.create({ client });
            if (stale()) {
                void checkout.teardown().catch(() => undefined);
                return;
            }
            this._checkout = checkout;
            if (typeof checkout.getClientId !== 'function') throw new Error('the PayPal component gives no client id');
            const clientId = await checkout.getClientId();
            if (stale()) return;
            const sdk = await loadPaypalSdkFromParams(
                [{ name: 'src', value: paypalVaultSdkUrl(clientId, text(this.options.locale)) }],
                {
                    namespace: BRAINTREE_PAYPAL_NAMESPACE,
                    loadScript: (url, attributes) => this.context.loadScript(url, attributes),
                    nonce: this.context.cspNonce,
                }
            );
            if (stale()) return;
            const container = this.querySelector('[data-hyperion-vault-paypal-button]');
            if (!container || typeof sdk?.Buttons !== 'function') throw new Error('the PayPal SDK has no buttons');
            const button = sdk.Buttons(this._paypalButtonOptions(sdk, checkout, generation));
            if (!button.isEligible()) throw new Error('the PayPal button is not eligible');
            this._button = button;
            container.replaceChildren();
            await button.render(container);
            if (stale()) return;
            this._phase = 'ready';
            this._say('status', '');
        } catch (error) {
            if (stale()) return;
            console.error(`[hyperion-vault-add-braintree] the PayPal button could not be loaded: ${describeFailure(error)}`);
            this._phase = 'failed';
            this._say('status', '');
            this._say('alert', this._t(PHRASES.paypalLoadFailed));
        }
    }

    _paypalButtonOptions(sdk, checkout, generation) {
        const stale = () => generation !== this._generation || !this.isConnected;
        const options = this.options;
        return {
            fundingSource: sdk.FUNDING?.PAYPAL ?? 'paypal',
            style: { height: PAYPAL_BUTTON_HEIGHT },
            // A second account while the first is being stored waits for it.
            onClick: (_data, actions) => (this._busy ? actions.reject() : actions.resolve()),
            createBillingAgreement: () => {
                this._say('alert', '');
                this._say('status', '');
                return checkout.createPayment({
                    flow: 'vault',
                    enableShippingAddress: false,
                    shippingAddressEditable: false,
                    amount: PAYPAL_VAULT_AMOUNT,
                    currency: text(options.currency),
                    ...(text(options.locale) !== '' ? { locale: options.locale } : {}),
                });
            },
            onApprove: async (data) => {
                if (stale() || this._busy) return;
                await this._savePaypal(checkout, data);
            },
            onCancel: () => {
                if (stale()) return;
                this._say('status', this._t(PHRASES.paypalCanceled));
            },
            onError: (error) => {
                if (stale()) return;
                if (isClosedWindow(error)) {
                    this._busy = false;
                    this._say('status', this._t(PHRASES.paypalCanceled));
                    return;
                }
                console.error(`[hyperion-vault-add-braintree] PayPal button error: ${describeFailure(error)}`);
                this._busy = false;
                this._say('status', '');
                this._say('alert', this._t(PHRASES.paypalFailed));
            },
        };
    }

    async _savePaypal(checkout, data) {
        const generation = this._generation;
        const signal = this._abort?.signal;
        const stale = () => generation !== this._generation || !this.isConnected;
        this._busy = true;
        this._say('alert', '');
        this._say('status', this._t(PHRASES.paypalSaving));
        try {
            let payload;
            try {
                payload = await checkout.tokenizePayment(data);
            } catch (error) {
                if (stale()) return;
                this._fail(this._t(PHRASES.paypalFailed), error);
                return;
            }
            if (stale()) return;
            const deviceData = await getDeviceData(this.context, this.options.clientToken, { paypal: true });
            if (stale()) return;
            await this._store('braintree_paypal', payload.nonce, deviceData, signal);
            if (stale()) return;
            this._emit('added');
        } catch (error) {
            if (stale()) return;
            this._failSave(error);
        }
    }

    // Shared --------------------------------------------------------------

    /**
     * POST the nonce to the vault endpoint. Resolves on a 2xx answer, rejects
     * with a `SaveError` otherwise, and with the `AbortError` itself when the
     * element went away.
     */
    async _store(code, nonce, deviceData, signal) {
        const url = sameOriginUrl(this.options?.vaultUrl);
        if (url === null) throw new SaveError('failed', 'the vault URL is not on the page origin');
        const payment = {
            payment_method_code: code,
            payment_method_nonce: nonce,
            ...(typeof deviceData === 'string' && deviceData !== '' ? { device_data: deviceData } : {}),
        };
        const controller = new AbortController();
        let timedOut = false;
        const timer = setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, SAVE_TIMEOUT_MS);
        const forward = () => controller.abort();
        if (signal?.aborted) forward();
        else signal?.addEventListener('abort', forward, { once: true });
        let response;
        try {
            response = await fetch(url, {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({ payment }),
                signal: controller.signal,
            });
            // The body is read inside the time limit too; its content is not shown.
            await response.text();
        } catch (error) {
            if (signal?.aborted && !timedOut) throw error;
            throw new SaveError('failed', timedOut ? 'the request timed out' : 'the request failed');
        } finally {
            clearTimeout(timer);
            signal?.removeEventListener('abort', forward);
        }
        if (response.status === 401) throw new SaveError('unauthorized', 'the session has expired');
        if (!response.ok) throw new SaveError('failed', `the server answered ${response.status}`);
    }

    /** End the attempt with a sentence; an unexpected `error` is logged once. */
    _fail(sentence, error = null) {
        if (error) console.error(`[hyperion-vault-add-braintree] the method could not be stored: ${describeFailure(error)}`);
        this._busy = false;
        this._say('status', '');
        this._say('alert', sentence);
        // The window of the issuer takes the focus and leaves with it.
        void this.updateComplete.then(() => restoreLostFocus([this.querySelector('[data-hyperion-vault-save]')]));
    }

    _failSave(error) {
        if (error?.name === 'AbortError') return;
        if (error instanceof SaveError && error.kind === 'unauthorized') {
            this._fail(this._t(PHRASES.sessionExpired));
            return;
        }
        this._fail(this._t(PHRASES.saveFailed), error);
    }

    async _teardown() {
        const hostedFields = this._hostedFields;
        const button = this._button;
        const checkout = this._checkout;
        this._hostedFields = null;
        this._button = null;
        this._checkout = null;
        if (hostedFields) {
            try {
                await hostedFields.teardown();
            } catch (error) {
                console.error(`[hyperion-vault-add-braintree] Hosted Fields teardown failed: ${describeFailure(error)}`);
            }
        }
        if (button) {
            try {
                await button.close?.();
            } catch {
                // The button went with its container.
            }
        }
        if (checkout) {
            try {
                await checkout.teardown();
            } catch (error) {
                console.error(`[hyperion-vault-add-braintree] PayPal teardown failed: ${describeFailure(error)}`);
            }
        }
    }
}
