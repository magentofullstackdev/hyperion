// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { nothing } from 'lit';
import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';
import { getBraintreeClient } from '@magentofullstackdev/hyperion-shared/payments/braintree/client';
import { loadBraintreeModule } from '@magentofullstackdev/hyperion-shared/payments/braintree/sdk';
import { loadScript } from '../lib/paypal-sdk.js';

/** How long the order request may take before its answer counts as lost. */
const ORDER_TIMEOUT_MS = 60000;
/** How long a probe of a lost answer may take. */
const PROBE_TIMEOUT_MS = 15000;
const AGREEMENT_NAME = /^agreement\[(\d+)\]$/;

/**
 * The page a local payment (Bancontact, iDEAL, MyBank and the other bank
 * methods of Braintree) comes back to when the bank could not use the
 * window the checkout opened and paid in the same tab instead. Braintree
 * puts the payment in the address of this page; the element turns it into
 * a nonce and places the order through the web API, like the checkout
 * would have done.
 *
 *   1. The Braintree client and its `local-payment` component load; a page
 *      address without a payment (`hasTokenizationParams()` false) is an
 *      invalid return.
 *   2. The nonce is read from the address (`tokenize()`).
 *   3. When the store has terms the shopper must accept by hand, the form
 *      with their checkboxes is shown and the order waits for it; terms
 *      accepted automatically go with the order as they are.
 *   4. `payment-information` of the guest cart (with the email) or of the
 *      customer's cart is posted once. The answer leads to the success
 *      page; an answer lost on the way (network, time limit) is resolved
 *      by reading the cart: a cart that is no longer active holds the
 *      order.
 *
 * Every outcome is written into the status or the alert line the page
 * printed empty; the link back to the checkout stays. The page address is
 * never logged: it carries the payment.
 *
 * Light DOM contract, the data attributes of the children:
 *   data-config      on the element: JSON `{ unavailable?, clientToken,
 *                    merchantAccountId, restUrl, cartId, isLoggedIn, email,
 *                    agreementIds, hasManualAgreements, successUrl,
 *                    checkoutUrl, messages: { processing, ready, failed,
 *                    invalid, unavailable } }`
 *   data-lpm-status  the status line (`role="status"`), empty
 *   data-lpm-error   the alert line (`role="alert"`), empty
 *   data-lpm-form    the terms form, `hidden`; required checkboxes named
 *                    `agreement[<id>]` and the submit button
 *   data-lpm-submit  the submit button of that form
 *   data-lpm-back    the link back to the checkout
 *
 * @summary Return page of a Braintree local payment: places the order.
 *
 * @example
 * <hyperion-braintree-lpm-return class="block" data-config='{"clientToken":"...","restUrl":"/rest/default/V1/"}'>
 *     <p data-lpm-status role="status"></p>
 *     <p data-lpm-error role="alert"></p>
 *     <form data-lpm-form hidden>
 *         <label><input type="checkbox" name="agreement[1]" required> I accept the terms</label>
 *         <button type="submit" data-lpm-submit>Place Order</button>
 *     </form>
 *     <a data-lpm-back href="/checkout/">Back to checkout</a>
 * </hyperion-braintree-lpm-return>
 */
export class HyperionBraintreeLpmReturn extends HyperionLightElement {
    constructor() {
        super();
        this._started = false;
        this._placing = false;
        this._config = null;
        this._onSubmit = this._onSubmit.bind(this);
        this._resumeTerms = null;
        this._frames = new Map();
    }

    render() {
        return nothing;
    }

    connectedCallback() {
        super.connectedCallback();
        this.addEventListener('submit', this._onSubmit);
        if (this._started) return;
        this._started = true;
        void this._run();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.removeEventListener('submit', this._onSubmit);
    }

    /** Where the browser goes once the order exists (a method, so a test can follow it). */
    navigate(url) {
        window.location.assign(url);
    }

    _readConfig() {
        try {
            const config = JSON.parse(this.getAttribute('data-config') || '{}');
            return config && typeof config === 'object' ? config : {};
        } catch {
            return {};
        }
    }

    _message(key) {
        const messages = this._config?.messages;
        return messages && typeof messages[key] === 'string' ? messages[key] : '';
    }

    /**
     * Write a line. With `repeat`, the same sentence again is emptied first
     * and written one frame later, so it is announced again; a later write
     * cancels that frame.
     */
    _say(selector, text, repeat = false) {
        const line = this.querySelector(selector);
        if (!line) return;
        const pending = this._frames.get(selector);
        if (pending !== undefined) {
            cancelAnimationFrame(pending);
            this._frames.delete(selector);
        }
        if (!repeat || line.textContent !== text || text === '') {
            line.textContent = text;
            return;
        }
        line.textContent = '';
        this._frames.set(selector, requestAnimationFrame(() => {
            this._frames.delete(selector);
            line.textContent = text;
        }));
    }

    _status(text) {
        this._say('[data-lpm-status]', text);
    }

    _fail(key) {
        this._status('');
        const form = this.querySelector('[data-lpm-form]');
        if (form) form.hidden = true;
        this._say('[data-lpm-error]', this._message(key), true);
    }

