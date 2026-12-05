// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, describe, expect, it } from 'vitest';

import '../point-card.js';
import type { PointCard } from '../point-card.js';
import { HOSTILE_NAME, HOURS_LABELS, labelledName, point, text } from './fixtures.js';

async function mount(props: Partial<PointCard> = {}): Promise<PointCard> {
    const el = document.createElement('hc-point-card');
    Object.assign(el, {
        point: point({
            id: 'IT1',
            name: 'Locker Porta Venezia',
            distanceM: 1234,
            phone: '02 1234567',
            note: 'Inside the supermarket',
            openingHours: ([1, 2, 3, 4, 5] as const).map((day) => ({ day, open: '08:00', close: '20:00' })),
        }),
        heading: 'Your pickup point',
        changeLabel: 'Change',
        hoursLabel: 'Opening hours',
        hoursLabels: HOURS_LABELS,
        now: new Date(2024, 0, 6, 10, 0),
        ...props,
    });
    document.body.appendChild(el);
    await el.updateComplete;
    return el;
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('<hc-point-card>', () => {
    it('is a group named by its heading, with a Change button named after it', async () => {
        const el = await mount();
        const group = el.querySelector('[role="group"]')!;
        expect(labelledName(group)).toBe('Your pickup point');
        const change = el.querySelector('[data-point-change]')!;
        expect(labelledName(change)).toBe('Change Your pickup point');
        const events: number[] = [];
        el.addEventListener('point-change', () => events.push(1));
        (change as HTMLButtonElement).click();
        expect(events).toEqual([1]);
    });

    it('shows the point, its state of the moment and the week in a disclosure', async () => {
        const el = await mount();
        expect(text(el.querySelector('[data-point-name]'))).toBe('Locker Porta Venezia');
        expect(text(el.querySelector('[data-point-address]'))).toBe('Corso Buenos Aires 1, 20124 Milano');
        expect(text(el.querySelector('[data-point-distance]'))).toBe('1.2 km');
        expect(text(el.querySelector('[data-point-hours]'))).toBe('Closed now · Opens at Mon 08:00');
        expect(text(el.querySelector('[data-point-phone]'))).toBe('02 1234567');
        const week = el.querySelector('details[data-point-week]')!;
        expect(text(week.querySelector('summary'))).toBe('Opening hours');
        expect([...week.querySelectorAll('tr')].map((row) => text(row))).toEqual(['Mon-Fri 08:00-20:00', 'Sat-Sun Closed']);
        expect(week.querySelector('th')!.getAttribute('scope')).toBe('row');
    });

    it('shows a point known only by its id', async () => {
        const el = await mount({
            point: { id: 'IT12345', name: 'IT12345', address: { street: [], city: '', postcode: '', country_id: '' }, available: true } as never,
        });
        expect(text(el.querySelector('[data-point-name]'))).toBe('IT12345');
        expect(el.querySelector('[data-point-address]')).toBeNull();
        expect(el.querySelector('[data-point-change]')).not.toBeNull();
    });

    it('renders a hostile name as text', async () => {
        const el = await mount({ point: point({ id: 'X', name: HOSTILE_NAME }) });
        expect(el.querySelector('img')).toBeNull();
        expect(text(el.querySelector('[data-point-name]'))).toBe(HOSTILE_NAME);
    });

    it('links directions only to a web page', async () => {
        const el = await mount({ directionsUrl: 'https://maps.example/?q=1', directionsLabel: 'Directions' });
        expect(el.querySelector<HTMLAnchorElement>('[data-point-directions]')!.href).toBe('https://maps.example/?q=1');
        el.directionsUrl = 'javascript:alert(1)';
        await el.updateComplete;
        expect(el.querySelector('[data-point-directions]')).toBeNull();
    });

    it('opens directions in a new tab and says so to assistive technology when given the words', async () => {
        const el = await mount({ directionsUrl: 'https://maps.example/?q=1', directionsLabel: 'Directions' });
        const link = el.querySelector<HTMLAnchorElement>('[data-point-directions]')!;
        expect(link.target).toBe('_blank');
        expect(link.rel).toBe('noopener noreferrer');
        expect(link.querySelector('.sr-only')).toBeNull();
        expect(text(link)).toBe('Directions');

        el.newTabLabel = '(opens in a new tab)';
        await el.updateComplete;
        const hint = link.querySelector('.sr-only');
        expect(hint).not.toBeNull();
        expect(text(link)).toBe('Directions (opens in a new tab)');
    });

    it('moves focus to its heading and disables Change while disabled', async () => {
        const el = await mount({ disabled: true });
        el.focusHeading();
        expect(document.activeElement).toBe(el.querySelector('[data-point-card-heading]'));
        expect(el.querySelector<HTMLButtonElement>('[data-point-change]')!.disabled).toBe(true);
    });
});
