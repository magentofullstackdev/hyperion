// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The shipping extensions (`hyperion.shippingExtensions`): a parcel locker
 * picker under the locker rate, a delivery note under the rates, a pickup
 * point chooser in place of the address. A chunk of its own, imported by
 * `<checkout-shipping>` only when the list is not empty.
 *
 * Two parts. The controller (`startShippingExtensions()`) runs once per page
 * and owns everything that is not drawing:
 *
 *   - Activation. An entry is active when it has no `match`, or its `match`
 *     fits the SELECTED rate. Its element is created on first activation,
 *     one instance per entry and rate (`<id>|<carrier>:<method>`), and kept,
 *     so a re-render of the rate list never creates it again. `context`,
 *     `options`, `method` and `value` are set before it is connected;
 *     `method` and `value` are set again when they change. An entry with
 *     `kit` loads the kit's element through its built-in id (`kits/builtins.ts`),
 *     never through a URL; an unknown kit is an entry that could not be loaded.
 *   - One element for every rate. An element class that declares
 *     `static keepAcrossMethods = true` gets ONE instance for all the rates
 *     its entry matches (`<id>|*`): a switch between two of them keeps the
 *     element (in place under the rates or the address, moved to the row of
 *     the new rate in `below-method`) and sets its `method`. While the entry is not active
 *     the element keeps the method it last served. The class is known once
 *     its module loaded: until then the entry has an instance per rate, and
 *     the first load that finds the member makes its instance serve the
 *     selected rate and drops the others.
 *   - Values. The last value an element reported, else the value the quote
 *     holds (`value` of the entry), else the one of the restored draft. A
 *     value belongs to the rate it was reported for: it is kept while that
 *     rate is offered (a rate refresh keeps it) and dropped when the rate
 *     disappears. The value of an entry with one element for every rate
 *     belongs to the entry: it applies to every rate the entry matches and
 *     is dropped only when no offered rate matches the entry. The value of
 *     the in-store pickup rate, which no list offers (the delivery mode
 *     selects it), is kept while the order is delivered: the element gets it
 *     back on the next visit to pickup mode. A refusal of core that names
 *     the store sets it to null (`clearValue()`, asked by the flow actions).
 *     `store.shippingExtensionData` holds the state of the ACTIVE entries,
 *     in `sortOrder` (the draft and the summary read it).
 *   - Method. An element gets the selected rate as the list offers it, or,
 *     for the in-store pickup rate, as its entry's `options.rate` gives it.
 *   - Payload. The host's request filter (registered first) merges, for
 *     every active entry, `value.address` into
 *     `shipping_address.extension_attributes` and `value.information` into
 *     `addressInformation.extension_attributes`. An inactive entry adds
 *     nothing (while the order is delivered, the in-store pickup location
 *     is sent empty, see `applyShippingExtensionValues()`); neither does
 *     an entry whose element reported `hyperion-shipping:invalid` and has
 *     reported neither `valid` nor `data` since (a restored draft value the
 *     element refuses is not sent). A key two
 *     entries set is logged; the higher `sortOrder` wins.
 *   - Saves. A NEW value (`hyperion-shipping:data` with other content than
 *     the one kept) marks the shipping step as ahead of the quote at once
 *     (Place Order closes) and asks for a shipping save after 300 ms (at
 *     once while a save runs, which the new one replaces); the same value
 *     reported again (a moved or restored element) changes nothing.
 *     `hyperion-shipping:rates-refresh` asks the rates again (in pickup
 *     mode, which has no rate list, the payment information).
 *   - Gate. The first active `required` entry that has not reported
 *     `hyperion-shipping:valid` since its last new value closes Place Order
 *     with its own message (or a generic one); one that could not be loaded
 *     with "This delivery option could not be loaded.". Such a rate holds
 *     its shipping save (the carrier would refuse it without the extension's
 *     data): the flow asks `holdsSave()` of the view synchronously for the
 *     selection of the moment, and Place Order shows the gate's message; the
 *     save is asked for when the gate opens and when the chunk arrives. Every
 *     order attempt asks `validate()` of the active elements (the order
 *     pipeline, through the view), and so does a press of Place Order while
 *     the order cannot be placed, once per press.
 *   - Announcement of an optional entry. The gate names a required entry's
 *     message at Place Order; an entry that is not required has no gate, so
 *     the message of its `hyperion-shipping:invalid` is written into the
 *     host's polite status line (`renderAddressStep()`, rendered from the
 *     installation of the view, only its text changes) when the entry turns
 *     invalid or its message changes: an element that reports the same
 *     refusal again on every blur is not repeated. While a press of Place
 *     Order asks the elements nothing is written there: the press names
 *     what is missing and moves the focus itself. The line is emptied when
 *     that entry reports a value or its validity again.
 *   - Address override. `hyperion-shipping:address-override` puts an
 *     address in place of the typed one (`store.shippingAddressOverride`),
 *     `null` gives it back; the rates and the save follow at once, except
 *     for an override of the address the checkout already ships to (an
 *     element restored on a reloaded page sends its address again), which
 *     is adopted without a request. An
 *     override goes when its entry is no longer active, with no event of
 *     the element: in the microtask after the selection changed, or at once
 *     through the view's `sync()` (a switch of the delivery mode). While an override
 *     asks for a separate billing address the requests and the payment step
 *     treat "same as shipping" as off (`billingFollowsShipping()`); the
 *     shopper's own choice is never rewritten.
 *
 * Events are taken only from the element the host created and only their
 * `detail` is read, as untrusted data: plain objects, strings cut to 500
 * characters, at most three summary lines.
 *
 * `<shipping-extension-host placement="...">` draws the active elements of
 * one placement: `below-method` inside the row of the selected rate (the row
 * passes its carrier and method), `after-methods` under the rate list,
 * `replaces-address` in place of the address editor. It is empty (no box,
 * no margin) while it has nothing to show.
 *
 * Placeholders. The server skeleton prints a node with the boxes of the
 * first render of a kit it can draw (`skeletonNode(<entry id>)` of
 * `shipping-extension-view.ts`, whatever the placement). While the element
 * of an active entry loads, the host draws that node where the element will
 * be; the element takes its place in the update that follows the load (the
 * failure row likewise). A node goes for good once its element is there,
 * its load failed or its entry is not active (the server drew it for the
 * rate the page started with); an entry without a node draws nothing while
 * it loads.
 *
 * Imported, the module starts the controller for the page's entries and
 * installs its view (`shippingExtensionView`): the address step of
 * `<checkout-shipping>` (`renderAddressStep()`), the host under the rates
 * (`renderAfterMethods()`) and the summary lines under the shipping total
 * (`renderSummaries()`).
 */
import { LitElement, html, nothing } from 'lit';
import { property } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { SignalWatcher } from '@lit-labs/signals';
import { Signal } from 'signal-polyfill';

