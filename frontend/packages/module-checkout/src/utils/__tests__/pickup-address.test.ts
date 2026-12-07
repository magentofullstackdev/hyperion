// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, describe, expect, it } from 'vitest';

import { setCheckoutConfig } from '../../bootstrap-config.js';
import type { CheckoutConfig } from '../../types/config.js';
import type { StorePickupContact, StorePickupLocation } from '../../types/pickup.js';
import { missingPickupFields, needsCollectorTelephone, pickupSummaryLines, toPickupAddress } from '../pickup-address.js';

const MILANO: StorePickupLocation = {
    pickup_location_code: 'store_milano',
    name: 'Store Milano',
    street: 'Via Dante 7, scala B ',
    city: 'Milano',
    postcode: '20121',
    country_id: 'IT',
    region_id: 739,
    region: 'Milano',
    phone: '02 0000000',
};

const ANNA: StorePickupContact = { firstname: 'Anna', lastname: 'Rossi', telephone: '0212345678' };

describe('toPickupAddress', () => {
    it('ships to the location: one street line equal to the location street byte for byte', () => {
        const address = toPickupAddress(MILANO, ANNA, 'collector');
        expect(address.street).toEqual(['Via Dante 7, scala B ']);
        expect(address.street).toHaveLength(1);
        const multiline: StorePickupLocation = { ...MILANO, street: 'Via Dante 7\nPiano 2' };
        expect(toPickupAddress(multiline, ANNA, 'collector').street).toEqual(['Via Dante 7\nPiano 2']);
    });

    it('takes country, region, city and postcode from the location, never from the shopper', () => {
        const address = toPickupAddress(MILANO, ANNA, 'collector');
        expect(address).toEqual({
            firstname: 'Anna',
            lastname: 'Rossi',
            telephone: '0212345678',
            street: ['Via Dante 7, scala B '],
            city: 'Milano',
            postcode: '20121',
            country_id: 'IT',
            region_id: 739,
            region: 'Milano',
            save_in_address_book: false,
        });
        const texas: StorePickupLocation = { ...MILANO, country_id: 'US', region_id: 57, region: 'Texas', city: 'Austin', postcode: '78701' };
        const us = toPickupAddress(texas, ANNA, 'collector');
        expect([us.country_id, us.region_id, us.region, us.city, us.postcode]).toEqual(['US', 57, 'Texas', 'Austin', '78701']);
    });

    it('carries the collector as typed, with the store telephone when none is given', () => {
        const typed = toPickupAddress(MILANO, { firstname: ' anna ', lastname: 'R.', telephone: '' }, 'collector');
        expect([typed.firstname, typed.lastname, typed.telephone]).toEqual([' anna ', 'R.', '02 0000000']);
        const noPhone = toPickupAddress({ ...MILANO, phone: null }, { ...ANNA, telephone: '' }, 'collector');
        expect(noPhone.telephone).toBe('');
    });

    it('names the store in store mode and keeps the collector telephone', () => {
        const address = toPickupAddress(MILANO, ANNA, 'store');
        expect([address.firstname, address.lastname, address.telephone]).toEqual(['Store Milano', 'Store', '0212345678']);
        expect(toPickupAddress(MILANO, { firstname: '', lastname: '', telephone: '' }, 'store').telephone).toBe('02 0000000');
    });

    it('leaves the region out when the location has none', () => {
        const address = toPickupAddress({ ...MILANO, region_id: null, region: null }, ANNA, 'collector');
        expect(address.region_id).toBeUndefined();
        expect(address.region).toBeUndefined();
        expect(JSON.parse(JSON.stringify(address))).not.toHaveProperty('region_id');
        const { region_id: _id, region: _name, ...bare } = MILANO;
        const missing = toPickupAddress(bare, ANNA, 'collector');
        expect(JSON.parse(JSON.stringify(missing))).not.toHaveProperty('region');
    });

    it('never asks to save the address in the address book', () => {
        expect(toPickupAddress(MILANO, ANNA, 'store').save_in_address_book).toBe(false);
        expect(toPickupAddress(MILANO, ANNA, 'collector')).not.toHaveProperty('customer_address_id');
    });
});

describe('missingPickupFields', () => {
    function install(extra: Record<string, unknown>): void {
        setCheckoutConfig({ hyperion: { checkoutVersion: '2.0.0', enabled: true }, ...extra } as unknown as CheckoutConfig);
    }

    afterEach(() => {
        setCheckoutConfig(null as unknown as CheckoutConfig);
    });

    it('needs a first and a last name from the collector, and the telephone only when the store requires one and the location has none', () => {
        install({ telephoneConfig: 'req' });
        expect(missingPickupFields(MILANO, ANNA, 'collector')).toEqual([]);
        expect(missingPickupFields(MILANO, { ...ANNA, telephone: '' }, 'collector')).toEqual([]);
        expect(missingPickupFields(MILANO, { ...ANNA, firstname: '  ', lastname: '' }, 'collector')).toEqual(['firstname', 'lastname']);
        expect(missingPickupFields({ ...MILANO, phone: null }, { ...ANNA, telephone: '' }, 'collector')).toEqual(['telephone']);
        install({ telephoneConfig: 'opt' });
        expect(missingPickupFields({ ...MILANO, phone: null }, { ...ANNA, telephone: '' }, 'collector')).toEqual([]);
    });

    it('names the required built-in fields no pickup address carries, in both name modes', () => {
        install({ telephoneConfig: 'req', companyConfig: 'req', faxConfig: 'req' });
        expect(missingPickupFields(MILANO, ANNA, 'collector')).toEqual(['company', 'fax']);
        expect(missingPickupFields({ ...MILANO, phone: null }, ANNA, 'store')).toEqual(['company', 'fax']);
        expect(missingPickupFields({ ...MILANO, phone: null }, { ...ANNA, telephone: '' }, 'store')).toEqual(['company', 'telephone', 'fax']);
    });

    it('asks the collector for a telephone exactly when the location has none and the store requires one', () => {
        install({ telephoneConfig: 'req' });
        expect(needsCollectorTelephone(MILANO, 'collector')).toBe(false);
        expect(needsCollectorTelephone({ ...MILANO, phone: null }, 'collector')).toBe(true);
        expect(needsCollectorTelephone({ ...MILANO, phone: null }, 'store')).toBe(true);
        install({ telephoneConfig: 'no' });
        expect(needsCollectorTelephone({ ...MILANO, phone: null }, 'collector')).toBe(false);
    });
});

describe('pickupSummaryLines', () => {
    it('lists the name, the street lines joined and the postcode with the city', () => {
        expect(pickupSummaryLines({ ...MILANO, street: 'Via Dante 7\n Piano 2 ' })).toEqual(['Store Milano', 'Via Dante 7, Piano 2', '20121 Milano']);
        expect(pickupSummaryLines({ ...MILANO, street: '', postcode: '' })).toEqual(['Store Milano', 'Milano']);
    });
});
