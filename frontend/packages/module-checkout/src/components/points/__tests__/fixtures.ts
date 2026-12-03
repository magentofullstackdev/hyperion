// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import type { PickupPoint } from '../../../types/pickup-point.js';
import type { OpeningHoursLabels } from '../../../utils/opening-hours.js';

export const HOSTILE_NAME = '<img src=x onerror="window.__pointXss=1">Locker';

export const HOURS_LABELS: OpeningHoursLabels = {
    openNow: 'Open now',
    closedNow: 'Closed now',
    open24: 'Open 24 hours',
    opensAt: 'Opens at {time}',
    closesAt: 'Closes at {time}',
    closed: 'Closed',
};

export function point(overrides: Partial<PickupPoint> & { id: string }): PickupPoint {
    return {
        name: `Point ${overrides.id}`,
        address: { street: ['Corso Buenos Aires 1'], city: 'Milano', postcode: '20124', country_id: 'IT' },
        available: true,
        ...overrides,
    } as PickupPoint;
}

export const POINTS: PickupPoint[] = [
    point({ id: 'IT1', name: 'Locker Porta Venezia', lat: 45.4781, lng: 9.2055, distanceM: 850,
        openingHours: [{ day: 1, open: '08:00', close: '20:00' }, { day: 7, closed: true }] }),
    point({ id: 'IT2', name: 'Edicola Loreto', available: false, unavailableNote: 'Full today' }),
    point({ id: 'IT3', name: HOSTILE_NAME, lat: 45.48, lng: 9.21 }),
];

export const text = (node: Element | null | undefined): string => (node?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** The accessible name of a control named by `aria-labelledby`. */
export function labelledName(element: Element): string {
    const ids = (element.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
    return ids.map((id) => text(element.ownerDocument.getElementById(id))).join(' ');
}
