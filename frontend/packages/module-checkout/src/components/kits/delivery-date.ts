// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * `<hc-delivery-date>`: the element of the `delivery-date` kit, built only
 * on the public shipping extension contract (`extension-api.d.ts`).
 *
 * The options (`DeliveryDateKitOptions`) list the selectable civil dates
 * (`YYYY-MM-DD`) per `carrier_method` code and the time slots. For the
 * selected method the shopper picks a day from a select (up to
 * `DAY_LIST_LIMIT` days) or a native date input (more days), then
 * optionally a time slot valid for that day and method: radio buttons up to
 * `SLOT_RADIO_LIMIT` slots, a select above it, so neither control grows
 * into a long list. "No preference" comes first when a date is not
 * required, and always for the time slot; a required date starts on an
 * empty "Please select" option.
 *
 * Every change reports `{ information: { hyperion_delivery_date,
 * hyperion_delivery_slot }, summary }`, or `{ information: {} }` when no
 * date is chosen (the next save removes what the quote held), then its
 * validity: valid unless a date is required and missing, or the typed day
 * is not selectable. A method with no selectable day renders nothing and
 * is valid. When the method changes and the chosen day is not offered for
 * it, the choice is cleared and reported. Restoring from `value` reports
 * nothing but validity.
 *
 * When a change of method takes away the day the shopper had chosen and a
 * date is required, the sentence that names the missing date is shown under
 * the days and also written into the kit's status line: a visually hidden
 * `role="status"` element rendered with the kit, whose text is the only
 * thing that changes, so the sentence is announced without moving the focus.
 * The line is emptied by the next choice and as soon as nothing is missing
 * any more (a rate without days included).
 *
 * Dates are formatted with `Intl.DateTimeFormat` in UTC on the civil date,
 * so the shown day never moves with the browser's time zone. The controls
 * are disabled while the order is placed.
 */
import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';

import type {
    CheckoutSnapshot,
    DeliveryDateKitOptions,
    ShippingContext,
    ShippingExtensionElement,
    ShippingExtensionValue,
    ShippingMethodSnapshot,
    Unsubscribe,
} from '../../../extension-api.js';

export const DELIVERY_DATE_TAG = 'hc-delivery-date';

/** Up to this many selectable days the shopper gets a select, above it a date input. */
export const DAY_LIST_LIMIT = 14;

/** Up to this many time slots of a day the shopper gets radio buttons, above it a select. */
export const SLOT_RADIO_LIMIT = 4;

const CIVIL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

type Day = DeliveryDateKitOptions['days'][number];
type Slot = DeliveryDateKitOptions['slots'][number];

/** The UTC midnight of a civil date; null when `date` is not a real `YYYY-MM-DD` date. */
export function civilDate(date: unknown): Date | null {
    if (typeof date !== 'string') return null;
    const match = CIVIL_DATE.exec(date);
    if (match === null) return null;
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const at = new Date(Date.UTC(year, month - 1, day));
    return at.getUTCFullYear() === year && at.getUTCMonth() === month - 1 && at.getUTCDate() === day ? at : null;
}

/** Weekday, day and month of a civil date in `locale` (`it_IT` or `it-IT`). */
export function formatCivilDate(date: string, locale: string): string {
    const at = civilDate(date);
    if (at === null) return date;
    const options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' };
    try {
        return new Intl.DateTimeFormat(String(locale || '').replace('_', '-') || undefined, options).format(at);
    } catch {
        return new Intl.DateTimeFormat(undefined, options).format(at);
    }
}

/** A flag of the options: `true`, or `1` / `"1"` as a configuration value may arrive. */
function isOn(raw: unknown): boolean {
    return raw === true || raw === 1 || raw === '1';
}

function stringList(raw: unknown): readonly string[] | null {
    return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string') : null;
}

interface ReadOptions { readonly required: boolean; readonly days: readonly Day[]; readonly slots: readonly Slot[] }

const parsed = new WeakMap<object, ReadOptions>();

/** The days (sorted) and slots of the options, with what is malformed left out. */
function readOptions(options: Readonly<Record<string, unknown>> | null | undefined): ReadOptions {
    if (options === null || typeof options !== 'object') return { required: false, days: [], slots: [] };
    const known = parsed.get(options);
    if (known !== undefined) return known;
    const days: Day[] = [];
    const seen = new Set<string>();
    for (const raw of Array.isArray(options.days) ? options.days as unknown[] : []) {
        const day = raw as { date?: unknown; methods?: unknown } | null;
        if (day === null || typeof day !== 'object' || civilDate(day.date) === null || seen.has(day.date as string)) continue;
        seen.add(day.date as string);
        days.push({ date: day.date as string, methods: stringList(day.methods) });
    }
    days.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const slots: Slot[] = [];
    for (const raw of Array.isArray(options.slots) ? options.slots as unknown[] : []) {
        const slot = raw as { code?: unknown; label?: unknown; weekdays?: unknown; methods?: unknown } | null;
        if (slot === null || typeof slot !== 'object' || typeof slot.code !== 'string' || slot.code === '') continue;
        slots.push({
            code: slot.code,
            label: typeof slot.label === 'string' && slot.label !== '' ? slot.label : slot.code,
            weekdays: Array.isArray(slot.weekdays) ? slot.weekdays.map(Number).filter(Number.isInteger) : null,
            methods: stringList(slot.methods),
        });
    }
    const read = { required: isOn(options.required), days, slots };
    parsed.set(options, read);
    return read;
}

