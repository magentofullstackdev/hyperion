// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, describe, expect, it } from 'vitest';

import type { DeliveryDateKitOptions, ShippingExtensionValue, ShippingMethodSnapshot } from '../../../../extension-api.js';
import {
    createMockShippingContext,
    mountShippingElement,
    runShippingExtensionContract,
} from '../../../../testing/index.js';
import { DELIVERY_DATE_TAG, DAY_LIST_LIMIT, DeliveryDateKit, SLOT_RADIO_LIMIT, civilDate, formatCivilDate } from '../delivery-date.js';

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

function daySelect(el: HTMLElement): HTMLSelectElement | null {
    return el.querySelector<HTMLSelectElement>('[data-delivery-date-days] select');
}

/** The choices of the day select: "No preference" and the days, without the empty option of a required date. */
function dayOptions(el: HTMLElement): HTMLOptionElement[] {
    const select = daySelect(el);
    if (select === null) return [];
    const required = select.getAttribute('aria-required') === 'true';
    return [...select.options].filter((option) => !(required && option.value === ''));
}

function slotRadios(el: HTMLElement): HTMLInputElement[] {
    return [...el.querySelectorAll<HTMLInputElement>('[data-delivery-date-slots] input[type="radio"]')];
}

function pick(input: HTMLInputElement | HTMLOptionElement): void {
    if (input instanceof HTMLOptionElement) {
        const select = input.closest('select')!;
        select.value = input.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        return;
    }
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
    it('lists the days offered for the method in a select, with No preference first when a date is optional', async () => {
        const mounted = mountDate();
        await mounted.element.updateComplete;
        const labels = dayOptions(mounted.element).map((option) => option.textContent?.trim());
        expect(labels).toEqual(['No preference', 'Monday, March 1', 'Tuesday, March 2', 'Wednesday, March 3']);
        expect(mounted.element.querySelector('[data-delivery-date-days] label')?.textContent?.trim()).toBe('Choose a delivery day');
        expect(mounted.element.querySelector('[data-delivery-date-days] label')?.getAttribute('for')).toBe(daySelect(mounted.element)?.id);
        expect(dayOptions(mounted.element)[0]?.selected).toBe(true);
        expect(types(mounted)).toEqual(['hyperion-shipping:valid']);
    });

    it('leaves out the days another method is offered for, and starts a required date on an empty Please select option', async () => {
        const mounted = mountDate({ method: TABLE, options: options({ required: true }) });
        await mounted.element.updateComplete;
        expect(dayOptions(mounted.element).map((input) => input.value)).toEqual(['2027-03-01', '2027-03-02']);
        const first = daySelect(mounted.element)!.options[0]!;
        expect([first.value, first.textContent?.trim(), first.selected]).toEqual(['', 'Please select', true]);
        expect(mounted.events.all.map((entry) => [entry.type, entry.detail])).toEqual([
            ['hyperion-shipping:invalid', { message: 'Choose a delivery date.' }],
        ]);
    });

    it('reports the date, the slot and the summary on a pick, then its validity', async () => {
        const mounted = mountDate({ options: options({ required: true }) });
        await mounted.element.updateComplete;
        pick(dayOptions(mounted.element)[1]!);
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
        pick(dayOptions(mounted.element)[2]!);
        await mounted.element.updateComplete;
        expect(slotRadios(mounted.element).map((input) => input.value)).toEqual(['', 'morning']);
    });

    it('reports an empty information object when the shopper goes back to No preference', async () => {
        const mounted = mountDate();
        await mounted.element.updateComplete;
        pick(dayOptions(mounted.element)[1]!);
        pick(dayOptions(mounted.element)[0]!);
        expect(mounted.events.last('hyperion-shipping:data')?.detail).toEqual({ information: {} });
        expect(mounted.events.of('hyperion-shipping:valid')).toHaveLength(3);
    });

    it('restores the choice from value without reporting it again', async () => {
        const mounted = mountDate({
            value: { information: { hyperion_delivery_date: '2027-03-02', hyperion_delivery_slot: 'morning' } },
        });
        await mounted.element.updateComplete;
        expect(dayOptions(mounted.element).find((input) => input.selected)?.value).toBe('2027-03-02');
        expect(slotRadios(mounted.element).find((input) => input.checked)?.value).toBe('morning');
        expect(types(mounted)).toEqual(['hyperion-shipping:valid']);
    });

    it('starts again from a value the host resets, and takes its own value back without a report', async () => {
        const mounted = mountDate({ options: options({ required: true }) });
        await mounted.element.updateComplete;
        pick(dayOptions(mounted.element)[1]!);
        mounted.element.value = mounted.events.last('hyperion-shipping:data')?.detail as ShippingExtensionValue;
        await mounted.element.updateComplete;
        expect(dayOptions(mounted.element).find((input) => input.selected)?.value).toBe('2027-03-02');
        mounted.events.clear();

        mounted.element.value = null;
        await mounted.element.updateComplete;
        expect(dayOptions(mounted.element).some((input) => input.selected)).toBe(false);
        expect(mounted.events.all.map((entry) => [entry.type, entry.detail])).toEqual([
            ['hyperion-shipping:invalid', { message: 'Choose a delivery date.' }],
        ]);
    });

    it('clears a chosen day the new method does not offer and reports the empty choice', async () => {
        const mounted = mountDate({ options: options({ required: true }) });
        await mounted.element.updateComplete;
        pick(dayOptions(mounted.element)[2]!);
        await mounted.element.updateComplete;
        mounted.events.clear();

        mounted.element.method = TABLE;
        await mounted.element.updateComplete;
        expect(mounted.events.all.map((entry) => [entry.type, entry.detail])).toEqual([
            ['hyperion-shipping:data', { information: {} }],
            ['hyperion-shipping:invalid', { message: 'Choose a delivery date.' }],
        ]);
        expect(dayOptions(mounted.element).some((input) => input.selected)).toBe(false);
    });

    it('names the missing date at once when a required day goes with a change of method, and stays silent when a date is optional', async () => {
        const required = mountDate({ options: options({ required: true }) });
        await required.element.updateComplete;
        pick(dayOptions(required.element)[2]!);
        await required.element.updateComplete;
        expect(required.element.querySelector('[data-delivery-date-error]')).toBeNull();

        required.element.method = TABLE;
        await required.element.updateComplete;
        const error = required.element.querySelector('[data-delivery-date-error]');
        expect(error?.textContent?.trim()).toBe('Choose a delivery date.');
        expect(daySelect(required.element)?.getAttribute('aria-describedby')).toBe(error?.id);
        expect(daySelect(required.element)?.getAttribute('aria-invalid')).toBe('true');
        expect(daySelect(required.element)?.value).toBe('');

        const optional = mountDate();
        await optional.element.updateComplete;
        pick(dayOptions(optional.element)[3]!);
        await optional.element.updateComplete;
        optional.element.method = TABLE;
        await optional.element.updateComplete;
        expect(dayOptions(optional.element)[0]!.selected).toBe(true);
        expect(optional.element.querySelector('[data-delivery-date-error]')).toBeNull();
    });

    it('says a required day taken away by a change of method in its status line, which was there before the sentence', async () => {
        const mounted = mountDate({ options: options({ required: true }) });
        await mounted.element.updateComplete;
        const status = mounted.element.querySelector<HTMLElement>('[role="status"]')!;
        expect(status).not.toBeNull();
        expect(status.textContent).toBe('');
        pick(dayOptions(mounted.element)[2]!);
        await mounted.element.updateComplete;
        expect(status.textContent).toBe('');

        mounted.element.method = TABLE;
        await mounted.element.updateComplete;
        expect(mounted.element.querySelector('[role="status"]')).toBe(status);
        expect(status.textContent).toBe('Choose a delivery date.');

        // The next choice empties it.
        pick(dayOptions(mounted.element)[0]!);
        await mounted.element.updateComplete;
        expect(status.textContent).toBe('');
    });

    it('keeps the same status line across a rate without days and back, and leaves no sentence of a missing day standing', async () => {
        // Days only for the flat rate: the table rate offers none.
        const mounted = mountDate({ options: options({ required: true, days: [{ date: '2027-03-03', methods: ['flatrate_flatrate'] }, { date: '2027-03-04', methods: ['flatrate_flatrate'] }] }) });
        await mounted.element.updateComplete;
        const status = mounted.element.querySelector<HTMLElement>('[role="status"]')!;
        pick(dayOptions(mounted.element)[0]!);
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
        expect(dayOptions(mounted.element).length).toBeGreaterThan(0);
        expect(mounted.element.querySelector('[role="status"]')).toBe(status);
        expect(status.textContent).toBe('');
    });

    it('shows no sentence for a restored day that is no longer offered until Place Order asks', async () => {
        const mounted = mountDate({
            method: TABLE,
            options: options({ required: true }),
            value: { information: { hyperion_delivery_date: '2027-03-03', hyperion_delivery_slot: null } },
        });
        await mounted.element.updateComplete;
        expect(mounted.element.querySelector('[role="status"]')?.textContent).toBe('');
        expect(mounted.element.querySelector('[data-delivery-date-error]')).toBeNull();
        expect(daySelect(mounted.element)?.getAttribute('aria-invalid')).toBe('false');
        // The checkout knows all the same that the date is missing.
        expect(mounted.events.last('hyperion-shipping:invalid')?.detail).toEqual({ message: 'Choose a delivery date.' });

        await expect(mounted.element.validate()).resolves.toBe(false);
        await mounted.element.updateComplete;
        expect(mounted.element.querySelector('[data-delivery-date-error]')?.textContent?.trim()).toBe('Choose a delivery date.');
    });

    it('keeps a chosen day the new method still offers and drops only a slot it does not', async () => {
        const mounted = mountDate();
        await mounted.element.updateComplete;
        pick(dayOptions(mounted.element)[2]!);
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

    it('switches to a native date input above the day list limit, with min, max and a message for a day that is not offered', async () => {
        const days = manyDays(DAY_LIST_LIMIT + 1).filter((day) => day.date !== '2027-03-06');
        const mounted = mountDate({ options: options({ days: [...days, { date: '2027-03-20', methods: null }] }) });
        await mounted.element.updateComplete;
        expect(dayOptions(mounted.element)).toHaveLength(0);
        const input = mounted.element.querySelector<HTMLInputElement>('input[type="date"]')!;
        expect(input.min).toBe('2027-03-01');
        expect(input.max).toBe('2027-03-20');
        const label = mounted.element.querySelector<HTMLLabelElement>(`label[for="${input.id}"]`);
        expect(label?.textContent?.trim()).toBe('Choose a delivery day');
        expect(input.getAttribute('aria-required')).toBe('false');
        const required = mountDate({ options: options({ required: true, days: [...days, { date: '2027-03-20', methods: null }] }) });
        await required.element.updateComplete;
        expect(required.element.querySelector('input[type="date"]')?.getAttribute('aria-required')).toBe('true');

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

    it('keeps the select at exactly the limit', async () => {
        const mounted = mountDate({ options: options({ days: manyDays(DAY_LIST_LIMIT) }) });
        await mounted.element.updateComplete;
        expect(dayOptions(mounted.element)).toHaveLength(DAY_LIST_LIMIT + 1);
    });

    it('offers the time slots as radio buttons up to the limit and as a select above it', async () => {
        const slots = (count: number): DeliveryDateKitOptions['slots'] =>
            Array.from({ length: count }, (_, index) => ({ code: `slot${index + 1}`, label: `Slot ${index + 1}`, weekdays: null, methods: null }));
        const value = { information: { hyperion_delivery_date: '2027-03-02', hyperion_delivery_slot: null } };
        const few = mountDate({ options: options({ slots: slots(SLOT_RADIO_LIMIT) }), value });
        await few.element.updateComplete;
        expect(slotRadios(few.element)).toHaveLength(SLOT_RADIO_LIMIT + 1);
        expect(few.element.querySelector('[data-delivery-date-slots] select')).toBeNull();

        const many = mountDate({ options: options({ slots: slots(SLOT_RADIO_LIMIT + 1) }), value });
        await many.element.updateComplete;
        expect(slotRadios(many.element)).toHaveLength(0);
        const select = many.element.querySelector<HTMLSelectElement>('[data-delivery-date-slots] select')!;
        expect([...select.options].map((option) => option.value)).toEqual(['', 'slot1', 'slot2', 'slot3', 'slot4', 'slot5']);
        expect(many.element.querySelector('[data-delivery-date-slots] label')?.getAttribute('for')).toBe(select.id);
        expect(select.value).toBe('');
        pick(select.options[3]!);
        expect((many.events.last('hyperion-shipping:data')?.detail as ShippingExtensionValue).information).toEqual({
            hyperion_delivery_date: '2027-03-02',
            hyperion_delivery_slot: 'slot3',
        });
    });

    it('validate() shows the message tied to the day select, focuses it and answers false', async () => {
        const mounted = mountDate({ options: options({ required: true }) });
        await mounted.element.updateComplete;
        expect(mounted.element.querySelector('[data-delivery-date-error]')).toBeNull();
        await expect(mounted.element.validate()).resolves.toBe(false);
        const error = mounted.element.querySelector('[data-delivery-date-error]');
        expect(error?.textContent?.trim()).toBe('Choose a delivery date.');
        expect(daySelect(mounted.element)?.getAttribute('aria-describedby')).toBe(error?.id);
        expect(document.activeElement).toBe(daySelect(mounted.element));
        expect(mounted.events.of('hyperion-shipping:invalid')).toHaveLength(1);

        pick(dayOptions(mounted.element)[0]!);
        await expect(mounted.element.validate()).resolves.toBe(true);
    });

    it('disables its controls while the order is placed', async () => {
        const mounted = mountDate();
        await mounted.element.updateComplete;
        mounted.context.setSnapshot({ isPlacingOrder: true });
        await mounted.element.updateComplete;
        expect(daySelect(mounted.element)?.disabled).toBe(true);
        mounted.context.setSnapshot({ isPlacingOrder: false });
        await mounted.element.updateComplete;
        expect(daySelect(mounted.element)?.disabled).toBe(false);
    });

    it('never calls rest() or storefront()', async () => {
        const mounted = mountDate();
        await mounted.element.updateComplete;
        pick(dayOptions(mounted.element)[1]!);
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
                const option = element.querySelector<HTMLOptionElement>('[data-delivery-date-days] option:not([value=""])');
                if (option) pick(option);
            },
        },
    });
});
