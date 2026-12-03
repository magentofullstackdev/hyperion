// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * `<hc-delivery-note>`: the element of the `delivery-note` kit, built only
 * on the public shipping extension contract (`extension-api.d.ts`).
 *
 * A labeled text area for the courier (`maxLength` of `DeliveryNoteKitOptions`,
 * the characters left read with it through `aria-describedby`) and, when
 * `leaveSafe` is on, a "leave in a safe place" checkbox. It reports
 * `{ information: { hyperion_courier_note, hyperion_leave_safe } }` when
 * the text area loses focus, `NOTE_DEBOUNCE_MS` after the last keystroke
 * and at once on a click of the checkbox; the host coalesces the saves.
 * The note is optional: the element is valid from the mount on. Restoring
 * from `value` reports nothing but validity. The controls are disabled
 * while the order is placed.
 */
import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';

import type {
    CheckoutSnapshot,
    ShippingContext,
    ShippingExtensionElement,
    ShippingExtensionValue,
    ShippingMethodSnapshot,
    Unsubscribe,
} from '../../../extension-api.js';

export const DELIVERY_NOTE_TAG = 'hc-delivery-note';

/** How long the element waits after the last keystroke before it reports the note. */
export const NOTE_DEBOUNCE_MS = 500;

const DEFAULT_MAX_LENGTH = 500;

export function noteMaxLength(options: Readonly<Record<string, unknown>> | null | undefined): number {
    const max = Number(options?.maxLength);
    return Number.isInteger(max) && max > 0 ? max : DEFAULT_MAX_LENGTH;
}

/** A flag: `true`, or `1` / `"1"` as a configuration or quote value may arrive. */
function isOn(raw: unknown): boolean {
    return raw === true || raw === 1 || raw === '1';
}

function restoredNote(value: ShippingExtensionValue | null | undefined, max: number): { note: string; leaveSafe: boolean } {
    const information = value?.information;
    const note = information?.hyperion_courier_note;
    const leaveSafe = information?.hyperion_leave_safe;
    return {
        note: typeof note === 'string' ? note.slice(0, max) : '',
        leaveSafe: isOn(leaveSafe),
    };
}

let instances = 0;

export class DeliveryNoteKit extends LitElement implements ShippingExtensionElement {
    public static readonly hyperionApi = '1';
    /** One element for every rate the entry matches: the note stays through a change of `method`. */
    public static readonly keepAcrossMethods = true;

    @property({ attribute: false }) public context!: ShippingContext;
    @property({ attribute: false }) public options: Readonly<Record<string, unknown>> = {};
    @property({ attribute: false }) public method: ShippingMethodSnapshot | null = null;
    @property({ attribute: false }) public value: ShippingExtensionValue | null = null;

    @state() private _note = '';
    @state() private _leaveSafe = false;
    @state() private _placing = false;

    private readonly _id = `hc-delivery-note-${++instances}`;
    private _restored = false;
    /** The note last reported (or restored): the same note is not reported again. */
    private _reported = '';
    private _validReported = false;
    private _timer: ReturnType<typeof setTimeout> | null = null;
    private _unsubscribe: Unsubscribe | null = null;

    public override createRenderRoot(): HTMLElement { return this; }

    public override connectedCallback(): void {
        super.connectedCallback();
        try {
            this._placing = this.context?.snapshot().isPlacingOrder === true;
            this._unsubscribe = this.context?.subscribe((snapshot: CheckoutSnapshot) => {
                this._placing = snapshot.isPlacingOrder === true;
            }) ?? null;
        } catch {
            this._unsubscribe = null;
        }
        if (!this._restored) {
            this._restored = true;
            this._restore();
        } else {
            // What the text area holds was reported while the host did not
            // listen (a rate the entry does not match): it goes out again.
            const given = this._key(restoredNote(this.value, noteMaxLength(this.options)));
            if (this._heldKey() !== given) {
                this._reported = given;
                this._flush();
            }
        }
        this._reportValid();
    }

