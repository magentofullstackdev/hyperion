// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ShippingExtensionValue } from '../../../../extension-api.js';
import {
    createCheckoutError,
    createMockShippingContext,
    mountShippingElement,
    type MockShippingContext,
    type Mounted,
} from '../../../../testing/index.js';
import '../pickup-points.js';
import { PICKUP_POINTS_TAG, SEARCH_TIMEOUT_MS, type PickupPointsElement } from '../pickup-points.js';

const ENDPOINT = 'acme/lockers/search';

const OPTIONS = {
    endpoint: ENDPOINT,
    attribute: 'acme_point_id',
    target: 'address',
    overrideAddress: true,
    separateBilling: true,
};

const METHOD = {
    carrier_code: 'acme', method_code: 'locker_std', carrier_title: 'Acme', method_title: 'Locker',
    amount: 3, base_amount: 3,
};

const RAW_POINTS = [
    {
        id: 'IT12345', name: 'Locker Porta Venezia', type: 'locker',
        address: { street: ['Corso Buenos Aires 1'], city: 'Milano', postcode: '20124', country_id: 'IT', region: 'MI', region_id: null },
        lat: 45.4781, lng: 9.2055, distance_m: 850,
        opening_hours: [{ day: 1, open: '08:00', close: '20:00' }],
        available: true, note: 'Inside the supermarket',
    },
    {
        id: 'IT2', name: 'Edicola Loreto', type: 'shop',
        address: { street: ['Piazzale Loreto 2'], city: 'Milano', postcode: '20131', country_id: 'IT' },
        available: false,
    },
    { id: 'IT3', name: 'Missing address' },
];

type Kit = PickupPointsElement & HTMLElement;

function contextWith(overrides: Parameters<typeof createMockShippingContext>[0] = {}): MockShippingContext {
    const context = createMockShippingContext({
        snapshot: {
            shippingAddress: {
                firstname: 'Anna', lastname: 'Rossi', street: ['Via Dante 7'], city: 'Milano',
                postcode: '20121', country_id: 'IT', telephone: '0212345678',
            },
            shippingMethod: METHOD,
        },
        ...overrides,
    });
    context.answerStorefront(/^acme\/lockers\/search\?/, { points: RAW_POINTS, total: 3 });
    return context;
}

async function settle(el: Kit): Promise<void> {
    for (let i = 0; i < 4; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        await el.updateComplete;
    }
}

async function mountKit(init: {
    context?: MockShippingContext;
    options?: Record<string, unknown>;
    value?: ShippingExtensionValue | null;
} = {}): Promise<Mounted<Kit, MockShippingContext>> {
    const mounted = mountShippingElement<Kit, MockShippingContext>(PICKUP_POINTS_TAG, {
        context: init.context ?? contextWith(),
        options: init.options ?? OPTIONS,
        method: METHOD,
        value: init.value ?? null,
    });
    await settle(mounted.element);
    return mounted;
}

const selectButton = (el: Element, id: string): HTMLButtonElement =>
    el.querySelector<HTMLButtonElement>(`[data-point-id="${id}"] [data-point-select]`)!;

function typeTerm(el: Element, value: string): void {
    const input = el.querySelector<HTMLInputElement>('[data-point-search-input]')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
}

const text = (node: Element | null | undefined): string => (node?.textContent ?? '').replace(/\s+/g, ' ').trim();

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

