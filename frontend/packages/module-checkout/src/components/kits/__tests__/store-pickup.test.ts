// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, describe, expect, it } from 'vitest';

import { mountShippingElement, runShippingExtensionContract } from '../../../../testing/index.js';
import { STORE_PICKUP_TAG, StorePickupKit } from '../store-pickup.js';

afterEach(() => {
    document.body.innerHTML = '';
});

describe('<hc-store-pickup>', () => {
    it('keeps its properties, renders nothing and reports neither a value nor a validity', async () => {
        const value = { address: { pickup_location_code: 'store_1' } };
        const mounted = mountShippingElement<StorePickupKit>(STORE_PICKUP_TAG, { options: { available: true }, value });
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(mounted.element.options).toEqual({ available: true });
        expect(mounted.element.value).toBe(value);
        expect(mounted.element.childNodes).toHaveLength(0);
        expect(mounted.element.shadowRoot).toBeNull();
        expect(mounted.events.all).toEqual([]);
        expect('validate' in mounted.element).toBe(false);
    });
});

describe('<hc-store-pickup> contract', () => {
    runShippingExtensionContract({ tag: STORE_PICKUP_TAG, it, expect });
});
