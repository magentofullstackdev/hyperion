// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, describe, expect, it } from 'vitest';

import { runShippingExtensionContract } from '../../../../testing/index.js';
import '../pickup-points.js';
import { PICKUP_POINTS_TAG } from '../pickup-points.js';

const POINTS = {
    points: [{
        id: 'IT12345',
        name: 'Locker Porta Venezia',
        address: { street: ['Corso Buenos Aires 1'], city: 'Milano', postcode: '20124', country_id: 'IT' },
    }],
};

afterEach(() => {
    document.body.innerHTML = '';
});

describe('<hc-pickup-points> follows the shipping extension contract', () => {
    runShippingExtensionContract({
        tag: PICKUP_POINTS_TAG,
        it,
        expect,
        options: {
            options: {
                endpoint: 'acme/lockers/search',
                attribute: 'acme_point_id',
                overrideAddress: true,
                separateBilling: true,
            },
            value: { address: { acme_point_id: 'IT12345' }, summary: { label: 'Your pickup point', lines: ['IT12345'] } },
            context: {
                storefront: (async () => POINTS) as never,
            },
            async interact(element) {
                for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
                element.querySelector<HTMLButtonElement>('[data-point-select="IT12345"]')?.click();
            },
            expectRestored(element) {
                expect(element.querySelector('[data-point-card]')).not.toBeNull();
            },
        },
    });
});