import type {
    AddressSnapshot,
    ShippingContext,
    ShippingExtensionConfig,
    ShippingExtensionValue,
    ShippingMethodSnapshot,
    Unsubscribe,
} from '../../extension-api.js';
import type { ShippingAddressOverride, ShippingExtensionState } from '../extension/address-override.js';
import { billingFollowsShipping, effectiveShippingAddress } from '../extension/address-override.js';
import { fromAddressSnapshot } from '../extension/address-snapshot.js';
import { CALL_TIMEOUTS, callExtension } from '../extension/call.js';
import { createShippingContext } from '../extension/context.js';
import { shippingExtensionsValid } from '../extension/gates.js';
import { loadExtensionElement, type ExtensionElementDescriptor } from '../extension/loader.js';
import { matchesShippingMethod } from '../extension/match-shipping.js';
import { plainMessage } from '../extension/public-error.js';
import { registerRequestFilter } from '../extension/request-filters.js';
import { watchValue } from '../extension/watch.js';
import {
    addressOfSlice,
    cleanSlice,
    DRAFT_TTL_MS,
    OVERRIDE_KEY_PREFIX,
    readDraft,
    restoredShippingExtensions,
    sliceOf,
    type DraftAddressSlice,
} from '../store/drafts.js';
import { isPickupMode, PICKUP_RATE, storePickupEntry } from '../store/delivery-mode-actions.js';
import { flowActions } from '../store/flow-actions.js';
import { getStore } from '../store/index.js';
import { isShippingAddressComplete } from '../store/selectors.js';
import { validationRequests } from '../store/validation-request.js';
import type { Address } from '../types/address.js';
import type { SelectedShippingMethod, ShippingMethod } from '../types/shipping.js';
import { peekCheckoutConfig } from '../bootstrap-config.js';
import { regionIdOf, regionTextOf } from '../utils/address-validation.js';
import { t } from '../utils/i18n.js';
import { cleanSummary, releaseSkeletons, shippingExtensionView, skeletonNode, summaryLines } from './shipping-extension-view.js';
import { kitBuiltin, kitTag } from './kits/builtins.js';
import { replacedAddressCard } from './replaced-address-card.js';

export type ShippingPlacement = ShippingExtensionConfig['slot'];

/** How long the host waits for more values before it asks for a shipping save. */
export const SHIPPING_EXTENSION_SAVE_DELAY_MS = 300;

interface ShippingElement extends HTMLElement {
    context: ShippingContext;
    options: Readonly<Record<string, unknown>>;
    method: ShippingMethodSnapshot | null;
    value: ShippingExtensionValue | null;
    validate?(): boolean | Promise<boolean>;
}

interface Instance {
    /** `<id>|<rate key>`, or `<id>|*` for the one instance of every rate. */
    key: string;
    readonly entry: ShippingExtensionConfig;
    /** `<carrier>:<method>` of the rate it serves (the last one it served when `shared`); '' for an entry without `match`. */
    rateKey: string;
    /** The one instance of every rate the entry matches (its class declares `keepAcrossMethods`). */
    shared: boolean;
    status: 'loading' | 'ready' | 'failed';
    element: ShippingElement | null;
    assignedMethod: string | null;
    assignedValue: ShippingExtensionValue | null | undefined;
}

interface Retained {
    readonly value: ShippingExtensionValue | null;
    /** The rate the value was reported for; null until the entry is first active (a value of the quote or of a draft). */
    readonly rateKey: string | null;
    readonly valid: boolean;
    readonly message: string | null;
    /** The element reported `hyperion-shipping:invalid` and neither `valid` nor `data` since: the value is not sent. */
    readonly refused?: true;
}

let entries: readonly ShippingExtensionConfig[] = [];
const instances = new Map<string, Instance>();
const retained = new Map<string, Retained>();
/** The ids of the entries whose element class declares `keepAcrossMethods`, known once a load found it. */
const keptAcrossMethods = new Set<string>();
const EVERY_RATE = '*';
const PICKUP_RATE_KEY = `${PICKUP_RATE.carrier_code}:${PICKUP_RATE.method_code}`;
/** Bumped whenever an instance changes state: the hosts draw again. */
const revision = new Signal.State(0);
let stops: Unsubscribe[] = [];
let saveTimer: ReturnType<typeof setTimeout> | null = null;
/** A value of this turn asks for its save in a microtask that has not run yet. */
let saveAsked = false;
let lastData = '';
/** The polite status line of the host: the refusal of an optional entry. */
const announcement = new Signal.State('');
/** The entry whose refusal the status line holds. */
let announcedFor: string | null = null;
/** Elements are being asked by a press of Place Order (`validateActive()` running). */
let pressChecks = 0;
/**
 * The wrapper of the address editor while the editor is held: from the
 * moment the focus entered it until the focus left it and no pointer
 * gesture is in progress. An override address that became complete waits
 * for that before the read-only card takes the editor's place.
 */
const editorFocus = new Signal.State<HTMLElement | null>(null);
/** The pointers pressed on the page while the editor is held. */
const pressedPointers = new Set<number>();
/** The page listeners of the held editor are attached. */
let followingPointers = false;
/** The check that lets the editor go, waiting for the next task. */
let editorSettleTimer: ReturnType<typeof setTimeout> | null = null;
/** The override the address step last saw, and whether the address was complete when it arrived. */
let overrideSeen: { readonly extensionId: string; readonly completeOnArrival: boolean } | null = null;
/**
 * The entry whose override the page started with (`store/hydrate.ts`): it is
 * no news, so the status line stays empty for it until an override goes
 * and another one comes.
 */
let overrideOnArrival: string | null = null;

/** Empties the status line when it speaks for the entry `id`. */
function silence(id: string): void {
    if (announcedFor !== id) return;
    announcedFor = null;
    announcement.set('');
}

/**
 * Empties the status line when the entry it speaks for is no longer on
 * screen: not active for the selected rate, or, in pickup mode, drawn by a
 * placement that mode leaves out (only the address step stays). Its
 * refusal would be a stale sentence in browse mode. Reads signals.
 */
function silenceInactive(selected: SelectedShippingMethod | null): void {
    if (announcedFor === null) return;
    const id = announcedFor;
    const entry = entries.find((candidate) => candidate.id === id);
    const drawn = entry !== undefined
        && activeRateKey(entry, selected) !== null
        && (!isPickupMode(getStore()) || entry.slot === 'replaces-address');
    if (!drawn) silence(id);
}

function bump(): void {
    revision.set(revision.get() + 1);
}

function rateKeyOf(method: { readonly carrier_code: string; readonly method_code: string }): string {
    return `${method.carrier_code}:${method.method_code}`;
}

function isUsable(rate: ShippingMethod): boolean {
    return rate.available !== false && Boolean(rate.method_code);
}

/** The rate key an entry serves for the selection; null when it is not active. Reads signals. */
function activeRateKey(entry: ShippingExtensionConfig, selected: SelectedShippingMethod | null): string | null {
    if (!matchesShippingMethod(entry.match, selected)) return null;
    return entry.match === null || entry.match === undefined || selected === null ? '' : rateKeyOf(selected);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
    const proto = Object.getPrototypeOf(value) as unknown;
    return proto === Object.prototype || proto === null;
}

function detached<T>(value: T): T | undefined {
    try {
        return structuredClone(value);
    } catch {
        return undefined;
    }
}

