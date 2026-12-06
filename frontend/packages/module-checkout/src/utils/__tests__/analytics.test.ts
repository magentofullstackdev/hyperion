// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { reportPaymentInfo, reportShippingInfo, resetAnalyticsForTests, shippingTier } from '../analytics.js';

const RECORD = {
    currency: 'USD',
    value: 52,
    coupon: 'H20',
    items: [{ item_id: '24-MB01', item_name: 'Joust Duffle Bag', price: 34, quantity: 1 }],
};

const FLATRATE = { carrier_code: 'flatrate', method_code: 'flatrate' };
const BESTWAY = { carrier_code: 'tablerate', method_code: 'bestway' };
const FLATRATE_RATE = { carrier_title: 'Flat Rate', method_title: 'Fixed' };

function printRecord(payload: string | null): void {
    const span = document.createElement('span');
    span.setAttribute('data-hyperion-gtag-event', 'begin_checkout');
    if (payload !== null) span.setAttribute('data-hyperion-gtag-payload', payload);
    span.hidden = true;
    document.body.append(span);
}

describe('checkout analytics events', () => {
    let events: { name: string; payload: Record<string, unknown> }[];
    const listener = (event: Event): void => {
        events.push((event as CustomEvent<{ name: string; payload: Record<string, unknown> }>).detail);
    };

    beforeEach(() => {
        events = [];
        resetAnalyticsForTests();
        document.addEventListener('hyperion:gtag', listener);
    });

    afterEach(() => {
        document.removeEventListener('hyperion:gtag', listener);
        document.body.innerHTML = '';
        vi.restoreAllMocks();
    });

    it('sends nothing and logs nothing when the page printed no record', () => {
        const warn = vi.spyOn(console, 'warn');

        reportShippingInfo(FLATRATE, () => FLATRATE_RATE);
        reportPaymentInfo('checkmo');

        expect(events).toEqual([]);
        expect(warn).not.toHaveBeenCalled();
    });

    it.each([
        ['an empty attribute', ''],
        ['a JSON that does not parse', '{"currency":'],
        ['a JSON array', '[1,2]'],
        ['a JSON string', '"USD"'],
        ['JSON null', 'null'],
    ])('treats %s as no record, silently', (_label, payload) => {
        const warn = vi.spyOn(console, 'warn');
        printRecord(payload);

        reportShippingInfo(FLATRATE, () => FLATRATE_RATE);
        reportPaymentInfo('checkmo');

        expect(events).toEqual([]);
        expect(warn).not.toHaveBeenCalled();
    });

    it('sends nothing for a record without its payload attribute', () => {
        printRecord(null);

        reportPaymentInfo('checkmo');

        expect(events).toEqual([]);
    });

    it('carries the whole begin_checkout record plus the field of the step, on document', () => {
        printRecord(JSON.stringify(RECORD));

        reportShippingInfo(FLATRATE, () => FLATRATE_RATE);
        reportPaymentInfo('checkmo');

        expect(events).toEqual([
            { name: 'add_shipping_info', payload: { ...RECORD, shipping_tier: 'Flat Rate - Fixed' } },
            { name: 'add_payment_info', payload: { ...RECORD, payment_type: 'checkmo' } },
        ]);
    });

    it('reads the record once for the page view and gives every event a new payload object', () => {
        printRecord(JSON.stringify(RECORD));
        const parse = vi.spyOn(JSON, 'parse');

        reportPaymentInfo('checkmo');
        document.body.innerHTML = '';
        printRecord(JSON.stringify({ currency: 'EUR' }));
        reportPaymentInfo('banktransfer');

        expect(parse).toHaveBeenCalledTimes(1);
        expect(events.map((event) => event.payload['currency'])).toEqual(['USD', 'USD']);
        expect(events[0]!.payload).not.toBe(events[1]!.payload);
    });

    it('reads no record that was missing at first, later in the same page view', () => {
        reportPaymentInfo('checkmo');
        printRecord(JSON.stringify(RECORD));
        reportPaymentInfo('banktransfer');

        expect(events).toEqual([]);
    });

    describe('the shipping tier', () => {
        it('is the carrier title and the method title', () => {
            expect(shippingTier(FLATRATE, { carrier_title: 'Flat Rate', method_title: 'Fixed' })).toBe('Flat Rate - Fixed');
        });

        it('is one title alone when the other is empty', () => {
            expect(shippingTier(FLATRATE, { carrier_title: 'Flat Rate', method_title: ' ' })).toBe('Flat Rate');
            expect(shippingTier(FLATRATE, { carrier_title: '', method_title: 'Fixed' })).toBe('Fixed');
            expect(shippingTier(FLATRATE, { carrier_title: null, method_title: 'Fixed' })).toBe('Fixed');
        });

        it('is the carrier code and the method code when no title is known', () => {
            expect(shippingTier(BESTWAY, null)).toBe('tablerate_bestway');
            expect(shippingTier(BESTWAY, undefined)).toBe('tablerate_bestway');
            expect(shippingTier(BESTWAY, { carrier_title: '', method_title: 7 })).toBe('tablerate_bestway');
        });
    });

    describe('add_shipping_info', () => {
        beforeEach(() => { printRecord(JSON.stringify(RECORD)); });

        it('is sent when the method differs from the one reported last, each change included', () => {
            reportShippingInfo(FLATRATE, () => FLATRATE_RATE);
            reportShippingInfo(FLATRATE, () => FLATRATE_RATE);
            reportShippingInfo(BESTWAY, () => null);
            reportShippingInfo(FLATRATE, () => FLATRATE_RATE);

            expect(events.map((event) => event.payload['shipping_tier'])).toEqual([
                'Flat Rate - Fixed',
                'tablerate_bestway',
                'Flat Rate - Fixed',
            ]);
        });

        it('asks for the rate only when the event is sent', () => {
            const rateOf = vi.fn(() => FLATRATE_RATE);

            reportShippingInfo(FLATRATE, rateOf);
            reportShippingInfo(FLATRATE, rateOf);

            expect(rateOf).toHaveBeenCalledTimes(1);
        });
    });

    describe('add_payment_info', () => {
        beforeEach(() => { printRecord(JSON.stringify(RECORD)); });

        it('is sent once per method code for the page view', () => {
            reportPaymentInfo('checkmo');
            reportPaymentInfo('checkmo');
            reportPaymentInfo('braintree_cc_vault');
            reportPaymentInfo('checkmo');
            reportPaymentInfo('braintree_cc_vault');

            expect(events.map((event) => event.payload['payment_type'])).toEqual(['checkmo', 'braintree_cc_vault']);
        });

        it('is not sent without a method', () => {
            reportPaymentInfo(null);
            reportPaymentInfo('');

            expect(events).toEqual([]);
        });
    });

    it('keeps a failing dispatch inside, with a warning, and sends the next event', () => {
        printRecord(JSON.stringify(RECORD));
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const dispatch = vi.spyOn(document, 'dispatchEvent').mockImplementationOnce(() => {
            throw new Error('listener setup failed');
        });

        expect(() => reportPaymentInfo('checkmo')).not.toThrow();
        expect(warn).toHaveBeenCalledTimes(1);

        dispatch.mockRestore();
        reportPaymentInfo('banktransfer');
        expect(events.map((event) => event.payload['payment_type'])).toEqual(['banktransfer']);
    });

    it('keeps a failing rate lookup inside', () => {
        printRecord(JSON.stringify(RECORD));
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);

        expect(() => reportShippingInfo(FLATRATE, () => { throw new Error('no rates'); })).not.toThrow();
        expect(events).toEqual([]);
    });
});
