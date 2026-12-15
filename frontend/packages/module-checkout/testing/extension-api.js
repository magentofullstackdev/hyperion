// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// @ts-check

/**
 * A mock `CheckoutExtensionApi`: what the default export of a module of the
 * generic pool receives. It implements the whole interface and records what
 * the module asked for, so a test can call `register(api)` and then look at
 * `api.slots`, `api.filters` and `api.gates`, run the filters on a payload
 * (`api.runFilter()`), or evaluate the gates on a snapshot
 * (`api.evaluateGates()`).
 *
 * Like the checkout, it refuses a slot name outside the public list, a tag
 * that is not a custom element name, a filter of an unknown request, and a
 * function where one is required: the refusal is thrown and kept in
 * `problems`.
 */
import { API_VERSION, createMockCheckoutContext, createSnapshot, isPlainObject } from './context.js';

/** @typedef {import('../extension-api.js').CheckoutSlotName} CheckoutSlotName */
/** @typedef {import('../extension-api.js').CheckoutSnapshot} CheckoutSnapshot */
/** @typedef {import('../extension-api.js').RequestFilters} RequestFilters */

/** Every name of `CheckoutSlotName`. */
export const CHECKOUT_SLOT_NAMES = Object.freeze([
    'after-email',
    'after-shipping-address',
    'after-shipping-methods',
    'before-payment-methods',
    'after-agreements',
    'before-place-order',
    'summary-after-totals',
]);

/** The request names of `RequestFilters`. */
export const REQUEST_FILTER_NAMES = Object.freeze(['shippingInformation', 'paymentInformation', 'billingAddress']);

const TAG_PATTERN = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/;

/**
 * @param {unknown} value
 * @returns {unknown}
 */
function deepCopy(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

/**
 * @param {unknown} value
 * @returns {Readonly<Record<string, unknown>>}
 */
function frozenOptions(value) {
    const copy = isPlainObject(value) ? /** @type {Record<string, unknown>} */ (deepCopy(value)) : {};
    /** @param {unknown} node */
    const freeze = (node) => {
        if (node !== null && typeof node === 'object') {
            Object.values(node).forEach(freeze);
            Object.freeze(node);
        }
    };
    freeze(copy);
    return copy;
}

/**
 * @typedef {object} RecordedSlot
 * @property {CheckoutSlotName} slot
 * @property {string} tag
 * @property {number} sortOrder
 * @property {boolean} active  false once its unsubscribe ran
 */

/**
 * @typedef {object} RecordedFilter
 * @property {keyof RequestFilters} name
 * @property {(payload: any, snapshot: CheckoutSnapshot) => any} fn
 * @property {boolean} active
 */

/**
 * @typedef {object} RecordedGate
 * @property {(snapshot: CheckoutSnapshot) => string | null} fn
 * @property {number} refreshes  how many times `refresh()` was called
 * @property {boolean} active  false once `remove()` ran
 */

/**
 * A mock `CheckoutExtensionApi`.
 *
 * @param {{ name?: string; options?: Record<string, unknown>; context?: any;
 *   snapshot?: Record<string, unknown> }} [overrides]
 */
export function createMockExtensionApi(overrides = {}) {
    const name = overrides.name ?? 'test-extension';
    const options = frozenOptions(overrides.options ?? {});
    const context = overrides.context ?? createMockCheckoutContext({ snapshot: overrides.snapshot ?? {} });
    /** @type {RecordedSlot[]} */
    const slots = [];
    /** @type {RecordedFilter[]} */
    const filters = [];
    /** @type {RecordedGate[]} */
    const gates = [];
    /** @type {string[]} */
    const problems = [];

    /** @param {string} message */
    const refuse = (message) => {
        problems.push(message);
        return new Error(message);
    };

    const api = {
        apiVersion: API_VERSION,
        name,
        options,
        context,
        /**
         * @param {CheckoutSlotName} slot
         * @param {string} tag
         * @param {{ sortOrder?: number }} [config]
         */
        registerSlot(slot, tag, config = {}) {
            if (!CHECKOUT_SLOT_NAMES.includes(slot)) throw refuse(`registerSlot(): "${String(slot)}" is not a checkout slot`);
            if (typeof tag !== 'string' || !TAG_PATTERN.test(tag)) throw refuse(`registerSlot(): "${String(tag)}" is not a custom element name`);
            const sortOrder = typeof config?.sortOrder === 'number' && Number.isFinite(config.sortOrder) ? config.sortOrder : 0;
            /** @type {RecordedSlot} */
            const entry = { slot, tag, sortOrder, active: true };
            slots.push(entry);
            return () => {
                entry.active = false;
            };
        },
        /**
         * @template {keyof RequestFilters} K
         * @param {K} filterName
         * @param {(payload: RequestFilters[K], snapshot: CheckoutSnapshot) => RequestFilters[K]} fn
         */
        filter(filterName, fn) {
            if (!REQUEST_FILTER_NAMES.includes(filterName)) throw refuse(`filter(): "${String(filterName)}" is not a request the checkout filters`);
            if (typeof fn !== 'function') throw refuse('filter(): the filter must be a function');
            /** @type {RecordedFilter} */
            const entry = { name: filterName, fn, active: true };
            filters.push(entry);
            return () => {
                entry.active = false;
            };
        },
        /** @param {(snapshot: CheckoutSnapshot) => string | null} fn */
        registerGate(fn) {
            if (typeof fn !== 'function') throw refuse('registerGate(): the gate must be a function');
            /** @type {RecordedGate} */
            const entry = { fn, refreshes: 0, active: true };
            gates.push(entry);
            return Object.freeze({
                refresh() {
                    entry.refreshes += 1;
                },
                remove() {
                    entry.active = false;
                },
            });
        },
    };

    const controls = {
        slots,
        filters,
        gates,
        problems,
        /** The tags registered for `slot` that are still active, by sort order. */
        tagsOf(/** @type {CheckoutSlotName} */ slot) {
            return slots
                .filter((entry) => entry.active && entry.slot === slot)
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((entry) => entry.tag);
        },
        /**
         * Run the active filters of `filterName` on a deep copy of `payload`, in
         * the order they were registered, like the checkout before a request.
         *
         * @template {keyof RequestFilters} K
         * @param {K} filterName
         * @param {RequestFilters[K]} payload
         * @param {CheckoutSnapshot} [snapshot]
         * @returns {RequestFilters[K]}
         */
        runFilter(filterName, payload, snapshot = context.snapshot?.() ?? createSnapshot()) {
            let current = /** @type {RequestFilters[K]} */ (deepCopy(payload));
            for (const entry of filters) {
                if (!entry.active || entry.name !== filterName) continue;
                const next = entry.fn(/** @type {RequestFilters[K]} */ (deepCopy(current)), snapshot);
                if (!isPlainObject(next)) throw refuse(`the ${filterName} filter must return the payload object`);
                current = /** @type {RequestFilters[K]} */ (next);
            }
            return current;
        },
        /**
         * The reasons the active gates give on `snapshot` (null for an open gate),
         * in the order they were registered.
         *
         * @param {CheckoutSnapshot} [snapshot]
         * @returns {(string | null)[]}
         */
        evaluateGates(snapshot = context.snapshot?.() ?? createSnapshot()) {
            return gates.filter((entry) => entry.active).map((entry) => {
                const reason = entry.fn(snapshot);
                return typeof reason === 'string' && reason.trim() !== '' ? reason : null;
            });
        },
    };
    return Object.assign(api, controls);
}
