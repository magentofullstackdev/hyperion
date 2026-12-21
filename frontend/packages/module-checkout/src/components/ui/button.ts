// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { LitElement, html, nothing } from 'lit';
import { property } from 'lit/decorators.js';

/**
 * <hc-button> -- light-DOM CTA primitive.
 *
 * Light DOM is required so the global Tailwind stylesheet's utility
 * classes (`bg-accent`, `text-on-accent`, etc.) cascade in. The
 * trade-off: HTML <slot> elements do NOT pass children through in
 * light-DOM Lit components -- Lit's render() pass replaces the host's
 * content wholesale on each update, so any slotted text disappears.
 *
 * Therefore: callers pass the button label via the `label` property,
 * not via slotted children. This keeps the rendering deterministic
 * across re-renders triggered by `disabled` / `loading` flips.
 */
export class Button extends LitElement {
    @property({ type: String }) public variant: 'primary' | 'secondary' | 'ghost' = 'primary';
    @property({ type: Boolean }) public disabled = false;
    /**
     * Looks disabled (`aria-disabled="true"`, a gray fill) but stays
     * focusable and clickable, so the click handler can tell the shopper
     * what is missing; the handler decides what the click does. An
     * actionable control keeps text contrast: no opacity, the label stays
     * readable on the gray (only the `primary` variant is ever soft
     * disabled).
     */
    @property({ type: Boolean }) public softDisabled = false;
    /**
     * Busy: a spinner and `aria-busy`, never the native `disabled` and never
     * `aria-disabled`, so a button that had the focus keeps it while its
     * request runs and says nothing new: a natively disabled button drops
     * the focus to the page, and a screen reader answers the press that
     * started the work with "unavailable" when the focused button turns
     * `aria-disabled`. Every activation while busy is ignored: a click, Enter or Space on the
     * button, and Enter in a field of its form, which the browser turns into
     * a click on the form's default button. `disabled` stays the native
     * state of a button that cannot be used for another reason.
     */
    @property({ type: Boolean }) public loading = false;
    @property({ type: String }) public type: 'button' | 'submit' = 'button';
    @property({ type: String }) public label = '';
    /**
     * The id of an element that describes the button (`aria-describedby`
     * of the inner button): the element must be in the same document,
     * outside the button.
     */
    @property({ type: String, attribute: 'described-by' }) public describedBy = '';

    public override createRenderRoot(): HTMLElement { return this; }

    public override render(): unknown {
        const base = 'inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2';
        const soft = this.softDisabled && !this.disabled && !this.loading;
        const variants = {
            primary: soft ? 'bg-muted text-on-accent' : 'bg-accent text-on-accent hover:bg-accent/90',
            secondary: 'bg-surface-raised text-brand border border-solid border-subtle hover:bg-subtle',
            ghost: 'bg-transparent text-accent hover:underline',
        };
        // Dimmed only when truly inactive; a busy button keeps its colors
        // (the spinner and the label say what is going on).
        let state = '';
        if (this.loading) state = 'cursor-wait';
        else if (this.disabled) state = 'opacity-50 cursor-not-allowed';
        const ariaDisabled = soft;
        return html`
            <button
                type=${this.type}
                ?disabled=${this.disabled}
                aria-disabled=${ariaDisabled ? 'true' : nothing}
                aria-busy=${this.loading ? 'true' : nothing}
                aria-describedby=${this.describedBy !== '' ? this.describedBy : nothing}
                class="${base} ${variants[this.variant]} ${state}"
                @click=${this._onClick}
            >
                ${this.loading
                    ? html`<span class="inline-block w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin"></span>`
                    : null}
                ${this.label}
            </button>
        `;
    }

    /**
     * The click of a busy button goes no further: no default action (the
     * submission of its form) and no listener of the host.
     */
    private _onClick(e: Event): void {
        if (this.disabled || this.loading) {
            e.preventDefault();
            e.stopPropagation();
        }
    }
}

if (!customElements.get('hc-button')) {
    customElements.define('hc-button', Button);
}

declare global {
    interface HTMLElementTagNameMap { 'hc-button': Button; }
}
