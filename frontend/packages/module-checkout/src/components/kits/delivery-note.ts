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
 * The note is optional: an empty note is valid. Control characters (they
 * come with a pasted text) are dropped as the server drops them
 * (`cleanNote()`), before the note is counted, checked or reported.
 *
 * A note that holds markup (`noteHasMarkup()`, the rule of the server) is
 * refused at the field: when the pause after the last keystroke ends, on
 * blur, at mount for a restored draft and in `validate()`, the text area
 * gets `aria-invalid="true"` and an error line tied to it through
 * `aria-describedby`, and the element reports `hyperion-shipping:invalid`
 * instead of the note, so the note last reported stays the one the host
 * saves. `validate()` answers false and moves the focus to the text area.
 * Once the markup is gone the error line goes, and the note and the
 * validity are reported again.
 *
 * Restoring from `value` reports nothing but validity. The controls are
 * disabled while the order is placed.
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

/**
 * Markup in the note, as the delivery options validator of the server
 * refuses it: any `<` followed by a `>` (a tag, closed or not, on any
 * line), or the start of a `script` or `style` tag without its `>`. The
 * server applies the same pattern to the trimmed note.
 */
export const NOTE_MARKUP_PATTERN = /<[^>]*>|<\s*\/?\s*(script|style)\b/iu;

/** The sentence of a note that holds markup (a phrase of the kit). */
export const NOTE_MARKUP_MESSAGE = 'The note cannot contain HTML tags. Remove the characters < and > around words.';

/**
 * The note as the delivery options validator of the server keeps it, before
 * its trim: a line break is one line feed, a tab one space, every other
 * control character is dropped. The field counts, checks and reports this
 * text, so nothing the server drops hides markup from the check or takes a
 * character of the shopper.
 */
export function cleanNote(note: string): string {
    // eslint-disable-next-line no-control-regex -- the control characters are what is dropped.
    return note.replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(/[\x00-\x08\x0B-\x1F\x7F]/g, '');
}

/** True when the server would refuse `note` for its markup. */
export function noteHasMarkup(note: string): boolean {
    return NOTE_MARKUP_PATTERN.test(cleanNote(note).trim());
}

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
        note: typeof note === 'string' ? cleanNote(note).slice(0, max) : '',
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
    /** The note held markup when it was last checked: the error line shows. */
    @state() private _invalid = false;

    private readonly _id = `hc-delivery-note-${++instances}`;
    private _restored = false;
    /** The note last reported (or restored): the same note is not reported again. */
    private _reported = '';
    /** The validity last reported, null when it is due again. */
    private _validity: 'valid' | 'invalid' | null = null;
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
        this._reportValidity();
    }

    /**
     * Holds the order while the note holds markup: shows the error, moves
     * the focus to the text area and answers false. A note typed in the
     * last pause is checked (and reported when it is clean) first.
     */
    public async validate(): Promise<boolean> {
        this._flush();
        if (!this._invalid) return true;
        await this.updateComplete;
        this.querySelector<HTMLTextAreaElement>('textarea')?.focus();
        return false;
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
        this._validity = null;
    }

    protected override willUpdate(changed: PropertyValues<this>): void {
        if (this._restored && this.hasUpdated && changed.has('value') && this._timer === null
            && this._key(restoredNote(this.value, noteMaxLength(this.options))) !== this._reported) {
            this._restore();
            this._reportValidity();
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
        // The server refused such a note, so only a draft can bring one back.
        this._invalid = noteHasMarkup(restored.note);
    }

    private _emit(type: string, detail: unknown): void {
        this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
    }

    /** Reports the validity of the note checked last, unless it is the one reported last. */
    private _reportValidity(): void {
        const validity = this._invalid ? 'invalid' : 'valid';
        if (validity === this._validity) return;
        this._validity = validity;
        if (validity === 'valid') this._emit('hyperion-shipping:valid', {});
        else this._emit('hyperion-shipping:invalid', { message: this._t(NOTE_MARKUP_MESSAGE) });
    }

    /**
     * Checks the note: one with markup is reported invalid and never as
     * data; a clean one is reported when it differs from the one last
     * reported, then the validity.
     */
    private _flush(): void {
        if (this._timer !== null) clearTimeout(this._timer);
        this._timer = null;
        this._invalid = noteHasMarkup(this._note);
        if (!this._invalid) {
            const key = this._heldKey();
            if (key !== this._reported) {
                this._reported = key;
                this._emit('hyperion-shipping:data', {
                    information: {
                        hyperion_courier_note: this._note.trim(),
                        hyperion_leave_safe: isOn(this.options?.leaveSafe) && this._leaveSafe,
                    },
                });
                this._validity = null;
            }
        }
        this._reportValidity();
    }

    private _onInput(event: Event): void {
        const field = event.currentTarget as HTMLTextAreaElement;
        this._note = cleanNote(field.value).slice(0, noteMaxLength(this.options));
        if (this._note !== field.value) {
            // The field shows the text that is kept, with the caret where it was in it.
            const caret = cleanNote(field.value.slice(0, field.selectionEnd)).length;
            field.value = this._note;
            field.setSelectionRange(caret, caret);
        }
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
        const errorId = `${this._id}-error`;
        // The error line exists only while the note is invalid: a valid note draws the boxes of the server placeholder.
        return html`
            <div class="hc-field" data-delivery-note>
                <label class="hc-label" for=${this._id}>${label}</label>
                <textarea id=${this._id} name="hyperion_courier_note" rows="3" class="hc-input resize-y"
                          maxlength=${max}
                          .value=${this._note}
                          ?disabled=${this._placing}
                          aria-invalid=${this._invalid ? 'true' : 'false'}
                          aria-describedby=${this._invalid ? `${errorId} ${countId}` : countId}
                          @input=${(event: Event) => this._onInput(event)}
                          @blur=${() => this._flush()}></textarea>
                ${this._invalid
                    ? html`<p id=${errorId} class="hc-error" data-delivery-note-error>${this._t(NOTE_MARKUP_MESSAGE)}</p>`
                    : nothing}
                <p id=${countId} class="hc-hint" data-delivery-note-count>${this._t('{count} characters left',
                    { count: Math.max(0, max - this._note.length) })}</p>
                ${isOn(this.options?.leaveSafe)
                    ? html`
                        <label class="mt-2 inline-flex min-h-6 cursor-pointer items-center gap-2 text-sm text-brand">
                            <input type="checkbox" name="hyperion_leave_safe"
                                   class="h-4 w-4 rounded border-field text-accent focus:ring-2 focus:ring-accent"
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