describe('<hc-pickup-points> search', () => {
    it('searches the postcode of the address at mount with the documented query', async () => {
        const { element, context } = await mountKit();
        expect(context.calls.storefront).toHaveLength(1);
        const call = context.calls.storefront[0]!;
        expect(call.path).toBe(`${ENDPOINT}?q=20121&country=IT&lat=&lng=&type=&limit=20&carrier=acme&method=locker_std&cart=mockMaskedCartId0123456789abcdef`);
        expect(call.init.method).toBe('GET');
        expect(call.init.signal).toBeInstanceOf(AbortSignal);
        expect(element.querySelector<HTMLInputElement>('[data-point-search-input]')!.value).toBe('20121');
    });

    it('sends no cart id for a customer and clamps the limit', async () => {
        const context = contextWith({ snapshot: { isGuest: false, cartId: '42', customerId: 7, shippingAddress: { postcode: '20121', country_id: 'IT' } } });
        await mountKit({ context, options: { ...OPTIONS, limit: 500 } });
        expect(context.calls.storefront[0]!.path).toContain('&limit=50&');
        expect(context.calls.storefront[0]!.path.endsWith('&cart=')).toBe(true);
    });

    it('drops the points without required fields, reports them once and lists the others', async () => {
        const { element } = await mountKit();
        expect(element.querySelectorAll('[data-point-id]')).toHaveLength(2);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(String(warn.mock.calls[0]![0])).toContain('1 point(s)');
        expect(text(element.querySelector('[role="status"]'))).toBe('Pickup points found: 2');
        expect(selectButton(element, 'IT2').disabled).toBe(true);
    });

    it('makes no call for 2 characters and searches 350 ms after the third', async () => {
        const context = contextWith({ snapshot: { shippingAddress: { postcode: '', country_id: 'IT' } } });
        const { element } = await mountKit({ context });
        expect(context.calls.storefront).toHaveLength(0);
        vi.useFakeTimers();
        typeTerm(element, '20');
        await vi.advanceTimersByTimeAsync(2000);
        expect(context.calls.storefront).toHaveLength(0);
        typeTerm(element, '201');
        await vi.advanceTimersByTimeAsync(349);
        expect(context.calls.storefront).toHaveLength(0);
        await vi.advanceTimersByTimeAsync(1);
        expect(context.calls.storefront).toHaveLength(1);
        expect(context.calls.storefront[0]!.path).toContain('?q=201&');
    });

    it('answers a repeated search from the cache', async () => {
        const { element, context } = await mountKit();
        expect(context.calls.storefront).toHaveLength(1);
        typeTerm(element, '20131');
        element.querySelector<HTMLButtonElement>('[data-point-search-submit]')!.click();
        await settle(element);
        expect(context.calls.storefront).toHaveLength(2);
        typeTerm(element, '20121');
        element.querySelector<HTMLButtonElement>('[data-point-search-submit]')!.click();
        await settle(element);
        expect(context.calls.storefront).toHaveLength(2);
        expect(element.querySelectorAll('[data-point-id]')).toHaveLength(2);
    });

    it('shows the generic message when the endpoint fails and a short message of a failed answer', async () => {
        const context = contextWith();
        context.answerStorefront(/q=20121/, createCheckoutError('server', 'Something went wrong.', 500));
        context.answerStorefront(/q=20131/, { message: 'The carrier service is closed for maintenance.' });
        const { element } = await mountKit({ context });
        expect(text(element.querySelector('[role="status"]'))).toBe('We could not load the pickup points. Try again.');
        typeTerm(element, '20131');
        element.querySelector<HTMLButtonElement>('[data-point-search-submit]')!.click();
        await settle(element);
        expect(text(element.querySelector('[role="status"]'))).toBe('The carrier service is closed for maintenance.');
    });

    it('gives up on a search after the time limit', async () => {
        vi.useFakeTimers();
        const context = contextWith();
        context.answerStorefront(/q=20121/, () => new Promise(() => undefined));
        const mounted = mountShippingElement<Kit, MockShippingContext>(PICKUP_POINTS_TAG, { context, options: OPTIONS, method: METHOD });
        await vi.advanceTimersByTimeAsync(SEARCH_TIMEOUT_MS);
        await mounted.element.updateComplete;
        expect(text(mounted.element.querySelector('[role="status"]'))).toBe('We could not load the pickup points. Try again.');
    });

    it('filters by point type', async () => {
        const { element, context } = await mountKit({ options: { ...OPTIONS, pointTypes: ['locker', { code: 'shop', label: 'Newsagents' }] } });
        const buttons = [...element.querySelectorAll<HTMLButtonElement>('[data-point-type]')];
        expect(buttons.map((button) => text(button))).toEqual(['All', 'locker', 'Newsagents']);
        buttons[1]!.click();
        await settle(element);
        expect(context.calls.storefront.at(-1)!.path).toContain('&type=locker&');
    });
});

