// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * <hc-point-search>: the search field of a pickup point chooser. A pure
 * view: every visible string is a property, it reads no store and sends no
 * request; the element that uses it searches.
 *
 * Typing reports `point-search` `{ term, type }` after `debounceMs` once the
 * trimmed term has `minLength` characters; Enter and the Search button
 * report at once, whatever the length (the caller decides what a short or
 * empty term means). A point type button (`pointTypes`, with "All" first,
 * `aria-pressed` toggles in a labeled group) reports at once with the
 * current term. With `geolocation` in `searchBy` a "Use my location"
 * button reports `point-locate`.
 *
 * `autocomplete` is the autofill token of the field (`off` when empty), for
 * a caller whose search has one meaning (a postcode).
 *
 * `error` is the message of the chooser (no point chosen): shown under the
 * field, which carries `aria-invalid` and `aria-describedby` then, so the
 * checkout's "first invalid field" focus lands here. `disabled` makes the
 * field read only and the buttons inactive (an order is being placed).
 */
import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';

import type { PickupPointType, PickupSearchBy } from '../../types/pickup-point.js';

export interface PointSearchDetail {
    readonly term: string;
    readonly type: string;
}

let instances = 0;

export class PointSearch extends LitElement {
    @property({ type: String }) public label = '';
    @property({ type: String }) public term = '';
    @property({ type: Boolean }) public busy = false;
    @property({ attribute: false }) public searchBy: readonly PickupSearchBy[] = ['postcode', 'city'];
    @property({ type: Number }) public minLength = 3;
    @property({ type: Number }) public debounceMs = 350;
    @property({ attribute: false }) public pointTypes: readonly PickupPointType[] = [];
    @property({ type: String }) public activeType = '';
    @property({ type: String }) public placeholder = '';
    /** The autofill token of the field; empty means `off`. */
    @property({ type: String }) public autocomplete = 'off';
    @property({ type: String }) public buttonLabel = '';
    @property({ type: String }) public locateLabel = '';
    @property({ type: String }) public allLabel = '';
    @property({ type: String }) public typesLabel = '';
    @property({ type: String }) public error = '';
    @property({ type: Boolean }) public disabled = false;

    @state() private _value = '';
    @state() private _type = '';

    private readonly _id = `hc-point-search-${++instances}`;
    private _timer: ReturnType<typeof setTimeout> | null = null;

    public override createRenderRoot(): HTMLElement { return this; }

    public override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._cancel();
    }

    /** Focus the search field (after a validation or a refused location). */
    public focusField(): void {
        this.querySelector<HTMLInputElement>('input')?.focus();
    }

    protected override willUpdate(changed: PropertyValues<this>): void {
        // The caller hands back the trimmed term it searched: a space being typed stays.
        if (changed.has('term') && this.term !== this._value.trim()) this._value = this.term;
        if (changed.has('activeType')) this._type = this.activeType;
    }

    public override render(): unknown {
        const id = this._id;
        const types = this.pointTypes.filter((type) => type.code !== '' && type.label !== '');
        const locate = this.searchBy.includes('geolocation') && this.locateLabel !== '';
        // A native button of the checkout page has no border style of its own: the edge needs one.
        const button = 'inline-flex min-h-11 items-center justify-center rounded-control border border-solid px-4 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2';
        return html`
            <div role="search" aria-busy=${this.busy ? 'true' : 'false'} data-point-search>
                <label for=${id} class="hc-field-label text-brand">${this.label}</label>
                <div class="mt-1.5 flex flex-wrap gap-2">
                    <input
                        id=${id}
                        type="search"
                        autocomplete=${this.autocomplete || 'off'}
                        enterkeyhint="search"
                        class="min-h-11 min-w-0 flex-1 basis-48 rounded-control border border-field bg-surface px-3 text-base text-brand placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent"
                        placeholder=${this.placeholder || nothing}
                        .value=${this._value}
                        ?readonly=${this.disabled}
                        aria-invalid=${this.error ? 'true' : nothing}
                        aria-describedby=${this.error ? `${id}-error` : nothing}
                        data-point-search-input
                        @input=${this._onInput}
                        @keydown=${this._onKeydown}
                    />
                    <button type="button" class="${button} border-accent bg-accent text-on-accent"
                            ?disabled=${this.disabled}
                            data-point-search-submit
                            @click=${this._submit}>${this.buttonLabel}</button>
                    ${locate
                        ? html`<button type="button" class="${button} border-field bg-surface-raised text-brand hover:bg-subtle"
                                       ?disabled=${this.disabled}
                                       data-point-search-locate
                                       @click=${this._locate}>${this.locateLabel}</button>`
                        : nothing}
                </div>
                ${this.error
                    ? html`<p id="${id}-error" class="hc-field-message text-danger" data-point-search-error>${this.error}</p>`
                    : nothing}
                ${types.length > 0
                    ? html`<div role="group" aria-label=${this.typesLabel || nothing} class="mt-2 flex flex-wrap gap-2" data-point-search-types>
                        ${[{ code: '', label: this.allLabel }, ...types].map((type) => html`
                            <button type="button"
                                    class="${button} ${this._type === type.code ? 'border-accent bg-accent/5 text-brand forced-colors:border-[Highlight]' : 'border-subtle bg-surface text-brand'}"
                                    aria-pressed=${this._type === type.code ? 'true' : 'false'}
                                    ?disabled=${this.disabled}
                                    data-point-type=${type.code}
                                    @click=${() => this._chooseType(type.code)}>${type.label}</button>`)}
                    </div>`
                    : nothing}
            </div>
        `;
    }

    private _onInput(event: Event): void {
        this._value = (event.target as HTMLInputElement).value;
        this._cancel();
        if (this._value.trim().length < this.minLength) return;
        this._timer = setTimeout(() => {
            this._timer = null;
            this._emit();
        }, Math.max(0, this.debounceMs));
    }

    private _onKeydown(event: KeyboardEvent): void {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault();
        this._submit();
    }

    private _submit(): void {
        if (this.disabled) return;
        this._cancel();
        this._emit();
    }

    private _chooseType(code: string): void {
        if (this.disabled || code === this._type) return;
        this._type = code;
        this._cancel();
        this._emit();
    }

    private _locate(): void {
        if (this.disabled) return;
        this._cancel();
        this.dispatchEvent(new CustomEvent('point-locate'));
    }

    private _emit(): void {
        const detail: PointSearchDetail = { term: this._value.trim(), type: this._type };
        this.dispatchEvent(new CustomEvent<PointSearchDetail>('point-search', { detail }));
    }

    private _cancel(): void {
        if (this._timer !== null) clearTimeout(this._timer);
        this._timer = null;
    }
}

if (!customElements.get('hc-point-search')) {
    customElements.define('hc-point-search', PointSearch);
}

declare global {
    interface HTMLElementTagNameMap { 'hc-point-search': PointSearch; }
}
