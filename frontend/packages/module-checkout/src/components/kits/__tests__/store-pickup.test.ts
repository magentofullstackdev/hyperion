// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ShippingExtensionValue } from '../../../../extension-api.js';
import {
    createCheckoutError,
    createMockShippingContext,
    mountShippingElement,
    runShippingExtensionContract,
    type MockShippingContext,
    type Mounted,
} from '../../../../testing/index.js';
import { setCheckoutConfig } from '../../../bootstrap-config.js';
import type { CheckoutConfig } from '../../../types/config.js';
import { declaredFields, isAddressComplete, missingReplacementFields } from '../../../utils/address-validation.js';
import {
    PICKUP_LOCATIONS_PATH,
    STORE_PICKUP_TAG,
    resetStorePickupAnswers,
    type StorePickupKit,
} from '../store-pickup.js';

const METHOD = {
    carrier_code: 'instore', method_code: 'pickup', carrier_title: 'In-Store Pickup Delivery', method_title: 'In-Store Pickup',
    amount: 0, base_amount: 0,
};

const OPTIONS = {
    available: true,
    websiteCode: 'base',
    delimiter: ':',
    searchRadiusKm: 200,
    searchLimit: 20,
    defaultCountryId: 'US',
    rate: null,
    nameOnAddress: 'collector',
    showAvailability: true,
    distanceUnit: 'km',
    directionsUrl: 'https://maps.example/?q={lat},{lng}',
    map: { adapter: 'none', moduleUrl: null, options: {} },
    skus: [{ sku: 'MH01-XS-Black', qty: 2 }, { sku: '24-MB01', qty: 1 }],
};

const MILANO = {
    pickup_location_code: 'store_milano',
    name: 'Store Milano',
    description: '<p>Mon-Fri 9-18</p><img src="x" onerror="alert(1)"><script>alert(2)</script>',
    latitude: 45.4642,
    longitude: 9.19,
    country_id: 'IT',
    region_id: 739,
    region: 'Milano',
    city: 'Milano',
    street: 'Via Dante 7',
    postcode: '20121',
    phone: '02 0000000',
    extension_attributes: { hyperion_distance_km: 1.2, hyperion_availability: 'all' },
};

const ROMA = {
    pickup_location_code: 'store_roma',
    name: 'Store Roma',
    country_id: 'IT',
    region_id: 750,
    region: 'Roma',
    city: 'Roma',
    street: 'Via del Corso 1',
    postcode: '00186',
    extension_attributes: { hyperion_distance_km: 480, hyperion_availability: 'partial' },
};

type Kit = StorePickupKit & HTMLElement;

function answer(items: readonly unknown[], total = items.length): unknown {
    return { items, total_count: total, search_request: {} };
}

const isArea = (term: string) => (_path: string, init: { body?: unknown } | undefined): boolean =>
    (init?.body as { searchRequest?: { area?: { searchTerm?: string } } } | undefined)?.searchRequest?.area?.searchTerm === term;

const isAll = (_path: string, init: { body?: unknown } | undefined): boolean =>
    (init?.body as { searchRequest?: { area?: unknown } } | undefined)?.searchRequest?.area === undefined;

function contextWith(overrides: Parameters<typeof createMockShippingContext>[0] = {}): MockShippingContext {
    const context = createMockShippingContext({
        snapshot: {
            shippingAddress: {
                firstname: 'Anna', lastname: 'Rossi', street: ['Via Verdi 1'], city: 'Milano',
                postcode: '20121', country_id: 'IT', telephone: '0212345678', region: 'Milano', region_id: 739,
            },
            shippingMethod: METHOD,
        },
        ...overrides,
    });
    context.answerRest(isArea('20121:IT'), answer([MILANO, ROMA]));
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
    const mounted = mountShippingElement<Kit, MockShippingContext>(STORE_PICKUP_TAG, {
        context: init.context ?? contextWith(),
        options: init.options ?? OPTIONS,
        method: METHOD,
        value: init.value ?? null,
    });
    await settle(mounted.element);
    return mounted;
}