describe('<hc-pickup-points> choice', () => {
    it('reports invalid before a choice', async () => {
        const { events } = await mountKit();
        expect(events.all.map((entry) => entry.type)).toEqual(['hyperion-shipping:invalid']);
        expect(events.last('hyperion-shipping:invalid')!.detail).toEqual({ message: 'Choose a pickup point.' });
    });

    it('reports the override before the data, then valid, on a choice', async () => {
        const { element, events } = await mountKit();
        events.clear();
        selectButton(element, 'IT12345').click();
        await settle(element);
        expect(events.all.map((entry) => entry.type)).toEqual([
            'hyperion-shipping:address-override',
            'hyperion-shipping:data',
            'hyperion-shipping:valid',
        ]);
        expect(events.all.every((entry) => entry.bubbles && entry.composed)).toBe(true);
        expect(events.last('hyperion-shipping:address-override')!.detail).toEqual({
            address: {
                firstname: '', lastname: '', company: 'Locker Porta Venezia',
                street: ['Corso Buenos Aires 1'], city: 'Milano', postcode: '20124', country_id: 'IT', region: 'MI',
            },
            keepContact: true,
            separateBilling: true,
        });
        const data = events.last('hyperion-shipping:data')!.detail as ShippingExtensionValue;
        expect(data.address).toEqual({ acme_point_id: 'IT12345' });
        expect(data.summary).toEqual({ label: 'Your pickup point', lines: ['Locker Porta Venezia', 'Corso Buenos Aires 1, 20124 Milano'] });
        expect((data.state as { point: { id: string } }).point.id).toBe('IT12345');
        // The card replaces the list and takes the focus.
        expect(element.querySelector('[data-point-list]')).toBeNull();
        expect(document.activeElement).toBe(element.querySelector('[data-point-card-heading]'));
    });

    it('sends no override without overrideAddress and the object payload to the information target', async () => {
        const { element, events } = await mountKit({ options: { endpoint: ENDPOINT, attribute: 'acme_point', target: 'information', payload: 'object' } });
        events.clear();
        selectButton(element, 'IT12345').click();
        await settle(element);
        expect(events.all.map((entry) => entry.type)).toEqual(['hyperion-shipping:data', 'hyperion-shipping:valid']);
        const data = events.last('hyperion-shipping:data')!.detail as ShippingExtensionValue;
        expect(data.address).toBeUndefined();
        expect(data.information).toEqual({ acme_point: { id: 'IT12345', name: 'Locker Porta Venezia', type: 'locker' } });
    });

    it('validate() shows the message, focuses the search field and answers false before a choice', async () => {
        const { element } = await mountKit();
        expect(element.validate()).toBe(false);
        await settle(element);
        const input = element.querySelector<HTMLInputElement>('[data-point-search-input]')!;
        expect(document.activeElement).toBe(input);
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(text(document.getElementById(input.getAttribute('aria-describedby')!))).toBe('Choose a pickup point.');
        selectButton(element, 'IT12345').click();
        await settle(element);
        expect(element.validate()).toBe(true);
    });

    it('goes back to the search with Change and keeps the choice until another point is chosen', async () => {
        const { element, events } = await mountKit();
        selectButton(element, 'IT12345').click();
        await settle(element);
        events.clear();
        element.querySelector<HTMLButtonElement>('[data-point-change]')!.click();
        await settle(element);
        expect(document.activeElement).toBe(element.querySelector('[data-point-search-input]'));
        expect(selectButton(element, 'IT12345').getAttribute('aria-pressed')).toBe('true');
        expect(element.validate()).toBe(true);
        selectButton(element, 'IT12345').click();
        await settle(element);
        expect(events.all).toHaveLength(0);
        expect(element.querySelector('[data-point-card]')).not.toBeNull();
    });

    it('is disabled while the order is placed', async () => {
        const { element, context, events } = await mountKit();
        context.setSnapshot({ isPlacingOrder: true });
        await settle(element);
        const button = selectButton(element, 'IT12345');
        expect(button.disabled).toBe(true);
        expect(element.querySelector<HTMLInputElement>('[data-point-search-input]')!.readOnly).toBe(true);
        events.clear();
        button.click();
        await settle(element);
        expect(events.all).toHaveLength(0);
        context.setSnapshot({ isPlacingOrder: false });
        await settle(element);
        expect(selectButton(element, 'IT12345').disabled).toBe(false);
    });

    it('lets the shopper choose while the shipping save waits for the choice', async () => {
        const context = contextWith({ snapshot: { isSettling: true } });
        const { element, events } = await mountKit({ context });
        const button = selectButton(element, 'IT12345');
        expect(button.disabled).toBe(false);
        button.click();
        await settle(element);
        expect(events.of('hyperion-shipping:valid')).toHaveLength(1);
    });

    it('sends the point address again when it comes back after another rate', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        const { element, events } = await mountKit();
        selectButton(element, 'IT12345').click();
        await settle(element);
        element.remove();
        events.clear();
        host.append(element);
        await settle(element);
        expect(events.all.map((entry) => entry.type)).toEqual(['hyperion-shipping:address-override']);
        expect((events.last('hyperion-shipping:address-override')!.detail as { address: { company: string } }).address.company)
            .toBe('Locker Porta Venezia');
    });

    it('sends no second override when the checkout already ships to the point', async () => {
        const { element, events, context } = await mountKit();
        selectButton(element, 'IT12345').click();
        await settle(element);
        context.setSnapshot({
            shippingAddress: {
                firstname: 'Anna', lastname: 'Rossi', company: 'Locker Porta Venezia', street: ['Corso Buenos Aires 1'],
                city: 'Milano', postcode: '20124', country_id: 'IT',
            },
        });
        const parent = element.parentElement!;
        element.remove();
        events.clear();
        parent.append(element);
        await settle(element);
        expect(events.all).toHaveLength(0);
    });

    it('keeps a space the shopper is typing after a search', async () => {
        const context = contextWith({ snapshot: { shippingAddress: { postcode: '', country_id: 'IT' } } });
        const { element } = await mountKit({ context });
        vi.useFakeTimers();
        typeTerm(element, 'San ');
        await vi.advanceTimersByTimeAsync(400);
        await element.updateComplete;
        await element.querySelector('hc-point-search')!.updateComplete;
        expect(context.calls.storefront.at(-1)!.path).toContain('?q=San&');
        expect(element.querySelector<HTMLInputElement>('[data-point-search-input]')!.value).toBe('San ');
    });

    it('stops listening to the checkout when it is removed', async () => {
        const { context, unmount } = await mountKit();
        expect(context.subscriberCount()).toBe(1);
        unmount();
        expect(context.subscriberCount()).toBe(0);
    });
});

