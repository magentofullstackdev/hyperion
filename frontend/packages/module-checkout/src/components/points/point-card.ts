// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * <hc-point-card>: the chosen pickup point. A pure view: the point and
 * every visible string are properties.
 *
 * A labeled group: the heading (a focus target after a choice, so focus
 * lands on what replaced the list), the name, the address, the distance,
 * the opening state, the telephone, the note, the week table in a
 * disclosure when the point has hours (`hoursLabel`), a directions link
 * when `directionsUrl` is given (a new tab, announced through
 * `newTabLabel`), and the Change button (`point-change`), named "Change
 * <heading>". A point known only by its id shows that id and the button.
 * Every string of a point renders as text.
 */
import { LitElement, html, nothing } from 'lit';
import { property } from 'lit/decorators.js';

import type { DistanceUnit, PickupPoint } from '../../types/pickup-point.js';
import { formatDistance } from '../../utils/distance.js';
import { openState, openStateText, weekTable, type OpeningHoursLabels } from '../../utils/opening-hours.js';
import { addressLine } from './point-text.js';

let instances = 0;

/** A directions link may only open a web page. */
function webUrl(value: string | null): string | null {
    if (value === null || value === '') return null;
    try {
        const url = new URL(value, window.location.href);
        return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
    } catch {
        return null;
    }
}

export class PointCard extends LitElement {
    @property({ attribute: false }) public point: PickupPoint | null = null;
    @property({ type: String }) public heading = '';
    @property({ type: String }) public changeLabel = '';
    @property({ type: String }) public directionsUrl: string | null = null;
    @property({ type: String }) public directionsLabel = '';
    /** Visually hidden words appended to the directions link, which opens a new tab; nothing when empty. */
    @property({ type: String }) public newTabLabel = '';
    @property({ type: String }) public distanceUnit: DistanceUnit = 'km';
    @property({ type: String }) public locale = 'en_US';
    @property({ type: String }) public hoursLabel = '';
    @property({ attribute: false }) public hoursLabels: OpeningHoursLabels | null = null;
    @property({ type: Boolean }) public disabled = false;
    /** The moment the opening state is computed for; the browser clock when null. */
    @property({ attribute: false }) public now: Date | null = null;

    private readonly _id = `hc-point-card-${++instances}`;

    public override createRenderRoot(): HTMLElement { return this; }

    /** Move focus to the heading of the card. */
    public focusHeading(): void {
        this.querySelector<HTMLElement>('[data-point-card-heading]')?.focus({ preventScroll: false });
    }

    /** Move focus to the Change button. */
    public focusChange(): void {
        this.querySelector<HTMLButtonElement>('[data-point-change]')?.focus();
    }

    public override render(): unknown {
        const point = this.point;
        if (point === null) return nothing;
        const id = this._id;
        const address = addressLine(point);
        const distance = formatDistance(point.distanceM ?? null, this.distanceUnit, this.locale);
        const now = this.now ?? new Date();
        const labels = this.hoursLabels;
        const state = labels === null
            ? null
            : openStateText(openState(point.openingHours ?? null, point.alwaysOpen ?? false, now), labels, this.locale, now);
        const rows = labels === null ? [] : weekTable(point.openingHours ?? null, point.alwaysOpen ?? false, labels, this.locale);
        const directions = this.directionsLabel ? webUrl(this.directionsUrl) : null;
        return html`
            <div role="group" aria-labelledby="${id}-heading"
                 class="flex flex-wrap items-start justify-between gap-3 rounded-control border-2 border-accent bg-surface p-3 forced-colors:border-[Highlight]"
                 data-point-card>
                <div class="min-w-0 flex-1">
                    <h4 id="${id}-heading" tabindex="-1" class="text-sm font-semibold text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-accent" data-point-card-heading>${this.heading}</h4>
                    <p class="mt-1 text-sm font-medium text-brand break-words" data-point-name>${point.name}</p>
                    ${address ? html`<p class="text-sm text-muted break-words" data-point-address>${address}</p>` : nothing}
                    ${distance ? html`<p class="text-sm text-muted" data-point-distance>${distance}</p>` : nothing}
                    ${state !== null
                        ? html`<p class="text-sm text-muted" data-point-hours>${state.status}${state.detail
                            ? html`<span aria-hidden="true"> · </span>${state.detail}` : nothing}</p>`
                        : point.openingHoursText
                            ? html`<p class="text-sm text-muted" data-point-hours>${point.openingHoursText}</p>`
                            : nothing}
                    ${point.phone ? html`<p class="text-sm text-muted" data-point-phone>${point.phone}</p>` : nothing}
                    ${point.note ? html`<p class="text-sm text-muted break-words" data-point-note>${point.note}</p>` : nothing}
                    ${rows.length > 0 && this.hoursLabel
                        ? html`<details class="mt-2 text-sm" data-point-week>
                            <summary class="inline-flex min-h-6 cursor-pointer items-center text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">${this.hoursLabel}</summary>
                            <table class="mt-1 text-sm text-brand">
                                <tbody>
                                    ${rows.map((row) => html`<tr>
                                        <th scope="row" class="pe-4 text-start font-medium">${row.days}</th>
                                        <td>${row.hours}</td>
                                    </tr>`)}
                                </tbody>
                            </table>
                        </details>`
                        : nothing}
                    ${directions !== null
                        ? html`<p class="mt-2 text-sm"><a href=${directions} target="_blank" rel="noopener noreferrer"
                                class="text-accent underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                                data-point-directions>${this.directionsLabel}${this.newTabLabel
                                    ? html`<span class="sr-only"> ${this.newTabLabel}</span>` : nothing}</a></p>`
                        : nothing}
                </div>
                <button type="button"
                        id="${id}-change"
                        class="inline-flex min-h-11 shrink-0 items-center justify-center rounded-control border border-solid border-field bg-surface-raised px-4 text-sm font-semibold text-brand hover:bg-subtle focus:outline-none focus:ring-2 focus:ring-accent"
                        aria-labelledby="${id}-change ${id}-heading"
                        ?disabled=${this.disabled}
                        data-point-change
                        @click=${this._change}>${this.changeLabel}</button>
            </div>
        `;
    }

    private _change(): void {
        if (this.disabled) return;
        this.dispatchEvent(new CustomEvent('point-change'));
    }
}

if (!customElements.get('hc-point-card')) {
    customElements.define('hc-point-card', PointCard);
}

declare global {
    interface HTMLElementTagNameMap { 'hc-point-card': PointCard; }
}
