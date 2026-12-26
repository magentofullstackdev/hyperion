// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { LitElement, html } from 'lit';
import { state } from 'lit/decorators.js';
import { SignalWatcher } from '@lit-labs/signals';

import {
    captchaAnswer,
    captchaError,
    focusCaptchaField,
    isCaptchaRequired,
    setCaptchaError,
} from '../store/captcha-state.js';
import { couponDraft } from '../store/drafts.js';
import { getStore } from '../store/index.js';
import { flowActions } from '../store/flow-actions.js';
import { t } from '../utils/i18n.js';
import { nextFieldIdPrefix } from './ui/field-id.js';
import './anti-abuse-field.js';
import './ui/text-input.js';
import './ui/button.js';

const CAPTCHA_FORM = 'sales_rule_coupon_request';

/**
 * The code being typed lives in `couponDraft`, outside the element: it
 * survives a reload with the other drafts and a summary that is rendered
 * again in another layout.
 */
export class CouponForm extends SignalWatcher(LitElement) {
    @state() private accessor _open = false;
    @state() private accessor _busy = false;
    /** The id of the applied code's block, which describes its Remove button. */
    private readonly _appliedId = `${nextFieldIdPrefix()}-coupon-applied`;

    public override createRenderRoot(): HTMLElement { return this; }

    public override connectedCallback(): void {
        super.connectedCallback();
        // A code typed and not sent yet comes back in its open form.
        if (couponDraft.get().trim() !== '') this._open = true;
    }

    public override render(): unknown {
        const store = getStore();
        const draft = couponDraft.get();
        const applied = store.appliedCoupon.get();
        // A refused CAPTCHA answer is shown next to its own field.
        const error = captchaError(CAPTCHA_FORM) === null ? store.couponError.get() : null;

        if (applied) {
            return html`
                <div class="rounded-md border border-accent/30 bg-accent/5 p-3">
                    <div class="flex items-center justify-between gap-3">
                        <div id=${this._appliedId}>
                            <p class="text-sm font-medium text-brand">
                                ${t('Hyperion_Checkout::coupon_applied')}
                            </p>
                            <p class="text-xs text-brand">
                                <code>${applied}</code>
                            </p>
                        </div>
                        <hc-button variant="ghost"
                                   data-coupon-remove
                                   described-by=${this._appliedId}
                                   .label=${t('Hyperion_Checkout::coupon_remove')}
                                   .loading=${this._busy}
                                   @click=${this._remove}></hc-button>
                    </div>
                </div>
            `;
        }

        if (!this._open) {
            return html`
                <button type="button"
                        class="flex min-h-6 items-center text-sm font-medium text-accent hover:underline"
                        data-coupon-toggle
                        @click=${() => { this._open = true; }}>
                    ${t('Hyperion_Checkout::coupon_have_code')}
                </button>
            `;
        }

        // A form, so Enter in the field applies the code like the Apply
        // button (with an empty field Apply is disabled and Enter does
        // nothing). The refusal is announced by the field's alert line.
        return html`
            <form class="space-y-2" novalidate @submit=${this._onSubmit}>
                <hc-text-input
                    label=${t('Hyperion_Checkout::coupon_code_label')}
                    name="coupon_code"
                    enter-hint="go"
                    .announce=${true}
                    .value=${draft}
                    .error=${error ?? ''}
                    @value-change=${this._onCodeInput}
                ></hc-text-input>
                <hc-coupon-captcha></hc-coupon-captcha>
                <div class="flex gap-2">
                    <hc-button variant="primary"
                               type="submit"
                               .label=${t('Hyperion_Checkout::coupon_apply')}
                               .disabled=${draft.trim().length === 0}
                               .loading=${this._busy}></hc-button>
                    <hc-button variant="ghost"
                               .label=${t('Hyperion_Checkout::cancel')}
                               @click=${this._cancel}></hc-button>
                </div>
            </form>
        `;
    }

    /**
     * A refusal belongs to the code that was sent: another code typed
     * empties it, so the field is valid again and the alert line is empty
     * for the next answer. No request is involved.
     */
    private _onCodeInput = (e: CustomEvent<{ value: string }>): void => {
        couponDraft.set(e.detail.value);
        const store = getStore();
        if (store.couponError.get() !== null) store.couponError.set(null);
    };

    /** Cancel closes the form and forgets the code and its refusal. */
    private _cancel = (): void => {
        this._open = false;
        couponDraft.set('');
        getStore().couponError.set(null);
    };

    private _onSubmit = (e: Event): void => {
        e.preventDefault();
        if (couponDraft.get().trim() === '') return;
        void this._apply();
    };

    private _apply = async (): Promise<void> => {
        // One request at a time: a press while the code is checked does nothing.
        if (this._busy) return;
        const store = getStore();
        if (isCaptchaRequired(store, CAPTCHA_FORM) && captchaAnswer(store, CAPTCHA_FORM) === '') {
            setCaptchaError(CAPTCHA_FORM, t('Hyperion_Checkout::validation_required'));
            focusCaptchaField(CAPTCHA_FORM);
            return;
        }
        this._busy = true;
        let ok: boolean;
        try {
            ok = await flowActions().applyCoupon(couponDraft.get().trim());
            if (ok) {
                couponDraft.set('');
                this._open = false;
            }
        } finally {
            this._busy = false;
        }
        // The form gave way to the applied code: its Remove button takes the focus the form had.
        if (ok) await this._keepFocus('[data-coupon-remove] button');
    };

    private _remove = async (): Promise<void> => {
        this._busy = true;
        try { await flowActions().removeCoupon(); }
        finally { this._busy = false; }
        // The applied code gave way to the form (open while a code is typed) or to its toggle.
        await this._keepFocus('input[name="coupon_code"], [data-coupon-toggle]');
    };

    /**
     * After a swap of the element's own content the focus that was inside
     * it falls to the page: it goes to the first control `selector` finds.
     * A focus the shopper moved elsewhere in the meantime is left alone.
     */
    private async _keepFocus(selector: string): Promise<void> {
        await this.updateComplete;
        const active = document.activeElement;
        if (active !== null && active !== document.body && active.isConnected) return;
        const target = this.querySelector<HTMLElement>(selector);
        if (target === null) {
            // The control is drawn by a child that has not rendered yet.
            await Promise.all(Array.from(this.querySelectorAll('hc-button, hc-text-input'))
                .map((child) => (child as unknown as { updateComplete?: Promise<unknown> }).updateComplete));
        }
        this.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    }
}

if (!customElements.get('coupon-form')) {
    customElements.define('coupon-form', CouponForm);
}

declare global {
    interface HTMLElementTagNameMap { 'coupon-form': CouponForm; }
}