    public override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._unsubscribe?.();
        this._unsubscribe = null;
        // What was typed before the element left goes out now.
        this._flush();
        // Away from the page the element no longer counts for the host (a
        // rate the entry does not match): connected again, it reports its
        // validity again.
        this._validReported = false;
    }

    protected override willUpdate(changed: PropertyValues<this>): void {
        if (this._restored && this.hasUpdated && changed.has('value') && this._timer === null
            && this._key(restoredNote(this.value, noteMaxLength(this.options))) !== this._reported) {
            this._restore();
            this._reportValid();
        }
    }

    private _t(source: string, params?: Readonly<Record<string, string | number>>): string {
        return this.context ? this.context.t(source, params) : source;
    }

    private _key(note: { note: string; leaveSafe: boolean }): string {
        return JSON.stringify([note.note.trim(), note.leaveSafe]);
    }

    /** The key of what the controls hold, as it would be reported. */
    private _heldKey(): string {
        return this._key({ note: this._note, leaveSafe: isOn(this.options?.leaveSafe) && this._leaveSafe });
    }

    private _restore(): void {
        const restored = restoredNote(this.value, noteMaxLength(this.options));
        this._note = restored.note;
        this._leaveSafe = restored.leaveSafe;
        this._reported = this._key(restored);
    }

    private _emit(type: string, detail: unknown): void {
        this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
    }

    private _reportValid(): void {
        if (this._validReported) return;
        this._validReported = true;
        this._emit('hyperion-shipping:valid', {});
    }

    /** Reports the note when it differs from the one last reported, then the validity. */
    private _flush(): void {
        if (this._timer !== null) clearTimeout(this._timer);
        this._timer = null;
        const leaveSafe = isOn(this.options?.leaveSafe) && this._leaveSafe;
        const key = this._heldKey();
        if (key === this._reported) return;
        this._reported = key;
        this._emit('hyperion-shipping:data', {
            information: { hyperion_courier_note: this._note.trim(), hyperion_leave_safe: leaveSafe },
        });
        this._validReported = false;
        this._reportValid();
    }

    private _onInput(event: Event): void {
        this._note = (event.currentTarget as HTMLTextAreaElement).value.slice(0, noteMaxLength(this.options));
        if (this._timer !== null) clearTimeout(this._timer);
        this._timer = setTimeout(() => this._flush(), NOTE_DEBOUNCE_MS);
    }

    private _onLeaveSafe(event: Event): void {
        this._leaveSafe = (event.currentTarget as HTMLInputElement).checked;
        this._flush();
    }

    protected override render(): unknown {
        const max = noteMaxLength(this.options);
        const label = typeof this.options?.label === 'string' && this.options.label.trim() !== ''
            ? this.options.label
            : this._t('Note for the courier');
        const countId = `${this._id}-count`;
        return html`
            <div class="hc-field" data-delivery-note>
                <label class="hc-label" for=${this._id}>${label}</label>
                <textarea id=${this._id} name="hyperion_courier_note" rows="3" class="hc-input resize-y"
                          maxlength=${max}
                          .value=${this._note}
                          ?disabled=${this._placing}
                          aria-describedby=${countId}
                          @input=${(event: Event) => this._onInput(event)}
                          @blur=${() => this._flush()}></textarea>
                <p id=${countId} class="hc-hint" data-delivery-note-count>${this._t('{count} characters left',
                    { count: Math.max(0, max - this._note.length) })}</p>
                ${isOn(this.options?.leaveSafe)
                    ? html`
                        <label class="mt-2 inline-flex min-h-6 cursor-pointer items-center gap-2 text-sm text-brand">
                            <input type="checkbox" name="hyperion_leave_safe"
                                   class="h-4 w-4 rounded border-subtle text-accent focus:ring-2 focus:ring-accent"
                                   .checked=${this._leaveSafe}
                                   ?disabled=${this._placing}
                                   @change=${(event: Event) => this._onLeaveSafe(event)} />
                            <span>${this._t('Leave in a safe place if nobody is home')}</span>
                        </label>
                    `
                    : nothing}
            </div>
        `;
    }
}

if (!customElements.get(DELIVERY_NOTE_TAG)) customElements.define(DELIVERY_NOTE_TAG, DeliveryNoteKit);

declare global {
    interface HTMLElementTagNameMap { 'hc-delivery-note': DeliveryNoteKit; }
}