/** A value reported by an element (or emitted by the server), with only what the contract allows; null when it is none. */
export function cleanShippingValue(raw: unknown): ShippingExtensionValue | null {
    if (!isPlainObject(raw)) return null;
    const value: { -readonly [K in keyof ShippingExtensionValue]: ShippingExtensionValue[K] } = {};
    if (isPlainObject(raw.address)) {
        const address = detached(raw.address);
        if (address !== undefined) value.address = address;
    }
    if (isPlainObject(raw.information)) {
        const information = detached(raw.information);
        if (information !== undefined) value.information = information;
    }
    const summary = cleanSummary(raw.summary);
    if (summary !== null) value.summary = summary;
    if (raw.state !== undefined) {
        const state = detached(raw.state);
        if (state !== undefined) value.state = state;
    }
    return value;
}

/** The rate an entry offers itself (`options.rate`, the in-store pickup rate), which no list shows; null otherwise. */
function ownRate(entry: ShippingExtensionConfig, rateKey: string): ShippingMethod | null {
    const rate = entry.options?.rate;
    if (!isPlainObject(rate) || rateKey !== PICKUP_RATE_KEY) return null;
    return rateKeyOf(rate as unknown as ShippingMethod) === rateKey ? rate as unknown as ShippingMethod : null;
}

function methodSnapshot(entry: ShippingExtensionConfig, rateKey: string): ShippingMethodSnapshot | null {
    if (entry.match === null || entry.match === undefined || rateKey === '') return null;
    const rate = getStore().availableShippingMethods.get().find((m) => isUsable(m) && rateKeyOf(m) === rateKey)
        ?? ownRate(entry, rateKey);
    if (!rate) return null;
    const amount = Number(rate.amount ?? 0);
    const base = Number(rate.base_amount ?? amount);
    return Object.freeze({
        carrier_code: rate.carrier_code,
        method_code: rate.method_code ?? '',
        carrier_title: rate.carrier_title ?? '',
        method_title: rate.method_title ?? '',
        amount,
        base_amount: Number.isFinite(base) ? base : amount,
    });
}

function keepsAcrossMethods(entry: ShippingExtensionConfig): boolean {
    return keptAcrossMethods.has(entry.id);
}

/** The key of the instance that serves `rateKey` for the entry. */
function instanceKey(entry: ShippingExtensionConfig, rateKey: string): string {
    return `${entry.id}|${keepsAcrossMethods(entry) ? EVERY_RATE : rateKey}`;
}

/** Whether an element class declares `static keepAcrossMethods = true`; a member that cannot be read counts as absent. */
function declaresKeepAcrossMethods(elementClass: unknown, id: string): boolean {
    try {
        return (elementClass as { keepAcrossMethods?: unknown } | null)?.keepAcrossMethods === true;
    } catch (err) {
        console.error(`[hyperion-checkout] the keepAcrossMethods member of the shipping extension "${id}" could not be read`, err);
        return false;
    }
}

/** The value kept for an entry when it applies to the rate `rateKey`; null otherwise. */
function keptFor(entry: ShippingExtensionConfig, rateKey: string): Retained | null {
    const kept = retained.get(entry.id);
    if (kept === undefined) return null;
    return kept.rateKey === rateKey || kept.rateKey === null || keepsAcrossMethods(entry) ? kept : null;
}

/** The value an instance is to show: the entry's value for its rate, or for every rate. */
function valueFor(instance: Instance): Retained | null {
    const kept = retained.get(instance.entry.id);
    return kept !== undefined && (instance.shared || kept.rateKey === instance.rateKey) ? kept : null;
}

function assign(instance: Instance): void {
    const el = instance.element;
    if (el === null) return;
    const method = methodSnapshot(instance.entry, instance.rateKey);
    const methodKey = JSON.stringify(method);
    const value = valueFor(instance)?.value ?? null;
    // The one element of every rate keeps the method it served while its
    // entry is not active, or while the selected rate is not offered (a
    // refresh on its way): a choice it dropped then would be lost, since
    // the host takes no event from an inactive element.
    const followsMethod = !instance.shared || instance.assignedMethod === null || (method !== null && isActive(instance));
    try {
        if (followsMethod && methodKey !== instance.assignedMethod) {
            instance.assignedMethod = methodKey;
            el.method = method;
        }
        if (value !== instance.assignedValue) {
            instance.assignedValue = value;
            el.value = value;
        }
    } catch (err) {
        console.error(`[hyperion-checkout] the shipping extension "${instance.entry.id}" refused a property`, err);
    }
}

function setRetained(id: string, next: Retained): void {
    retained.set(id, next);
    sync();
}

function scheduleSave(): void {
    if (saveTimer !== null) clearTimeout(saveTimer);
    saveTimer = null;
    // A save that is running carries the previous value: the new one
    // replaces it in the queue now, so its answer cannot open Place Order.
    if (getStore().isSavingShipping.get()) {
        void flowActions().saveShippingAndEstimateTotals();
        return;
    }
    // After the pause only what the quote still misses is sent: a pick
    // reports its value, its validity and its address in one turn, and the
    // estimate the address starts may have carried them already.
    saveTimer = setTimeout(() => {
        saveTimer = null;
        flowActions().flushShippingForm();
    }, SHIPPING_EXTENSION_SAVE_DELAY_MS);
}

function setOverride(next: ShippingAddressOverride | null): void {
    const store = getStore();
    const previous = store.shippingAddressOverride.get();
    if (previous === null && next === null) return;
    const held = effectiveShippingAddress(store);
    const followed = billingFollowsShipping(store);
    store.shippingAddressOverride.set(next);
    const effective = effectiveShippingAddress(store);
    recordOverride(next === null ? null : effective);
    // "Same as shipping" as the requests apply it changed: the billing
    // address goes with the next write, as after a click on the checkbox.
    const billingChanged = billingFollowsShipping(store) !== followed;
    if (billingChanged) flowActions().invalidateBillingSync();
    // The address the checkout already ships to (the point a reloaded page
    // started from): the quote holds it, so the override is adopted without
    // an estimate and without a save. A billing address the change now asks
    // for goes like after a click on the checkbox, when the form holds one.
    if (next !== null && sameDestination(held, effective)) {
        if (billingChanged) void flowActions().syncBillingAddress();
        return;
    }
    void flowActions().estimateShippingNow();
}

/**
 * Two addresses send the parcel to the same place and person: country,
 * region, postcode, city, street, company, name and telephone. The street
 * compares as one whitespace-collapsed string, because the quote may hold
 * it in fewer lines than it was sent in.
 */
