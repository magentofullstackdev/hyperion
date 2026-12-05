// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, describe, expect, it } from 'vitest';

import type { DeliveryDateKitOptions, ShippingExtensionValue, ShippingMethodSnapshot } from '../../../../extension-api.js';
import {
    createMockShippingContext,
    mountShippingElement,
    runShippingExtensionContract,
} from '../../../../testing/index.js';
import { DELIVERY_DATE_TAG, DeliveryDateKit, RADIO_LIST_LIMIT, civilDate, formatCivilDate } from '../delivery-date.js';

const FLAT: ShippingMethodSnapshot = {
    carrier_code: 'flatrate', method_code: 'flatrate', carrier_title: 'Flat Rate', method_title: 'Fixed', amount: 5, base_amount: 5,
};
const TABLE: ShippingMethodSnapshot = {
    carrier_code: 'tablerate', method_code: 'bestway', carrier_title: 'Best Way', method_title: 'Table Rate', amount: 7, base_amount: 7,
};

/** 2027-03-01 is a Monday. */
function options(overrides: Partial<DeliveryDateKitOptions> = {}): DeliveryDateKitOptions {
    return {
        required: false,
        days: [
            { date: '2027-03-02', methods: null },
            { date: '2027-03-01', methods: null },
            { date: '2027-03-03', methods: ['flatrate_flatrate'] },
        ],
        slots: [
            { code: 'morning', label: '9:00-13:00', weekdays: [1, 2, 3, 4, 5], methods: null },
            { code: 'evening', label: '18:00-21:00', weekdays: [2], methods: ['flatrate_flatrate'] },
        ],
        ...overrides,
    };
}

function manyDays(count: number): DeliveryDateKitOptions['days'] {
    return Array.from({ length: count }, (_, index) => ({
        date: new Date(Date.UTC(2027, 2, 1 + index)).toISOString().slice(0, 10),
        methods: null,
    }));
}

function mountDate(init: { options?: DeliveryDateKitOptions; method?: ShippingMethodSnapshot | null;
    value?: ShippingExtensionValue | null; snapshot?: Record<string, unknown> } = {}) {
    const context = createMockShippingContext({ snapshot: { locale: 'en_US', ...(init.snapshot ?? {}) } });
    return mountShippingElement<DeliveryDateKit>(DELIVERY_DATE_TAG, {
        context,
        options: { ...(init.options ?? options()) },
        method: init.method === undefined ? FLAT : init.method,
        value: init.value ?? null,
    });
}

function dayRadios(el: HTMLElement): HTMLInputElement[] {
    return [...el.querySelectorAll<HTMLInputElement>('[data-delivery-date-days] input[type="radio"]')];
}

function slotRadios(el: HTMLElement): HTMLInputElement[] {
    return [...el.querySelectorAll<HTMLInputElement>('[data-delivery-date-slots] input[type="radio"]')];
}

function pick(input: HTMLInputElement): void {
    input.checked = true;
    input.dispatchEvent(new Event('change', { bubbles: true }));
}

