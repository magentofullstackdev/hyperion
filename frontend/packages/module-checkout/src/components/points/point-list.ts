// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * <hc-point-list>: the results of a pickup point search. A pure view: the
 * points and every visible string are properties.
 *
 * One polite status line (`role="status"`, always in the document) carries
 * `statusText` in every state: searching, the number of results, nothing
 * found, the error. Each point is a list item with its name, address,
 * distance, opening state and note, and one Select button: `aria-pressed`
 * tells the chosen point, its name is "Select <point name>", a point that
 * is not `available` keeps its line with the reason and a disabled button.
 * A press reports `point-select` `{ id }`. The list is the accessible way to
 * choose a point; a map is only an addition to it.
 *
 * Every string of a point renders as text.
 */
import { LitElement, html, nothing } from 'lit';
import { property } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';

import type { DistanceUnit, PickupListStatus, PickupPoint } from '../../types/pickup-point.js';
import { formatDistance } from '../../utils/distance.js';
import { openState, openStateText, type OpeningHoursLabels } from '../../utils/opening-hours.js';
import { addressLine } from './point-text.js';

export interface PointSelectDetail {
    readonly id: string;
}

let instances = 0;

export class PointList extends LitElement {
    @property({ attribute: false }) public points: readonly PickupPoint[] = [];
    @property({ type: String }) public selectedId: string | null = null;
    @property({ type: String }) public status: PickupListStatus = 'idle';
    @property({ type: String }) public statusText = '';
    @property({ type: String }) public distanceUnit: DistanceUnit = 'km';
    @property({ type: String }) public locale = 'en_US';
    @property({ type: String }) public selectLabel = '';
    /** The visible heading of the list and the name of the list. */
    @property({ type: String }) public label = '';
    @property({ attribute: false }) public hoursLabels: OpeningHoursLabels | null = null;
    @property({ type: Boolean }) public disabled = false;
    /** The moment the opening state is computed for; the browser clock when null. */
    @property({ attribute: false }) public now: Date | null = null;

    private readonly _id = `hc-point-list-${++instances}`;

    public override createRenderRoot(): HTMLElement { return this; }

    /** Focus the Select button of a point; false when it has none. */
    public focusPoint(id: string): boolean {
        const button = Array.from(this.querySelectorAll<HTMLButtonElement>('[data-point-select]'))
            .find((candidate) => candidate.dataset.pointSelect === id && !candidate.disabled);
        button?.focus();
        return button !== undefined;
    }

    public override render(): unknown {
        const showList = this.status === 'ready' && this.points.length > 0;
        const headingId = `${this._id}-heading`;
        return html`
            <div data-point-list>
                ${this.label && showList
                    ? html`<h4 id=${headingId} class="text-sm font-semibold text-brand">${this.label}</h4>`
                    : nothing}
                <p role="status" class="text-sm ${this.status === 'error' ? 'text-danger' : 'text-muted'}" data-point-list-status>${this.statusText}</p>
                ${showList
                    ? html`<ul class="mt-2 space-y-2" aria-labelledby=${this.label ? headingId : nothing}>
                        ${repeat(this.points, (point) => point.id, (point, index) => this._renderPoint(point, index))}
                    </ul>`
                    : nothing}
            </div>
        `;
    }

    private _renderPoint(point: PickupPoint, index: number): unknown {
        const id = `${this._id}-${index}`;
        const selected = point.id === this.selectedId;
        const distance = formatDistance(point.distanceM ?? null, this.distanceUnit, this.locale);
        const now = this.now ?? new Date();
        const hours = this.hoursLabels === null
            ? null
            : openStateText(openState(point.openingHours ?? null, point.alwaysOpen ?? false, now), this.hoursLabels, this.locale, now);
        const unavailable = !point.available;
        // The chosen row is tinted, where the muted gray falls under 4.5:1.
        const minor = selected ? 'text-brand' : 'text-muted';
        return html`
            <li class="flex items-start justify-between gap-3 rounded-control border-2 p-3 ${selected
                    ? 'border-accent bg-accent/5 forced-colors:border-[Highlight]'
                    : 'border-subtle bg-surface'}"
                data-point-id=${point.id}>
                <div class="min-w-0">
                    <p id="${id}-name" class="text-sm font-medium text-brand break-words" data-point-name>${point.name}</p>
                    <p id="${id}-address" class="text-sm ${minor} break-words">${addressLine(point)}</p>
                    ${distance ? html`<p class="text-sm ${minor}" data-point-distance>${distance}</p>` : nothing}
                    ${hours !== null
                        ? html`<p class="text-sm ${minor}" data-point-hours>${hours.status}${hours.detail
                            ? html`<span aria-hidden="true"> · </span>${hours.detail}` : nothing}</p>`
                        : point.openingHoursText
                            ? html`<p class="text-sm ${minor}" data-point-hours>${point.openingHoursText}</p>`
                            : nothing}
                    ${point.note ? html`<p class="text-sm ${minor} break-words">${point.note}</p>` : nothing}
                    ${unavailable && point.unavailableNote
                        ? html`<p id="${id}-unavailable" class="text-sm text-danger" data-point-unavailable>${point.unavailableNote}</p>`
                        : nothing}
                </div>
                <button type="button"
                        id="${id}-select"
                        class="inline-flex min-h-11 shrink-0 items-center justify-center rounded-control border border-solid px-4 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 ${selected
                            ? 'border-accent bg-accent text-on-accent'
                            : 'border-field bg-surface-raised text-brand hover:bg-subtle'} ${unavailable ? 'opacity-50 cursor-not-allowed' : ''}"
                        aria-labelledby="${id}-select-label ${id}-name"
                        aria-describedby="${id}-address${unavailable && point.unavailableNote ? ` ${id}-unavailable` : ''}"
                        aria-pressed=${selected ? 'true' : 'false'}
                        ?disabled=${unavailable || this.disabled}
                        data-point-select=${point.id}
                        @click=${() => this._select(point)}><span id="${id}-select-label">${this.selectLabel}</span></button>
            </li>
        `;
    }

    private _select(point: PickupPoint): void {
        if (!point.available || this.disabled) return;
        this.dispatchEvent(new CustomEvent<PointSelectDetail>('point-select', { detail: { id: point.id } }));
    }
}

if (!customElements.get('hc-point-list')) {
    customElements.define('hc-point-list', PointList);
}

declare global {
    interface HTMLElementTagNameMap { 'hc-point-list': PointList; }
}