function sameDestination(a: Address | null, b: Address | null): boolean {
    if (a === null || b === null) return false;
    const text = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value) : '')
        .replace(/\s+/gu, ' ').trim();
    const street = (address: Address): string => text((address.street ?? []).join(' '));
    // The quote may hold a region id the point did not send (the server
    // resolves a region code into an id): two ids are compared, two texts
    // are compared, one id alone leaves it to the other fields.
    const idA = regionIdOf(a);
    const idB = regionIdOf(b);
    const sameRegion = idA !== '' && idB !== ''
        ? idA === idB
        : idA !== '' || idB !== '' || regionTextOf(a).toUpperCase() === regionTextOf(b).toUpperCase();
    return text(a.country_id).toUpperCase() === text(b.country_id).toUpperCase()
        && sameRegion
        && text(a.postcode).toUpperCase() === text(b.postcode).toUpperCase()
        && text(a.city) === text(b.city)
        && street(a) === street(b)
        && (['company', 'firstname', 'lastname', 'telephone'] as const).every((field) => text(a[field]) === text(b[field]));
}

function isActive(instance: Instance): boolean {
    const rateKey = activeRateKey(instance.entry, getStore().selectedShippingMethod.get());
    return instance.shared ? rateKey !== null : rateKey === instance.rateKey;
}

function listen(instance: Instance, el: ShippingElement): void {
    const id = instance.entry.id;
    const on = (name: string, handle: (detail: unknown) => void): void => {
        el.addEventListener(name, (event) => {
            if (event.target !== el || !isActive(instance)) return;
            try {
                handle((event as CustomEvent<unknown>).detail);
            } catch (err) {
                console.error(`[hyperion-checkout] the ${name} event of the shipping extension "${id}" could not be handled`, err);
            }
        });
    };
    on('hyperion-shipping:data', (detail) => {
        const value = cleanShippingValue(detail);
        if (value === null) return;
        // The same value again (an element that was moved or restored
        // reports what it holds) keeps its validity and needs no save.
        const kept = valueFor(instance);
        if (kept !== null && JSON.stringify(kept.value) === JSON.stringify(value)) return;
        getStore().shippingDirty.set(true);
        silence(id);
        setRetained(id, { value, rateKey: instance.rateKey, valid: false, message: null });
        // The one element of every rate answers a change of `method` while
        // the save of the new rate runs with its previous value: the save
        // that replaces it is asked for once the validity the element
        // reports in the same turn is in, or a required entry would hold it.
        if (instance.shared) {
            saveAsked = true;
            queueMicrotask(() => {
                saveAsked = false;
                scheduleSave();
            });
        } else {
            scheduleSave();
        }
    });
    on('hyperion-shipping:valid', () => {
        silence(id);
        setRetained(id, { value: valueFor(instance)?.value ?? null, rateKey: instance.rateKey, valid: true, message: null });
    });
    on('hyperion-shipping:invalid', (detail) => {
        const message = isPlainObject(detail) ? plainMessage(detail.message) : null;
        const before = valueFor(instance);
        setRetained(id, { value: before?.value ?? null, rateKey: instance.rateKey, valid: false, message, refused: true });
        const repeated = before?.refused === true && before.message === message;
        if (instance.entry.required !== true && pressChecks === 0 && message !== null && !repeated) {
            announcedFor = id;
            announcement.set(message);
        }
        // A required entry now holds its rate: the save running for it is superseded.
        if (instance.entry.required === true && getStore().isSavingShipping.get()) void flowActions().saveShippingAndEstimateTotals();
    });
    on('hyperion-shipping:address-override', (detail) => {
        if (!isPlainObject(detail)) return;
        if (detail.address === null) {
            if (getStore().shippingAddressOverride.get()?.extensionId === id) setOverride(null);
            return;
        }
        if (!isPlainObject(detail.address)) return;
        const address = fromAddressSnapshot(detail.address as unknown as AddressSnapshot);
        if (address.country_id === '') return;
        setOverride({
            extensionId: id,
            address,
            keepContact: detail.keepContact === true,
            separateBilling: detail.separateBilling === true,
        });
    });
    on('hyperion-shipping:rates-refresh', () => {
        // In pickup mode there is no rate list to read again: the totals and
        // the payment methods are.
        if (isPickupMode(getStore())) void flowActions().refreshPaymentInformation();
        else void flowActions().estimateShipping();
    });
}

/**
 * How the element of an entry loads: a kit through its built-in id, any
 * other entry through its module URL. Null when the entry names neither (an
 * unknown kit id, no tag).
 */
function elementSource(entry: ShippingExtensionConfig): ExtensionElementDescriptor | null {
    if (entry.kit !== null && entry.kit !== undefined) {
        const tag = kitTag(entry.kit);
        if (tag === null) {
            console.error(`[hyperion-checkout] the shipping extension "${entry.id}" names an unknown kit "${String(entry.kit)}"`);
            return null;
        }
        return { id: entry.id, tag, moduleUrl: null, builtin: kitBuiltin(entry.kit), internal: true };
    }
    return typeof entry.tag === 'string' && entry.tag !== ''
        ? { id: entry.id, tag: entry.tag, moduleUrl: entry.moduleUrl, builtin: null }
        : null;
}

async function load(instance: Instance): Promise<void> {
    const { entry } = instance;
    instance.status = 'loading';
    bump();
    const source = elementSource(entry);
    const result = source !== null
        ? await loadExtensionElement(source)
        : { state: 'load-failed' as const, elementClass: null };
    if (result.state !== 'ready' || source === null) {
        instance.status = 'failed';
        // The failure row takes the place of the placeholder.
        releaseSkeletons(entry.id);
        bump();
        sync();
        return;
    }
    // Another instance of the entry found the member first and serves every rate now.
    if (keepsAcrossMethods(entry) && !instance.shared) return;
    if (!instance.shared && declaresKeepAcrossMethods(result.elementClass, entry.id)) serveEveryRate(instance);
    try {
        const el = document.createElement(source.tag) as ShippingElement;
        el.context = createShippingContext({ id: entry.id, phrases: entry.phrases ?? {} });
        el.options = Object.freeze({ ...(entry.options ?? {}) });
        instance.element = el;
        assign(instance);
        listen(instance, el);
        instance.status = 'ready';
    } catch (err) {
        console.error(`[hyperion-checkout] the shipping extension "${entry.id}" could not be created`, err);
        instance.element = null;
        instance.status = 'failed';
    }
    // The element (or the failure row) takes the place of the placeholder in the next update of the hosts.
    releaseSkeletons(entry.id);
    bump();
    sync();
}

/**
 * The element class of the entry declares `keepAcrossMethods`: `instance`
 * becomes the one instance of every rate, serving the selected rate, and
 * the other instances of the entry (still loading, or failed) go. A value
 * kept for another rate applies to the selected one from now on, so the
 * save of this rate, which went without it, is asked for again.
 */
function serveEveryRate(instance: Instance): void {
    const { entry } = instance;
    for (const [key, other] of [...instances]) {
        if (other.entry.id === entry.id) instances.delete(key);
    }
    keptAcrossMethods.add(entry.id);
    instance.shared = true;
    instance.key = instanceKey(entry, instance.rateKey);
    instances.set(instance.key, instance);
    const current = activeRateKey(entry, getStore().selectedShippingMethod.get());
    if (current === null) return;
    instance.rateKey = current;
    const kept = retained.get(entry.id);
    if (kept?.value && kept.rateKey !== null && kept.rateKey !== current) {
        getStore().shippingDirty.set(true);
        scheduleSave();
    }
}