function offeredFor(methods: readonly string[] | null, code: string | null): boolean {
    return methods === null || (code !== null && methods.includes(code));
}

/** 1 is Monday, 7 is Sunday; a list that names 0 for Sunday is understood too. */
function slotOnDay(slot: Slot, date: string): boolean {
    if (slot.weekdays === null || slot.weekdays.length === 0) return true;
    const day = civilDate(date)?.getUTCDay() ?? -1;
    return slot.weekdays.includes(day === 0 ? 7 : day) || (day === 0 && slot.weekdays.includes(0));
}

function restoredChoice(value: ShippingExtensionValue | null | undefined): { date: string | null; slot: string | null } {
    const information = value?.information;
    const date = information?.hyperion_delivery_date;
    const slot = information?.hyperion_delivery_slot;
    return {
        date: civilDate(date) !== null ? date as string : null,
        slot: typeof slot === 'string' && slot !== '' ? slot : null,
    };
}

let instances = 0;

export class DeliveryDateKit extends LitElement implements ShippingExtensionElement {
    public static readonly hyperionApi = '1';
    /** One element for every rate the entry matches: the chosen day follows a change of `method` when it is still offered. */
    public static readonly keepAcrossMethods = true;

    @property({ attribute: false }) public context!: ShippingContext;
    @property({ attribute: false }) public options: Readonly<Record<string, unknown>> = {};
    @property({ attribute: false }) public method: ShippingMethodSnapshot | null = null;
    @property({ attribute: false }) public value: ShippingExtensionValue | null = null;

    @state() private _date: string | null = null;
    @state() private _slot: string | null = null;
    /** What the date input holds when it is not a selectable day. */
    @state() private _typed: string | null = null;
    @state() private _showErrors = false;
    @state() private _placing = false;
    /** What the status line says: a day the method took away, until the next choice. */
    @state() private _status = '';

    private readonly _id = `hc-delivery-date-${++instances}`;
    private _restored = false;
    /** The choice last reported (or restored): the same choice is not reported again. */
    private _reported = '';
    /** The validity last reported; cleared by every data event. */
    private _validity: string | null = null;
    private _unsubscribe: Unsubscribe | null = null;

    public override createRenderRoot(): HTMLElement { return this; }

    public override connectedCallback(): void {
        super.connectedCallback();
        this._placing = this._snapshot()?.isPlacingOrder === true;
        try {
            this._unsubscribe = this.context?.subscribe((snapshot: CheckoutSnapshot) => {
                this._placing = snapshot.isPlacingOrder === true;
            }) ?? null;
        } catch {
            this._unsubscribe = null;
        }
        if (!this._restored) {
            this._restored = true;
            this._restore();
            this._fitToMethod();
        }
        this._reportValidity();
    }

