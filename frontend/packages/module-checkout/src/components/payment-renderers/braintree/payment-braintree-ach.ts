// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * <hc-payment-braintree-ach> -- ACH Direct Debit through Braintree
 * (`braintree_ach_direct_debit`), the fields and the mandate of core's
 * `method-renderer/ach.js`, completed by the checkout's own Place Order.
 *
 *   1. On selection the Braintree client and the `us-bank-account`
 *      component load; the bank fields are plain inputs of this element
 *      (routing and account number, account and ownership type, the
 *      holder's names or the business name) with the mandate the shopper
 *      authorizes by ticking "Proof of Authorization", which core requires
 *      before it lets the payment go.
 *   2. Place Order asks `validate()`: every error shows, the focus goes to
 *      the first invalid field. Then `getPaymentData()` tokenizes the bank
 *      details with the billing address and the mandate text exactly as it
 *      is shown, and sends `payment_method_nonce`, `device_data` and, for a
 *      signed-in customer of an active vault, the "save" choice.
 *   3. The account number is cleared once it was tokenized: the nonce is
 *      single use and a failed order needs the details again.
 *
 * ACH debits a US bank account: the method is offered only when the base
 * currency is USD, and while the billing address is outside the United
 * States the row stays with a note and the order cannot go ahead. Core
 * checks no reCAPTCHA form on an order of a Braintree method other than
 * the card.
 */
import { LitElement, html, nothing } from 'lit';
import { state } from 'lit/decorators.js';
import { SignalWatcher } from '@lit-labs/signals';
import { ifDefined } from 'lit/directives/if-defined.js';

import type {
    CheckoutSnapshot,
    PaymentContext,
    PaymentData,
    PaymentMethodInfo,
    VaultTokenInfo,
} from '../../../../extension-api.js';
import { firstPartyOf, type FirstPartyServices } from '../first-party.js';
import { getBraintreeClient, getDeviceData } from '@magentofullstackdev/hyperion-shared/payments/braintree/client';
import { describeFailure, expectedFailure } from '@magentofullstackdev/hyperion-shared/payments/failure';
import { formatAmount, regionCodeOf } from '@magentofullstackdev/hyperion-shared/payments/braintree/format';
import { loadBraintreeModule } from '@magentofullstackdev/hyperion-shared/payments/braintree/sdk';
import type { UsBankAccountDetails, UsBankAccountInstance } from '@magentofullstackdev/hyperion-shared/payments/braintree/types';
import { BRAINTREE_ACH_CODE, getBraintreeAchConfig, isVaultEnabledFor, type BraintreeAchConfig } from './config.js';
import { focusMethodAfterRetry, liveLine, writeLine } from '../live-line.js';
import '../../ui/checkbox.js';
import '../../ui/select-input.js';
import '../../ui/text-input.js';

type Status = 'idle' | 'loading' | 'ready' | 'error';
type Field = 'routing' | 'account' | 'firstName' | 'lastName' | 'businessName' | 'authorized';

interface AchValues {
    routing: string;
    account: string;
    accountType: 'checking' | 'savings';
    ownershipType: 'personal' | 'business';
    firstName: string;
    lastName: string;
    businessName: string;
}

const ID_PREFIX = 'hc-bt-ach';
const AUTHORIZATION_ID = `${ID_PREFIX}-authorization`;
const MANDATE_ID = `${ID_PREFIX}-mandate`;
const AUTHORIZATION_ERROR_ID = `${ID_PREFIX}-authorization-msg`;

/** Digits of a bank number as typed, spaces and hyphens between them allowed; null when anything else is in it. */
export function bankDigits(value: string): string | null {
    const compact = value.replace(/[\s-]/g, '');
    return /^\d*$/.test(compact) ? compact : null;
}

/** Core's form rules: a routing number of 8 or 9 digits, an account number of 4 to 17. */
export function isRoutingNumber(value: string): boolean {
    const digits = bankDigits(value);
    return digits !== null && digits.length >= 8 && digits.length <= 9;
}

export function isAccountNumber(value: string): boolean {
    const digits = bankDigits(value);
    return digits !== null && digits.length >= 4 && digits.length <= 17;
}

/**
 * The mandate the shopper authorizes, worded as core's template words it
 * (`template/payment/ach.html`): one text for a single debit, one for an
 * account stored on file. It names the button that sends the payment, the
 * store, the account and, for a single debit, the amount and the date.
 * The text is the one Braintree records with the payment, so it stays in
 * English like core's; only the button name is translated.
 */
export function buildMandateText(args: {
    button: string;
    storeName: string;
    holder: string;
    routing: string;
    account: string;
    amount: string;
    date: string;
    storedOnFile: boolean;
}): string {
    const opening = `By clicking ${args.button}, I authorize Braintree, a service of PayPal, on behalf of ${args.storeName} `
        + 'to verify my bank account information using bank information and consumer reports and I authorize '
        + `${args.storeName} to initiate an ACH/electronic debit to my checking/savings account, `
        + `Depository Name: ${args.holder}, Routing Number: ${args.routing} and Account Number: ${args.account}, `;
    if (!args.storedOnFile) {
        return `${opening}in the amount of $${args.amount} on ${args.date}. `
            + 'I agree the ACH transactions I authorize comply with all applicable laws.';
    }
    return `${opening}that will be stored on file, and debited on or after the due date. `
        + 'I agree the ACH transactions I authorize comply with all applicable laws. '
        + 'I understand that this authorization will remain in full force and effect '
        + `until I notify ${args.storeName} that I wish to revoke this authorization.`;
}

/** The message of a tokenization the SDK refused, never its own text. */
function tokenizeFailure(err: unknown, t: (source: string) => string): Error {
    const code = (err as { code?: unknown } | null)?.code;
    if (code === 'US_BANK_ACCOUNT_TOKENIZATION_CLIENT_ERROR' || code === 'US_BANK_ACCOUNT_TOKENIZATION_FAILED') {
        return expectedFailure(t('There was an error with the provided bank details. Please check and try again.'), 'declined');
    }
    if (code === 'US_BANK_ACCOUNT_TOKENIZATION_NETWORK_ERROR') {
        return new Error(t('The bank account could not be verified because of a connection problem. Please try again.'), { cause: err });
    }
    return new Error(t('The bank account could not be verified. Please try again or choose another payment method.'), { cause: err });
}

export class PaymentBraintreeAch extends SignalWatcher(LitElement) {
    public static readonly hyperionApi = '1';

    /** Hidden without a client token, and for a store whose base currency is not the US dollar. */
    public static canMakePayment(args: { config: Readonly<Record<string, unknown>>; snapshot?: CheckoutSnapshot }): boolean {
        const config = getBraintreeAchConfig({ payment: { [BRAINTREE_ACH_CODE]: { ...args.config } } });
        return Boolean(config?.isActive && config.clientToken) && args.snapshot?.currency.base === 'USD';
    }

    /** Core checks no reCAPTCHA form on an ACH order. */
    public static hyperionRecaptchaAction(): null {
        return null;
    }

    public context!: PaymentContext;
    public options: Readonly<Record<string, unknown>> = {};
    public method!: PaymentMethodInfo;
    public config: Readonly<Record<string, unknown>> = {};
    public token: VaultTokenInfo | null = null;

    @state() private _status: Status = 'idle';
    @state() private _alert: string | null = null;
    @state() private _values: AchValues = {
        routing: '',
        account: '',
        accountType: 'checking',
        ownershipType: 'personal',
        firstName: '',
        lastName: '',
        businessName: '',
    };
    @state() private _authorized = false;
    @state() private _save = false;
    @state() private _touched: ReadonlySet<Field> = new Set();

    private _instance: UsBankAccountInstance | null = null;
    private _generation = 0;
    private _initQueued = false;
    private _reported: string | null | undefined;
    /** Set while a tokenized account is on its way to the order: the cleared number is not reported. */
    private _ordering = false;

    public override createRenderRoot(): HTMLElement { return this; }

    private get _services(): FirstPartyServices {
        const services = firstPartyOf(this.context);
        if (services === null) throw new Error('the Braintree ACH renderer needs the first-party context');
        return services;
    }

    private _config(): BraintreeAchConfig | null {
        return getBraintreeAchConfig(this._services.config());
    }

    private _vaultEnabled(): boolean {
        const config = this._config();
        return config !== null && isVaultEnabledFor(this._services.config(), config.vaultCode);
    }

    /** The billing address is in the United States (or not known yet). Reads signals. */
    private _billingInUs(): boolean {
        const country = this._services.quote().billingAddress?.country_id;
        return country === undefined || country === '' || country === 'US';
    }

    public override connectedCallback(): void {
        super.connectedCallback();
        this._reported = undefined;
        this.dispatchEvent(new CustomEvent('hyperion-payment:ready', { bubbles: true, composed: true, detail: {} }));
    }

    public override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._generation++;
        this._status = 'idle';
        void this._teardown();
    }

    /* ------------------------------------------------------------------ validation */

    private _errorOf(field: Field): string {
        const v = this._values;
        switch (field) {
            case 'routing':
                if (v.routing.trim() === '') return this.context.t('This is a required field.');
                return isRoutingNumber(v.routing) ? '' : this.context.t('Enter a valid routing number.');
            case 'account':
                if (v.account.trim() === '') return this.context.t('This is a required field.');
                return isAccountNumber(v.account) ? '' : this.context.t('Enter a valid account number.');
            case 'firstName':
                return v.ownershipType === 'personal' && v.firstName.trim() === '' ? this.context.t('This is a required field.') : '';
            case 'lastName':
                return v.ownershipType === 'personal' && v.lastName.trim() === '' ? this.context.t('This is a required field.') : '';
            case 'businessName':
                return v.ownershipType === 'business' && v.businessName.trim() === '' ? this.context.t('This is a required field.') : '';
            case 'authorized':
                return this._authorized ? '' : this.context.t('Confirm the proof of authorization to pay by ACH Direct Debit.');
        }
    }

    private _fields(): Field[] {
        return this._values.ownershipType === 'personal'
            ? ['routing', 'account', 'firstName', 'lastName', 'authorized']
            : ['routing', 'account', 'businessName', 'authorized'];
    }

    /** What keeps the payment back, null when nothing does. Reads signals. */
    private _firstError(): string | null {
        if (!this._billingInUs()) return this._usOnlyNote();
        for (const field of this._fields()) {
            const error = this._errorOf(field);
            if (error !== '') return error;
        }
        return null;
    }

    private _usOnlyNote(): string {
        return this.context.t('ACH Direct Debit needs a billing address in the United States.');
    }

    private _shownError(field: Field): string {
        return this._touched.has(field) ? this._errorOf(field) : '';
    }

    /* ------------------------------------------------------------------ rendering */

    private _holder(): string {
        const v = this._values;
        if (v.ownershipType === 'business') return v.businessName.trim() || 'XXXX';
        const name = `${v.firstName.trim()} ${v.lastName.trim()}`.trim();
        return name || 'XXXX';
    }

    /** The mandate as shown and as sent to Braintree. Reads signals. */
    private _mandateText(): string {
        return buildMandateText({
            button: this.context.t('Place Order'),
            storeName: this._config()?.storeName ?? '',
            holder: this._holder(),
            routing: bankDigits(this._values.routing) || 'XXXX',
            account: bankDigits(this._values.account) || 'XXXX',
            amount: formatAmount(this._services.quote().totals?.base_grand_total),
            date: new Date().toLocaleDateString('en-US'),
            storedOnFile: this._vaultEnabled() && this._save,
        });
    }

    public override render(): unknown {
        const inUs = this._billingInUs();
        const failed = this._status === 'error';
        const status = !inUs
            ? this._usOnlyNote()
            : this._status === 'loading' ? this.context.t('Loading the bank account form...') : null;
        const v = this._values;
        const authorizationError = this._shownError('authorized');
        return html`
            <div>
                ${liveLine('status', status, 'mb-3 text-sm text-muted')}
                ${liveLine('alert', this._alert, 'mb-3 text-sm text-danger')}
                ${failed
                    ? html`<button type="button"
                                   class="mb-3 text-sm text-primary-strong hover:underline"
                                   @click=${this._onRetry}>
                              ${this.context.t('Try again')}
                          </button>`
                    : nothing}
                <div class="space-y-3 ${inUs && !failed ? '' : 'hidden'}" data-ach-form>
                    <div class="grid gap-3 sm:grid-cols-2">
                        ${this._textField('routing', this.context.t('Routing Number'), v.routing, { numeric: true })}
                        ${this._textField('account', this.context.t('Account Number'), v.account, { numeric: true })}
                    </div>
                    <div class="grid gap-3 sm:grid-cols-2">
                        <hc-select-input
                            id-prefix=${ID_PREFIX}
                            name="accountType"
                            label=${this.context.t('Account Type')}
                            .value=${v.accountType}
                            .options=${[
                                { value: 'checking', label: this.context.t('Checking account') },
                                { value: 'savings', label: this.context.t('Savings account') },
                            ]}
                            @value-change=${this._onChange}
                        ></hc-select-input>
                        <hc-select-input
                            id-prefix=${ID_PREFIX}
                            name="ownershipType"
                            label=${this.context.t('Ownership Type')}
                            .value=${v.ownershipType}
                            .options=${[
                                { value: 'personal', label: this.context.t('Personal account') },
                                { value: 'business', label: this.context.t('Business account') },
                            ]}
                            @value-change=${this._onChange}
                        ></hc-select-input>
                    </div>
                    ${v.ownershipType === 'personal'
                        ? html`<div class="grid gap-3 sm:grid-cols-2">
                              ${this._textField('firstName', this.context.t('First Name'), v.firstName, { autocomplete: 'given-name' })}
                              ${this._textField('lastName', this.context.t('Last Name'), v.lastName, { autocomplete: 'family-name' })}
                          </div>`
                        : this._textField('businessName', this.context.t('Business Name'), v.businessName, { autocomplete: 'organization' })}
                    <div>
                        <label for=${AUTHORIZATION_ID} class="inline-flex min-h-6 cursor-pointer items-center gap-2 select-none">
                            <input id=${AUTHORIZATION_ID}
                                   type="checkbox"
                                   name="authorization_proof"
                                   class="h-4 w-4 rounded border-field text-accent focus:ring-2 focus:ring-accent"
                                   .checked=${this._authorized}
                                   aria-required="true"
                                   aria-invalid=${authorizationError ? 'true' : 'false'}
                                   aria-describedby=${authorizationError ? `${MANDATE_ID} ${AUTHORIZATION_ERROR_ID}` : MANDATE_ID}
                                   @change=${this._onAuthorize} />
                            <span class="text-sm font-medium text-brand">
                                ${this.context.t('Proof of Authorization')}
                                <span aria-hidden="true" class="text-danger">*</span>
                            </span>
                        </label>
                        <p id=${MANDATE_ID} class="mt-1 text-sm text-muted" data-ach-mandate>${this._mandateText()}</p>
                        <p id=${AUTHORIZATION_ERROR_ID} class="hc-field-message text-danger">${authorizationError}</p>
                    </div>
                    ${this._vaultEnabled()
                        ? html`<hc-checkbox
                                  id-prefix=${ID_PREFIX}
                                  name="braintree_ach_save"
                                  label=${this.context.t('Save for later use.')}
                                  .checked=${this._save}
                                  @value-change=${this._onSaveChange}
                              ></hc-checkbox>`
                        : nothing}
                </div>
            </div>
        `;
    }

    private _textField(field: Field, label: string, value: string, opts: { numeric?: boolean; autocomplete?: string }): unknown {
        return html`<hc-text-input
            id-prefix=${ID_PREFIX}
            name=${field}
            label=${label}
            .value=${value}
            .required=${true}
            autocomplete=${opts.numeric ? 'off' : ifDefined(opts.autocomplete)}
            inputmode=${ifDefined(opts.numeric ? 'numeric' : undefined)}
            ?no-spellcheck=${true}
            .error=${this._shownError(field)}
            @value-change=${this._onChange}
            @value-blur=${this._onBlur}
        ></hc-text-input>`;
    }

    protected override updated(): void {
        if (!this._ordering) this._report();
        if (this._initQueued || !this.isConnected || this._status !== 'idle') return;
        this._initQueued = true;
        queueMicrotask(() => {
            this._initQueued = false;
            if (this.isConnected && this._status === 'idle') void this._init();
        });
    }

    /** Tell the checkout whether the step is complete, when that changed. */
    private _report(): void {
        const error = this._firstError();
        if (error === this._reported) return;
        this._reported = error;
        this.dispatchEvent(error === null
            ? new CustomEvent('hyperion-payment:valid', { bubbles: true, composed: true, detail: {} })
            : new CustomEvent('hyperion-payment:invalid', { bubbles: true, composed: true, detail: { message: error } }));
    }

    /* ------------------------------------------------------------------ SDK */

    private async _init(): Promise<void> {
        const generation = ++this._generation;
        const stale = (): boolean => generation !== this._generation || !this.isConnected;
        this._status = 'loading';
        this._alert = null;
        const config = this._config();
        let module;
        let client;
        try {
            if (!config?.clientToken) throw new Error('missing Braintree client token');
            [client, module] = await Promise.all([
                getBraintreeClient(this.context, config.clientToken),
                loadBraintreeModule(this.context, 'us-bank-account'),
            ]);
        } catch (err) {
            if (stale()) return;
            console.error(`[hyperion-checkout] Braintree ACH could not be loaded: ${describeFailure(err)}`);
            this._status = 'error';
            this._alert = this.context.t('The secure payment form could not be loaded. Try again or choose another payment method.');
            return;
        }
        if (stale()) return;
        void getDeviceData(this.context, config.clientToken, { paypal: true });
        try {
            const instance = await module.create({ client });
            if (stale()) {
                void instance.teardown().catch(() => undefined);
                return;
            }
            this._instance = instance;
            this._status = 'ready';
        } catch (err) {
            if (stale()) return;
            // The SDK is there and refuses the component (ACH not enabled for the merchant): the method cannot work on this page.
            this._status = 'error';
            console.error(`[hyperion-checkout] Braintree ACH is not available: ${describeFailure(err)}`);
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
            console.error(`[hyperion-checkout] Braintree ACH teardown failed: ${describeFailure(err)}`);
        }
    }

    /* ------------------------------------------------------------------ events */

    private _onChange(e: CustomEvent<{ value: string; name: string }>): void {
        e.stopPropagation();
        const name = e.detail.name as keyof AchValues;
        if (!(name in this._values)) return;
        this._values = { ...this._values, [name]: String(e.detail.value ?? '') } as AchValues;
    }

    private _onBlur(e: CustomEvent<{ name?: string }>): void {
        const name = e.detail?.name as Field | undefined;
        if (name) this._touched = new Set([...this._touched, name]);
    }

    private _onAuthorize(e: Event): void {
        this._authorized = (e.target as HTMLInputElement).checked;
        this._touched = new Set([...this._touched, 'authorized']);
    }

    private _onSaveChange(e: CustomEvent<{ checked: boolean }>): void {
        this._save = e.detail.checked;
    }

    private _onRetry = (): void => {
        this._status = 'idle';
        this._alert = null;
        focusMethodAfterRetry(this);
    };

    /* ------------------------------------------------------------------ checkout */

    /** Show every error and move the focus to the first invalid field. */
    public async validate(): Promise<boolean> {
        this._touched = new Set(this._fields());
        await this.updateComplete;
        const error = this._firstError();
        if (error !== null && this._billingInUs()) {
            this.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
        }
        return error === null;
    }

    public async getPaymentData(): Promise<PaymentData> {
        const config = this._config();
        const error = this._firstError();
        if (error !== null) throw expectedFailure(error, 'incomplete');
        const instance = this._instance;
        if (!config || !instance || this._status !== 'ready') {
            throw expectedFailure(this.context.t('The payment form is still loading. Please wait a moment and try again.'), 'incomplete');
        }
        const billing = this._services.quote().billingAddress;
        const v = this._values;
        const [streetAddress = '', extendedAddress] = billing?.street ?? [];
        const bankDetails: UsBankAccountDetails = {
            routingNumber: bankDigits(v.routing) ?? '',
            accountNumber: bankDigits(v.account) ?? '',
            accountType: v.accountType,
            ownershipType: v.ownershipType,
            ...(v.ownershipType === 'personal'
                ? { firstName: v.firstName.trim(), lastName: v.lastName.trim() }
                : { businessName: v.businessName.trim() }),
            billingAddress: {
                streetAddress,
                ...(extendedAddress ? { extendedAddress } : {}),
                locality: billing?.city ?? '',
                region: billing ? regionCodeOf(billing) ?? '' : '',
                postalCode: billing?.postcode ?? '',
            },
        };
        const storedOnFile = this._vaultEnabled() && this._save;
        let nonce: string;
        try {
            nonce = (await instance.tokenize({ bankDetails, mandateText: this._mandateText() })).nonce;
        } catch (err) {
            throw tokenizeFailure(err, (source) => this.context.t(source));
        }
        // Spent once tokenized: a failed order asks for the account number again.
        this._ordering = true;
        this._values = { ...this._values, account: '' };
        this._authorized = false;
        const deviceData = await getDeviceData(this.context, config.clientToken, { paypal: true });
        return {
            additional_data: {
                payment_method_nonce: nonce,
                ...(deviceData ? { device_data: deviceData } : {}),
                ...(this._vaultEnabled() ? { is_active_payment_token_enabler: storedOnFile } : {}),
            },
        };
    }

    /** The order failed: the cleared account number and the authorization are asked again. */
    public orderFailed(): void {
        this._ordering = false;
        this._touched = new Set();
        writeLine(this, () => this._alert, null, (text) => { this._alert = text; });
        this.requestUpdate();
    }
}

if (!customElements.get('hc-payment-braintree-ach')) {
    customElements.define('hc-payment-braintree-ach', PaymentBraintreeAch);
}

declare global {
    interface HTMLElementTagNameMap { 'hc-payment-braintree-ach': PaymentBraintreeAch; }
}