    async _run() {
        const config = this._readConfig();
        this._config = config;
        if (config.unavailable || !config.clientToken || !config.restUrl) {
            this._fail('unavailable');
            return;
        }
        this._status(this._message('processing'));
        let nonce;
        try {
            nonce = await this._tokenize(config);
        } catch (err) {
            console.error(`[hyperion] the local payment could not be read: ${err?.code ?? err?.name ?? 'error'}`);
            this._fail(err?.invalidReturn ? 'invalid' : 'failed');
            return;
        }
        if (config.hasManualAgreements) {
            const accepted = await this._waitForTerms();
            await this._place(config, nonce, accepted);
            return;
        }
        await this._place(config, nonce, []);
    }

    async _tokenize(config) {
        const loader = { loadScript };
        const [client, localPayment] = await Promise.all([
            getBraintreeClient(loader, config.clientToken),
            loadBraintreeModule(loader, 'local-payment'),
        ]);
        const instance = await localPayment.create({
            client,
            ...(config.merchantAccountId ? { merchantAccountId: config.merchantAccountId } : {}),
        });
        try {
            if (!instance.hasTokenizationParams()) {
                throw Object.assign(new Error('no payment in the page address'), { invalidReturn: true });
            }
            const payload = await instance.tokenize();
            if (!payload || typeof payload.nonce !== 'string' || payload.nonce === '') throw new Error('no nonce');
            return payload.nonce;
        } finally {
            void Promise.resolve(instance.teardown?.()).catch(() => undefined);
        }
    }

    /** Show the terms form and resolve with the ids of the terms the shopper ticked. */
    _waitForTerms() {
        const form = this.querySelector('[data-lpm-form]');
        if (!form) return Promise.resolve([]);
        this._status(this._message('ready'));
        form.hidden = false;
        const first = form.querySelector('input[type="checkbox"]:not(:checked)') || this.querySelector('[data-lpm-submit]');
        first?.focus({ preventScroll: false });
        return new Promise((resolve) => { this._resumeTerms = resolve; });
    }

    _onSubmit(event) {
        const form = event.target;
        if (!(form instanceof HTMLFormElement) || !form.hasAttribute('data-lpm-form')) return;
        event.preventDefault();
        if (this._placing || this._resumeTerms === null) return;
        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }
        const ids = [];
        for (const box of form.querySelectorAll('input[type="checkbox"]')) {
            const match = AGREEMENT_NAME.exec(box.name);
            if (match && box.checked) ids.push(match[1]);
        }
        const resume = this._resumeTerms;
        this._resumeTerms = null;
        resume(ids);
    }

    async _place(config, nonce, manualIds) {
        if (this._placing) return;
        this._placing = true;
        const submit = this.querySelector('[data-lpm-submit]');
        submit?.setAttribute('aria-disabled', 'true');
        this._status(this._message('processing'));
        this._say('[data-lpm-error]', '');
        const agreementIds = [...(Array.isArray(config.agreementIds) ? config.agreementIds.map(String) : []), ...manualIds];
        const guest = !config.isLoggedIn;
        const path = guest ? `guest-carts/${encodeURIComponent(String(config.cartId ?? ''))}/payment-information` : 'carts/mine/payment-information';
        const body = {
            ...(guest ? { email: String(config.email ?? '') } : {}),
            paymentMethod: {
                method: 'braintree_local_payment',
                additional_data: { payment_method_nonce: nonce },
                extension_attributes: { agreement_ids: agreementIds },
            },
        };
        let outcome;
        try {
            const response = await this._request(`${config.restUrl}${path}`, { method: 'POST', body: JSON.stringify(body) }, ORDER_TIMEOUT_MS);
            outcome = response.ok ? 'placed' : 'refused';
        } catch {
            outcome = await this._probe(config, guest);
        }
        if (outcome === 'placed') {
            this.navigate(config.successUrl || '/');
            return;
        }
        console.error(`[hyperion] the local payment order was ${outcome === 'refused' ? 'refused' : 'not confirmed'}`);
        submit?.removeAttribute('aria-disabled');
        // The nonce is spent: the shopper goes back to the checkout from here.
        this._fail('failed');
    }

    /** An order request whose answer was lost: a cart that is gone or no longer active holds the order. */
    async _probe(config, guest) {
        try {
            if (guest) {
                const response = await this._request(`${config.restUrl}guest-carts/${encodeURIComponent(String(config.cartId ?? ''))}`, { method: 'GET' }, PROBE_TIMEOUT_MS);
                if (!response.ok) return 'unknown';
                const cart = await response.json();
                return cart && cart.is_active === false ? 'placed' : 'unknown';
            }
            const response = await this._request(`${config.restUrl}carts/mine`, { method: 'GET' }, PROBE_TIMEOUT_MS);
            return response.status === 404 ? 'placed' : 'unknown';
        } catch {
            return 'unknown';
        }
    }

    async _request(url, init, timeout) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeout);
        try {
            return await fetch(url, {
                ...init,
                credentials: 'same-origin',
                signal: controller.signal,
                headers: {
                    'Accept': 'application/json',
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
            });
        } finally {
            clearTimeout(timer);
        }
    }
}
