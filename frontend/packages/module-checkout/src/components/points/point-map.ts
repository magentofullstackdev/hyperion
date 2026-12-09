// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * <hc-point-map>: pickup points on a map, drawn by a map adapter module
 * (`PickupMapAdapter`), as an addition to the list.
 *
 *   - No adapter module (`adapter` null or its `moduleUrl` null): nothing
 *     at all, no button and no box.
 *   - Otherwise one button ("Show map"). Nothing is imported or fetched
 *     before its click; the click imports the module through the checkout's
 *     extension loader (the page's origin or `hyperion.staticOrigins` only),
 *     calls its default export (a factory) and mounts the adapter in a box
 *     of fixed height (20rem) that exists from the click on, so nothing
 *     moves when the tiles arrive.
 *   - A failed import, a factory that gives no adapter, a `mount()` that
 *     throws or does not settle within 10 s: "The map could not be loaded."
 *     in the box, the list works as before. The sentence is announced by
 *     a visually hidden status line that exists, empty, from the first
 *     render next to the button and describes it (`aria-describedby`);
 *     the copy in the box is hidden from assistive technology, so it is
 *     not read twice. The line is emptied when the map is hidden, so a
 *     failure after the next click is announced again. While the map
 *     works the line stays empty: the search around it says the results.
 *   - The box is `aria-hidden` and its controls leave the tab order unless
 *     the adapter declares `accessible: true`: the list is the accessible
 *     control.
 *   - `update()` with the points that have numeric `lat` and `lng` on every
 *     change of the points or the selection; `destroy()` on hide and on
 *     disconnection.
 *   - A point chosen on the map reports `point-select` `{ id }`.
 */
import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';

import { importExtensionModule } from '../../extension/loader.js';
import type { PickupPoint } from '../../types/pickup-point.js';
import type { PickupMapAdapter, PickupMapPoint, PickupMapConfig } from '../../types/pickup-map.js';
import type { PointSelectDetail } from './point-list.js';

/** How long `mount()` may take. */
export const MAP_MOUNT_TIMEOUT_MS = 10_000;

const FOCUSABLE = 'a[href], area[href], button, input, select, textarea, iframe, [tabindex], [contenteditable="true"]';

let instances = 0;

/** The points a map can place, with the chosen one marked. */
export function mapPoints(points: readonly PickupPoint[], selectedId: string | null): PickupMapPoint[] {
    const out: PickupMapPoint[] = [];
    for (const point of points) {
        const { lat, lng } = point;
        if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        out.push({ id: point.id, name: point.name, lat, lng, selected: point.id === selectedId });
    }
    return out;
}

function isAdapter(value: unknown): value is PickupMapAdapter {
    if (value === null || typeof value !== 'object') return false;
    const candidate = value as Record<string, unknown>;
    return typeof candidate.mount === 'function' && typeof candidate.update === 'function' && typeof candidate.destroy === 'function';
}

function within<T>(work: Promise<T>, ms: number): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`the map adapter did not mount within ${ms} ms`)), ms);
    });
    return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

export class PointMap extends LitElement {
    @property({ attribute: false }) public adapter: PickupMapConfig | null = null;
    @property({ attribute: false }) public points: readonly PickupPoint[] = [];
    @property({ type: String }) public selectedId: string | null = null;
    @property({ type: String }) public locale = 'en_US';
    @property({ type: String }) public showLabel = '';
    @property({ type: String }) public hideLabel = '';
    /** "The map could not be loaded." */
    @property({ type: String }) public errorText = '';
    @property({ type: Boolean }) public disabled = false;

    @state() private _open = false;
    @state() private _failed = false;
    @state() private _accessible = false;

    private readonly _id = `hc-point-map-${++instances}`;
    private _generation = 0;
    private _instance: PickupMapAdapter | null = null;
    private _mounted = false;
    private _observer: MutationObserver | null = null;

    public override createRenderRoot(): HTMLElement { return this; }