function types(mounted: { events: { all: { type: string }[] } }): string[] {
    return mounted.events.all.map((entry) => entry.type);
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('civil dates', () => {
    it('reads only real YYYY-MM-DD dates', () => {
        expect(civilDate('2028-02-29')?.toISOString()).toBe('2028-02-29T00:00:00.000Z');
        expect(civilDate('2027-02-29')).toBeNull();
        expect(civilDate('2027-3-1')).toBeNull();
        expect(civilDate(20270301)).toBeNull();
    });

    it('formats the weekday, day and month of the civil date in UTC, whatever the locale spelling', () => {
        expect(formatCivilDate('2027-03-01', 'en_US')).toBe('Monday, March 1');
        expect(formatCivilDate('2027-03-01', 'it-IT')).toBe('lunedì 1 marzo');
        expect(formatCivilDate('2027-03-01', 'not a locale')).toContain('1');
    });
});

describe('<hc-delivery-date>', () => {
    it('lists the days offered for the method in a radio list, with No preference first when a date is optional', async () => {
        const mounted = mountDate();
        await mounted.element.updateComplete;
        const labels = dayRadios(mounted.element).map((input) => input.closest('label')?.textContent?.trim());
        expect(labels).toEqual(['No preference', 'Monday, March 1', 'Tuesday, March 2', 'Wednesday, March 3']);
        expect(mounted.element.querySelector('legend')?.textContent?.trim()).toBe('Choose a delivery day');
        expect(dayRadios(mounted.element)[0]?.checked).toBe(true);
        expect(types(mounted)).toEqual(['hyperion-shipping:valid']);
    });

    it('leaves out the days another method is offered for and No preference when a date is required', async () => {
        const mounted = mountDate({ method: TABLE, options: options({ required: true }) });
        await mounted.element.updateComplete;
        expect(dayRadios(mounted.element).map((input) => input.value)).toEqual(['2027-03-01', '2027-03-02']);
        expect(mounted.events.all.map((entry) => [entry.type, entry.detail])).toEqual([
            ['hyperion-shipping:invalid', { message: 'Choose a delivery date.' }],
        ]);
    });

    it('reports the date, the slot and the summary on a pick, then its validity', async () => {
        const mounted = mountDate({ options: options({ required: true }) });
        await mounted.element.updateComplete;
        pick(dayRadios(mounted.element)[1]!);
        await mounted.element.updateComplete;
        expect(mounted.events.last('hyperion-shipping:data')?.detail).toEqual({
            information: { hyperion_delivery_date: '2027-03-02', hyperion_delivery_slot: null },
            summary: { label: 'Delivery date', lines: ['Tuesday, March 2'] },
        });
        expect(slotRadios(mounted.element).map((input) => input.value)).toEqual(['', 'morning', 'evening']);
        expect(mounted.element.querySelector('[data-delivery-date-slots] legend')?.textContent?.trim()).toBe('Time slot');

        pick(slotRadios(mounted.element)[2]!);
        await mounted.element.updateComplete;
        expect(mounted.events.last('hyperion-shipping:data')?.detail).toEqual({
            information: { hyperion_delivery_date: '2027-03-02', hyperion_delivery_slot: 'evening' },
            summary: { label: 'Delivery date', lines: ['Tuesday, March 2, 18:00-21:00'] },
        });
        expect(types(mounted)).toEqual([
            'hyperion-shipping:invalid',
            'hyperion-shipping:data', 'hyperion-shipping:valid',
            'hyperion-shipping:data', 'hyperion-shipping:valid',
        ]);
    });

    it('offers only the slots of the chosen weekday and method', async () => {
        const mounted = mountDate({ method: TABLE });
        await mounted.element.updateComplete;
        pick(dayRadios(mounted.element)[2]!);
        await mounted.element.updateComplete;
        expect(slotRadios(mounted.element).map((input) => input.value)).toEqual(['', 'morning']);
    });

    it('reports an empty information object when the shopper goes back to No preference', async () => {
        const mounted = mountDate();
        await mounted.element.updateComplete;
        pick(dayRadios(mounted.element)[1]!);
        pick(dayRadios(mounted.element)[0]!);
        expect(mounted.events.last('hyperion-shipping:data')?.detail).toEqual({ information: {} });
        expect(mounted.events.of('hyperion-shipping:valid')).toHaveLength(3);
    });

    it('restores the choice from value without reporting it again', async () => {
        const mounted = mountDate({
            value: { information: { hyperion_delivery_date: '2027-03-02', hyperion_delivery_slot: 'morning' } },
        });
        await mounted.element.updateComplete;
        expect(dayRadios(mounted.element).find((input) => input.checked)?.value).toBe('2027-03-02');
        expect(slotRadios(mounted.element).find((input) => input.checked)?.value).toBe('morning');
        expect(types(mounted)).toEqual(['hyperion-shipping:valid']);
    });

    it('starts again from a value the host resets, and takes its own value back without a report', async () => {
        const mounted = mountDate({ options: options({ required: true }) });
        await mounted.element.updateComplete;
        pick(dayRadios(mounted.element)[1]!);
        mounted.element.value = mounted.events.last('hyperion-shipping:data')?.detail as ShippingExtensionValue;
        await mounted.element.updateComplete;
        expect(dayRadios(mounted.element).find((input) => input.checked)?.value).toBe('2027-03-02');
        mounted.events.clear();

        mounted.element.value = null;
        await mounted.element.updateComplete;
        expect(dayRadios(mounted.element).some((input) => input.checked)).toBe(false);
        expect(mounted.events.all.map((entry) => [entry.type, entry.detail])).toEqual([
            ['hyperion-shipping:invalid', { message: 'Choose a delivery date.' }],
        ]);
    });

    it('clears a chosen day the new method does not offer and reports the empty choice', async () => {
        const mounted = mountDate({ options: options({ required: true }) });
        await mounted.element.updateComplete;
        pick(dayRadios(mounted.element)[2]!);
        await mounted.element.updateComplete;
        mounted.events.clear();

        mounted.element.method = TABLE;
        await mounted.element.updateComplete;
        expect(mounted.events.all.map((entry) => [entry.type, entry.detail])).toEqual([
            ['hyperion-shipping:data', { information: {} }],
            ['hyperion-shipping:invalid', { message: 'Choose a delivery date.' }],
        ]);
        expect(dayRadios(mounted.element).some((input) => input.checked)).toBe(false);
    });

    it('names the missing date at once when a required day goes with a change of method, and stays silent when a date is optional', async () => {
        const required = mountDate({ options: options({ required: true }) });
        await required.element.updateComplete;
        pick(dayRadios(required.element)[2]!);
        await required.element.updateComplete;
        expect(required.element.querySelector('[data-delivery-date-error]')).toBeNull();

        required.element.method = TABLE;
        await required.element.updateComplete;
        const error = required.element.querySelector('[data-delivery-date-error]');
        expect(error?.textContent?.trim()).toBe('Choose a delivery date.');
        expect(required.element.querySelector('fieldset')?.getAttribute('aria-describedby')).toBe(error?.id);

        const optional = mountDate();
        await optional.element.updateComplete;
        pick(dayRadios(optional.element)[3]!);
        await optional.element.updateComplete;
        optional.element.method = TABLE;
        await optional.element.updateComplete;
        expect(dayRadios(optional.element)[0]!.checked).toBe(true);
        expect(optional.element.querySelector('[data-delivery-date-error]')).toBeNull();
    });

    it('says a required day taken away by a change of method in its status line, which was there before the sentence', async () => {
        const mounted = mountDate({ options: options({ required: true }) });
        await mounted.element.updateComplete;
        const status = mounted.element.querySelector<HTMLElement>('[role="status"]')!;
        expect(status).not.toBeNull();
        expect(status.textContent).toBe('');
        pick(dayRadios(mounted.element)[2]!);
        await mounted.element.updateComplete;
        expect(status.textContent).toBe('');

        mounted.element.method = TABLE;
        await mounted.element.updateComplete;
        expect(mounted.element.querySelector('[role="status"]')).toBe(status);
        expect(status.textContent).toBe('Choose a delivery date.');

        // The next choice empties it.
        pick(dayRadios(mounted.element)[0]!);
        await mounted.element.updateComplete;
        expect(status.textContent).toBe('');
    });

    it('keeps the same status line across a rate without days and back, and leaves no sentence of a missing day standing', async () => {
        // Days only for the flat rate: the table rate offers none.
        const mounted = mountDate({ options: options({ required: true, days: [{ date: '2027-03-03', methods: ['flatrate_flatrate'] }, { date: '2027-03-04', methods: ['flatrate_flatrate'] }] }) });
        await mounted.element.updateComplete;
        const status = mounted.element.querySelector<HTMLElement>('[role="status"]')!;
        pick(dayRadios(mounted.element)[0]!);
        await mounted.element.updateComplete;

        // A rate of the same carrier family without that day: the day goes, the sentence is said.
        mounted.element.options = { ...options({ required: true, days: [{ date: '2027-03-04', methods: ['flatrate_flatrate'] }] }) };
        await mounted.element.updateComplete;
        expect(status.textContent).toBe('Choose a delivery date.');

        mounted.element.method = TABLE;
        await mounted.element.updateComplete;
        expect(mounted.element.querySelector('input')).toBeNull();
        expect(mounted.element.querySelector('[role="status"]')).toBe(status);
        expect(status.isConnected).toBe(true);
        expect(status.textContent).toBe('');

        mounted.element.method = FLAT;
        await mounted.element.updateComplete;
        expect(dayRadios(mounted.element).length).toBeGreaterThan(0);
        expect(mounted.element.querySelector('[role="status"]')).toBe(status);
        expect(status.textContent).toBe('');
    });

    it('says nothing for a restored day that is no longer offered: the sentence is only shown', async () => {
        const mounted = mountDate({
            method: TABLE,
            options: options({ required: true }),
            value: { information: { hyperion_delivery_date: '2027-03-03', hyperion_delivery_slot: null } },
        });
        await mounted.element.updateComplete;
        expect(mounted.element.querySelector('[role="status"]')?.textContent).toBe('');
        expect(mounted.element.querySelector('[data-delivery-date-error]')?.textContent?.trim()).toBe('Choose a delivery date.');
    });

    it('keeps a chosen day the new method still offers and drops only a slot it does not', async () => {
        const mounted = mountDate();
        await mounted.element.updateComplete;
        pick(dayRadios(mounted.element)[2]!);
        await mounted.element.updateComplete;
        pick(slotRadios(mounted.element)[2]!);
        mounted.events.clear();

        mounted.element.method = TABLE;
        await mounted.element.updateComplete;
        expect(mounted.events.last('hyperion-shipping:data')?.detail).toMatchObject({
            information: { hyperion_delivery_date: '2027-03-02', hyperion_delivery_slot: null },
        });
    });

    it('clears a restored day that is no longer offered and reports it', async () => {
        const mounted = mountDate({ method: TABLE, value: { information: { hyperion_delivery_date: '2027-03-03', hyperion_delivery_slot: null } } });
        await mounted.element.updateComplete;
        expect(mounted.events.all.map((entry) => entry.type)).toEqual(['hyperion-shipping:data', 'hyperion-shipping:valid']);
        expect(mounted.events.last('hyperion-shipping:data')?.detail).toEqual({ information: {} });
    });

    it('renders no control, only its empty status line, and reports valid when the method has no selectable day, even when a date is required', async () => {
        const mounted = mountDate({
            method: TABLE,
            options: options({ required: true, days: [{ date: '2027-03-03', methods: ['flatrate_flatrate'] }] }),
        });
        await mounted.element.updateComplete;
        expect(mounted.element.querySelector('input')).toBeNull();
        expect(mounted.element.textContent?.trim()).toBe('');
        expect(types(mounted)).toEqual(['hyperion-shipping:valid']);
        await expect(mounted.element.validate()).resolves.toBe(true);
    });

    it('switches to a native date input above the radio list limit, with min, max and a message for a day that is not offered', async () => {
        const days = manyDays(RADIO_LIST_LIMIT + 1).filter((day) => day.date !== '2027-03-06');
        const mounted = mountDate({ options: options({ days: [...days, { date: '2027-03-20', methods: null }] }) });
        await mounted.element.updateComplete;
        expect(dayRadios(mounted.element)).toHaveLength(0);
        const input = mounted.element.querySelector<HTMLInputElement>('input[type="date"]')!;
        expect(input.min).toBe('2027-03-01');
        expect(input.max).toBe('2027-03-20');
        const label = mounted.element.querySelector<HTMLLabelElement>(`label[for="${input.id}"]`);
        expect(label?.textContent?.trim()).toBe('Choose a delivery day');

        input.value = '2027-03-06';
        input.dispatchEvent(new Event('change', { bubbles: true }));
        await mounted.element.updateComplete;
        const error = mounted.element.querySelector('[data-delivery-date-error]');
        expect(error?.textContent?.trim()).toBe('This day is not available.');
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(input.getAttribute('aria-describedby')).toBe(error?.id);
        expect(mounted.events.last('hyperion-shipping:invalid')?.detail).toEqual({ message: 'This day is not available.' });

        input.value = '2027-03-07';
        input.dispatchEvent(new Event('change', { bubbles: true }));
        await mounted.element.updateComplete;
        expect(mounted.events.last('hyperion-shipping:data')?.detail).toMatchObject({
            information: { hyperion_delivery_date: '2027-03-07' },
        });
        expect(mounted.element.querySelector('[data-delivery-date-error]')).toBeNull();
        expect(mounted.events.all.at(-1)?.type).toBe('hyperion-shipping:valid');
    });

    it('keeps the radio list at exactly the limit', async () => {
        const mounted = mountDate({ options: options({ days: manyDays(RADIO_LIST_LIMIT) }) });
        await mounted.element.updateComplete;
        expect(dayRadios(mounted.element)).toHaveLength(RADIO_LIST_LIMIT + 1);
    });

    it('validate() shows the message tied to the day list, focuses the first day and answers false', async () => {
        const mounted = mountDate({ options: options({ required: true }) });
        await mounted.element.updateComplete;
        expect(mounted.element.querySelector('[data-delivery-date-error]')).toBeNull();
        await expect(mounted.element.validate()).resolves.toBe(false);
        const error = mounted.element.querySelector('[data-delivery-date-error]');
        expect(error?.textContent?.trim()).toBe('Choose a delivery date.');
        expect(mounted.element.querySelector('fieldset')?.getAttribute('aria-describedby')).toBe(error?.id);
        expect(document.activeElement).toBe(dayRadios(mounted.element)[0]);
        expect(mounted.events.of('hyperion-shipping:invalid')).toHaveLength(1);

        pick(dayRadios(mounted.element)[0]!);
        await expect(mounted.element.validate()).resolves.toBe(true);
    });

    it('disables its controls while the order is placed', async () => {
        const mounted = mountDate();
        await mounted.element.updateComplete;
        mounted.context.setSnapshot({ isPlacingOrder: true });
        await mounted.element.updateComplete;
        expect(dayRadios(mounted.element).every((input) => input.disabled)).toBe(true);
        mounted.context.setSnapshot({ isPlacingOrder: false });
        await mounted.element.updateComplete;
        expect(dayRadios(mounted.element).some((input) => input.disabled)).toBe(false);
    });

    it('never calls rest() or storefront()', async () => {
        const mounted = mountDate();
        await mounted.element.updateComplete;
        pick(dayRadios(mounted.element)[1]!);
        await mounted.element.validate();
        expect(mounted.context.calls.rest).toEqual([]);
        expect(mounted.context.calls.storefront).toEqual([]);
    });

    it('stops listening to the checkout once removed', async () => {
        const mounted = mountDate();
        await mounted.element.updateComplete;
        expect(mounted.context.subscriberCount()).toBe(1);
        mounted.unmount();
        expect(mounted.context.subscriberCount()).toBe(0);
    });
});

describe('<hc-delivery-date> contract', () => {
    runShippingExtensionContract({
        tag: DELIVERY_DATE_TAG,
        it,
        expect,
        options: {
            method: FLAT,
            options: { ...options({ required: true }) },
            value: {
                information: { hyperion_delivery_date: '2027-03-01', hyperion_delivery_slot: 'morning' },
                summary: { label: 'Delivery date', lines: ['Monday, March 1, 9:00-13:00'] },
            },
            interact: (element) => {
                const radio = element.querySelector<HTMLInputElement>('[data-delivery-date-days] input[type="radio"]');
                if (radio) pick(radio);
            },
        },
    });
});