describe('<hc-pickup-points> opening hours', () => {
    it('names a closed day of the week with a phrase of its own, never the order status "Closed" of core', async () => {
        const context = contextWith({ phrases: { 'Closed all day': 'Fermé toute la journée', Closed: 'Fermée' } });
        const { element } = await mountKit({ context });
        selectButton(element, 'IT12345').click();
        await settle(element);
        const table = element.querySelector('[data-point-card] table');
        expect(table).not.toBeNull();
        const cells = Array.from(table!.querySelectorAll('td')).map((cell) => text(cell));
        expect(cells).toContain('Fermé toute la journée');
        expect(cells).not.toContain('Fermée');
    });
});

describe('<hc-pickup-points> restore', () => {
    it('restores the point of state without a request and without changing value', async () => {
        const first = await mountKit();
        selectButton(first.element, 'IT12345').click();
        await settle(first.element);
        const reported = first.events.last('hyperion-shipping:data')!.detail as ShippingExtensionValue;
        first.unmount();

        const context = contextWith();
        const value = JSON.parse(JSON.stringify(reported)) as ShippingExtensionValue;
        const { element, events } = await mountKit({ context, value });
        expect(context.calls.storefront).toHaveLength(0);
        expect(JSON.stringify(element.value)).toBe(JSON.stringify(reported));
        expect(text(element.querySelector('[data-point-card] [data-point-name]'))).toBe('Locker Porta Venezia');
        // The override comes back with the point's address; validity follows.
        expect(events.all.map((entry) => entry.type)).toEqual(['hyperion-shipping:address-override', 'hyperion-shipping:valid']);
    });

    it('restores a server value that carries only the id, with Change and no request', async () => {
        const context = contextWith();
        const { element, events } = await mountKit({ context, value: { address: { acme_point_id: 'IT12345' } } });
        expect(context.calls.storefront).toHaveLength(0);
        expect(text(element.querySelector('[data-point-card] [data-point-name]'))).toBe('IT12345');
        expect(element.querySelector('[data-point-change]')).not.toBeNull();
        expect(events.all.map((entry) => entry.type)).toEqual(['hyperion-shipping:valid']);
        expect(element.validate()).toBe(true);
    });

    it('resets when the host sets value to null', async () => {
        const { element, events } = await mountKit({ value: { address: { acme_point_id: 'IT12345' } } });
        events.clear();
        element.value = null;
        await settle(element);
        expect(element.querySelector('[data-point-card]')).toBeNull();
        expect(element.querySelector('[data-point-search]')).not.toBeNull();
        expect(events.all.map((entry) => entry.type)).toEqual(['hyperion-shipping:invalid']);
        expect(element.validate()).toBe(false);
    });

    it('keeps its choice when the host hands back the value it reported', async () => {
        const { element, events } = await mountKit();
        selectButton(element, 'IT12345').click();
        await settle(element);
        events.clear();
        element.value = { address: { acme_point_id: 'IT12345' } };
        await settle(element);
        expect(events.all).toHaveLength(0);
        expect(element.validate()).toBe(true);
    });
});
