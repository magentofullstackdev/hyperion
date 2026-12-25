// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * <hc-payment-braintree-venmo> -- Venmo through Braintree (`braintree_venmo`).
 *
 * Flow with the checkout's own Place Order button, like the Braintree
 * PayPal renderer:
 *   1. on selection the Braintree client, the `venmo` component and the
 *      data collector load, and the Venmo instance is created with the
 *      options of core's `method-renderer/venmo.js` (desktop QR code and web
 *      login allowed, mobile web fallback, same tab). A browser Venmo does
 *      not support retires the row;
 *   2. "Pay with Venmo" opens Venmo at once (nothing is awaited inside the
 *      click: the web login window may only open there); the authorized
 *      account replaces the button, with a way to change it, and the focus
 *      moves to that line;
 *   3. Place Order sends `payment_method_nonce`, `device_data` and the vault
 *      choice. The nonce is single use: a failed order drops it.
 *
 * Venmo tokenizes for a single payment or for an account kept on file
 * (`paymentMethodUsage`): the instance follows the "save" checkbox, so a
 * change of the checkbox creates it again, and an authorization obtained
 * for the other usage no longer counts. Closing Venmo is not an error.
 * Core checks no reCAPTCHA form on a Venmo order.
 */
import { LitElement, html, nothing } from 'lit';
import { state } from 'lit/decorators.js';

import type {
    PaymentContext,
    PaymentData,
    PaymentMethodInfo,
    VaultTokenInfo,
} from '../../../../extension-api.js';
import { firstPartyOf, type FirstPartyServices } from '../first-party.js';
import { getBraintreeClient, getDeviceData } from '@magentofullstackdev/hyperion-shared/payments/braintree/client';
import { describeFailure, expectedFailure } from '@magentofullstackdev/hyperion-shared/payments/failure';
import { loadBraintreeModule } from '@magentofullstackdev/hyperion-shared/payments/braintree/sdk';
import type { VenmoInstance } from '@magentofullstackdev/hyperion-shared/payments/braintree/types';
import { BRAINTREE_VENMO_CODE, getBraintreeVenmoConfig, isVaultEnabledFor, type BraintreeVenmoConfig } from './config.js';
import { focusIfLost, focusMethodAfterRetry, liveLine, writeLine } from '../live-line.js';
import '../../ui/button.js';
import '../../ui/checkbox.js';

type Status = 'idle' | 'loading' | 'ready' | 'error';
type Usage = 'multi_use' | 'single_use';

interface VenmoApproval {
    nonce: string;
    username: string;
    usage: Usage;
}

/** What the shopper did when Venmo answers with these codes: they closed it. */
const CANCEL_NOTES: Readonly<Record<string, string>> = {
    VENMO_CANCELED: 'Venmo app is not available or the payment flow was canceled.',
    VENMO_APP_CANCELED: 'Venmo payment flow canceled.',
    VENMO_DESKTOP_CANCELED: 'Venmo payment flow canceled.',
    // The window of the desktop sign-in, closed before the payment was authorized.
    FRAME_SERVICE_FRAME_CLOSED: 'Venmo payment flow canceled.',
};

export class PaymentBraintreeVenmo extends LitElement {
    public static readonly hyperionApi = '1';

    /** Hidden without a client token, or when the merchant country does not allow Venmo. */
    public static canMakePayment(args: { config: Readonly<Record<string, unknown>> }): boolean {
        const config = getBraintreeVenmoConfig({ payment: { [BRAINTREE_VENMO_CODE]: { ...args.config } } });
        return Boolean(config?.isAllowed && config.clientToken);
    }

    /** Core checks no reCAPTCHA form on a Venmo order. */
    public static hyperionRecaptchaAction(): null {
        return null;
    }

    public context!: PaymentContext;
    public options: Readonly<Record<string, unknown>> = {};
    public method!: PaymentMethodInfo;
    public config: Readonly<Record<string, unknown>> = {};
    public token: VaultTokenInfo | null = null;

    @state() private _status: Status = 'idle';
    @state() private _note: string | null = null;
    @state() private _alert: string | null = null;
    @state() private _save = false;
    @state() private _approval: VenmoApproval | null = null;
    /** Venmo is open: the button ignores clicks. */
    @state() private _authorizing = false;

    private _instance: VenmoInstance | null = null;
    private _generation = 0;
    private _initQueued = false;
    private _reportedValid: boolean | null = null;

    public override createRenderRoot(): HTMLElement { return this; }

    private get _services(): FirstPartyServices {
        const services = firstPartyOf(this.context);
        if (services === null) throw new Error('the Braintree Venmo renderer needs the first-party context');
        return services;
    }