function instanceFor(entry: ShippingExtensionConfig, rateKey: string): Instance {
    const key = instanceKey(entry, rateKey);
    let instance = instances.get(key);
    if (instance === undefined) {
        instance = {
            key, entry, rateKey, shared: keepsAcrossMethods(entry),
            status: 'loading', element: null, assignedMethod: null, assignedValue: undefined,
        };
        instances.set(key, instance);
        void load(instance);
    } else if (instance.shared) {
        instance.rateKey = rateKey;
    }
    return instance;
}

/** Bring the store, the gate, the override and the elements in line with the selection. */
function sync(): void {
    const store = getStore();
    const selected = store.selectedShippingMethod.get();
    const state = store.estimateState.get();
    if (state === 'ready' || state === 'empty') {
        const usable = store.availableShippingMethods.get().filter(isUsable);
        const offered = new Set(usable.map(rateKeyOf));
        for (const [id, kept] of [...retained]) {
            // The pickup rate is never listed: the store chosen is kept for
            // the next visit to pickup mode.
            if (kept.rateKey === null || kept.rateKey === '' || kept.rateKey === PICKUP_RATE_KEY) continue;
            const owner = keptAcrossMethods.has(id) ? entries.find((entry) => entry.id === id) : undefined;
            const stale = owner !== undefined
                ? !usable.some((rate) => matchesShippingMethod(owner.match, rate))
                : !offered.has(kept.rateKey);
            if (stale) retained.delete(id);
        }
    }
    silenceInactive(selected);
    const data: Record<string, ShippingExtensionState> = {};
    let gate: string | null = null;
    for (const entry of entries) {
        const rateKey = activeRateKey(entry, selected);
        if (rateKey === null) {
            // The server drew the placeholder for another rate: it goes now and does not come back.
            releaseSkeletons(entry.id);
            continue;
        }
        const kept = retained.get(entry.id);
        if (kept !== undefined && kept.rateKey === null) retained.set(entry.id, { ...kept, rateKey });
        const instance = instanceFor(entry, rateKey);
        const own = valueFor(instance);
        data[entry.id] = { value: own?.value ?? null, valid: own?.valid ?? false, message: own?.message ?? null };
        if (gate === null && entry.required === true) {
            if (instance.status === 'failed') {
                gate = t('Hyperion_Checkout::shipping_extension_failed');
            } else if (own?.valid !== true) {
                gate = own?.message ?? t('Hyperion_Checkout::shipping_extension_incomplete');
            }
        }
    }
    for (const instance of instances.values()) assign(instance);
    const serialized = JSON.stringify(data);
    if (serialized !== lastData) {
        lastData = serialized;
        store.shippingExtensionData.set(Object.freeze(data));
    }
    // The rate held its save while the gate was closed: it goes out now.
    const opened = shippingExtensionsValid.get() !== null && gate === null;
    shippingExtensionsValid.set(gate);
    // A save already scheduled or asked for (a value of this turn) is the
    // one that goes: a second one here would send the same value twice.
    if (opened && saveTimer === null && !saveAsked) flowActions().flushShippingForm();
    const override = store.shippingAddressOverride.get();
    if (override !== null && !(override.extensionId in data)) setOverride(null);
    // In the same turn as the override it follows: the editor the override
    // hid is drawn again on the next render, and it must find the typed
    // address already in the store, not the point it replaced.
    if (store.shippingAddressOverride.get() === null && typedBeforeReload !== null
        && !Object.values(data).some((state) => state.value !== null)) {
        restoreTypedAddress();
    }
}

/**
 * The quote holds the address an extension put in place of the typed one
 * (a pickup point): after a reload the page starts from it as if it were
 * typed, until the element sends its override again and the host adopts
 * it (`setOverride()`). The address the shopper had before (typed, or a
 * saved one) is kept here and put back once no extension with a value is
 * active any more (another rate), so the editor shows it again.
 *
 * While an override is set the host keeps a record next to the draft (same
 * storage, store, quote and lifetime; nothing when drafts are off): the
 * fingerprint of the override's address and the shipping slice the shopper
 * had before it. Every page reloaded on the point rewrites the draft from
 * the point, so the record, not the draft, carries that slice from one
 * reload to the next. The earlier address is put back only when the
 * hydrated address matches the record's fingerprint; an address written
 * elsewhere since (the cart estimator, another tab, an express return) does
 * not match, is kept, and the record goes. So does a record that was put
 * back, or whose address the shopper edited while no override was active.
 */
let typedBeforeReload: Address | null = null;
let hydratedAddress: Address | null = null;

interface OverrideRecord {
    readonly fingerprint: string;
    /** The shipping slice the shopper had before the override; null when none is known. */
    readonly before: DraftAddressSlice | null;
}

function addressFingerprint(address: Address): string {
    return JSON.stringify([
        address.country_id, String(address.postcode ?? '').trim(), String(address.city ?? '').trim(),
        (address.street ?? []).map((line) => String(line).trim()).filter((line) => line !== '').join('\n'),
        String(address.company ?? '').trim(),
    ]);
}

/** The storage key of the override record of the running quote; null when drafts are off or the quote has no key. */
function overrideKey(): string | null {
    const store = getStore();
    const config = peekCheckoutConfig();
    const key = store.isGuest.get() ? store.maskedQuoteId.get() : store.quoteId.get();
    if (config === null || config.hyperion?.persistDrafts === false || key === null || key === '') return null;
    return `${OVERRIDE_KEY_PREFIX}:${config.storeCode}:${String(key)}`;
}

function writeRecord(record: OverrideRecord | null): void {
    const key = overrideKey();
    if (key === null) return;
    try {
        if (record === null) sessionStorage.removeItem(key);
        else sessionStorage.setItem(key, JSON.stringify({ ...record, savedAt: Date.now() }));
    } catch {
        // Storage unavailable (private mode, quota): the earlier address is not put back after a reload.
    }
}

/** The override record of the running quote; null when there is none or it expired (an expired one is removed). */
function readRecord(): OverrideRecord | null {
    const key = overrideKey();
    if (key === null) return null;
    try {
        const raw = JSON.parse(sessionStorage.getItem(key) ?? 'null') as { fingerprint?: unknown; savedAt?: unknown; before?: unknown } | null;
        if (raw === null) return null;
        if (typeof raw.savedAt !== 'number' || Date.now() - raw.savedAt >= DRAFT_TTL_MS || typeof raw.fingerprint !== 'string') {
            sessionStorage.removeItem(key);
            return null;
        }
        return { fingerprint: raw.fingerprint, before: raw.before ? cleanSlice(raw.before) : null };
    } catch {
        return null;
    }
}

/**
 * Record the override whose address is `address`, with the shipping slice
 * the shopper had before it: what the store holds, unless that is the point
 * the page started from (a reloaded page), whose earlier slice is carried
 * over. Null removes the record.
 */
