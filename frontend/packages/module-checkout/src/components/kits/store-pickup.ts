// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * `<hc-store-pickup>`: the element of the `store-pickup` kit, the in-store
 * pickup of MSI. An ordinary shipping extension element: it reads
 * `context`, `options` (`StorePickupKitOptions`), `method` and `value`, and
 * talks to the checkout through the public `hyperion-shipping:*` events
 * only.
 *
 * What it draws: a heading; "Who collects the order" (first name, last
 * name, telephone; not in `store` mode, where the address carries the
 * store's name); then either the search (field, "Show stores without all
 * items", the map button, ONE status line, the results as a radio group
 * with "Collect here" on the checked store) or the chosen store (the card
 * with "Change store", the description in "Opening hours and information",
 * the map button).
 *
 * Search: `context.rest('inventory/in-store-pickup/pickup-locations/')`,
 * POST, with the cart's leaf SKUs and quantities as the products filter
 * (left out when "Show stores without all items" is on). The first term is
 * the postcode of the delivery address read at the first connection, the
 * country likewise (else the store's default country); with no term the
 * first render lists every location when there are at most `searchLimit`
 * of them. Typing searches 350 ms after the last key from 3 characters,
 * Enter and the Search button at once (an empty field lists all). One
 * search at a time: a newer one aborts the older, whose answer is dropped.
 * Answers are kept for the page per term, country, filter and cart (20 at
 * most); a new cart drops them. A term that finds nothing while the full
 * list is not empty shows the full list with a note (the distance search of
 * the store is not usable), and that outcome is kept for the term.
 *
 * Choice: "Collect here", or a store chosen on the map, reports in this
 * order `hyperion-shipping:address-override` (`toPickupAddress()`,
 * `keepContact` false, `separateBilling` true), `hyperion-shipping:data`
 * (`{ address: { pickup_location_code }, summary, state: { location,
 * contact } }`) and `hyperion-shipping:valid`, or `:invalid` while the
 * address it sends is not complete for the checkout: no store, the
 * collector's name missing, or a telephone the store requires while the
 * chosen store has none to fall back to (the Phone Number is then required).
 * A field the store requires that the kit does not collect (company, fax,
 * prefix, middle name, suffix, a part of the store's own address, and in
 * `store` mode the telephone) keeps it invalid with a message naming the
 * field, in the event and in the status line, which shows it under the
 * chosen store (for a store restored from the value, once `validate()` ran:
 * the first render keeps the boxes of the server's placeholder). Validity
 * comes from the checkout's own completeness of a replacement address
 * (`missingPickupFields()`), so the two always agree. A completed edit of
 * the collector (the `change` of a field) reports the three again.
 *
 * Restore: a `value` with `state.location` at the first connection draws
 * the chosen store and the collector in the first render, makes no
 * request and reports the three events once, so the address override
 * exists. `value` going to null while connected means the store can no
 * longer fulfill the order: the search opens again with that sentence in
 * the status line. The host takes the override back when the entry
 * deactivates: the element sends no `address: null` of its own.
 *
 * While an order is placed (`isPlacingOrder`) the controls do not act.
 */
import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { repeat } from 'lit/directives/repeat.js';

import type {
    CheckoutError,
    CheckoutSnapshot,
    Params,
    ShippingContext,
    ShippingExtensionValue,
    ShippingMethodSnapshot,
    Unsubscribe,
} from '../../../extension-api.js';
import type {
    NameOnAddress,
    PickupAvailability,
    PickupSearchBody,
    StorePickupContact,
    StorePickupLocation,
    StorePickupLocationExtension,
    StorePickupMapOption,
    StorePickupSku,
} from '../../types/pickup.js';
import type { PickupPoint, PickupSearchBy } from '../../types/pickup-point.js';
import { formatDistance, haversineKm } from '../../utils/distance.js';
import { missingPickupFields, needsCollectorTelephone, pickupSummaryLines, toPickupAddress } from '../../utils/pickup-address.js';
import type { PointCard } from '../points/point-card.js';
import type { PointSearch, PointSearchDetail } from '../points/point-search.js';
import type { PointSelectDetail } from '../points/point-list.js';
import '../points/point-search.js';
import '../points/point-card.js';
import '../points/point-map.js';

export const STORE_PICKUP_TAG = 'hc-store-pickup';

/** The route of the search, relative to `/rest/<store>/V1/`. */
export const PICKUP_LOCATIONS_PATH = 'inventory/in-store-pickup/pickup-locations/';
export const MIN_TERM_LENGTH = 3;
export const SEARCH_DEBOUNCE_MS = 350;
/** The page size of a search without a term (all locations, "Use my location"). */
export const ALL_LOCATIONS_PAGE_SIZE = 50;
/** How many answers the page keeps. */
export const CACHE_LIMIT = 20;

const REQUIRED_STORE = 'Choose a store to collect your order.';
const REQUIRED_CONTACT = 'Tell us who collects the order.';
const NO_LONGER_FULFILLED = 'The store can no longer fulfill the order.';
const SEARCH_ERROR = 'We could not load the stores. Try again.';
const REQUIRED_FIELD = 'This is a required field.';
const UNCOLLECTABLE = 'In-store pickup is not available, the address requires a field that cannot be entered here: {fields}.';

/** The fields of the address the kit collects itself, in `collector` mode (none in `store` mode). */
const COLLECTED: readonly string[] = ['firstname', 'lastname', 'telephone'];

/** The label of a field of the address the kit cannot collect, as the address form names it. */
const FIELD_LABELS: Readonly<Record<string, string>> = {
    prefix: 'Name Prefix',
    middlename: 'Middle Name/Initial',
    suffix: 'Name Suffix',
    company: 'Company',
    country_id: 'Country',
    street: 'Street Address',
    postcode: 'Zip/Postal Code',
    city: 'City',
    region: 'State/Province',
    telephone: 'Phone Number',
    fax: 'Fax',
};

type ContactField = keyof StorePickupContact;

interface KitSettings {
    readonly websiteCode: string;
    readonly delimiter: string;
    readonly searchRadiusKm: number;
    readonly searchLimit: number;
    readonly defaultCountryId: string;
    readonly nameOnAddress: NameOnAddress;
    readonly showAvailability: boolean;
    readonly distanceUnit: 'km' | 'mi';
    readonly directionsUrl: string | null;
    readonly map: StorePickupMapOption | null;
    readonly skus: readonly StorePickupSku[];
}

/** One answer of the search route, as the kit keeps it. */
interface Answer {
    readonly items: readonly StorePickupLocation[];
    readonly total: number;
    /** The term found nothing: this is the full list. */
    readonly fallback?: boolean;
}

/** A location of the result list with the distance it is shown with. */
interface Row {
    readonly location: StorePickupLocation;
    readonly distanceKm: number | null;
}

type Query =
    | { readonly kind: 'term'; readonly term: string }
    | { readonly kind: 'all'; readonly initial: boolean }
    | { readonly kind: 'geo'; readonly lat: number; readonly lng: number };

/* ---------------------------------------------------------------- reading the options and the answers */

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
    return typeof value === 'string' ? value : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
}

function nonEmpty(value: unknown): string | null {
    const out = text(value).trim();
    return out === '' ? null : out;
}

function finite(value: unknown): number | null {
    const out = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    return typeof out === 'number' && Number.isFinite(out) ? out : null;
}

function positiveInt(value: unknown, fallback: number, max: number): number {
    const out = finite(value);
    return out === null || out < 1 ? fallback : Math.min(max, Math.floor(out));
}

/** The options of the entry, read defensively: the server built them, the element trusts no shape. */
export function readSettings(options: Readonly<Record<string, unknown>> | null | undefined): KitSettings {
    const raw = isRecord(options) ? options : {};
    const map = isRecord(raw.map) ? raw.map : null;
    const moduleUrl = map === null ? null : nonEmpty(map.moduleUrl);
    const skus = (Array.isArray(raw.skus) ? raw.skus : [])
        .filter(isRecord)
        .map((entry) => ({ sku: text(entry.sku), qty: finite(entry.qty) ?? 1 }))
        .filter((entry) => entry.sku !== '' && entry.qty > 0);
    return {
        websiteCode: nonEmpty(raw.websiteCode) ?? 'base',
        delimiter: typeof raw.delimiter === 'string' && raw.delimiter !== '' ? raw.delimiter : ':',
        searchRadiusKm: finite(raw.searchRadiusKm) ?? 200,
        searchLimit: positiveInt(raw.searchLimit, 20, ALL_LOCATIONS_PAGE_SIZE),
        defaultCountryId: nonEmpty(raw.defaultCountryId) ?? '',
        nameOnAddress: raw.nameOnAddress === 'store' ? 'store' : 'collector',
        showAvailability: raw.showAvailability !== false,
        distanceUnit: raw.distanceUnit === 'mi' ? 'mi' : 'km',
        directionsUrl: nonEmpty(raw.directionsUrl),
        map: moduleUrl === null || map === null
            ? null
            : { adapter: text(map.adapter), moduleUrl, options: isRecord(map.options) ? map.options : {} },
        skus,
    };
}

/** The record each location was read from: the value carries it back unchanged. */
const sourceRecords = new WeakMap<StorePickupLocation, Readonly<Record<string, unknown>>>();

/** A location record of an answer or a value; null without a code or a name. */
export function parseLocation(raw: unknown): StorePickupLocation | null {
    if (!isRecord(raw)) return null;
    const code = nonEmpty(raw.pickup_location_code);
    const name = nonEmpty(raw.name);
    if (code === null || name === null) return null;
    const extension = isRecord(raw.extension_attributes) ? raw.extension_attributes : {};
    const availability = extension.hyperion_availability;
    const extensionOut: StorePickupLocationExtension = {
        hyperion_distance_km: finite(extension.hyperion_distance_km),
        hyperion_availability: availability === 'all' || availability === 'partial' || availability === 'none' ? availability : null,
        hyperion_unavailable_skus: Array.isArray(extension.hyperion_unavailable_skus)
            ? extension.hyperion_unavailable_skus.map(text).filter((sku) => sku !== '')
            : null,
    };
    const location: StorePickupLocation = {
        pickup_location_code: code,
        name,
        email: nonEmpty(raw.email),
        fax: nonEmpty(raw.fax),
        contact_name: nonEmpty(raw.contact_name),
        description: typeof raw.description === 'string' && raw.description.trim() !== '' ? raw.description : null,
        latitude: finite(raw.latitude),
        longitude: finite(raw.longitude),
        country_id: text(raw.country_id),
        region_id: finite(raw.region_id),
        region: nonEmpty(raw.region),
        city: text(raw.city),
        // The street is compared byte for byte by core: kept as the source holds it.
        street: text(raw.street),
        postcode: text(raw.postcode),
        phone: nonEmpty(raw.phone),
        extension_attributes: extensionOut,
    };
    sourceRecords.set(location, raw);
    return location;
}

function parseAnswer(raw: unknown): Answer {
    const record = isRecord(raw) ? raw : {};
    const seen = new Set<string>();
    const items: StorePickupLocation[] = [];
    for (const entry of Array.isArray(record.items) ? record.items : []) {
        const location = parseLocation(entry);
        if (location === null || seen.has(location.pickup_location_code)) continue;
        seen.add(location.pickup_location_code);
        items.push(location);
    }
    return { items, total: Math.max(finite(record.total_count) ?? items.length, items.length) };
}

function parseContact(raw: unknown): StorePickupContact {
    const record = isRecord(raw) ? raw : {};
    return { firstname: text(record.firstname), lastname: text(record.lastname), telephone: text(record.telephone) };
}

/** `value.state.location`, or null when the value restores no store. */
function restoredLocation(value: ShippingExtensionValue | null | undefined): StorePickupLocation | null {
    const stateValue = isRecord(value) ? value.state : undefined;
    return isRecord(stateValue) ? parseLocation(stateValue.location) : null;
}

/** A location as the point components draw it. */
export function toPickupPoint(location: StorePickupLocation, distanceKm: number | null = null): PickupPoint {
    const point: PickupPoint = {
        id: location.pickup_location_code,
        name: location.name,
        address: {
            street: [location.street],
            city: location.city,
            postcode: location.postcode,
            country_id: location.country_id,
            region: location.region ?? null,
            region_id: location.region_id ?? null,
        },
        lat: location.latitude ?? null,
        lng: location.longitude ?? null,
        distanceM: distanceKm === null ? null : Math.round(distanceKm * 1000),
        available: true,
        phone: location.phone ?? null,
    };
    return point;
}

/** The signature of the cart's SKUs: sorted `sku:qty`. */
function skuSignature(skus: readonly StorePickupSku[]): string {
    return skus.map((entry) => `${entry.sku}:${entry.qty}`).sort().join(',');
}

function isAborted(err: unknown, signal: AbortSignal): boolean {
    if (signal.aborted) return true;
    const error = (typeof err === 'object' ? err : null) as Partial<CheckoutError> | null;
    return error?.kind === 'aborted' || error?.name === 'AbortError';
}

/* ---------------------------------------------------------------- the answers of the page */

const answers = new Map<string, Answer>();
/** The stores a filtered search found able to fulfill the cart. */
const fulfilling = new Set<string>();
let answersSignature: string | null = null;

/** Answers belong to one cart: a new cart drops them. */
function useCart(signature: string): void {
    if (answersSignature === signature) return;
    answers.clear();
    fulfilling.clear();
    answersSignature = signature;
}

function remember(key: string, answer: Answer): void {
    answers.delete(key);
    answers.set(key, answer);
    while (answers.size > CACHE_LIMIT) {
        const oldest = answers.keys().next().value;
        if (oldest === undefined) break;
        answers.delete(oldest);
    }
}

/** Forget every answer of the page (tests). */
export function resetStorePickupAnswers(): void {
    answers.clear();
    fulfilling.clear();
    answersSignature = null;
}

let instances = 0;

const EMPTY_CONTACT: StorePickupContact = { firstname: '', lastname: '', telephone: '' };

export class StorePickupKit extends LitElement {
    public static readonly hyperionApi = '1';

    @property({ attribute: false }) public context!: ShippingContext;
    @property({ attribute: false }) public options: Readonly<Record<string, unknown>> = {};
    @property({ attribute: false }) public method: ShippingMethodSnapshot | null = null;
    @property({ attribute: false }) public value: ShippingExtensionValue | null = null;

    @state() private _selected: StorePickupLocation | null = null;
    @state() private _editing = false;
    @state() private _candidate: string | null = null;
    @state() private _contact: StorePickupContact = EMPTY_CONTACT;
    @state() private _showErrors = false;
    @state() private _rows: Row[] = [];
    @state() private _list: 'idle' | 'loading' | 'ready' = 'idle';
    @state() private _statusText = '';
    @state() private _statusError = false;
    @state() private _searchError = '';
    @state() private _term = '';
    @state() private _filtered = true;
    @state() private _locked = false;
    /**
     * The store shown was restored from the value (a reload, a return to the
     * checkout), not chosen by the shopper in this page view: its details
     * start collapsed, so the panel the server reserved does not grow after
     * the first paint. A choice, the same store again included, opens them.
     */
    @state() private _restored = false;

    private readonly _id = `hc-store-pickup-${++instances}`;
    private _settings: KitSettings = readSettings(null);
    private _started = false;
    private _country = '';
    private _validity: string | null = null;
    /** What the last data event carried: a contact edit that changes nothing reports nothing. */
    private _reportedKey: string | null = null;
    private _unsubscribe: Unsubscribe | null = null;
    private _abort: AbortController | null = null;
    private _seq = 0;
    private _lastQuery: Query | null = null;
    private _focusAfterRender: 'card' | 'search' | 'contact' | null = null;

    public override createRenderRoot(): HTMLElement { return this; }

    public override connectedCallback(): void {
        super.connectedCallback();
        this.classList.add('hc-host');
        this._settings = readSettings(this.options);
        this._subscribe();
        if (this._started) {
            // Back on the page: the host forgot the validity it had, and the
            // override when the entry was not active.
            this._validity = null;
            queueMicrotask(() => {
                if (!this.isConnected) return;
                if (this._selected !== null && !this._shipsToSelected()) this._report();
                else this._emitValidity();
                // A search the removal interrupted runs again.
                if (this._selected === null && this._list === 'idle' && this._rows.length === 0 && this._lastQuery !== null) {
                    void this._run(this._lastQuery);
                }
            });
            return;
        }
        this._started = true;
        const snapshot = this._snapshot();
        const restored = restoredLocation(this.value);
        if (restored !== null) {
            const stateValue = isRecord(this.value?.state) ? this.value.state : {};
            this._selected = restored;
            this._restored = true;
            this._contact = parseContact(stateValue.contact);
            this._term = restored.postcode.trim();
            this._country = restored.country_id;
            this._report();
            return;
        }
        const address = snapshot?.shippingAddress ?? null;
        this._contact = {
            firstname: address?.firstname ?? '',
            lastname: address?.lastname ?? '',
            telephone: address?.telephone ?? '',
        };
        this._term = address?.postcode?.trim() ?? '';
        this._country = address?.country_id ?? '';
        this._emitValidity();
        if (this._term !== '') void this._run({ kind: 'term', term: this._term });
        else void this._run({ kind: 'all', initial: true });
    }

    public override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._unsubscribe?.();
        this._unsubscribe = null;
        this._abort?.abort();
        this._abort = null;
        this._seq += 1;
        if (this._list === 'loading') this._list = 'idle';
    }

    /**
     * Show what is missing and focus it: the search field without a store,
     * the first empty name field without a collector. True when both are there.
     */
    public validate(): boolean {
        this._showErrors = true;
        if (this._selected !== null && this._reportedKey !== this._key()) this._report();
        const problem = this._problem();
        if (problem === null) {
            this._searchError = '';
            return true;
        }
        if (this._selected === null) {
            this._searchError = this._t(REQUIRED_STORE);
            this._focusAfterRender = 'search';
        } else if (this._missing().some((field) => this._collects(field))) {
            this._focusAfterRender = 'contact';
        }
        this.requestUpdate();
        this._emitValidity();
        return false;
    }

    /** Resolves once the kit and the views inside it have rendered. */
    protected override async getUpdateComplete(): Promise<boolean> {
        const done = await super.getUpdateComplete();
        const views = Array.from(this.querySelectorAll<LitElement>('hc-point-search, hc-point-card, hc-point-map'));
        await Promise.all(views.map((view) => view.updateComplete));
        return done;
    }

    protected override willUpdate(changed: PropertyValues<this>): void {
        if (changed.has('options')) this._settings = readSettings(this.options);
        if (changed.has('value') && this.hasUpdated) this._onValue();
    }

    protected override updated(): void {
        const search = this.querySelector<PointSearch>('hc-point-search');
        const focus = this._focusAfterRender;
        this._focusAfterRender = null;
        if (focus === 'card') {
            const card = this.querySelector<PointCard>('hc-point-card');
            void card?.updateComplete.then(() => card.focusHeading());
        } else if (focus === 'search') {
            void search?.updateComplete.then(() => search.focusField());
        } else if (focus === 'contact') {
            const empty = (['firstname', 'lastname', 'telephone'] as const)
                .find((field) => this._contact[field].trim() === '' && (field !== 'telephone' || this._telephoneRequired()));
            if (empty !== undefined) this.querySelector<HTMLInputElement>(`#${this._id}-${empty}`)?.focus();
        }
    }

    /* ---------------------------------------------------------------- render */

    public override render(): unknown {
        const searching = this._selected === null || this._editing;
        // With a store chosen, the line says why the kit cannot complete the
        // address when it needs a field the kit does not collect; shown for a
        // restored store once validate() ran, so the first render keeps the
        // boxes of the server's placeholder.
        const gap = searching ? '' : this._uncollectable();
        const gapShown = gap !== '' && (!this._restored || this._showErrors);
        return html`
            <div class="space-y-4" data-store-pickup>
                <h3 class="text-base font-semibold text-brand" data-store-pickup-heading>${this._t('Pick up in store')}</h3>
                ${this._settings.nameOnAddress === 'collector' ? this._renderContact() : nothing}
                ${searching ? this._renderSearch() : this._renderSelected()}
                <p role="status"
                   class="${searching ? 'min-h-5' : gapShown ? '' : 'sr-only'} text-sm ${gap !== '' || this._statusError ? 'text-danger' : 'text-muted'}"
                   data-store-pickup-status>${gap !== '' ? gap : this._statusText}</p>
                ${searching ? this._renderResults() : nothing}
            </div>
        `;
    }

    private _renderContact(): unknown {
        const field = (name: ContactField, label: string, autocomplete: string, type: string): unknown => {
            const id = `${this._id}-${name}`;
            const required = name !== 'telephone' || this._telephoneRequired();
            const error = required && this._showErrors && this._contact[name].trim() === '' ? this._t(REQUIRED_FIELD) : '';
            return html`
                <div class="hc-field">
                    <label class="hc-label" for=${id}>
                        ${label}
                        ${required ? html`<span aria-hidden="true" class="text-danger">*</span>` : nothing}
                    </label>
                    <input id=${id} type=${type} name="hc_pickup_${name}" class="hc-input"
                           autocomplete=${autocomplete}
                           .value=${this._contact[name]}
                           ?required=${required}
                           ?readonly=${this._locked}
                           aria-invalid=${error ? 'true' : nothing}
                           aria-describedby=${error ? `${id}-message` : nothing}
                           data-store-pickup-contact-field=${name}
                           @input=${(event: Event) => this._onContactInput(name, event)}
                           @change=${this._onContactChange} />
                    <p id="${id}-message" class=${error ? 'hc-error' : 'hc-hint'}>${error}</p>
                </div>`;
        };
        return html`
            <fieldset class="hc-field" data-store-pickup-contact>
                <legend class="hc-label">${this._t('Who collects the order')}</legend>
                <div class="hc-field-row hc-field-row-3 mt-2">
                    ${field('firstname', this._t('First Name'), 'given-name', 'text')}
                    ${field('lastname', this._t('Last Name'), 'family-name', 'text')}
                    ${field('telephone', this._t('Phone Number'), 'tel', 'tel')}
                </div>
            </fieldset>
        `;
    }

    private _renderSearch(): unknown {
        const geolocation = typeof navigator !== 'undefined' && navigator.geolocation !== undefined;
        const searchBy: PickupSearchBy[] = geolocation ? ['postcode', 'city', 'geolocation'] : ['postcode', 'city'];
        const settings = this._settings;
        return html`
            <div class="space-y-3" data-store-pickup-search>
                <hc-point-search
                    class="block"
                    label=${this._t('Find a store')}
                    .term=${this._term}
                    ?busy=${this._list === 'loading'}
                    .searchBy=${searchBy}
                    .minLength=${MIN_TERM_LENGTH}
                    .debounceMs=${SEARCH_DEBOUNCE_MS}
                    placeholder=${this._t('Postcode or city')}
                    autocomplete="postal-code"
                    buttonLabel=${this._t('Search')}
                    locateLabel=${this._t('Use my location')}
                    error=${this._searchError}
                    ?disabled=${this._locked}
                    @point-search=${this._onSearch}
                    @point-locate=${this._onLocate}></hc-point-search>
                ${settings.skus.length > 0
                    ? html`<label class="flex min-h-6 cursor-pointer items-center gap-2 text-sm text-brand">
                        <input type="checkbox"
                               class="h-4 w-4 shrink-0 rounded border-field text-accent focus:ring-2 focus:ring-accent"
                               .checked=${!this._filtered}
                               ?disabled=${this._locked}
                               data-store-pickup-unfiltered
                               @change=${this._onFilterChange} />
                        <span>${this._t('Show stores without all items')}</span>
                    </label>`
                    : nothing}
                ${this._renderMap(this._rows.map((row) => toPickupPoint(row.location, row.distanceKm)))}
            </div>
        `;
    }

    private _renderResults(): unknown {
        const busy = this._list === 'loading';
        const labelId = `${this._id}-results-label`;
        return html`
            <div aria-busy=${busy ? 'true' : 'false'} data-store-pickup-results>
                ${busy
                    ? html`<div aria-hidden="true" data-store-pickup-skeleton>
                        <div class="h-5"></div>
                        <div class="mt-2 space-y-2">
                            <div class="h-24 rounded-control border border-subtle bg-surface-raised motion-safe:animate-pulse"></div>
                            <div class="h-24 rounded-control border border-subtle bg-surface-raised motion-safe:animate-pulse"></div>
                        </div>
                    </div>`
                    : this._list === 'ready' && this._rows.length > 0
                        ? html`
                            <p id=${labelId} class="text-sm font-semibold text-brand">${this._t('Store list')}</p>
                            <div role="radiogroup" aria-labelledby=${labelId} class="mt-2 space-y-2" data-store-pickup-list>
                                ${repeat(this._rows, (row) => row.location.pickup_location_code, (row, index) => this._renderRow(row, index))}
                            </div>`
                        : nothing}
            </div>
        `;
    }

    private _renderRow(row: Row, index: number): unknown {
        const { location } = row;
        const code = location.pickup_location_code;
        const id = `${this._id}-location-${index}`;
        const note = this._availabilityNote(location);
        const selectable = this._isSelectable(location);
        const checked = selectable && this._candidate === code;
        const distance = row.distanceKm === null
            ? ''
            : formatDistance(row.distanceKm * 1000, this._settings.distanceUnit, this._snapshot()?.locale ?? 'en_US');
        const place = `${location.postcode} ${location.city}`.trim();
        const labelledBy = [`${id}-name`, distance ? `${id}-distance` : '', location.street ? `${id}-street` : '', place ? `${id}-city` : '']
            .filter((part) => part !== '')
            .join(' ');
        // The checked row is tinted, where the muted gray falls under 4.5:1.
        const minor = checked ? 'text-brand' : 'text-muted';
        return html`
            <div class="min-h-24 rounded-control border-2 p-3 ${checked
                    ? 'border-accent bg-accent/5 forced-colors:border-[Highlight]'
                    : 'border-subtle bg-surface'}"
                 data-store-pickup-location=${code}>
                <label class="flex min-h-6 items-start gap-3 ${selectable ? 'cursor-pointer' : 'cursor-not-allowed'}">
                    <input type="radio"
                           name="${this._id}-location"
                           class="mt-0.5 h-5 w-5 shrink-0 border-field text-accent focus:ring-2 focus:ring-accent"
                           .value=${code}
                           .checked=${checked}
                           ?disabled=${!selectable || this._locked}
                           aria-labelledby=${labelledBy}
                           aria-describedby=${note !== null ? `${id}-availability` : nothing}
                           data-store-pickup-radio=${code}
                           @change=${() => this._onCandidate(code)} />
                    <span class="min-w-0 flex-1">
                        <span id="${id}-name" class="block text-sm font-medium text-brand break-words">${location.name}</span>
                        ${distance ? html`<span id="${id}-distance" class="block text-sm ${minor}">${distance}</span>` : nothing}
                        ${location.street
                            ? html`<span id="${id}-street" class="block text-sm ${minor} break-words">${location.street}</span>`
                            : nothing}
                        ${place ? html`<span id="${id}-city" class="block text-sm ${minor}">${place}</span>` : nothing}
                        ${note !== null
                            ? html`<span id="${id}-availability"
                                         class="mt-1 block text-sm ${note.unavailable ? 'text-danger' : minor}"
                                         data-store-pickup-availability>${note.text}</span>`
                            : nothing}
                    </span>
                </label>
                ${checked
                    ? html`<button type="button"
                                   class="mt-3 inline-flex min-h-11 items-center justify-center rounded-control border border-accent bg-accent px-4 text-sm font-semibold text-on-accent focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2"
                                   ?disabled=${this._locked}
                                   aria-describedby="${id}-name"
                                   data-store-pickup-collect
                                   @click=${() => this._onCollect(code)}>${this._t('Collect here')}</button>`
                    : nothing}
            </div>
        `;
    }

    private _renderSelected(): unknown {
        const location = this._selected;
        if (location === null) return nothing;
        const description = location.description ? this._sanitize(location.description) : '';
        return html`
            <div class="space-y-3" data-store-pickup-selected>
                <hc-point-card
                    class="block"
                    .point=${toPickupPoint(location, location.extension_attributes?.hyperion_distance_km ?? null)}
                    heading=${this._t('Pick up at')}
                    changeLabel=${this._t('Change store')}
                    .directionsUrl=${this._directionsUrl(location)}
                    directionsLabel=${this._t('Get directions')}
                    newTabLabel=${this._t('(opens in a new tab)')}
                    distanceUnit=${this._settings.distanceUnit}
                    locale=${this._snapshot()?.locale ?? 'en_US'}
                    ?disabled=${this._locked}
                    data-store-pickup-card
                    @point-change=${this._onChangeStore}></hc-point-card>
                ${description !== ''
                    // Written only when the flag changes: a later render keeps what the shopper did with it.
                    ? html`<details ?open=${!this._restored} class="text-sm" data-store-pickup-details>
                        <summary class="inline-flex min-h-6 cursor-pointer items-center font-medium text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">${this._t('Opening hours and information')}</summary>
                        <div class="mt-2 space-y-2 break-words text-brand" data-store-pickup-description>${unsafeHTML(description)}</div>
                    </details>`
                    : nothing}
                ${this._renderMap([toPickupPoint(location)])}
            </div>
        `;
    }

    private _renderMap(points: readonly PickupPoint[]): unknown {
        if (this._settings.map === null) return nothing;
        return html`<hc-point-map
            class="block"
            .adapter=${this._settings.map}
            .points=${points}
            .selectedId=${this._selected?.pickup_location_code ?? null}
            locale=${this._snapshot()?.locale ?? 'en_US'}
            showLabel=${this._t('Show map')}
            hideLabel=${this._t('Hide map')}
            errorText=${this._t('The map could not be loaded.')}
            ?disabled=${this._locked}
            data-store-pickup-map
            @point-select=${this._onMapSelect}></hc-point-map>`;
    }

    /* ---------------------------------------------------------------- availability */

    private _availabilityNote(location: StorePickupLocation): { text: string; unavailable: boolean } | null {
        if (!this._filtered) {
            return fulfilling.has(location.pickup_location_code)
                ? null
                : { text: this._t('Availability of your items is not confirmed at this store.'), unavailable: true };
        }
        if (!this._settings.showAvailability) return null;
        const availability: PickupAvailability | null = location.extension_attributes?.hyperion_availability ?? null;
        if (availability === 'all') return { text: this._t('All items available'), unavailable: false };
        if (availability === 'partial') return { text: this._t('Some items are not available at this store'), unavailable: true };
        if (availability === 'none') return { text: this._t('Your items are not available at this store'), unavailable: true };
        return null;
    }

    /** A store of a filtered answer that holds the cart, or one an earlier filtered answer found so. */
    private _isSelectable(location: StorePickupLocation): boolean {
        if (!this._filtered) return fulfilling.has(location.pickup_location_code);
        const availability = location.extension_attributes?.hyperion_availability ?? null;
        return availability === null || availability === 'all';
    }

    /* ---------------------------------------------------------------- events of the views */

    private _onSearch(event: CustomEvent<PointSearchDetail>): void {
        if (this._locked) return;
        const term = event.detail.term.trim();
        this._term = term;
        void this._run(term === '' ? { kind: 'all', initial: false } : { kind: 'term', term });
    }

    private _onLocate(): void {
        if (this._locked) return;
        const geolocation = typeof navigator === 'undefined' ? undefined : navigator.geolocation;
        const refuse = (): void => {
            this._setStatus(this._t('Location unavailable, search by postcode instead.'), true);
            this._focusAfterRender = 'search';
            this.requestUpdate();
        };
        if (geolocation === undefined) {
            refuse();
            return;
        }
        geolocation.getCurrentPosition(
            (position) => {
                if (this.isConnected) void this._run({ kind: 'geo', lat: position.coords.latitude, lng: position.coords.longitude });
            },
            () => {
                if (this.isConnected) refuse();
            },
            { timeout: 10_000, maximumAge: 300_000 },
        );
    }

    private _onFilterChange(event: Event): void {
        this._filtered = !(event.currentTarget as HTMLInputElement).checked;
        const query = this._lastQuery;
        if (query !== null) void this._run(query);
    }

    private _onCandidate(code: string): void {
        if (this._locked) return;
        this._candidate = code;
    }

    private _onCollect(code: string): void {
        if (this._locked) return;
        const row = this._rows.find((candidate) => candidate.location.pickup_location_code === code);
        if (row === undefined || !this._isSelectable(row.location)) return;
        this._choose(row.location);
    }

    private _onMapSelect(event: CustomEvent<PointSelectDetail>): void {
        if (this._locked) return;
        const row = this._rows.find((candidate) => candidate.location.pickup_location_code === event.detail.id);
        if (row === undefined || !this._isSelectable(row.location)) return;
        this._choose(row.location);
    }

    private _onChangeStore(): void {
        if (this._locked) return;
        this._editing = true;
        this._candidate = this._selected?.pickup_location_code ?? null;
        this._focusAfterRender = 'search';
        if (this._rows.length === 0 && this._list !== 'loading') {
            void this._run(this._term !== '' ? { kind: 'term', term: this._term } : { kind: 'all', initial: false });
        }
    }

    private _onContactInput(field: ContactField, event: Event): void {
        this._contact = { ...this._contact, [field]: (event.currentTarget as HTMLInputElement).value };
    }

    private _onContactChange(): void {
        if (this._selected !== null && this._reportedKey !== this._key()) this._report();
        else this._emitValidity();
    }

    /* ---------------------------------------------------------------- choice, value and restore */

    private _choose(location: StorePickupLocation): void {
        const same = this._selected?.pickup_location_code === location.pickup_location_code;
        this._selected = location;
        this._restored = false;
        this._editing = false;
        this._candidate = null;
        this._searchError = '';
        this._setStatus('', false);
        this._focusAfterRender = 'card';
        if (!same || this._reportedKey !== this._key()) this._report();
    }

    /** The three events of a choice, in order: override, data, validity. */
    private _report(): void {
        const location = this._selected;
        if (location === null) {
            this._emitValidity();
            return;
        }
        const contact = this._contact;
        this._emit('hyperion-shipping:address-override', {
            address: toPickupAddress(location, contact, this._settings.nameOnAddress),
            keepContact: false,
            separateBilling: true,
        });
        this._emit('hyperion-shipping:data', {
            address: { pickup_location_code: location.pickup_location_code },
            summary: { label: this._t('Pick up at'), lines: pickupSummaryLines(location) },
            state: {
                location: JSON.parse(JSON.stringify(sourceRecords.get(location) ?? location)) as StorePickupLocation,
                contact: { firstname: contact.firstname, lastname: contact.lastname, telephone: contact.telephone },
            },
        });
        this._reportedKey = this._key();
        // A data event resets the validity the host holds.
        this._validity = null;
        this._emitValidity();
    }

    /** The host set another value while the element is connected. */
    private _onValue(): void {
        const restored = restoredLocation(this.value);
        if (restored === null) {
            if (this.value !== null || this._selected === null) return;
            const hadFocus = this.contains(document.activeElement);
            this._selected = null;
            this._editing = false;
            this._candidate = null;
            this._reportedKey = null;
            this._setStatus(this._t(NO_LONGER_FULFILLED), true);
            if (hadFocus) this._focusAfterRender = 'search';
            this._emitValidity();
            return;
        }
        if (restored.pickup_location_code === this._selected?.pickup_location_code) return;
        // Another store the checkout holds: shown as chosen, the host knows it already.
        const stateValue = isRecord(this.value?.state) ? this.value.state : {};
        this._selected = restored;
        this._restored = true;
        this._editing = false;
        this._contact = parseContact(stateValue.contact);
        this._reportedKey = this._key();
        this._validity = null;
        this._emitValidity();
    }

    private _key(): string {
        const contact = this._contact;
        return JSON.stringify([this._selected?.pickup_location_code ?? null, contact.firstname, contact.lastname, contact.telephone]);
    }

    /** Whether the kit draws a control for `field` of the address. */
    private _collects(field: string): boolean {
        return this._settings.nameOnAddress === 'collector' && COLLECTED.includes(field);
    }

    /**
     * The collector's Phone Number is required: the store requires a
     * telephone on the address and the chosen store has none to fall back to.
     */
    private _telephoneRequired(): boolean {
        return this._selected !== null && needsCollectorTelephone(this._selected, this._settings.nameOnAddress);
    }

    /** The fields the address sent for the chosen store still needs; empty without a store. */
    private _missing(): readonly string[] {
        return this._selected === null ? [] : missingPickupFields(this._selected, this._contact, this._settings.nameOnAddress);
    }

    /** The message for the fields of the address the kit cannot collect, translated; '' when there is none. */
    private _uncollectable(): string {
        const fields = this._missing().filter((field) => !this._collects(field));
        if (fields.length === 0) return '';
        const labels = fields.map((field) => this._t(FIELD_LABELS[field] ?? field));
        return this._t(UNCOLLECTABLE, { fields: labels.join(', ') });
    }

    /** What keeps the kit from being valid, translated; null when nothing. */
    private _problem(): string | null {
        if (this._selected === null) return this._t(REQUIRED_STORE);
        const uncollectable = this._uncollectable();
        if (uncollectable !== '') return uncollectable;
        if (this._missing().length > 0) return this._t(REQUIRED_CONTACT);
        return null;
    }

    /** Whether the checkout already ships to the chosen store (the override survived). */
    private _shipsToSelected(): boolean {
        const location = this._selected;
        const current = this._snapshot()?.shippingAddress ?? null;
        if (location === null || current === null) return false;
        return current.country_id === location.country_id
            && current.postcode === location.postcode
            && current.city === location.city
            && current.street.length === 1
            && current.street[0] === location.street;
    }

    /* ---------------------------------------------------------------- search */

    private _body(query: Query): PickupSearchBody {
        const settings = this._settings;
        const term = query.kind === 'term' ? query.term : '';
        const country = this._country || settings.defaultCountryId;
        const products = this._filtered && settings.skus.length > 0
            ? { extension_attributes: { products_info: settings.skus.map((entry) => ({
                sku: entry.sku,
                extension_attributes: { hyperion_qty: entry.qty },
            })) } }
            : {};
        return {
            searchRequest: {
                ...(term !== '' ? { area: { radius: settings.searchRadiusKm, searchTerm: `${term}${settings.delimiter}${country}` } } : {}),
                scopeType: 'website',
                scopeCode: settings.websiteCode,
                pageSize: term !== '' ? settings.searchLimit : ALL_LOCATIONS_PAGE_SIZE,
                currentPage: 1,
                ...products,
            },
        };
    }

    private _cacheKey(query: Query): string {
        const term = query.kind === 'term' ? query.term.trim().toLowerCase() : '';
        const country = query.kind === 'term' ? this._country || this._settings.defaultCountryId : '';
        return JSON.stringify([term === '' ? 'all' : 'area', term, country, this._filtered]);
    }

    /** The answer of one request, from the page's answers or the route. */
    private async _fetch(query: Query, signal: AbortSignal): Promise<Answer> {
        const key = this._cacheKey(query);
        const known = answers.get(key);
        if (known !== undefined) return known;
        const raw = await this.context.rest<unknown>(PICKUP_LOCATIONS_PATH, { method: 'POST', body: this._body(query), signal });
        const answer = parseAnswer(raw);
        this._noteFulfilling(answer);
        remember(key, answer);
        return answer;
    }

    private _noteFulfilling(answer: Answer): void {
        if (!this._filtered) return;
        for (const location of answer.items) {
            const availability = location.extension_attributes?.hyperion_availability ?? null;
            if (availability === null || availability === 'all') fulfilling.add(location.pickup_location_code);
        }
    }

    private async _run(query: Query): Promise<void> {
        const context = this.context;
        if (!context || typeof context.rest !== 'function') return;
        useCart(skuSignature(this._settings.skus));
        this._abort?.abort();
        const controller = new AbortController();
        this._abort = controller;
        const seq = ++this._seq;
        this._lastQuery = query;
        const all: Query = { kind: 'all', initial: false };
        const cached = answers.get(this._cacheKey(query.kind === 'geo' ? all : query));
        if (cached === undefined) {
            this._list = 'loading';
            this._setStatus(this._t('Searching...'), false);
        }
        try {
            let answer = await this._fetch(query.kind === 'geo' ? all : query, controller.signal);
            if (seq !== this._seq) return;
            if (query.kind === 'term' && answer.items.length === 0 && answer.fallback !== true) {
                const full = await this._fetch(all, controller.signal);
                if (seq !== this._seq) return;
                if (full.items.length > 0) {
                    answer = { ...full, fallback: true };
                    // Kept for the term: the same term does not ask the distance search again.
                    remember(this._cacheKey(query), answer);
                }
            }
            this._show(query, answer);
        } catch (err) {
            if (seq !== this._seq || isAborted(err, controller.signal)) return;
            console.error('[hyperion-checkout] the pickup locations could not be read', err);
            this._rows = [];
            this._list = 'idle';
            this._setStatus(this._t(SEARCH_ERROR), true);
        } finally {
            if (seq === this._seq) this._abort = null;
        }
    }

    private _show(query: Query, answer: Answer): void {
        let rows: Row[];
        if (query.kind === 'geo') {
            rows = answer.items
                .map((location) => ({
                    location,
                    distanceKm: location.latitude != null && location.longitude != null
                        ? haversineKm(query, { lat: location.latitude, lng: location.longitude })
                        : null,
                }))
                .filter((row): row is { location: StorePickupLocation; distanceKm: number } =>
                    row.distanceKm !== null && row.distanceKm <= this._settings.searchRadiusKm)
                .sort((a, b) => a.distanceKm - b.distanceKm);
        } else {
            rows = answer.items.map((location) => ({
                location,
                distanceKm: answer.fallback === true ? null : location.extension_attributes?.hyperion_distance_km ?? null,
            }));
        }
        if (query.kind === 'all' && query.initial && answer.total > this._settings.searchLimit) {
            // Too many stores to list before the shopper searches.
            rows = [];
            this._list = 'idle';
            this._rows = rows;
            this._setStatus('', false);
            return;
        }
        this._rows = rows;
        this._list = 'ready';
        if (this._candidate !== null && !rows.some((row) => row.location.pickup_location_code === this._candidate)) {
            this._candidate = null;
        }
        if (rows.length === 0) this._setStatus(this._t('No store matches your search.'), false);
        else if (answer.fallback === true) this._setStatus(this._t('Showing all stores: distances are not available.'), false);
        else this._setStatus(this._t('Stores found: {count}', { count: rows.length }), false);
    }

    private _setStatus(message: string, error: boolean): void {
        this._statusText = message;
        this._statusError = error;
    }

    /* ---------------------------------------------------------------- contract */

    private _subscribe(): void {
        if (this._unsubscribe !== null || !this.context || typeof this.context.subscribe !== 'function') return;
        const apply = (snapshot: CheckoutSnapshot): void => {
            // Only the order locks the controls: `isSettling` is also true while
            // the shipping save waits for this very choice.
            const locked = snapshot.isPlacingOrder === true;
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
            console.error('[hyperion-checkout] the store pickup kit could not read the checkout', err);
            return null;
        }
    }

    private _emitValidity(): void {
        const problem = this._problem();
        const next = problem === null ? 'valid' : `invalid:${problem}`;
        if (this._validity === next) return;
        this._validity = next;
        if (problem === null) this._emit('hyperion-shipping:valid', {});
        else this._emit('hyperion-shipping:invalid', { message: problem });
    }

    private _emit(name: string, detail: unknown): void {
        this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
    }

    private _directionsUrl(location: StorePickupLocation): string | null {
        const template = this._settings.directionsUrl;
        if (template === null || location.latitude == null || location.longitude == null) return null;
        return template
            .replace(/\{lat\}/g, encodeURIComponent(String(location.latitude)))
            .replace(/\{lng\}/g, encodeURIComponent(String(location.longitude)));
    }

    private _sanitize(source: string): string {
        try {
            return this.context ? this.context.sanitizeHtml(source) : '';
        } catch (err) {
            console.error('[hyperion-checkout] the store pickup kit could not sanitize a store description', err);
            return '';
        }
    }

    private _t(source: string, params?: Params): string {
        const translate = this.context?.t;
        if (typeof translate !== 'function') return source;
        try {
            return translate.call(this.context, source, params);
        } catch (err) {
            console.error('[hyperion-checkout] the store pickup kit could not translate a phrase', err);
            return source;
        }
    }
}

if (!customElements.get(STORE_PICKUP_TAG)) customElements.define(STORE_PICKUP_TAG, StorePickupKit);

declare global {
    interface HTMLElementTagNameMap { 'hc-store-pickup': StorePickupKit; }
}
