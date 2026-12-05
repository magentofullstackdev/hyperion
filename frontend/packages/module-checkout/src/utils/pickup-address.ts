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
 * the last name. A missing telephone falls back to the store's.
 */
import type { NameOnAddress, PickupAddress, StorePickupContact, StorePickupLocation } from '../types/pickup.js';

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

/** Whether the collector is named: first and last name; the telephone may fall back to the store's. */
export function isContactComplete(contact: StorePickupContact): boolean {
    return contact.firstname.trim() !== '' && contact.lastname.trim() !== '';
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
