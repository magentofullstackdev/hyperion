// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The shipping address of an in-store pickup order.
 *
 * Core compares the quote's shipping address with the pickup location when
 * the order is placed (street lines joined with a newline, city, postcode,
 * country and region), so every place field is the location's own value,
 * unchanged: the street is ONE line holding the location's string byte for
 * byte, never trimmed or split. Name and telephone are not compared: they
 * are the collector's, or in `store` mode the store's name with "Store" as
 * the last name. A missing telephone falls back to the store's; what the
 * address still needs is `missingPickupFields()`.
 */
import type { AddressSnapshot } from '../../extension-api.js';
import { fromAddressSnapshot } from '../extension/address-snapshot.js';
import type { NameOnAddress, PickupAddress, StorePickupContact, StorePickupLocation } from '../types/pickup.js';
import { missingReplacementFields } from './address-validation.js';

export function toPickupAddress(
    location: StorePickupLocation,
    contact: StorePickupContact,
    nameOnAddress: NameOnAddress,
): PickupAddress {
    return {
        firstname: nameOnAddress === 'store' ? location.name : contact.firstname,
        lastname: nameOnAddress === 'store' ? 'Store' : contact.lastname,
        telephone: contact.telephone || location.phone || '',
        street: [location.street],
        city: location.city,
        postcode: location.postcode,
        country_id: location.country_id,
        region_id: location.region_id ?? undefined,
        region: location.region ?? undefined,
        save_in_address_book: false,
    };
}

/**
 * The fields the address of a pickup at `location` still needs, by field
 * name: the checkout's own completeness of an address put in place of the
 * typed one (`missingReplacementFields()`), applied to the very address the
 * kit sends, read the way the shipping extension host reads it
 * (`fromAddressSnapshot()`), so the kit and the checkout always agree.
 * Reads signals.
 */
export function missingPickupFields(
    location: StorePickupLocation,
    contact: StorePickupContact,
    nameOnAddress: NameOnAddress,
): readonly string[] {
    const sent = toPickupAddress(location, contact, nameOnAddress) as unknown as AddressSnapshot;
    return missingReplacementFields(fromAddressSnapshot(sent));
}

/**
 * Whether the collector must give a telephone for a pickup at `location`:
 * the store requires one on the address and the location has none to fall
 * back to. Reads signals.
 */
export function needsCollectorTelephone(location: StorePickupLocation, nameOnAddress: NameOnAddress): boolean {
    return missingPickupFields(location, { firstname: '', lastname: '', telephone: '' }, nameOnAddress).includes('telephone');
}

/** The summary lines of a location: name, street (its lines joined), "postcode city"; the empty ones left out. */
export function pickupSummaryLines(location: StorePickupLocation): string[] {
    const street = location.street
        .split(/\r\n|\r|\n/)
        .map((line) => line.trim())
        .filter((line) => line !== '')
        .join(', ');
    return [location.name.trim(), street, `${location.postcode} ${location.city}`.trim()]
        .filter((line) => line !== '');
}
