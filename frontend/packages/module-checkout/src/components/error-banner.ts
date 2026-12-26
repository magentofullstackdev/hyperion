// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * <error-banner>: the message of an order that was refused, or of a payment
 * step that failed, and the minimum order notice.
 *
 * A failed request of a section shows next to its controls
 * (`<hc-section-status>`), not here. The banner is an alert, which a
 * screen reader announces by itself, so it never takes the keyboard focus:
 * a message that arrives while the shopper types must not pull them out of
 * the field.
 *
 * The banner sits above the sections, and what fills it is pressed far below
 * it (Place Order, a wallet button of the payment section). A new message
 * that is not on the screen is therefore scrolled into view, so the shopper
 * who looks at a closed payment window sees why nothing went on. The
 * minimum order notice, which shows by itself, scrolls nothing.
 */
import { LitElement, html, nothing } from 'lit';
import { SignalWatcher } from '@lit-labs/signals';

import { getStore } from '../store/index.js';
import { t } from '../utils/i18n.js';
import './section-status.js';

/** Room at the top of the screen the sticky page header may cover. */
const HEADER_ROOM = 96;

export class ErrorBanner extends SignalWatcher(LitElement) {
    /** The refusal the banner showed last, so one message scrolls once. */
    private _shown: string | null = null;

    public override createRenderRoot(): HTMLElement { return this; }

    protected override updated(): void {
        const message = getStore().globalError.get();
        if (message === this._shown) return;
        this._shown = message;
        if (message !== null) this._reveal();
    }

    /** Scroll the banner into view when it is off the screen or under the page header. */
    private _reveal(): void {
        const box = this.querySelector<HTMLElement>('[data-error-banner]');
        if (!box || typeof box.scrollIntoView !== 'function') return;
        const rect = box.getBoundingClientRect();
        if (rect.top >= HEADER_ROOM && rect.bottom <= window.innerHeight) return;
        const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        box.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    }

    public override render(): unknown {
        const store = getStore();
        const globalErr = store.globalError.get();
        const minOrderErr = store.minimumOrderError.get();
        // The minimum order notice shows by itself, so the shopper sees why
        // the order is held back before any request was refused.
        if (!globalErr && !minOrderErr) return nothing;

        return html`
            <div role="alert"
                 data-error-banner
                 class="rounded-md border border-danger/40 bg-danger/5 p-3 flex items-start gap-3">
                <p class="flex-1 text-sm text-error-strong">${globalErr ?? minOrderErr ?? ''}</p>
                ${globalErr
                    ? html`<button type="button"
                                   class="-m-1 p-1 text-xs text-error-strong hover:underline"
                                   @click=${() => store.globalError.set(null)}>
                              ${t('Hyperion_Checkout::dismiss')}
                          </button>`
                    : nothing}
            </div>
        `;
    }
}

if (!customElements.get('error-banner')) {
    customElements.define('error-banner', ErrorBanner);
}

declare global {
    interface HTMLElementTagNameMap { 'error-banner': ErrorBanner; }
}