    public override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._close();
        this._open = false;
    }

    public override render(): unknown {
        const moduleUrl = this._moduleUrl();
        if (moduleUrl === null) return nothing;
        const boxId = `${this._id}-box`;
        const messageId = `${this._id}-message`;
        return html`
            <div data-point-map>
                <p id=${messageId} class="sr-only" role="status" data-point-map-announce>${this._open && this._failed ? this.errorText : ''}</p>
                <button type="button"
                        class="inline-flex min-h-11 items-center justify-center rounded-control border border-solid border-field bg-surface-raised px-4 text-sm font-semibold text-brand hover:bg-subtle focus:outline-none focus:ring-2 focus:ring-accent"
                        aria-expanded=${this._open ? 'true' : 'false'}
                        aria-controls=${this._open ? boxId : nothing}
                        aria-describedby=${this._open && this._failed ? messageId : nothing}
                        ?disabled=${this.disabled}
                        data-point-map-toggle
                        @click=${this._toggle}>${this._open ? this.hideLabel : this.showLabel}</button>
                ${this._open
                    ? html`<div id=${boxId} class="relative mt-2 h-80 rounded-control border border-subtle bg-surface" data-point-map-box>
                        <div class="absolute inset-0" aria-hidden=${this._accessible ? nothing : 'true'} data-point-map-canvas></div>
                        <p aria-hidden="true" class="pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-muted" data-point-map-status>${this._failed ? this.errorText : ''}</p>
                    </div>`
                    : nothing}
            </div>
        `;
    }

    protected override updated(changed: PropertyValues<this>): void {
        if (changed.has('adapter') && this._moduleUrl() === null && this._open) {
            this._close();
            this._open = false;
            return;
        }
        if (!this._mounted || this._instance === null) return;
        if (changed.has('points') || changed.has('selectedId')) {
            try {
                this._instance.update(mapPoints(this.points, this.selectedId));
            } catch (err) {
                console.error('[hyperion-checkout] the pickup map could not show the points', err);
            }
            this._guardTabOrder();
        }
    }

    private _moduleUrl(): string | null {
        const url = this.adapter?.moduleUrl;
        return typeof url === 'string' && url.trim() !== '' ? url : null;
    }

    private _toggle(): void {
        if (this.disabled) return;
        if (this._open) {
            this._close();
            this._open = false;
            return;
        }
        this._open = true;
        this._failed = false;
        void this._load();
    }

    private async _load(): Promise<void> {
        const generation = ++this._generation;
        const moduleUrl = this._moduleUrl();
        await this.updateComplete;
        const container = this.querySelector<HTMLElement>('[data-point-map-canvas]');
        if (generation !== this._generation || moduleUrl === null || container === null) return;
        let instance: PickupMapAdapter | null = null;
        try {
            const module = await importExtensionModule({ id: 'pickup map', moduleUrl, builtin: null });
            if (generation !== this._generation) return;
            const factory = (module as { default?: unknown } | null)?.default;
            const made: unknown = typeof factory === 'function' ? (factory as () => unknown)() : null;
            if (!isAdapter(made)) throw new Error('the map module does not export an adapter factory');
            instance = made;
            this._instance = instance;
            this._accessible = instance.accessible === true;
            const mounting = instance;
            await within(Promise.resolve().then(() => mounting.mount(container, {
                points: mapPoints(this.points, this.selectedId),
                locale: this.locale,
                options: Object.freeze({ ...(this.adapter?.options ?? {}) }),
                onSelect: (id: string) => this._onSelect(id, generation),
            })), MAP_MOUNT_TIMEOUT_MS);
            if (generation !== this._generation || this._instance !== instance) return;
            this._mounted = true;
            this._guardTabOrder();
            this._observe(container);
        } catch (err) {
            if (generation !== this._generation) return;
            console.error(`[hyperion-checkout] the pickup map could not be loaded: module "${moduleUrl}"`, err);
            if (instance !== null) this._destroy(instance);
            this._instance = null;
            this._mounted = false;
            this._accessible = false;
            this._failed = true;
        }
    }

    private _onSelect(id: unknown, generation: number): void {
        if (generation !== this._generation || typeof id !== 'string' || id === '') return;
        if (!this.points.some((point) => point.id === id)) return;
        this.dispatchEvent(new CustomEvent<PointSelectDetail>('point-select', { detail: { id } }));
    }

    /** Hide: forget the running load, destroy the adapter. */
    private _close(): void {
        this._generation += 1;
        this._observer?.disconnect();
        this._observer = null;
        const instance = this._instance;
        this._instance = null;
        this._mounted = false;
        this._failed = false;
        this._accessible = false;
        if (instance !== null) this._destroy(instance);
    }

    private _destroy(instance: PickupMapAdapter): void {
        try {
            instance.destroy();
        } catch (err) {
            console.error('[hyperion-checkout] the pickup map could not be removed', err);
        }
    }

    /** Controls the adapter draws stay out of the tab order unless it declares itself accessible. */
    private _guardTabOrder(): void {
        if (this._accessible) return;
        const canvas = this.querySelector<HTMLElement>('[data-point-map-canvas]');
        if (canvas === null) return;
        for (const node of Array.from(canvas.querySelectorAll<HTMLElement>(FOCUSABLE))) {
            if (node.getAttribute('tabindex') !== '-1') node.setAttribute('tabindex', '-1');
        }
    }

    private _observe(container: HTMLElement): void {
        if (this._accessible || typeof MutationObserver === 'undefined') return;
        this._observer?.disconnect();
        this._observer = new MutationObserver(() => this._guardTabOrder());
        this._observer.observe(container, { childList: true, subtree: true });
    }
}

if (!customElements.get('hc-point-map')) {
    customElements.define('hc-point-map', PointMap);
}

declare global {
    interface HTMLElementTagNameMap { 'hc-point-map': PointMap; }
}