    public override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._unsubscribe?.();
        this._unsubscribe = null;
        // Away from the page the element no longer counts for the host (a
        // rate the entry does not match): connected again, it reports its
        // validity again.
        this._validity = null;
    }

    protected override willUpdate(changed: PropertyValues<this>): void {
        // The first update sees the properties the connection already restored from.
        if (!this._restored || !this.hasUpdated) return;
        if (changed.has('value') && this._choiceKey(restoredChoice(this.value)) !== this._reported) {
            this._restore();
            this._fitToMethod();
            this._reportValidity();
        } else if (changed.has('method') || changed.has('options')) {
            this._fitToMethod();
            this._reportValidity();
        }
        // Nothing is missing any more (a rate without days, a day chosen):
        // the sentence of a missing day would be stale in browse mode.
        if (this._status !== '' && this._problem() === null) this._status = '';
    }

    /** Shows what is missing and moves focus to it; true when nothing is. */
    public async validate(): Promise<boolean> {
        this._showErrors = true;
        const problem = this._problem();
        this._reportValidity();
        if (problem === null) return true;
        await this.updateComplete;
        this.querySelector<HTMLElement>(`[id="${this._id}-input"]`)?.focus();
        return false;
    }

    private _snapshot(): CheckoutSnapshot | null {
        try {
            return this.context?.snapshot() ?? null;
        } catch {
            return null;
        }
    }

    private _t(source: string): string {
        return this.context ? this.context.t(source) : source;
    }

    private _methodCode(): string | null {
        return this.method ? `${this.method.carrier_code}_${this.method.method_code}` : null;
    }

    private _days(): readonly Day[] {
        const code = this._methodCode();
        return readOptions(this.options).days.filter((day) => offeredFor(day.methods, code));
    }

    private _slotsFor(date: string | null): readonly Slot[] {
        if (date === null) return [];
        const code = this._methodCode();
        return readOptions(this.options).slots.filter((slot) => offeredFor(slot.methods, code) && slotOnDay(slot, date));
    }

    private _choiceKey(choice: { date: string | null; slot: string | null }): string {
        return JSON.stringify(choice.date === null ? [] : [choice.date, choice.slot]);
    }

    private _restore(): void {
        const choice = restoredChoice(this.value);
        this._date = choice.date;
        this._slot = choice.date === null ? null : choice.slot;
        this._typed = null;
        this._reported = this._choiceKey(choice);
    }

    /**
     * A day or a slot the method no longer offers is cleared, and the change
     * reported. A day a change of method takes away was a choice made on
     * this page: when a date is required the missing one is named at once,
     * not only by the next press on Place Order. A restored day that is no
     * longer offered when the kit first shows is cleared without the
     * sentence: the shopper did nothing yet, and a line that appears under
     * the field would move the page. Place Order names it.
     */
    private _fitToMethod(): void {
        let changed = false;
        if (this._date !== null && !this._days().some((day) => day.date === this._date)) {
            this._date = null;
            this._slot = null;
            changed = true;
            if (this.hasUpdated) {
                this._showErrors = true;
                this._announce(this._problem());
            }
        }
        if (this._slot !== null && !this._slotsFor(this._date).some((slot) => slot.code === this._slot)) {
            this._slot = null;
            changed = true;
        }
        if (changed) this._report();
    }

    /**
     * Writes `message` into the status line; null empties it. The same
     * sentence twice in a row is emptied first, so it is announced again.
     */
    private _announce(message: string | null): void {
        if (message === null || message !== this._status) {
            this._status = message ?? '';
            return;
        }
        this._status = '';
        void this.updateComplete.then(() => {
            this._status = message;
        });
    }

    /** The message of what blocks, null when the choice is complete. */
    private _problem(): string | null {
        if (this._days().length === 0) return null;
        if (this._typed !== null) return this._t('This day is not available.');
        if (this._date === null && readOptions(this.options).required) return this._t('Choose a delivery date.');
        return null;
    }

    private _emit(type: string, detail: unknown): void {
        this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
    }

    private _reportValidity(): void {
        const problem = this._problem();
        const key = problem === null ? 'valid' : `invalid:${problem}`;
        if (key === this._validity) return;
        this._validity = key;
        if (problem === null) this._emit('hyperion-shipping:valid', {});
        else this._emit('hyperion-shipping:invalid', { message: problem });
    }

    /** Reports the choice when it differs from the one last reported. */
    private _report(): void {
        const choice = { date: this._date, slot: this._date === null ? null : this._slot };
        const key = this._choiceKey(choice);
        if (key === this._reported) return;
        this._reported = key;
        this._validity = null;
        if (choice.date === null) {
            this._emit('hyperion-shipping:data', { information: {} });
            return;
        }
        const slot = this._slotsFor(choice.date).find((item) => item.code === choice.slot);
        const line = formatCivilDate(choice.date, this._snapshot()?.locale ?? '');
        this._emit('hyperion-shipping:data', {
            information: { hyperion_delivery_date: choice.date, hyperion_delivery_slot: choice.slot },
            summary: { label: this._t('Delivery date'), lines: [slot ? `${line}, ${slot.label}` : line] },
        });
    }

    private _choose(date: string | null, typed: string | null = null): void {
        this._status = '';
        this._date = date;
        this._typed = typed;
        if (!this._slotsFor(date).some((slot) => slot.code === this._slot)) this._slot = null;
        this._report();
        this._reportValidity();
    }

    private _onDay(event: Event): void {
        const value = (event.currentTarget as HTMLSelectElement).value;
        this._choose(value === '' ? null : value);
    }

    private _onTyped(event: Event): void {
        const typed = (event.currentTarget as HTMLInputElement).value;
        if (typed === '') this._choose(null);
        else if (this._days().some((day) => day.date === typed)) this._choose(typed);
        else this._choose(null, typed);
    }

    private _onSlot(event: Event): void {
        const input = event.currentTarget as HTMLInputElement | HTMLSelectElement;
        if (input instanceof HTMLInputElement && !input.checked) return;
        this._slot = input.value === '' ? null : input.value;
        this._report();
        this._reportValidity();
    }

    private _radio(name: string, value: string, label: string, checked: boolean, onChange: (event: Event) => void): unknown {
        return html`
            <label class="flex min-h-6 cursor-pointer items-center gap-2 text-sm text-brand">
                <input type="radio" name=${name} .value=${value} .checked=${checked}
                       class="h-4 w-4 shrink-0 text-accent focus:ring-2 focus:ring-accent"
                       ?disabled=${this._placing}
                       @change=${onChange} />
                <span>${label}</span>
            </label>
        `;
    }

    /** An option of a select; `selected` is a property, so a choice cleared by the kit shows at once. */
    private _option(value: string, label: string, selected: boolean): unknown {
        return html`<option value=${value} .selected=${selected}>${label}</option>`;
    }

    protected override render(): unknown {
        // One outer template in every state, so the status line is never
        // created again: out of the flow, it takes no space, and it is
        // rendered even while the method offers no day, so it exists before
        // any sentence is written.
        const days = this._days();
        return html`
            <p class="sr-only" role="status" data-delivery-date-status>${this._status}</p>
            ${days.length === 0 ? nothing : this._renderPicker(days)}
        `;
    }

    private _renderPicker(days: readonly Day[]): unknown {
        const required = readOptions(this.options).required;
        const locale = this._snapshot()?.locale ?? '';
        const problem = this._problem();
        const shown = problem !== null && (this._showErrors || this._typed !== null) ? problem : null;
        const errorId = `${this._id}-error`;
        const describedBy = shown !== null ? errorId : null;
        const slots = this._slotsFor(this._date);
        const error = shown !== null
            ? html`<p id=${errorId} class="hc-error" data-delivery-date-error>${shown}</p>`
            : nothing;
        // The select and the date input share their id (the error summary
        // under Place Order links to it) and their geometry.
        const inputId = `${this._id}-input`;
        const dayControl = days.length <= DAY_LIST_LIMIT
            ? html`
                <select id=${inputId} class="hc-select"
                        ?disabled=${this._placing}
                        aria-required=${required ? 'true' : 'false'}
                        aria-invalid=${shown !== null ? 'true' : 'false'}
                        aria-describedby=${describedBy ?? nothing}
                        @change=${(event: Event) => this._onDay(event)}>
                    ${this._option('', this._t(required ? 'Please select' : 'No preference'), this._date === null)}
                    ${days.map((day) => this._option(day.date, formatCivilDate(day.date, locale), this._date === day.date))}
                </select>
            `
            : html`
                <input id=${inputId} type="date" class="hc-input"
                       min=${days[0]?.date ?? nothing} max=${days[days.length - 1]?.date ?? nothing}
                       .value=${this._typed ?? this._date ?? ''}
                       ?disabled=${this._placing}
                       aria-required=${required ? 'true' : 'false'}
                       aria-invalid=${shown !== null ? 'true' : 'false'}
                       aria-describedby=${describedBy ?? nothing}
                       @change=${(event: Event) => this._onTyped(event)} />
            `;
        const dayPicker = html`
            <div class="hc-field" data-delivery-date-days>
                <label class="hc-label" for=${inputId}>${this._t('Choose a delivery day')}</label>
                ${dayControl}
                ${error}
            </div>
        `;
        const slotId = `${this._id}-slot`;
        const slotPicker = slots.length === 0
            ? nothing
            : slots.length <= SLOT_RADIO_LIMIT
                ? html`
                    <fieldset class="hc-field" data-delivery-date-slots>
                        <legend class="hc-label">${this._t('Time slot')}</legend>
                        <div class="mt-1.5 space-y-1">
                            ${this._radio(slotId, '', this._t('No preference'), this._slot === null, (event) => this._onSlot(event))}
                            ${slots.map((slot) => this._radio(slotId, slot.code, slot.label, this._slot === slot.code,
                                (event) => this._onSlot(event)))}
                        </div>
                    </fieldset>
                `
                : html`
                    <div class="hc-field" data-delivery-date-slots>
                        <label class="hc-label" for=${slotId}>${this._t('Time slot')}</label>
                        <select id=${slotId} class="hc-select"
                                ?disabled=${this._placing}
                                @change=${(event: Event) => this._onSlot(event)}>
                            ${this._option('', this._t('No preference'), this._slot === null)}
                            ${slots.map((slot) => this._option(slot.code, slot.label, this._slot === slot.code))}
                        </select>
                    </div>
                `;
        return html`
            <div class="space-y-3" data-delivery-date>
                ${dayPicker}
                ${slotPicker}
            </div>
        `;
    }
}

if (!customElements.get(DELIVERY_DATE_TAG)) customElements.define(DELIVERY_DATE_TAG, DeliveryDateKit);

declare global {
    interface HTMLElementTagNameMap { 'hc-delivery-date': DeliveryDateKit; }
}