    private _config(): BraintreeVenmoConfig | null {
        return getBraintreeVenmoConfig(this._services.config());
    }

    private _vaultEnabled(): boolean {
        const config = this._config();
        return config !== null && isVaultEnabledFor(this._services.config(), config.vaultCode);
    }

    private _usage(): Usage {
        return this._vaultEnabled() && this._save ? 'multi_use' : 'single_use';
    }

    public override connectedCallback(): void {
        super.connectedCallback();
        this._reportedValid = null;
        this.dispatchEvent(new CustomEvent('hyperion-payment:ready', { bubbles: true, composed: true, detail: {} }));
    }

    public override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._generation++;
        this._status = 'idle';
        this._authorizing = false;
        void this._teardown();
    }

    public override render(): unknown {
        const approval = this._approval;
        const ready = this._status === 'ready' && this._instance !== null;
        const status = this._status === 'loading' && approval === null ? this.context.t('Loading Venmo...') : this._note;
        return html`
            <div>
                ${liveLine('status', status, 'mb-3 text-sm text-muted')}
                ${liveLine('alert', this._alert, 'mb-3 text-sm text-danger')}
                <div class="space-y-3">
                    ${approval
                        ? html`<div class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-subtle bg-surface-raised p-3">
                              <p class="flex-1 text-sm text-brand" tabindex="-1" data-venmo-approved>
                                  ${approval.username
                                      ? this.context.t('Venmo payment authorized by {username}. Place your order to complete it.', { username: approval.username })
                                      : this.context.t('Venmo payment authorized. Place your order to complete it.')}
                              </p>
                              <button type="button" class="text-sm text-accent hover:underline" @click=${this._onChange}>
                                  ${this.context.t('Use another Venmo account')}
                              </button>
                          </div>`
                        : nothing}
                    ${this._status === 'error'
                        ? html`<button type="button" class="text-sm text-primary-strong hover:underline" @click=${this._onRetry}>
                              ${this.context.t('Try again')}
                          </button>`
                        : nothing}
                    <div class="space-y-3 ${approval ? 'hidden' : ''}">
                        <p class="text-sm text-muted">${this.context.t('Authorize the payment with Venmo, then place your order.')}</p>
                        ${this._vaultEnabled()
                            ? html`<hc-checkbox
                                      name="braintree_venmo_save"
                                      label=${this.context.t('Save for later use.')}
                                      .checked=${this._save}
                                      @value-change=${this._onSaveChange}
                                  ></hc-checkbox>`
                            : nothing}
                        <hc-button variant="primary"
                                   data-venmo-button
                                   .label=${this.context.t('Pay with Venmo')}
                                   .softDisabled=${!ready}
                                   .loading=${this._authorizing}
                                   @click=${this._onPay}></hc-button>
                    </div>
                </div>
            </div>
        `;
    }

    /** Place Order follows the authorization; the SDK loads while there is none to keep. */
    protected override updated(): void {
        const valid = this._approval !== null;
        if (valid !== this._reportedValid) {
            this._reportedValid = valid;
            this.dispatchEvent(valid
                ? new CustomEvent('hyperion-payment:valid', { bubbles: true, composed: true, detail: {} })
                : new CustomEvent('hyperion-payment:invalid', {
                    bubbles: true,
                    composed: true,
                    detail: { message: this.context.t('Authorize the payment with the Venmo button before placing your order.') },
                }));
        }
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
        const usage = this._usage();
        let client;
        let venmo;
        try {
            if (!config?.clientToken) throw new Error('missing Braintree client token');
            [client, venmo] = await Promise.all([
                getBraintreeClient(this.context, config.clientToken),
                loadBraintreeModule(this.context, 'venmo'),
            ]);
        } catch (err) {
            if (stale()) return;
            console.error(`[hyperion-checkout] Braintree Venmo could not be loaded: ${describeFailure(err)}`);
            this._status = 'error';
            this._alert = this.context.t('Venmo could not be loaded. Try again or choose another payment method.');
            return;
        }
        if (stale()) return;
        void getDeviceData(this.context, config.clientToken, { paypal: true });
        let instance: VenmoInstance;
        try {
            instance = await venmo.create({
                client,
                allowDesktop: true,
                allowDesktopWebLogin: true,
                mobileWebFallBack: true,
                paymentMethodUsage: usage,
                allowNewBrowserTab: false,
            });
        } catch (err) {
            if (stale()) return;
            this._giveUp(`Braintree Venmo could not be created: ${describeFailure(err)}`);
            return;
        }
        if (stale()) {
            void instance.teardown().catch(() => undefined);
            return;
        }
        if (!instance.isBrowserSupported()) {
            void instance.teardown().catch(() => undefined);
            this._giveUp('this browser does not support Venmo');
            return;
        }
        this._instance = instance;
        this._status = 'ready';
        // Back in the same tab from the Venmo app: the result waits in the page address.
        if (instance.hasTokenizationResult?.() === true) this._authorize(instance, usage);
    }

    /** The method cannot work on this page: the row is retired and the checkout tells the shopper. */
    private _giveUp(reason: string): void {
        this._status = 'error';
        console.error(`[hyperion-checkout] Braintree Venmo is not available: ${reason}`);
        this.dispatchEvent(new CustomEvent('hyperion-payment:error', {
            bubbles: true,
            composed: true,
            detail: { message: '', fatal: true },
        }));
    }

    private async _teardown(): Promise<void> {
        const instance = this._instance;
        this._instance = null;
        if (!instance) return;
        try {
            await instance.teardown();
        } catch (err) {
            console.error(`[hyperion-checkout] Braintree Venmo teardown failed: ${describeFailure(err)}`);
        }
    }

    /** The click: Venmo opens inside it, without a wait. */
    private _onPay = (event: Event): void => {
        event.preventDefault();
        const instance = this._instance;
        if (this._authorizing || this._status !== 'ready' || instance === null) return;
        this._authorize(instance, this._usage());
    };

    private _authorize(instance: VenmoInstance, usage: Usage): void {
        const generation = this._generation;
        this._authorizing = true;
        this._note = null;
        this._alert = null;
        const request = instance.tokenize();
        void request.then((payload) => {
            if (generation !== this._generation || !this.isConnected) return;
            this._approval = { nonce: payload.nonce, username: payload.details.username ?? '', usage };
            void this.updateComplete.then(() => focusIfLost(this, '[data-venmo-approved]'));
        }, (err: unknown) => {
            if (generation !== this._generation || !this.isConnected) return;
            const code = String((err as { code?: unknown } | null)?.code ?? '');
            if (code === 'VENMO_TOKENIZATION_REQUEST_ACTIVE') return;
            const cancel = CANCEL_NOTES[code];
            if (cancel !== undefined) {
                writeLine(this, () => this._note, this.context.t(cancel), (text) => { this._note = text; });
                return;
            }
            console.error(`[hyperion-checkout] Venmo authorization failed: ${describeFailure(err)}`);
            writeLine(this, () => this._alert, this.context.t('The Venmo payment could not be authorized. Please try again.'), (text) => {
                this._alert = text;
            });
        }).finally(() => {
            if (generation === this._generation) this._authorizing = false;
        });
    }

    private _onSaveChange(e: CustomEvent<{ checked: boolean }>): void {
        this._save = e.detail.checked;
        // The instance tokenizes for one usage: it is created again for the new one.
        if (this._approval !== null && this._approval.usage !== this._usage()) this._approval = null;
        this._generation++;
        this._authorizing = false;
        void this._teardown();
        this._status = 'idle';
    }

    private _onChange = (): void => {
        this._approval = null;
        this._note = null;
        void this.updateComplete.then(() => this.querySelector<HTMLElement>('[data-venmo-button] button')?.focus({ preventScroll: true }));
    };

    private _onRetry = (): void => {
        this._status = 'idle';
        this._alert = null;
        focusMethodAfterRetry(this);
    };

    /** Place Order: the authorized nonce, the device data and the vault choice. */
    public async getPaymentData(): Promise<PaymentData> {
        const config = this._config();
        const approval = this._approval;
        if (!config || approval === null) {
            throw expectedFailure(this.context.t('Authorize the payment with the Venmo button before placing your order.'), 'incomplete');
        }
        const deviceData = await getDeviceData(this.context, config.clientToken, { paypal: true });
        return {
            additional_data: {
                payment_method_nonce: approval.nonce,
                ...(deviceData ? { device_data: deviceData } : {}),
                ...(this._vaultEnabled() ? { is_active_payment_token_enabler: approval.usage === 'multi_use' } : {}),
            },
        };
    }

    /** The nonce was spent on an order that failed: the shopper authorizes again. */
    public orderFailed(): void {
        this._approval = null;
    }
}

if (!customElements.get('hc-payment-braintree-venmo')) {
    customElements.define('hc-payment-braintree-venmo', PaymentBraintreeVenmo);
}

declare global {
    interface HTMLElementTagNameMap { 'hc-payment-braintree-venmo': PaymentBraintreeVenmo; }
}
