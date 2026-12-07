// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The address override a page starts with.
 *
 * A quote that ships to a pickup point the `pickup-points` kit put in place
 * of the typed address (option `overrideAddress`) holds the point as its
 * shipping address, and the value the server emits for the entry restores
 * the point. The page then starts on the override's terms before the kit's
 * chunk is there: the address step shows the read-only card and the
 * billing step follows `separateBilling`, as the server skeleton draws them
 * (`ViewModel\CheckoutSkeleton::getReplacedAddressCard()`, the same rule):
 *
 *   - the first entry, in the host's order (`sortOrder`, then the list),
 *     with the kit `pickup-points`, `options.overrideAddress` true and a
 *     `match` that fits the rate the page starts with;
 *   - its value holds `state.point.address` with a country;
 *   - the shipping address is the one the quote holds, typed or put in
 *     place by an extension (no address book id), which the caller checks.
 *
 * The override's address is the quote's, without the address book flag.
 * The kit sends its own override when it restores the point, and the
 * shipping extension host adopts it without a request (`setOverride()`).
 */
import type { ShippingExtensionConfig } from '../../extension-api.js';
import type { Address } from '../types/address.js';
import type { SelectedShippingMethod } from '../types/shipping.js';
import type { ShippingAddressOverride } from './address-override.js';
import { fromAddressSnapshot, toAddressSnapshot } from './address-snapshot.js';
import { matchesShippingMethod } from './match-shipping.js';

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** `state.point.address` of a value holds a country. */
function restoresPointAddress(value: unknown): boolean {
    const state = isRecord(value) ? value.state : null;
    const point = isRecord(state) ? state.point : null;
    const address = isRecord(point) ? point.address : null;
    return isRecord(address) && typeof address.country_id === 'string' && address.country_id.trim() !== '';
}

/** The override the page starts with for the quote's shipping address `address`; null when none. */
export function restoredOverride(
    entries: readonly ShippingExtensionConfig[] | null | undefined,
    selected: SelectedShippingMethod | null,
    address: Address | null,
): ShippingAddressOverride | null {
    if (!Array.isArray(entries) || selected === null || address === null) return null;
    const entry = entries
        .filter((candidate) => isRecord(candidate) && typeof candidate.id === 'string' && candidate.id !== '')
        .map((candidate, index) => ({ candidate, index }))
        .sort((a, b) => (Number(a.candidate.sortOrder) || 0) - (Number(b.candidate.sortOrder) || 0) || a.index - b.index)
        .map(({ candidate }) => candidate)
        .find((candidate) => candidate.kit === 'pickup-points'
            && isRecord(candidate.options) && candidate.options.overrideAddress === true
            && isRecord(candidate.match) && matchesShippingMethod(candidate.match, selected)
            && restoresPointAddress(candidate.value));
    const snapshot = toAddressSnapshot(address);
    if (entry === undefined || snapshot === null) return null;
    return {
        extensionId: entry.id,
        address: fromAddressSnapshot(snapshot),
        keepContact: true,
        separateBilling: isRecord(entry.options) && entry.options.separateBilling === true,
    };
}
