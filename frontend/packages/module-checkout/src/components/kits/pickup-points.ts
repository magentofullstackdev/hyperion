// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * <hc-pickup-points>: the pickup points kit. A carrier registers it in the
 * shipping extension pool with `kit` = `pickup-points` and one JSON
 * endpoint of its own (`components/points/endpoint.ts`); the kit brings the
 * search, the list, the optional map, the choice and the summary. It is an
 * ordinary shipping extension element and uses only its public contract
 * (`extension-api.d.ts`): `context`, `options`, `method`, `value` and the
 * `hyperion-shipping:*` events.
 *
 * Options (`PickupPointsKitOptions`): `endpoint` (a storefront route path),
 * `attribute` (the extension attribute that carries the choice), `target`
 * (`address`: shipping_address.extension_attributes, or `information`:
 * addressInformation.extension_attributes), `payload` (`id`, or `object`:
 * `{ id, name, type }`, name and type cleaned like an address field),
 * `overrideAddress` (the parcel goes to the point's
 * address, name and telephone stay), `separateBilling`, `searchBy`
 * (`postcode`, `city`, `geolocation`), `pointTypes` (codes, or `{ code, label }`),
 * `limit` (1 to 50, 20 by default), `labels` (`heading`, `select`: the
 * carrier's own words for the list heading and the select button), `map`
 * (`{ adapter, moduleUrl, options }`; no map without a module).
 *
 * Search: the term starts as the postcode of the shipping address read at
 * the first connection (before any override), the country likewise. A
 * typed term searches 350 ms after the last key from 3 characters, Enter
 * and the Search button at once; "Use my location" searches around the
 * browser's position. One request at a time (a newer search aborts the
 * older one), 10 s at most, the last 20 answers kept per term, country,
 * position, type and method. A point the endpoint answers without its
 * required fields is dropped and reported once per answer on the console.
 *
 * Choice: `hyperion-shipping:address-override` first when `overrideAddress`
 * is on (the first save then carries the point's address), then
 * `hyperion-shipping:data` (`{ address | information: { [attribute]: id or
 * object }, summary, state: { point } }`) and `hyperion-shipping:valid`.
 * Before a choice the kit reports `hyperion-shipping:invalid` ("Choose a
 * pickup point."); `validate()` shows that message, focuses the search
 * field and answers false.
 *
 * Restore: from `value` without a request: `state.point` when present,
 * else the id the server value carries under the target's attribute (the
 * card then shows the id and Change). `value` set to null after a choice
 * resets the kit. The host gives the typed address back when the entry is
 * no longer active, so the kit sends no override of its own on removal;
 * connected again with a chosen point (the shopper came back to the rate),
 * it sends the point's address again unless the checkout already ships
 * there.
 *
 * While an order is placed (`isPlacingOrder`) the controls do not act.
 * `isSettling` does not lock them: it is also true while the shipping save
 * of the rate waits for the choice.
 */
import { LitElement, html, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';

import type {
    AddressSnapshot,
    CheckoutSnapshot,
    Params,
    ShippingContext,
    ShippingExtensionValue,
    ShippingMethodSnapshot,
    Unsubscribe,
} from '../../../extension-api.js';
import type { PickupListStatus, PickupPoint, PickupPointType, PickupSearchBy } from '../../types/pickup-point.js';
import type { PickupMapConfig } from '../../types/pickup-map.js';
import type { OpeningHoursLabels } from '../../utils/opening-hours.js';
import { haversineKm } from '../../utils/distance.js';
import {
    MAX_ADDRESS_TEXT,
    MAX_CITY,
    MAX_POSTCODE,
    PointsCache,
    addressText,
    cacheKey,
    clampLimit,
    parseAnswer,
    parsePoint,
    queryString,
    type PointQuery,
} from '../points/endpoint.js';
import { addressLine } from '../points/point-text.js';
import type { PointCard } from '../points/point-card.js';
import type { PointSearch, PointSearchDetail } from '../points/point-search.js';
import type { PointSelectDetail } from '../points/point-list.js';
import '../points/point-search.js';
import '../points/point-list.js';
import '../points/point-card.js';
import '../points/point-map.js';

export const PICKUP_POINTS_TAG = 'hc-pickup-points';

/** How long one search may take. */
export const SEARCH_TIMEOUT_MS = 10_000;
export const MIN_TERM_LENGTH = 3;
export const SEARCH_DEBOUNCE_MS = 350;

const GENERIC_ERROR = 'We could not load the pickup points. Try again.';
const REQUIRED_MESSAGE = 'Choose a pickup point.';

interface KitSettings {
    readonly endpoint: string | null;
    readonly attribute: string | null;
    readonly target: 'address' | 'information';
    readonly payload: 'id' | 'object';
    readonly overrideAddress: boolean;
    readonly separateBilling: boolean;
    readonly searchBy: readonly PickupSearchBy[];
    readonly pointTypes: readonly PickupPointType[];
    readonly limit: number;
    readonly labels: { readonly heading: string | null; readonly select: string | null };
    readonly map: PickupMapConfig | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function nonEmpty(value: unknown): string | null {
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

/** The options of the entry, read defensively: the server validated them, the element trusts no shape. */
export function readSettings(options: Readonly<Record<string, unknown>> | null | undefined): KitSettings {
    const raw = isRecord(options) ? options : {};
    const modes = (Array.isArray(raw.searchBy) ? raw.searchBy : typeof raw.searchBy === 'string' ? [raw.searchBy] : [])
        .filter((mode): mode is PickupSearchBy => mode === 'postcode' || mode === 'city' || mode === 'geolocation');
    // A type is a code (its button text is the code through `context.t()`, so the
    // entry's `phrases` name it) or `{ code, label }` with a text of its own.
    const types = (Array.isArray(raw.pointTypes) ? raw.pointTypes : [])
        .map((type: unknown) => isRecord(type)
            ? { code: nonEmpty(type.code) ?? '', label: nonEmpty(type.label) ?? '' }
            : { code: nonEmpty(type) ?? '', label: '' })
        .filter((type) => type.code !== '');
    const labels = isRecord(raw.labels) ? raw.labels : {};
    const map = isRecord(raw.map) ? raw.map : null;
    const moduleUrl = map === null ? null : nonEmpty(map.moduleUrl);
    return {
        endpoint: nonEmpty(raw.endpoint),
        attribute: nonEmpty(raw.attribute),
        target: raw.target === 'information' ? 'information' : 'address',
        payload: raw.payload === 'object' ? 'object' : 'id',
        overrideAddress: raw.overrideAddress === true,
        separateBilling: raw.separateBilling === true,
        searchBy: modes.length > 0 ? modes : ['postcode', 'city'],
        pointTypes: types,
        limit: clampLimit(raw.limit),
        labels: { heading: nonEmpty(labels.heading), select: nonEmpty(labels.select) },
        map: moduleUrl === null
            ? null
            : { moduleUrl, options: isRecord(map?.options) ? map.options as Record<string, unknown> : {} },
    };
}

/** A point known only by the id the quote holds. */
function pointOfId(id: string, name: string | null): PickupPoint {
    return {
        id,
        name: name ?? id,
        address: { street: [], city: '', postcode: '', country_id: '' },
        available: true,
    } as PickupPoint;
}

/** The point a value restores, or null. */
export function restoredPoint(value: ShippingExtensionValue | null | undefined, settings: KitSettings): PickupPoint | null {
    if (!isRecord(value)) return null;
    const point = statePointOf(value);
    if (point !== null) return point;
    if (settings.attribute === null) return null;
    const holder = value[settings.target];
    const stored = isRecord(holder) ? holder[settings.attribute] : undefined;
    if (typeof stored === 'string' && stored.trim() !== '') return pointOfId(stored.trim(), null);
    if (typeof stored === 'number' && Number.isFinite(stored)) return pointOfId(String(stored), null);
    if (isRecord(stored)) {
        const id = nonEmpty(stored.id);
        if (id !== null) return pointOfId(id, nonEmpty(stored.name));
    }
    return null;
}

/**
 * `state.point` as the kit reported it, in the component shape; read with
 * the endpoint's rules, because a value may come back from a draft.
 */
function statePointOf(value: ShippingExtensionValue | null | undefined): PickupPoint | null {
    const stateValue = isRecord(value) ? value.state : undefined;
    const raw = isRecord(stateValue) ? stateValue.point : undefined;
    if (!isRecord(raw)) return null;
    return parsePoint({
        ...raw,
        distance_m: raw.distanceM,
        opening_hours: raw.openingHours,
        opening_hours_text: raw.openingHoursText,
        always_open: raw.alwaysOpen,
        unavailable_note: raw.unavailableNote,
    });
}

export { addressText };

/** The street lines, each cleaned, empty ones dropped, cut so that the lines joined by a line break fit. */
function streetLines(lines: readonly string[]): string[] {
    const kept: string[] = [];
    let used = 0;
    for (const raw of lines) {
        const line = addressText(raw, MAX_ADDRESS_TEXT);
        if (line === '') continue;
        const separator = kept.length > 0 ? 1 : 0;
        const room = MAX_ADDRESS_TEXT - used - separator;
        const cut = room > 0 ? addressText(line, room) : '';
        if (cut === '') break;
        kept.push(cut);
        used += separator + Array.from(cut).length;
        if (cut !== line) break;
    }
    return kept;
}

/** Street lines as one whitespace-collapsed string, so a street folded into fewer lines compares equal. */
function streetText(lines: readonly string[] | null | undefined): string {
    return (lines ?? []).join(' ').replace(/\s+/gu, ' ').trim();
}

/**
 * The point's address as the address the parcel goes to; name and telephone
 * come from the shopper. Only this address and the `object` payload are
 * cleaned: the list, the card, the summary and `state` keep the point as
 * the endpoint answered it. `parsePoint()` keeps only points whose street,
 * city and postcode are not empty once cleaned.
 */
export function pointAddress(point: PickupPoint): AddressSnapshot {
    const address: Record<string, unknown> = {
        firstname: '',
        lastname: '',
        company: addressText(point.name, MAX_ADDRESS_TEXT),
        street: streetLines(point.address.street),
        city: addressText(point.address.city, MAX_CITY),
        postcode: addressText(point.address.postcode, MAX_POSTCODE),
        country_id: point.address.country_id,
    };
    const region = typeof point.address.region === 'string' ? addressText(point.address.region, MAX_ADDRESS_TEXT) : '';
    if (region !== '') address.region = region;
    if (typeof point.address.region_id === 'number') address.region_id = point.address.region_id;
    return address as unknown as AddressSnapshot;
}

/** A plain copy of a point for `state` (JSON only). */
function plainPoint(point: PickupPoint): Record<string, unknown> {
    return JSON.parse(JSON.stringify(point)) as Record<string, unknown>;
}

let instances = 0;

export class PickupPointsElement extends LitElement {
    public static readonly hyperionApi = '1';

    @property({ attribute: false }) public context!: ShippingContext;
    @property({ attribute: false }) public options: Readonly<Record<string, unknown>> = {};
    @property({ attribute: false }) public method: ShippingMethodSnapshot | null = null;
    @property({ attribute: false }) public value: ShippingExtensionValue | null = null;

    @state() private _points: PickupPoint[] = [];
    @state() private _status: PickupListStatus = 'idle';
    @state() private _statusText = '';
    @state() private _selected: PickupPoint | null = null;
    @state() private _editing = false;
    @state() private _error = '';
    @state() private _busy = false;
    @state() private _locked = false;
    @state() private _term = '';
    @state() private _type = '';

    private readonly _id = `hc-pickup-points-${++instances}`;
    private _settings: KitSettings = readSettings(null);
    private _started = false;
    private _country = '';
    private _validity: 'valid' | 'invalid' | null = null;
    private _unsubscribe: Unsubscribe | null = null;
    private _abort: AbortController | null = null;
    private _searchSeq = 0;
    private _cache = new PointsCache();
    private _focusAfterRender: 'card' | 'search' | null = null;

    public override createRenderRoot(): HTMLElement { return this; }

    public override connectedCallback(): void {
        super.connectedCallback();
        this.classList.add('hc-host');
        this._settings = readSettings(this.options);
        this._subscribe();
        if (this._started) {
            // Back after another rate was chosen: the host dropped the override with the entry.
            queueMicrotask(() => {
                if (this.isConnected) this._restoreOverride();
            });
            return;
        }
        this._started = true;
        const snapshot = this._snapshot();
        this._term = snapshot?.shippingAddress?.postcode?.trim() ?? '';
        this._country = snapshot?.shippingAddress?.country_id ?? '';
        const restored = restoredPoint(this.value, this._settings);
        if (restored !== null) {
            this._selected = restored;
            this._restoreOverride();
            this._emitValidity(true);
            return;
        }
        this._emitValidity(false);
        if (this._term.length >= MIN_TERM_LENGTH) void this._search(this._term, this._type, null);
    }

    public override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._unsubscribe?.();
        this._unsubscribe = null;
        this._abort?.abort();
        this._abort = null;
        this._searchSeq += 1;
        this._busy = false;
    }

    /** Show what is missing and focus the search field; true once a point is chosen. */
    public validate(): boolean {
        if (this._selected !== null) {
            this._error = '';
            return true;
        }
        this._error = this._t(REQUIRED_MESSAGE);
        this._focusAfterRender = 'search';
        this.requestUpdate();
        this._emitValidity(false);
        return false;
    }

    protected override willUpdate(changed: PropertyValues<this>): void {
        if (changed.has('options')) this._settings = readSettings(this.options);
        if (changed.has('value') && this._started && changed.get('value') !== undefined) this._onValue();
    }

    protected override updated(): void {
        const focus = this._focusAfterRender;
        this._focusAfterRender = null;
        // The views render in their own update, after this one.
        if (focus === 'card') {
            const card = this.querySelector<PointCard>('hc-point-card');
            void card?.updateComplete.then(() => card.focusHeading());
        }
        if (focus === 'search') {
            const search = this.querySelector<PointSearch>('hc-point-search');
            void search?.updateComplete.then(() => search.focusField());
        }
    }

    public override render(): unknown {
        const settings = this._settings;
        const locale = this._snapshot()?.locale ?? 'en_US';
        const hours = this._hoursLabels();
        if (this._selected !== null && !this._editing) {
            return html`<hc-point-card
                .point=${this._selected}
                heading=${this._heading()}
                changeLabel=${this._t('Change')}
                distanceUnit="km"
                locale=${locale}
                hoursLabel=${this._t('Opening hours')}
                .hoursLabels=${hours}
                ?disabled=${this._locked}
                data-pickup-points-card
                @point-change=${this._onChange}></hc-point-card>`;
        }
        const placeholder = settings.searchBy.includes('postcode')
            ? settings.searchBy.includes('city') ? this._t('Postcode or city') : this._t('Postcode')
            : settings.searchBy.includes('city') ? this._t('City') : '';
        return html`
            <div class="space-y-3" id=${this._id} data-pickup-points>
                <hc-point-search
                    label=${this._t('Find a pickup point')}
                    .term=${this._term}
                    ?busy=${this._busy}
                    .searchBy=${settings.searchBy}
                    .minLength=${MIN_TERM_LENGTH}
                    .debounceMs=${SEARCH_DEBOUNCE_MS}
                    .pointTypes=${settings.pointTypes.map((type) => ({ code: type.code, label: type.label || this._t(type.code) }))}
                    activeType=${this._type}
                    placeholder=${placeholder}
                    buttonLabel=${this._t('Search')}
                    locateLabel=${this._t('Use my location')}
                    allLabel=${this._t('All')}
                    typesLabel=${this._t('Point type')}
                    error=${this._error}
                    ?disabled=${this._locked}
                    @point-search=${this._onSearch}
                    @point-locate=${this._onLocate}></hc-point-search>
                <hc-point-map
                    .adapter=${settings.map}
                    .points=${this._points}
                    .selectedId=${this._selected?.id ?? null}
                    locale=${locale}
                    showLabel=${this._t('Show map')}
                    hideLabel=${this._t('Hide map')}
                    errorText=${this._t('The map could not be loaded.')}
                    ?disabled=${this._locked}
                    @point-select=${this._onSelect}></hc-point-map>
                <hc-point-list
                    .points=${this._points}
                    .selectedId=${this._selected?.id ?? null}
                    status=${this._status}
                    statusText=${this._statusText}
                    distanceUnit="km"
                    locale=${locale}
                    selectLabel=${settings.labels.select ?? this._t('Select')}
                    label=${settings.labels.heading ?? this._t('Pickup points')}
                    .hoursLabels=${hours}
                    ?disabled=${this._locked}
                    @point-select=${this._onSelect}></hc-point-list>
            </div>
        `;
    }

    /* ---------------------------------------------------------------- events of the views */

    private _onSearch(event: CustomEvent<PointSearchDetail>): void {
        const { term, type } = event.detail;
        this._term = term;
        this._type = type;
        if (term === '') return;
        void this._search(term, type, null);
    }

    private _onLocate(): void {
        const geolocation = typeof navigator === 'undefined' ? undefined : navigator.geolocation;
        const refuse = (): void => {
            this._status = 'error';
            this._statusText = this._t('Location unavailable, search by postcode instead.');
            this._focusAfterRender = 'search';
            this.requestUpdate();
        };
        if (geolocation === undefined) {
            refuse();
            return;
        }
        geolocation.getCurrentPosition(
            (position) => {
                if (!this.isConnected) return;
                void this._search('', this._type, { lat: position.coords.latitude, lng: position.coords.longitude });
            },
            () => {
                if (this.isConnected) refuse();
            },
            { timeout: SEARCH_TIMEOUT_MS, maximumAge: 300_000 }
        );
    }

    private _onSelect(event: CustomEvent<PointSelectDetail>): void {
        if (this._locked) return;
        const point = this._points.find((candidate) => candidate.id === event.detail.id);
        if (point === undefined || !point.available) return;
        this._choose(point);
    }

    private _onChange(): void {
        if (this._locked) return;
        this._editing = true;
        this._focusAfterRender = 'search';
        if (this._points.length === 0 && this._status !== 'loading' && this._term.length >= MIN_TERM_LENGTH) {
            void this._search(this._term, this._type, null);
        }
    }

    /* ---------------------------------------------------------------- choice and restore */

    private _choose(point: PickupPoint): void {
        if (point.id === this._selected?.id && this._validity === 'valid') {
            // The point already chosen: back to its card, nothing to report.
            this._selected = point;
            this._editing = false;
            this._focusAfterRender = 'card';
            return;
        }
        this._selected = point;
        this._editing = false;
        this._error = '';
        if (this._settings.overrideAddress) this._emitOverride(point);
        this._emit('hyperion-shipping:data', this._valueOf(point));
        this._validity = null;
        this._emitValidity(true);
        this._focusAfterRender = 'card';
    }

    private _valueOf(point: PickupPoint): ShippingExtensionValue {
        const settings = this._settings;
        const value: Record<string, unknown> = {
            summary: {
                label: this._heading(),
                lines: [point.name, addressLine(point)].filter((line) => line !== ''),
            },
            state: { point: plainPoint(point) },
        };
        if (settings.attribute !== null) {
            // The platform refuses markup-shaped text in any string of a typed
            // extension attribute too, so name and type go cleaned like the address.
            const type = typeof point.type === 'string' ? addressText(point.type, MAX_ADDRESS_TEXT) : '';
            const payload = settings.payload === 'object'
                ? { id: point.id, name: addressText(point.name, MAX_ADDRESS_TEXT), type: type === '' ? null : type }
                : point.id;
            value[settings.target] = { [settings.attribute]: payload };
        }
        return value as ShippingExtensionValue;
    }

    /** The host set another value: null after a choice resets the kit, another point is shown as chosen. */
    private _onValue(): void {
        const restored = restoredPoint(this.value, this._settings);
        if (restored === null) {
            if (this.value === null && this._selected !== null) {
                this._selected = null;
                this._editing = false;
                this._emitValidity(false);
            }
            return;
        }
        if (restored.id !== this._selected?.id) this._selected = restored;
    }

    /* ---------------------------------------------------------------- search */

    private async _search(term: string, type: string, position: { lat: number; lng: number } | null): Promise<void> {
        const settings = this._settings;
        const context = this.context;
        if (settings.endpoint === null || !context) {
            this._showError(null);
            return;
        }
        const snapshot = this._snapshot();
        const query: PointQuery = {
            q: term.trim(),
            country: this._country,
            lat: position?.lat ?? null,
            lng: position?.lng ?? null,
            type,
            limit: settings.limit,
            carrier: this.method?.carrier_code ?? '',
            method: this.method?.method_code ?? '',
            cart: snapshot?.isGuest === true ? snapshot.cartId : '',
        };
        const key = cacheKey(query);
        this._abort?.abort();
        this._abort = null;
        const seq = ++this._searchSeq;
        const cached = this._cache.get(key);
        if (cached !== undefined) {
            this._busy = false;
            this._show(cached, position);
            return;
        }
        const controller = new AbortController();
        this._abort = controller;
        let timedOut = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        // The limit does not wait for the request to honor its signal.
        const limit = new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
                timedOut = true;
                controller.abort();
                reject(new Error(`no answer within ${SEARCH_TIMEOUT_MS} ms`));
            }, SEARCH_TIMEOUT_MS);
        });
        this._busy = true;
        this._status = 'loading';
        this._statusText = this._t('Searching...');
        try {
            const request = context.storefront<unknown>(`${settings.endpoint}?${queryString(query)}`, {
                method: 'GET',
                signal: controller.signal,
            });
            request.catch(() => undefined);
            const answer = await Promise.race([request, limit]);
            if (seq !== this._searchSeq) return;
            const parsed = parseAnswer(answer);
            if (!parsed.ok) {
                this._showError(parsed.message);
                return;
            }
            if (parsed.dropped > 0) {
                console.warn(`[hyperion-checkout] the pickup points endpoint "${settings.endpoint}" answered ${parsed.dropped} point(s) without an id, a name or a complete address; they are not shown`);
            }
            this._cache.set(key, parsed.points);
            this._show(parsed.points, position);
        } catch (err) {
            if (seq !== this._searchSeq) return;
            if (!timedOut && controller.signal.aborted) return;
            console.error(`[hyperion-checkout] the pickup points endpoint "${settings.endpoint}" could not be read`, err);
            this._showError(null);
        } finally {
            clearTimeout(timer);
            if (seq === this._searchSeq) {
                this._busy = false;
                this._abort = null;
            }
        }
    }

    private _show(found: readonly PickupPoint[], position: { lat: number; lng: number } | null): void {
        let points = [...found];
        if (position !== null) {
            points = points
                .map((point) => typeof point.lat === 'number' && typeof point.lng === 'number' && typeof point.distanceM !== 'number'
                    ? { ...point, distanceM: Math.round(haversineKm(position, { lat: point.lat, lng: point.lng }) * 1000) }
                    : point)
                .sort((a, b) => (a.distanceM ?? Number.POSITIVE_INFINITY) - (b.distanceM ?? Number.POSITIVE_INFINITY));
        }
        this._points = points;
        this._status = points.length === 0 ? 'empty' : 'ready';
        this._statusText = points.length === 0
            ? this._t('No pickup point matches your search.')
            : this._t('Pickup points found: {count}', { count: points.length });
    }

    private _showError(message: string | null): void {
        this._busy = false;
        this._points = [];
        this._status = 'error';
        this._statusText = message ?? this._t(GENERIC_ERROR);
    }

    /* ---------------------------------------------------------------- contract */

    private _subscribe(): void {
        if (this._unsubscribe !== null || !this.context || typeof this.context.subscribe !== 'function') return;
        const apply = (snapshot: CheckoutSnapshot): void => {
            // Only the order locks the controls: `isSettling` is also true while the
            // shipping save waits for this very choice.
            const locked = snapshot.isPlacingOrder;
            if (locked !== this._locked) this._locked = locked;
        };
        const current = this._snapshot();
        if (current !== null) apply(current);
        this._unsubscribe = this.context.subscribe(apply);
    }

    private _snapshot(): CheckoutSnapshot | null {
        try {
            return this.context ? this.context.snapshot() : null;
        } catch (err) {
            console.error('[hyperion-checkout] the pickup points kit could not read the checkout', err);
            return null;
        }
    }

    /**
     * Send the chosen point's address again unless the checkout already
     * ships to it. A point known only by its id has no address to send.
     * The quote holds the cleaned address, possibly with the street in
     * fewer lines, so the street compares as one collapsed string.
     */
    private _restoreOverride(): void {
        const point = this._selected;
        if (!this._settings.overrideAddress || point === null || point.address.country_id === '') return;
        const current = this._snapshot()?.shippingAddress ?? null;
        const wanted = pointAddress(point);
        const same = current !== null
            && current.country_id === wanted.country_id
            && current.postcode === wanted.postcode
            && current.city === wanted.city
            && (current.company ?? '') === (wanted.company ?? '')
            && streetText(current.street) === streetText(wanted.street);
        if (!same) this._emitOverride(point);
    }

    private _emitOverride(point: PickupPoint): void {
        this._emit('hyperion-shipping:address-override', {
            address: pointAddress(point),
            keepContact: true,
            separateBilling: this._settings.separateBilling,
        });
    }

    private _emitValidity(valid: boolean): void {
        const next = valid ? 'valid' : 'invalid';
        if (this._validity === next) return;
        this._validity = next;
        if (valid) this._emit('hyperion-shipping:valid', {});
        else this._emit('hyperion-shipping:invalid', { message: this._t(REQUIRED_MESSAGE) });
    }

    private _emit(name: string, detail: unknown): void {
        this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
    }

    private _heading(): string {
        return this._t('Your pickup point');
    }

    private _hoursLabels(): OpeningHoursLabels {
        return {
            openNow: this._t('Open now'),
            closedNow: this._t('Closed now'),
            open24: this._t('Open 24 hours'),
            opensAt: this._t('Opens at {time}'),
            closesAt: this._t('Closes at {time}'),
            closed: this._t('Closed all day'),
        };
    }

    private _t(source: string, params?: Params): string {
        const translate = this.context?.t;
        if (typeof translate !== 'function') return source;
        try {
            return translate.call(this.context, source, params);
        } catch (err) {
            console.error('[hyperion-checkout] the pickup points kit could not translate a phrase', err);
            return source;
        }
    }
}

if (!customElements.get(PICKUP_POINTS_TAG)) {
    customElements.define(PICKUP_POINTS_TAG, PickupPointsElement);
}

declare global {
    interface HTMLElementTagNameMap { 'hc-pickup-points': PickupPointsElement; }
}