function recordOverride(address: Address | null): void {
    if (address === null) {
        writeRecord(null);
        return;
    }
    const store = getStore();
    const current = store.shippingAddress.get();
    const previous = readRecord();
    const print = current === null ? null : addressFingerprint(current);
    const fromPoint = print === previous?.fingerprint || (hydratedAddress !== null && print === addressFingerprint(hydratedAddress));
    const before = current !== null && !fromPoint
        ? sliceOf(current, store.selectedShippingAddressId.get(), false)
        : typedBeforeReload !== null ? sliceOf(typedBeforeReload, null, false) : previous?.before ?? null;
    writeRecord({ fingerprint: addressFingerprint(address), before });
}

function rememberTypedAddress(): void {
    const store = getStore();
    const config = peekCheckoutConfig();
    const key = store.isGuest.get() ? store.maskedQuoteId.get() : store.quoteId.get();
    const current = store.shippingAddress.get();
    if (config === null || key === null || current === null || !entries.some((entry) => cleanShippingValue(entry.value) !== null)) return;
    const record = readRecord();
    if (record === null) return;
    const print = addressFingerprint(current);
    if (record.fingerprint !== print) {
        writeRecord(null);
        return;
    }
    hydratedAddress = current;
    // The draft still holds the earlier address until a page reloaded on
    // the point rewrites it; then the record has it.
    const slice = readDraft(config.storeCode, String(key))?.shipping;
    const fromDraft = slice ? addressOfSlice(store, slice) : null;
    const typed = fromDraft !== null && addressFingerprint(fromDraft) !== print
        ? fromDraft
        : record.before !== null ? addressOfSlice(store, record.before) : null;
    if (typed === null || typed.country_id === '' || addressFingerprint(typed) === print) return;
    typedBeforeReload = typed;
    writeRecord({ fingerprint: record.fingerprint, before: sliceOf(typed, null, false) });
}

function restoreTypedAddress(): void {
    const store = getStore();
    const typed = typedBeforeReload;
    typedBeforeReload = null;
    writeRecord(null);
    // An edit of the shopper since the reload wins.
    if (typed === null || store.shippingAddress.get() !== hydratedAddress) return;
    store.shippingAddress.set(typed);
    store.selectedShippingAddressId.set(typed.id ?? null);
    void flowActions().estimateShippingNow();
}

/**
 * A required entry active for `selected` has no valid value for that rate
 * (nothing chosen yet, or its element could not be loaded): the shipping
 * save of the rate is held. Synchronous, for the selection of the moment.
 */
function holdsSave(selected: SelectedShippingMethod | null): boolean {
    return entries.some((entry) => {
        if (entry.required !== true) return false;
        const rateKey = activeRateKey(entry, selected);
        if (rateKey === null) return false;
        return keptFor(entry, rateKey)?.valid !== true;
    });
}

/**
 * The values of the active entries, lowest `sortOrder` first. A value its
 * element called invalid (a draft the element refuses) is left out until
 * the element reports a new value or its validity.
 */
function activeValues(): { id: string; value: ShippingExtensionValue }[] {
    const selected = getStore().selectedShippingMethod.get();
    const out: { id: string; value: ShippingExtensionValue }[] = [];
    for (const entry of entries) {
        const rateKey = activeRateKey(entry, selected);
        if (rateKey === null) continue;
        const kept = keptFor(entry, rateKey);
        if (kept?.value && kept.refused !== true) out.push({ id: entry.id, value: kept.value });
    }
    return out;
}

function mergeInto(
    target: Record<string, unknown>,
    source: Readonly<Record<string, unknown>>,
    owners: Map<string, string>,
    id: string,
    where: string
): void {
    const bag = isPlainObject(target.extension_attributes) ? target.extension_attributes : {};
    for (const [key, value] of Object.entries(source)) {
        const owner = owners.get(key);
        if (owner !== undefined && owner !== id) {
            console.error(`[hyperion-checkout] the shipping extensions "${owner}" and "${id}" both set ${where}.${key}; "${id}" wins (higher sort order)`);
        }
        owners.set(key, id);
        bag[key] = value;
    }
    target.extension_attributes = bag;
}

/**
 * The shipping-information body with the values of the active entries.
 * While the order is delivered on a page that offers in-store pickup, the
 * shipping address names no store, explicitly (`pickup_location_code` empty):
 * core merges the posted address into the quote address
 * (`Quote::setShippingAddress()`), so an address without the key would keep
 * the store of an earlier pickup on a delivered quote.
 */
export function applyShippingExtensionValues<T extends { addressInformation: Record<string, unknown> }>(payload: T): T {
    const information = payload.addressInformation;
    const shipping = isPlainObject(information.shipping_address) ? information.shipping_address : null;
    const addressOwners = new Map<string, string>();
    const informationOwners = new Map<string, string>();
    for (const { id, value } of activeValues()) {
        if (value.address && shipping !== null) {
            mergeInto(shipping, value.address, addressOwners, id, 'shipping_address.extension_attributes');
        }
        if (value.information) {
            mergeInto(information, value.information, informationOwners, id, 'addressInformation.extension_attributes');
        }
    }
    if (shipping !== null && !isPickupMode(getStore()) && storePickupEntry() !== null) {
        const bag = isPlainObject(shipping.extension_attributes) ? shipping.extension_attributes : {};
        if (!('pickup_location_code' in bag)) shipping.extension_attributes = { ...bag, pickup_location_code: '' };
    }
    return payload;
}

/**
 * Set when `validateForOrder()` asked the elements: the reveal of the
 * blocked order that follows (one more validation request) asks no second
 * time on the same press.
 */
let validatedForOrder = false;

/** `validate()` of the active elements of the selected rate; false when one answered false, threw or timed out. */
function validateActive(): Promise<boolean> {
    pressChecks += 1;
    return askActive().finally(() => {
        pressChecks -= 1;
    });
}

function askActive(): Promise<boolean> {
    const answers: Array<Promise<boolean>> = [];
    for (const instance of instances.values()) {
        const el = instance.element;
        if (el === null || !isActive(instance)) continue;
        if (typeof el.validate !== 'function') continue;
        const id = instance.entry.id;
        answers.push(callExtension(`the shipping extension "${id}"`, () => el.validate?.() ?? true, CALL_TIMEOUTS.validate).then(
            (ok) => {
                const kept = valueFor(instance);
                setRetained(id, {
                    value: kept?.value ?? null,
                    rateKey: instance.rateKey,
                    valid: ok === true,
                    message: ok === true ? null : kept?.message ?? null,
                    ...(ok !== true && kept?.refused === true ? { refused: true as const } : {}),
                });
                return ok === true;
            },
            () => {
                const kept = valueFor(instance);
                setRetained(id, {
                    value: kept?.value ?? null,
                    rateKey: instance.rateKey,
                    valid: false,
                    message: kept?.message ?? null,
                    ...(kept?.refused === true ? { refused: true as const } : {}),
                });
                return false;
            }
        ));
    }
    return Promise.all(answers).then((all) => all.every(Boolean));
}

/** The step of the order pipeline: the active elements asked once per attempt. */
async function validateForOrder(): Promise<boolean> {
    validatedForOrder = false;
    const ok = await validateActive();
    // The reveal of a press the order step blocked (by these elements or
    // by anything after them) asks no second time.
    validatedForOrder = true;
    return ok;
}