const textOf = (node: Element | null | undefined): string => (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
const status = (el: Element): string => textOf(el.querySelector('[data-store-pickup-status]'));
const radio = (el: Element, code: string): HTMLInputElement => el.querySelector<HTMLInputElement>(`[data-store-pickup-radio="${code}"]`)!;
const searchInput = (el: Element): HTMLInputElement => el.querySelector<HTMLInputElement>('[data-point-search-input]')!;
const contactInput = (el: Element, field: string): HTMLInputElement =>
    el.querySelector<HTMLInputElement>(`[data-store-pickup-contact-field="${field}"]`)!;

async function choose(el: Kit, code: string): Promise<void> {
    radio(el, code).click();
    await el.updateComplete;
    el.querySelector<HTMLButtonElement>('[data-store-pickup-collect]')!.click();
    await settle(el);
}

function typeTerm(el: Element, value: string): void {
    const input = searchInput(el);
    input.value = value;
    input.dispatchEvent(new Event('input'));
}

function setContact(el: Element, field: string, value: string): void {
    const input = contactInput(el, field);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
}

const RESTORED: ShippingExtensionValue = {
    address: { pickup_location_code: 'store_milano' },
    summary: { label: 'Pick up at', lines: ['Store Milano', 'Via Dante 7', '20121 Milano'] },
    state: { location: MILANO, contact: { firstname: 'Anna', lastname: 'Rossi', telephone: '0212345678' } },
};

beforeEach(() => {
    resetStorePickupAnswers();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

describe('<hc-store-pickup> search', () => {
    it('searches the postcode of the delivery address with the filtered request at mount', async () => {
        const { element, context } = await mountKit();
        expect(context.calls.rest).toHaveLength(1);
        const call = context.calls.rest[0]!;
        expect(call.path).toBe(PICKUP_LOCATIONS_PATH);
        expect(call.init.method).toBe('POST');
        expect(call.init.signal).toBeInstanceOf(AbortSignal);
        expect(call.init.body).toEqual({
            searchRequest: {
                area: { radius: 200, searchTerm: '20121:IT' },
                scopeType: 'website',
                scopeCode: 'base',
                pageSize: 20,
                currentPage: 1,
                extension_attributes: {
                    products_info: [
                        { sku: 'MH01-XS-Black', extension_attributes: { hyperion_qty: 2 } },
                        { sku: '24-MB01', extension_attributes: { hyperion_qty: 1 } },
                    ],
                },
            },
        });
        expect(searchInput(element).value).toBe('20121');
        expect(status(element)).toBe('Stores found: 2');
        expect(element.querySelectorAll('[data-store-pickup-location]')).toHaveLength(2);
    });

    it('labels the search field as a postcode search', async () => {
        const { element } = await mountKit();
        const input = searchInput(element);
        expect(input.type).toBe('search');
        expect(input.getAttribute('autocomplete')).toBe('postal-code');
        expect(input.getAttribute('enterkeyhint')).toBe('search');
        expect(textOf(element.querySelector(`label[for="${input.id}"]`))).toBe('Find a store');
        expect(element.querySelector('hc-point-search')?.autocomplete).toBe('postal-code');
    });

    it('uses the default country without a typed one and sends no products without a cart', async () => {
        const context = createMockShippingContext({ snapshot: { shippingAddress: { postcode: '78701', country_id: '' }, shippingMethod: METHOD } });
        context.answerRest(isArea('78701:US'), answer([]));
        context.answerRest(isAll, answer([]));
        await mountKit({ context, options: { ...OPTIONS, skus: [] } });
        const body = context.calls.rest[0]!.init.body as { searchRequest: Record<string, unknown> };
        expect(body.searchRequest.area).toEqual({ radius: 200, searchTerm: '78701:US' });
        expect(body.searchRequest).not.toHaveProperty('extension_attributes');
    });

    it('lists every store at first without a term when there are at most searchLimit of them', async () => {
        const context = createMockShippingContext({ snapshot: { shippingAddress: null, shippingMethod: METHOD } });
        context.answerRest(isAll, answer([MILANO, ROMA]));
        const { element } = await mountKit({ context });
        const body = context.calls.rest[0]!.init.body as { searchRequest: Record<string, unknown> };
        expect(body.searchRequest).not.toHaveProperty('area');
        expect(body.searchRequest.pageSize).toBe(50);
        expect(element.querySelectorAll('[data-store-pickup-location]')).toHaveLength(2);
    });

    it('lists nothing at first without a term when the store has more than searchLimit stores', async () => {
        const context = createMockShippingContext({ snapshot: { shippingAddress: null, shippingMethod: METHOD } });
        context.answerRest(isAll, answer([MILANO, ROMA], 3));
        const { element } = await mountKit({ context, options: { ...OPTIONS, searchLimit: 2 } });
        expect(element.querySelectorAll('[data-store-pickup-location]')).toHaveLength(0);
        expect(element.querySelector('[data-store-pickup-results]')?.getAttribute('aria-busy')).toBe('false');
        expect(status(element)).toBe('');
    });

    it('makes no call for 2 characters and searches 350 ms after the third', async () => {
        const { element, context } = await mountKit();
        vi.useFakeTimers();
        context.answerRest(isArea('201:IT'), answer([MILANO]));
        typeTerm(element, '20');
        await vi.advanceTimersByTimeAsync(1000);
        expect(context.calls.rest).toHaveLength(1);
        typeTerm(element, '201');
        await vi.advanceTimersByTimeAsync(349);
        expect(context.calls.rest).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(1);
        expect(context.calls.rest).toHaveLength(2);
    });

    it('answers a term searched before from the page cache, case and spaces aside', async () => {
        const { element, context } = await mountKit();
        typeTerm(element, ' 20121 ');
        searchInput(element).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        await settle(element);
        expect(context.calls.rest).toHaveLength(1);
        expect(status(element)).toBe('Stores found: 2');
    });

    it('keeps the answers across elements of the page and drops them for another cart', async () => {
        const first = await mountKit();
        first.unmount();
        const again = await mountKit();
        expect(again.context.calls.rest).toHaveLength(0);
        again.unmount();
        const otherCart = await mountKit({ options: { ...OPTIONS, skus: [{ sku: '24-MB01', qty: 3 }] } });
        expect(otherCart.context.calls.rest).toHaveLength(1);
    });

    it('drops the answer of a superseded search', async () => {
        const context = contextWith();
        let release: (value: unknown) => void = () => undefined;
        context.answerRest(isArea('slow:IT'), () => new Promise((resolve) => {
            release = resolve;
        }));
        context.answerRest(isArea('fast:IT'), answer([ROMA]));
        const { element } = await mountKit({ context });
        typeTerm(element, 'slow');
        searchInput(element).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        await settle(element);
        expect(element.querySelector('[data-store-pickup-results]')?.getAttribute('aria-busy')).toBe('true');
        const slowSignal = context.calls.rest[1]!.init.signal!;
        typeTerm(element, 'fast');
        searchInput(element).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        await settle(element);
        expect(slowSignal.aborted).toBe(true);
        release(answer([MILANO]));
        await settle(element);
        expect([...element.querySelectorAll('[data-store-pickup-location]')].map((n) => n.getAttribute('data-store-pickup-location')))
            .toEqual(['store_roma']);
    });

    it('reserves two cards while loading, without shimmer under reduced motion', async () => {
        const context = contextWith();
        context.answerRest(isArea('slow:IT'), () => new Promise(() => undefined));
        const { element } = await mountKit({ context });
        typeTerm(element, 'slow');
        searchInput(element).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        await settle(element);
        // The line of the list label, then two cards of the list's minimum height.
        expect(element.querySelector('[data-store-pickup-skeleton] > .h-5')).not.toBeNull();
        const skeleton = element.querySelectorAll('[data-store-pickup-skeleton] > .space-y-2 > div');
        expect(skeleton).toHaveLength(2);
        for (const card of skeleton) {
            expect(card.classList.contains('h-24')).toBe(true);
            expect(card.classList.contains('motion-safe:animate-pulse')).toBe(true);
            expect(card.classList.contains('animate-pulse')).toBe(false);
        }
        expect(status(element)).toBe('Searching...');
    });

    it('shows the full list with a note when the distance search finds nothing, and keeps that for the term', async () => {
        const context = contextWith();
        context.answerRest(isArea('nowhere:IT'), answer([]));
        context.answerRest(isAll, answer([MILANO, ROMA]));
        const { element } = await mountKit({ context });
        typeTerm(element, 'nowhere');
        searchInput(element).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        await settle(element);
        expect(status(element)).toBe('Showing all stores: distances are not available.');
        expect(element.querySelectorAll('[data-store-pickup-location]')).toHaveLength(2);
        const calls = context.calls.rest.length;
        typeTerm(element, 'NOWHERE');
        searchInput(element).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        await settle(element);
        expect(context.calls.rest).toHaveLength(calls);
    });

    it('says when nothing matches and when the search fails', async () => {
        const context = contextWith();
        context.answerRest(isArea('none:IT'), answer([]));
        context.answerRest(isAll, answer([]));
        context.answerRest(isArea('fail:IT'), createCheckoutError('server', 'Server error', 500));
        const { element } = await mountKit({ context });
        typeTerm(element, 'none');
        searchInput(element).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        await settle(element);
        expect(status(element)).toBe('No store matches your search.');
        typeTerm(element, 'fail');
        searchInput(element).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        await settle(element);
        expect(status(element)).toBe('We could not load the stores. Try again.');
        expect(element.querySelectorAll('[role="status"]')).toHaveLength(1);
    });

    it('searches again without the products filter on "Show stores without all items"', async () => {
        const { element, context } = await mountKit();
        context.answerRest((path, init) => isArea('20121:IT')(path, init)
            && !('extension_attributes' in ((init?.body as { searchRequest: object }).searchRequest)), answer([MILANO, ROMA]));
        const toggle = element.querySelector<HTMLInputElement>('[data-store-pickup-unfiltered]')!;
        toggle.click();
        await settle(element);
        const body = context.calls.rest[1]!.init.body as { searchRequest: Record<string, unknown> };
        expect(body.searchRequest).not.toHaveProperty('extension_attributes');
        // Milano was found able to fulfill the cart by the filtered search, Roma was not.
        expect(radio(element, 'store_milano').disabled).toBe(false);
        expect(radio(element, 'store_roma').disabled).toBe(true);
        expect(element.querySelectorAll('[data-store-pickup-availability]')).toHaveLength(1);
    });

    it('shows "Location unavailable" and focuses the search field when the position is refused', async () => {
        const getCurrentPosition = vi.fn((_ok: PositionCallback, refuse?: PositionErrorCallback | null) => {
            refuse?.({ code: 1 } as GeolocationPositionError);
        });
        Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
        try {
            const { element } = await mountKit();
            element.querySelector<HTMLButtonElement>('[data-point-search-locate]')!.click();
            await settle(element);
            expect(status(element)).toBe('Location unavailable, search by postcode instead.');
            expect(document.activeElement).toBe(searchInput(element));
        } finally {
            Reflect.deleteProperty(navigator, 'geolocation');
        }
    });

    it('lists the stores around the position, nearest first, within the search radius', async () => {
        const far = { ...ROMA, pickup_location_code: 'store_far', name: 'Far', latitude: 52.52, longitude: 13.4 };
        const near = { ...ROMA, latitude: 45.47, longitude: 9.2, extension_attributes: {} };
        const getCurrentPosition = vi.fn((ok: PositionCallback) => {
            ok({ coords: { latitude: 45.4642, longitude: 9.19 } } as GeolocationPosition);
        });
        Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
        try {
            const context = contextWith();
            context.answerRest(isAll, answer([far, MILANO, near]));
            const { element } = await mountKit({ context });
            element.querySelector<HTMLButtonElement>('[data-point-search-locate]')!.click();
            await settle(element);
            const body = context.calls.rest[1]!.init.body as { searchRequest: Record<string, unknown> };
            expect(body.searchRequest).not.toHaveProperty('area');
            expect(body.searchRequest.pageSize).toBe(50);
            expect([...element.querySelectorAll('[data-store-pickup-location]')].map((n) => n.getAttribute('data-store-pickup-location')))
                .toEqual(['store_milano', 'store_roma']);
        } finally {
            Reflect.deleteProperty(navigator, 'geolocation');
        }
    });
});

describe('<hc-store-pickup> result list', () => {
    it('is a radio group of native radios named "name, distance, street, city"', async () => {
        const { element } = await mountKit();
        const group = element.querySelector('[role="radiogroup"]')!;
        expect(textOf(document.getElementById(group.getAttribute('aria-labelledby')!))).toBe('Store list');
        const input = radio(element, 'store_milano');
        expect(input.type).toBe('radio');
        const name = input.getAttribute('aria-labelledby')!.split(' ').map((id) => textOf(document.getElementById(id))).join(', ');
        expect(name).toBe('Store Milano, 1.2 km, Via Dante 7, 20121 Milano');
        expect(textOf(document.getElementById(input.getAttribute('aria-describedby')!))).toBe('All items available');
    });

    it('lists a store that cannot fulfill the cart disabled, with the reason as text', async () => {
        const { element } = await mountKit();
        const input = radio(element, 'store_roma');
        expect(input.disabled).toBe(true);
        expect(textOf(document.getElementById(input.getAttribute('aria-describedby')!))).toBe('Some items are not available at this store');
    });

    it('shows no availability when the store does not show it', async () => {
        const { element } = await mountKit({ options: { ...OPTIONS, showAvailability: false } });
        expect(element.querySelectorAll('[data-store-pickup-availability]')).toHaveLength(0);
        expect(radio(element, 'store_milano').hasAttribute('aria-describedby')).toBe(false);
    });

    it('prints the lines of the checked store in the secondary color on its tint, the others stay muted', async () => {
        const { element } = await mountKit();
        radio(element, 'store_milano').click();
        await element.updateComplete;
        const checked = element.querySelector('[data-store-pickup-location="store_milano"]')!;
        expect(checked.className).toContain('bg-accent/5');
        expect(checked.querySelectorAll('.text-muted')).toHaveLength(0);
        expect(checked.querySelector('[data-store-pickup-availability]')!.classList.contains('text-brand')).toBe(true);
        const other = element.querySelector('[data-store-pickup-location="store_roma"]')!;
        expect(other.querySelectorAll('.text-muted').length).toBeGreaterThan(0);
    });

    it('offers "Collect here" on the checked store only', async () => {
        const { element, events } = await mountKit();
        expect(element.querySelector('[data-store-pickup-collect]')).toBeNull();
        radio(element, 'store_milano').click();
        await element.updateComplete;
        const collect = element.querySelectorAll<HTMLButtonElement>('[data-store-pickup-collect]');
        expect(collect).toHaveLength(1);
        expect(collect[0]!.closest('[data-store-pickup-location]')?.getAttribute('data-store-pickup-location')).toBe('store_milano');
        expect(textOf(collect[0])).toBe('Collect here');
        expect(events.of('hyperion-shipping:data')).toHaveLength(0);
    });
});

describe('<hc-store-pickup> choice', () => {
    it('reports the override, the data and the validity in this order', async () => {
        const { element, events } = await mountKit();
        events.clear();
        await choose(element, 'store_milano');
        expect(events.all.map((entry) => entry.type)).toEqual([
            'hyperion-shipping:address-override',
            'hyperion-shipping:data',
            'hyperion-shipping:valid',
        ]);
        expect(events.all[0]!.detail).toEqual({
            address: {
                firstname: 'Anna', lastname: 'Rossi', telephone: '0212345678',
                street: ['Via Dante 7'], city: 'Milano', postcode: '20121', country_id: 'IT',
                region_id: 739, region: 'Milano', save_in_address_book: false,
            },
            keepContact: false,
            separateBilling: true,
        });
        const data = events.all[1]!.detail as Record<string, unknown>;
        expect(data.address).toEqual({ pickup_location_code: 'store_milano' });
        expect(data.summary).toEqual({ label: 'Pick up at', lines: ['Store Milano', 'Via Dante 7', '20121 Milano'] });
        expect((data.state as { contact: unknown }).contact).toEqual({ firstname: 'Anna', lastname: 'Rossi', telephone: '0212345678' });
        expect((data.state as { location: { pickup_location_code: string } }).location.pickup_location_code).toBe('store_milano');
        for (const entry of events.all) expect([entry.bubbles, entry.composed]).toEqual([true, true]);
    });

    it('moves focus to the heading of the chosen store, and back to the search field on "Change store"', async () => {
        const { element, context } = await mountKit();
        await choose(element, 'store_milano');
        const heading = element.querySelector<HTMLElement>('[data-point-card-heading]')!;
        expect(textOf(heading)).toBe('Pick up at');
        expect(heading.getAttribute('tabindex')).toBe('-1');
        expect(document.activeElement).toBe(heading);
        const change = element.querySelector<HTMLButtonElement>('[data-point-change]')!;
        expect(textOf(change)).toBe('Change store');
        change.click();
        await settle(element);
        expect(document.activeElement).toBe(searchInput(element));
        expect(radio(element, 'store_milano').checked).toBe(true);
        expect(context.calls.rest).toHaveLength(1);
    });

    it('renders the store description sanitized inside an open "Opening hours and information"', async () => {
        const { element } = await mountKit();
        await choose(element, 'store_milano');
        const details = element.querySelector<HTMLDetailsElement>('[data-store-pickup-details]')!;
        expect(details.open).toBe(true);
        expect(textOf(details.querySelector('summary'))).toBe('Opening hours and information');
        const body = details.querySelector('[data-store-pickup-description]')!;
        expect(textOf(body.querySelector('p'))).toBe('Mon-Fri 9-18');
        expect(body.querySelector('script')).toBeNull();
        expect(body.querySelector('img')?.hasAttribute('onerror')).toBe(false);
    });

    it('fills the directions link from the template with the coordinates of the store', async () => {
        const { element } = await mountKit();
        await choose(element, 'store_milano');
        expect(element.querySelector<HTMLAnchorElement>('[data-point-directions]')?.href).toBe('https://maps.example/?q=45.4642,9.19');
    });

    it('tells assistive technology that the directions link opens a new tab, in the words of the store', async () => {
        const context = contextWith({ phrases: { '(opens in a new tab)': '(si apre in una nuova scheda)' } });
        const { element } = await mountKit({ context });
        await choose(element, 'store_milano');
        const link = element.querySelector<HTMLAnchorElement>('[data-point-directions]')!;
        expect(link.target).toBe('_blank');
        expect(textOf(link.querySelector('.sr-only'))).toBe('(si apre in una nuova scheda)');
    });

    it('reports the three events again after a completed edit of the collector', async () => {
        const { element, events } = await mountKit();
        await choose(element, 'store_milano');
        events.clear();
        setContact(element, 'telephone', '333 1234567');
        await settle(element);
        expect(events.all.map((entry) => entry.type)).toEqual([
            'hyperion-shipping:address-override',
            'hyperion-shipping:data',
            'hyperion-shipping:valid',
        ]);
        expect((events.all[0]!.detail as { address: { telephone: string } }).address.telephone).toBe('333 1234567');
        events.clear();
        const input = contactInput(element, 'telephone');
        input.dispatchEvent(new Event('change'));
        expect(events.all).toEqual([]);
    });

    it('hides the collector in store mode and names the store on the address', async () => {
        const { element, events } = await mountKit({ options: { ...OPTIONS, nameOnAddress: 'store' } });
        expect(element.querySelector('[data-store-pickup-contact]')).toBeNull();
        await choose(element, 'store_milano');
        const address = (events.of('hyperion-shipping:address-override')[0]!.detail as { address: Record<string, unknown> }).address;
        expect([address.firstname, address.lastname, address.telephone]).toEqual(['Store Milano', 'Store', '0212345678']);
        expect(events.last('hyperion-shipping:valid')).not.toBeNull();
    });

    it('locks the controls while the order is placed', async () => {
        const { element, context, events } = await mountKit();
        radio(element, 'store_milano').click();
        await element.updateComplete;
        context.setSnapshot({ isPlacingOrder: true });
        await settle(element);
        expect(radio(element, 'store_milano').disabled).toBe(true);
        expect(element.querySelector<HTMLButtonElement>('[data-store-pickup-collect]')!.disabled).toBe(true);
        expect(contactInput(element, 'firstname').readOnly).toBe(true);
        expect(searchInput(element).readOnly).toBe(true);
        element.querySelector<HTMLButtonElement>('[data-store-pickup-collect]')!.click();
        await settle(element);
        expect(events.of('hyperion-shipping:data')).toHaveLength(0);
    });
});

describe('<hc-store-pickup> validity', () => {
    it('reports "Choose a store" until a store is chosen, then "Tell us who collects" while a name is missing', async () => {
        const context = contextWith({ snapshot: { shippingAddress: { firstname: '', lastname: '', postcode: '20121', country_id: 'IT' }, shippingMethod: METHOD } });
        const { element, events } = await mountKit({ context });
        expect(events.all.map((entry) => [entry.type, (entry.detail as { message?: string }).message])).toEqual([
            ['hyperion-shipping:invalid', 'Choose a store to collect your order.'],
        ]);
        events.clear();
        await choose(element, 'store_milano');
        expect(events.all.map((entry) => entry.type)).toEqual([
            'hyperion-shipping:address-override', 'hyperion-shipping:data', 'hyperion-shipping:invalid',
        ]);
        expect(events.last('hyperion-shipping:invalid')!.detail).toEqual({ message: 'Tell us who collects the order.' });
        setContact(element, 'firstname', 'Anna');
        setContact(element, 'lastname', 'Rossi');
        expect(events.all[events.all.length - 1]!.type).toBe('hyperion-shipping:valid');
    });

    it('validate() shows the store message on the search field, focuses it and answers false', async () => {
        const { element, events } = await mountKit();
        events.clear();
        expect(element.validate()).toBe(false);
        await settle(element);
        const input = searchInput(element);
        expect(document.activeElement).toBe(input);
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(textOf(document.getElementById(input.getAttribute('aria-describedby')!))).toBe('Choose a store to collect your order.');
        // The host already holds this validity: nothing is repeated.
        expect(events.all).toEqual([]);
    });

    it('validate() marks the empty name fields, focuses the first and answers false; true once complete', async () => {
        const context = contextWith({ snapshot: { shippingAddress: { firstname: '', lastname: '', postcode: '20121', country_id: 'IT' }, shippingMethod: METHOD } });
        const { element } = await mountKit({ context });
        await choose(element, 'store_milano');
        expect(element.validate()).toBe(false);
        await settle(element);
        const first = contactInput(element, 'firstname');
        expect(document.activeElement).toBe(first);
        expect(first.getAttribute('aria-invalid')).toBe('true');
        expect(textOf(document.getElementById(first.getAttribute('aria-describedby')!))).toBe('This is a required field.');
        expect(contactInput(element, 'telephone').hasAttribute('aria-invalid')).toBe(false);
        setContact(element, 'firstname', 'Anna');
        setContact(element, 'lastname', 'Rossi');
        expect(element.validate()).toBe(true);
    });
});

describe('<hc-store-pickup> fields the store requires', () => {
    const TORINO = {
        pickup_location_code: 'store_torino',
        name: 'Store Torino',
        country_id: 'IT',
        region_id: 755,
        region: 'Torino',
        city: 'Torino',
        street: 'Via Roma 3',
        postcode: '10121',
        extension_attributes: { hyperion_distance_km: 120, hyperion_availability: 'all' },
    };

    function installConfig(extra: Record<string, unknown> = {}): void {
        setCheckoutConfig({ hyperion: { checkoutVersion: '2.0.0', enabled: true }, telephoneConfig: 'req', ...extra } as unknown as CheckoutConfig);
    }

    function noPhoneContext(phrases: Readonly<Record<string, string>> = {}): MockShippingContext {
        const context = contextWith({
            phrases,
            snapshot: {
                shippingAddress: { firstname: 'Anna', lastname: 'Rossi', street: [], city: '', postcode: '20121', country_id: 'IT', telephone: '' },
                shippingMethod: METHOD,
            },
        });
        context.answerRest(isArea('20121:IT'), answer([MILANO, TORINO]));
        return context;
    }

    const overrideOf = (events: Mounted<Kit, MockShippingContext>['events']): Record<string, unknown> =>
        (events.last('hyperion-shipping:address-override')!.detail as { address: Record<string, unknown> }).address;

    const labelText = (el: Element, field: string): string => {
        const input = contactInput(el, field);
        return textOf(el.querySelector(`label[for="${input.id}"]`));
    };

    afterEach(() => {
        setCheckoutConfig(null as unknown as CheckoutConfig);
    });

    it('requires the collector\'s phone when the store requires a telephone and the chosen store has none', async () => {
        installConfig();
        const { element, events } = await mountKit({ context: noPhoneContext() });
        expect(contactInput(element, 'telephone').required).toBe(false);
        await choose(element, 'store_torino');
        const phone = contactInput(element, 'telephone');
        expect(phone.required).toBe(true);
        expect(labelText(element, 'telephone')).toBe('Phone Number *');
        expect(events.last('hyperion-shipping:invalid')!.detail).toEqual({ message: 'Tell us who collects the order.' });
        expect(events.all[events.all.length - 1]!.type).toBe('hyperion-shipping:invalid');
        expect(element.validate()).toBe(false);
        await settle(element);
        expect(document.activeElement).toBe(phone);
        expect(phone.getAttribute('aria-invalid')).toBe('true');
        expect(textOf(document.getElementById(phone.getAttribute('aria-describedby')!))).toBe('This is a required field.');
        setContact(element, 'telephone', '011 7654321');
        await settle(element);
        expect(events.all[events.all.length - 1]!.type).toBe('hyperion-shipping:valid');
        expect(overrideOf(events).telephone).toBe('011 7654321');
        expect(element.validate()).toBe(true);
    });

    it('keeps the phone optional when the chosen store has one to fall back to', async () => {
        installConfig();
        const { element, events } = await mountKit({ context: noPhoneContext() });
        await choose(element, 'store_milano');
        expect(contactInput(element, 'telephone').required).toBe(false);
        expect(labelText(element, 'telephone')).toBe('Phone Number');
        expect(overrideOf(events).telephone).toBe('02 0000000');
        expect(events.all[events.all.length - 1]!.type).toBe('hyperion-shipping:valid');
    });

    it('keeps the phone optional when the store does not require a telephone', async () => {
        installConfig({ telephoneConfig: 'opt' });
        const { element, events } = await mountKit({ context: noPhoneContext() });
        await choose(element, 'store_torino');
        expect(contactInput(element, 'telephone').required).toBe(false);
        expect(events.all[events.all.length - 1]!.type).toBe('hyperion-shipping:valid');
    });

    it('marks the first and last name with the visible required marker, the optional phone without it', async () => {
        installConfig();
        const { element } = await mountKit({ context: noPhoneContext() });
        expect(labelText(element, 'firstname')).toBe('First Name *');
        expect(labelText(element, 'lastname')).toBe('Last Name *');
        expect(labelText(element, 'telephone')).toBe('Phone Number');
        const marker = element.querySelector(`label[for="${contactInput(element, 'firstname').id}"] span`)!;
        expect(marker.getAttribute('aria-hidden')).toBe('true');
        expect(marker.classList.contains('text-danger')).toBe(true);
    });

    it('names the phone as a field it cannot collect in store mode, where it draws no collector', async () => {
        installConfig();
        const { element, events } = await mountKit({ context: noPhoneContext(), options: { ...OPTIONS, nameOnAddress: 'store' } });
        await choose(element, 'store_torino');
        expect(element.querySelector('[data-store-pickup-contact]')).toBeNull();
        const message = 'In-store pickup is not available, the address requires a field that cannot be entered here: Phone Number.';
        expect(events.all[events.all.length - 1]!.type).toBe('hyperion-shipping:invalid');
        expect(events.last('hyperion-shipping:invalid')!.detail).toEqual({ message });
        expect(textOf(element.querySelector('[data-store-pickup-status]'))).toBe(message);
        resetStorePickupAnswers();
        const milano = await mountKit({ context: noPhoneContext(), options: { ...OPTIONS, nameOnAddress: 'store' } });
        await choose(milano.element, 'store_milano');
        expect(milano.events.all[milano.events.all.length - 1]!.type).toBe('hyperion-shipping:valid');
    });

    it('keeps the boxes of its first render for a restored store it cannot complete, and shows the reason once validated', async () => {
        installConfig({ companyConfig: 'req' });
        const { element, events } = await mountKit({ context: noPhoneContext(), value: RESTORED });
        const line = element.querySelector('[data-store-pickup-status]')!;
        const message = 'In-store pickup is not available, the address requires a field that cannot be entered here: Company.';
        expect(events.last('hyperion-shipping:invalid')!.detail).toEqual({ message });
        expect(line.classList.contains('sr-only')).toBe(true);
        expect(element.validate()).toBe(false);
        await settle(element);
        expect(line.classList.contains('sr-only')).toBe(false);
        expect(textOf(line)).toBe(message);
    });

    it('is not valid when the address needs a field it cannot collect, and names that field in its status line', async () => {
        installConfig({ companyConfig: 'req' });
        const { element, events } = await mountKit({ context: noPhoneContext() });
        await choose(element, 'store_milano');
        const message = 'In-store pickup is not available, the address requires a field that cannot be entered here: Company.';
        expect(events.all[events.all.length - 1]!.type).toBe('hyperion-shipping:invalid');
        expect(events.last('hyperion-shipping:invalid')!.detail).toEqual({ message });
        const line = element.querySelector('[data-store-pickup-status]')!;
        expect(line.getAttribute('role')).toBe('status');
        expect(textOf(line)).toBe(message);
        expect(line.classList.contains('sr-only')).toBe(false);
        expect(line.classList.contains('text-danger')).toBe(true);
        expect(element.querySelector('[data-store-pickup-contact-field="company"]')).toBeNull();
        expect(element.validate()).toBe(false);
    });

    it('names every built-in field it cannot collect, in the words of the store, in both name modes', async () => {
        installConfig({ faxConfig: 'req', hyperion: { checkoutVersion: '2.0.0', enabled: true, nameFields: { prefix: { show: 'req', options: [] } } } });
        const context = noPhoneContext({ Fax: 'Telefax', 'Name Prefix': 'Titolo' });
        for (const nameOnAddress of ['collector', 'store']) {
            resetStorePickupAnswers();
            const { element, events } = await mountKit({ context, options: { ...OPTIONS, nameOnAddress } });
            await choose(element, 'store_milano');
            expect(events.last('hyperion-shipping:invalid')!.detail).toEqual({
                message: 'In-store pickup is not available, the address requires a field that cannot be entered here: Titolo, Telefax.',
            });
            element.remove();
        }
    });

    it('asks nothing of the fields the store declares on top of the built-in ones, like the checkout for a replaced address', async () => {
        installConfig();
        declaredFields.set({ missing: () => ['tax_code'], render: () => null, describe: () => null });
        try {
            const { element, events } = await mountKit({ context: noPhoneContext() });
            await choose(element, 'store_milano');
            expect(events.all[events.all.length - 1]!.type).toBe('hyperion-shipping:valid');
            expect(missingReplacementFields(overrideOf(events) as never)).toEqual([]);
        } finally {
            declaredFields.set(null);
        }
    });

    it('reports valid exactly when the address it puts in place of the typed one is complete for the checkout', async () => {
        const cases: [Record<string, unknown>, string, string][] = [
            [{}, 'store_torino', 'collector'],
            [{}, 'store_milano', 'collector'],
            [{ telephoneConfig: 'opt' }, 'store_torino', 'collector'],
            [{}, 'store_torino', 'store'],
            [{ companyConfig: 'req' }, 'store_milano', 'store'],
            [{ faxConfig: 'req' }, 'store_milano', 'collector'],
        ];
        for (const [config, code, nameOnAddress] of cases) {
            installConfig(config);
            resetStorePickupAnswers();
            const { element, events } = await mountKit({ context: noPhoneContext(), options: { ...OPTIONS, nameOnAddress } });
            await choose(element, code);
            const valid = events.all[events.all.length - 1]!.type === 'hyperion-shipping:valid';
            expect([config, code, nameOnAddress, valid]).toEqual([config, code, nameOnAddress, isAddressComplete(overrideOf(events) as never)]);
            element.remove();
        }
    });
});

describe('<hc-store-pickup> restore', () => {
    it('draws the chosen store and the collector in its first render, from value, without a request', async () => {
        const context = contextWith();
        const mounted = mountShippingElement<Kit, MockShippingContext>(STORE_PICKUP_TAG, {
            context, options: OPTIONS, method: METHOD, value: RESTORED,
        });
        await mounted.element.updateComplete;
        const element = mounted.element;
        expect(context.calls.rest).toHaveLength(0);
        expect(element.querySelector('[data-store-pickup-results]')).toBeNull();
        expect(element.querySelector('[data-store-pickup-skeleton]')).toBeNull();
        expect(textOf(element.querySelector('[data-point-card] [data-point-name]'))).toBe('Store Milano');
        expect(textOf(element.querySelector('[data-point-card] [data-point-address]'))).toBe('Via Dante 7, 20121 Milano');
        expect(contactInput(element, 'firstname').value).toBe('Anna');
        expect(contactInput(element, 'lastname').value).toBe('Rossi');
        expect(contactInput(element, 'telephone').value).toBe('0212345678');
        expect(element.querySelector<HTMLDetailsElement>('[data-store-pickup-details]')?.open).toBe(false);
        await settle(element);
        expect(context.calls.rest).toHaveLength(0);
    });

    it('heads its panel one level under the shipping section (h3, in the place of the address heading), the chosen store one level under it', async () => {
        const { element } = await mountKit({ value: RESTORED });
        const headings = [...element.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((h) => [h.localName, textOf(h)]);
        expect(headings).toEqual([['h3', 'Pick up in store'], ['h4', 'Pick up at']]);
    });

    it('shows the details of a store restored from the value collapsed: the summary line only, the description in the document', async () => {
        const mounted = mountShippingElement<Kit, MockShippingContext>(STORE_PICKUP_TAG, {
            context: contextWith(), options: OPTIONS, method: METHOD, value: RESTORED,
        });
        await mounted.element.updateComplete;
        const details = mounted.element.querySelector<HTMLDetailsElement>('[data-store-pickup-details]')!;
        expect(details.open).toBe(false);
        expect(details.hasAttribute('open')).toBe(false);
        expect(textOf(details.querySelector('summary'))).toBe('Opening hours and information');
        expect(textOf(details.querySelector('[data-store-pickup-description] p'))).toBe('Mon-Fri 9-18');
    });

    it('opens the details when the shopper chooses the restored store again through "Change store"', async () => {
        const { element } = await mountKit({ value: RESTORED });
        expect(element.querySelector<HTMLDetailsElement>('[data-store-pickup-details]')!.open).toBe(false);
        element.querySelector<HTMLElement>('[data-point-change]')!.click();
        await settle(element);
        await choose(element, 'store_milano');
        expect(element.querySelector<HTMLDetailsElement>('[data-store-pickup-details]')!.open).toBe(true);
    });

    it('keeps the details as the shopper left them through later renders', async () => {
        const { element } = await mountKit({ value: RESTORED });
        const restored = element.querySelector<HTMLDetailsElement>('[data-store-pickup-details]')!;
        restored.open = true;
        setContact(element, 'telephone', '0299999999');
        await settle(element);
        expect(element.querySelector('[data-store-pickup-details]')).toBe(restored);
        expect(restored.open).toBe(true);

        const chosen = await mountKit();
        await choose(chosen.element, 'store_milano');
        const details = chosen.element.querySelector<HTMLDetailsElement>('[data-store-pickup-details]')!;
        details.open = false;
        setContact(chosen.element, 'telephone', '0299999999');
        await settle(chosen.element);
        expect(details.open).toBe(false);
    });

    it('reports the override, the data and the validity once on restore', async () => {
        const { events, element } = await mountKit({ value: RESTORED });
        expect(events.all.map((entry) => entry.type)).toEqual([
            'hyperion-shipping:address-override',
            'hyperion-shipping:data',
            'hyperion-shipping:valid',
        ]);
        expect(events.all[1]!.detail).toEqual(RESTORED);
        expect(element.validate()).toBe(true);
    });

    it('reopens the search with the reason when the value goes to null', async () => {
        const { element, events, context } = await mountKit({ value: RESTORED });
        element.querySelector<HTMLElement>('[data-point-card-heading]')!.focus();
        events.clear();
        element.value = null;
        await settle(element);
        expect(element.querySelector('[data-point-card]')).toBeNull();
        expect(searchInput(element)).not.toBeNull();
        expect(status(element)).toBe('The store can no longer fulfill the order.');
        expect(events.all.map((entry) => [entry.type, (entry.detail as { message?: string }).message])).toEqual([
            ['hyperion-shipping:invalid', 'Choose a store to collect your order.'],
        ]);
        expect(events.of('hyperion-shipping:address-override')).toHaveLength(0);
        expect(document.activeElement).toBe(searchInput(element));
        expect(context.calls.rest).toHaveLength(0);
    });

    it('sends no address of its own when it is removed', async () => {
        const { element, events, unmount } = await mountKit({ value: RESTORED });
        events.clear();
        unmount();
        await settle(element);
        expect(events.of('hyperion-shipping:address-override')).toHaveLength(0);
    });
});

describe('<hc-store-pickup> contract', () => {
    beforeEach(() => {
        resetStorePickupAnswers();
    });
    runShippingExtensionContract({ tag: STORE_PICKUP_TAG, it, expect });
    runShippingExtensionContract({ tag: STORE_PICKUP_TAG, it, expect, options: { method: METHOD, options: OPTIONS } });
    runShippingExtensionContract({
        tag: STORE_PICKUP_TAG,
        it,
        expect,
        options: {
            method: METHOD,
            options: OPTIONS,
            value: RESTORED,
            expectRestored: (element) => {
                expect(element.querySelector('[data-point-card]')).not.toBeNull();
            },
        },
    });
});