/** A validation request of a blocked press; skipped right after the order step asked. */
function onValidationRequest(): void {
    if (validatedForOrder) {
        validatedForOrder = false;
        return;
    }
    void validateActive();
}

/**
 * The value of the entry `id` goes to null: its element is given
 * `value = null` and the entry is no longer valid until it reports again.
 */
function clearValue(id: string): void {
    const kept = retained.get(id);
    if (kept === undefined || kept.value === null) return;
    setRetained(id, { value: null, rateKey: kept.rateKey, valid: false, message: null });
}

/** Retry the load of an entry that could not be loaded. */
function retry(instance: Instance): void {
    if (instance.status === 'failed') void load(instance);
}

/**
 * Start the controller for the entries of the page; a second call does
 * nothing. The values the quote holds count as complete (the server
 * accepted them); those of a draft wait for the element.
 */
export function startShippingExtensions(list: readonly ShippingExtensionConfig[]): void {
    if (stops.length > 0 || list.length === 0) return;
    entries = list
        .filter((entry) => entry !== null && typeof entry === 'object' && typeof entry.id === 'string' && entry.id !== '')
        .map((entry, index) => ({ entry, index }))
        .sort((a, b) => (Number(a.entry.sortOrder) || 0) - (Number(b.entry.sortOrder) || 0) || a.index - b.index)
        .map(({ entry }) => entry);
    const restored = restoredShippingExtensions.get();
    for (const entry of entries) {
        const server = cleanShippingValue(entry.value);
        const draft = server === null ? cleanShippingValue(restored[entry.id]) : null;
        if (server !== null) retained.set(entry.id, { value: server, rateKey: null, valid: true, message: null });
        else if (draft !== null) retained.set(entry.id, { value: draft, rateKey: null, valid: false, message: null });
    }
    rememberTypedAddress();
    const store = getStore();
    overrideOnArrival = store.shippingAddressOverride.get()?.extensionId ?? null;
    stops = [
        registerRequestFilter('shippingInformation', (payload) => applyShippingExtensionValues(payload), {
            owner: 'shipping-extensions',
            first: true,
        }),
        watchValue(() => [
            store.selectedShippingMethod.get(),
            store.availableShippingMethods.get(),
            store.estimateState.get(),
            store.shippingAddressOverride.get(),
        ], () => sync()),
        watchValue(() => validationRequests.get(), onValidationRequest),
    ];
    sync();
}

export function resetShippingExtensionsForTests(): void {
    for (const stop of stops) stop();
    stops = [];
    entries = [];
    instances.clear();
    retained.clear();
    keptAcrossMethods.clear();
    lastData = '';
    announcement.set('');
    announcedFor = null;
    pressChecks = 0;
    stopFollowingPointers();
    editorFocus.set(null);
    overrideSeen = null;
    overrideOnArrival = null;
    validatedForOrder = false;
    typedBeforeReload = null;
    hydratedAddress = null;
    shippingExtensionView.set(null);
    releaseSkeletons();
    if (saveTimer !== null) clearTimeout(saveTimer);
    saveTimer = null;
    saveAsked = false;
    bump();
}

/*
 * The editor is held from the first focus inside it, and let go only when
 * the focus is outside AND no pointer is pressed on the page. A mouse moves
 * the focus at the press: letting the tall editor go then would pull the
 * controls below it up under the pointer before the release, and the click
 * would land elsewhere or nowhere. So while the editor is held, the page
 * listens to pointer gestures (capture phase, attached only while held):
 * a press marks the pointer, its release or its cancel unmarks it, and the
 * check runs one task later, after the `click` the release dispatched. A
 * release the page never saw (the button let go over another window, a
 * context menu that took the release) ends with the next move of that
 * pointer without a pressed button. A touch scroll ends in `pointercancel`
 * and keeps the editor while the field it started in keeps the focus.
 */
const POINTER_OPTIONS: AddEventListenerOptions = { capture: true, passive: true };

function onPagePointerDown(event: PointerEvent): void {
    pressedPointers.add(event.pointerId);
}

function onPagePointerEnd(event: PointerEvent): void {
    if (pressedPointers.delete(event.pointerId) && pressedPointers.size === 0) settleEditorSoon();
}

function onPagePointerMove(event: PointerEvent): void {
    if (event.buttons === 0 && pressedPointers.delete(event.pointerId) && pressedPointers.size === 0) settleEditorSoon();
}

/** The focus went somewhere on the page without leaving a control of the editor first (it was already out with the window). */
function onPageFocusIn(event: FocusEvent): void {
    const wrapper = editorFocus.get();
    if (wrapper !== null && !(event.target instanceof Node && wrapper.contains(event.target))) settleEditorSoon();
}

function followPointers(): void {
    if (followingPointers) return;
    followingPointers = true;
    document.addEventListener('pointerdown', onPagePointerDown, POINTER_OPTIONS);
    document.addEventListener('pointerup', onPagePointerEnd, POINTER_OPTIONS);
    document.addEventListener('pointercancel', onPagePointerEnd, POINTER_OPTIONS);
    document.addEventListener('pointermove', onPagePointerMove, POINTER_OPTIONS);
    document.addEventListener('focusin', onPageFocusIn, true);
}

/** Detaches the page listeners and forgets the pressed pointers and the pending check. Writes no signal. */
function stopFollowingPointers(): void {
    if (editorSettleTimer !== null) clearTimeout(editorSettleTimer);
    editorSettleTimer = null;
    pressedPointers.clear();
    if (!followingPointers) return;
    followingPointers = false;
    document.removeEventListener('pointerdown', onPagePointerDown, true);
    document.removeEventListener('pointerup', onPagePointerEnd, true);
    document.removeEventListener('pointercancel', onPagePointerEnd, true);
    document.removeEventListener('pointermove', onPagePointerMove, true);
    document.removeEventListener('focusin', onPageFocusIn, true);
}

/** Runs the check that may let the editor go in the next task. */
function settleEditorSoon(): void {
    if (editorSettleTimer !== null) clearTimeout(editorSettleTimer);
    editorSettleTimer = setTimeout(settleEditor, 0);
}

/**
 * Lets the editor go when nothing holds it any more: no pointer pressed,
 * and the focus outside it (a window that lost the focus with the cursor
 * in a field keeps it). A wrapper no longer in the page holds nothing.
 */
function settleEditor(): void {
    editorSettleTimer = null;
    const wrapper = editorFocus.get();
    if (wrapper === null) return;
    if (wrapper.isConnected && (pressedPointers.size > 0 || wrapper.contains(document.activeElement))) return;
    stopFollowingPointers();
    editorFocus.set(null);
}

function onEditorFocusIn(event: FocusEvent): void {
    editorFocus.set(event.currentTarget as HTMLElement);
    followPointers();
}

/** The focus left a control of the editor. Another control of it keeps the editor; otherwise the check runs once the focus settled. */
function onEditorFocusOut(event: FocusEvent): void {
    const wrapper = event.currentTarget as HTMLElement;
    const next = event.relatedTarget;
    if (next instanceof Node && wrapper.contains(next)) return;
    settleEditorSoon();
}

/**
 * The step of the checkout left the page: the page listeners go at once.
 * The signal is reset in a microtask, outside any render that removed the
 * step, unless the editor is back in the page by then (the step was moved).
 */
function onAddressStepDisconnected(): void {
    stopFollowingPointers();
    queueMicrotask(() => {
        const wrapper = editorFocus.get();
        if (wrapper !== null && !wrapper.isConnected) editorFocus.set(null);
    });
}

/** The editor is held (see `settleEditor()`), not only focused: a render in the middle of a pointer gesture keeps it. Reads a signal. */
function editorHeld(): boolean {
    const wrapper = editorFocus.get();
    return wrapper !== null && wrapper.isConnected;
}

/**
 * The address step of `<checkout-shipping>` around its `editor`: the host of
 * an active `replaces-address` entry takes the place of the editor; an
 * address an extension put in place of the typed one is shown read only
 * once it is complete (until then the editor stays, for the name and the
 * telephone the override may keep from the typed address). The card never
 * takes the editor's place under the focus: while the shopper is in the
 * editor (typing the last missing field) it waits until the focus left it
 * and the pointer that may have moved the focus was released, unless the
 * address was complete already when the override arrived. The
 * editor sits in a wrapper without a box of its own (`contents`) that
 * follows the focus. One status line announces the replacement, a second
 * one the refusal of an optional entry. Reads signals.
 */
export function renderAddressStep(editor: unknown): unknown {
    const store = getStore();
    const selected = store.selectedShippingMethod.get();
    const override = store.shippingAddressOverride.get();
    const effective = effectiveShippingAddress(store);
    const complete = override !== null && isShippingAddressComplete(store, effective);
    if (override === null) {
        overrideSeen = null;
        overrideOnArrival = null;
    } else if (overrideSeen?.extensionId !== override.extensionId) {
        overrideSeen = { extensionId: override.extensionId, completeOnArrival: complete };
    }
    let shown = html`<div class="contents" data-shipping-address-editor
                          @focusin=${onEditorFocusIn}
                          @focusout=${onEditorFocusOut}>${editor}</div>`;
    if (entries.some((entry) => entry.slot === 'replaces-address' && activeRateKey(entry, selected) !== null)) {
        shown = html`<shipping-extension-host placement="replaces-address"></shipping-extension-host>`;
    } else if (complete && (overrideSeen?.completeOnArrival === true || !editorHeld())) {
        shown = replacedAddressCard(effective);
    }
    return html`
        ${shown}
        <p class="sr-only" role="status" data-shipping-address-status>${override !== null && override.extensionId !== overrideOnArrival
            ? t('Hyperion_Checkout::shipping_address_replaced')
            : ''}</p>
        <p class="sr-only" role="status" data-shipping-extension-status>${announcement.get()}</p>
    `;
}

/** The host under the rate list, when an entry draws there. */
export function renderAfterMethods(): unknown {
    return entries.some((entry) => entry.slot === 'after-methods')
        ? html`<shipping-extension-host placement="after-methods"></shipping-extension-host>`
        : nothing;
}

/**
 * What the active extensions say about the delivery (a parcel locker, a
 * pickup point), for the shipping row of `<summary-totals>`: plain text,
 * three lines at most. Nothing without one. Reads signals.
 */
export function renderSummaries(): unknown {
    return summaryLines(Object.values(getStore().shippingExtensionData.get()).map(({ value }) => value?.summary));
}

interface Shown {
    readonly key: string;
    readonly instance: Instance;
    /** The server's placeholder of the entry, drawn while its element loads. */
    readonly placeholder: HTMLElement | null;
}

export class ShippingExtensionHost extends SignalWatcher(LitElement) {
    @property({ type: String, reflect: true }) public placement: ShippingPlacement = 'after-methods';
    /** `below-method`: the rate of the row the host is in. */
    @property({ type: String }) public carrier = '';
    @property({ type: String }) public method = '';

    public override createRenderRoot(): HTMLElement { return this; }

    private _shown(): Shown[] {
        revision.get();
        const selected = getStore().selectedShippingMethod.get();
        if (this.placement === 'below-method'
            && (selected === null || selected.carrier_code !== this.carrier || selected.method_code !== this.method)) {
            return [];
        }
        const shown: Shown[] = [];
        for (const entry of entries) {
            if (entry.slot !== this.placement) continue;
            const rateKey = activeRateKey(entry, selected);
            if (rateKey === null) continue;
            const instance = instances.get(instanceKey(entry, rateKey));
            if (instance === undefined) continue;
            const placeholder = instance.status === 'loading' ? skeletonNode(entry.id) : null;
            if (instance.status === 'loading' && placeholder === null) continue;
            shown.push({ key: instance.key, instance, placeholder });
        }
        return shown;
    }

    public override render(): unknown {
        const shown = this._shown();
        if (shown.length === 0) return nothing;
        const spacing = this.placement === 'below-method' ? 'mt-2' : this.placement === 'after-methods' ? 'mt-4' : '';
        // An element is drawn in the update that follows its load, and renders
        // in a microtask once connected: the placeholder leaves in the same
        // turn, before the browser paints a frame.
        // 20px between two extensions: the label of the next one reads as its
        // own field, not as a line of the control above it.
        return html`
            <div class="space-y-5 ${spacing}" data-shipping-extensions=${this.placement}>
                ${repeat(shown, (item) => item.key, ({ instance, placeholder }) => placeholder !== null
                    ? html`${placeholder}`
                    : instance.status === 'ready' && instance.element !== null
                    ? html`${instance.element}`
                    : html`
                          <div class="flex flex-wrap items-center gap-3 text-sm text-danger" data-shipping-extension-failed=${instance.entry.id}>
                              <span>${t('Hyperion_Checkout::shipping_extension_failed')}</span>
                              ${instance.entry.required === true
                                  ? html`<button type="button"
                                                 class="inline-flex min-h-6 items-center font-medium text-accent hover:underline"
                                                 @click=${(): void => retry(instance)}>${t('Hyperion_Checkout::retry')}</button>`
                                  : nothing}
                          </div>
                      `)}
            </div>
        `;
    }
}

if (!customElements.get('shipping-extension-host')) {
    customElements.define('shipping-extension-host', ShippingExtensionHost);
}

declare global {
    interface HTMLElementTagNameMap { 'shipping-extension-host': ShippingExtensionHost; }
}

/** Start the controller for `list` and install the view; nothing for an empty list. */
export function installShippingExtensions(list: readonly ShippingExtensionConfig[]): void {
    if (list.length === 0) return;
    startShippingExtensions(list);
    shippingExtensionView.set({
        address: renderAddressStep,
        afterMethods: renderAfterMethods,
        summary: renderSummaries,
        holdsSave,
        validate: validateForOrder,
        sync,
        clearValue,
        disconnected: onAddressStepDisconnected,
    });
    // Saves held until the chunk arrived go out now when nothing holds them.
    flowActions().flushShippingForm();
}

installShippingExtensions(peekCheckoutConfig()?.hyperion?.shippingExtensions ?? []);
