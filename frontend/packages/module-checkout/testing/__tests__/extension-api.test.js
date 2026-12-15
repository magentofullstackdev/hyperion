// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// @ts-check

import { describe, expect, it } from 'vitest';
import { CHECKOUT_SLOT_NAMES, REQUEST_FILTER_NAMES, createMockExtensionApi, createSnapshot } from '../index.js';
import { importSample } from './samples.js';

describe('createMockExtensionApi', () => {
    it('implements every member of CheckoutExtensionApi', () => {
        const api = createMockExtensionApi({ name: 'vendor_extension', options: { brand: 'PSP' } });
        expect(api.apiVersion).toBe('1.0-beta');
        expect(api.name).toBe('vendor_extension');
        expect(api.options).toEqual({ brand: 'PSP' });
        expect(Object.isFrozen(api.options)).toBe(true);
        expect(typeof api.context.snapshot).toBe('function');
        for (const name of ['registerSlot', 'filter', 'registerGate']) expect(typeof /** @type {any} */ (api)[name]).toBe('function');
        expect(CHECKOUT_SLOT_NAMES).toContain('after-agreements');
        expect(REQUEST_FILTER_NAMES).toEqual(['shippingInformation', 'paymentInformation', 'billingAddress']);
    });

    it('records slots by sort order and forgets one whose unsubscribe ran', () => {
        const api = createMockExtensionApi();
        api.registerSlot('after-agreements', 'vendor-second', { sortOrder: 20 });
        const off = api.registerSlot('after-agreements', 'vendor-first', { sortOrder: 10 });
        api.registerSlot('after-email', 'vendor-email');
        expect(api.tagsOf('after-agreements')).toEqual(['vendor-first', 'vendor-second']);
        off();
        expect(api.tagsOf('after-agreements')).toEqual(['vendor-second']);
        expect(api.slots).toHaveLength(3);
    });

    it('refuses an unknown slot, a tag that is not an element name, an unknown filter and a missing function', () => {
        const api = createMockExtensionApi();
        expect(() => api.registerSlot(/** @type {any} */ ('sidebar'), 'vendor-x')).toThrow('not a checkout slot');
        expect(() => api.registerSlot('after-email', 'Vendor')).toThrow('not a custom element name');
        expect(() => api.filter(/** @type {any} */ ('order'), (payload) => payload)).toThrow('not a request');
        expect(() => api.registerGate(/** @type {any} */ (null))).toThrow('must be a function');
        expect(api.problems).toHaveLength(4);
    });

    it('runs the active filters in order on a deep copy', () => {
        const api = createMockExtensionApi();
        api.filter('paymentInformation', (payload) => ({ ...payload, paymentMethod: { ...payload.paymentMethod, first: true } }));
        const off = api.filter('paymentInformation', (payload) => ({ ...payload, email: 'removed@example.com' }));
        api.filter('paymentInformation', (payload) => {
            payload.paymentMethod['mutated'] = true;
            return payload;
        });
        off();
        const payload = { paymentMethod: { method: 'checkmo' } };
        const result = api.runFilter('paymentInformation', payload);
        expect(result).toEqual({ paymentMethod: { method: 'checkmo', first: true, mutated: true } });
        expect(payload).toEqual({ paymentMethod: { method: 'checkmo' } });
    });

    it('evaluates the active gates on a snapshot and counts refresh() calls', () => {
        const api = createMockExtensionApi();
        const gate = api.registerGate((snapshot) => (snapshot.email === '' ? 'Enter your email' : null));
        const removed = api.registerGate(() => 'never shown');
        removed.remove();
        gate.refresh();
        expect(api.evaluateGates(createSnapshot({ email: '' }))).toEqual(['Enter your email']);
        expect(api.evaluateGates(createSnapshot({ email: 'a@example.com' }))).toEqual([null]);
        expect(api.gates[0]?.refreshes).toBe(1);
    });

    it('runs the register() of the sample extension module', async () => {
        const module = await importSample('extension');
        const api = createMockExtensionApi();
        await module.default(api);
        expect(customElements.get('sample-checkout-confirmation')).toBeDefined();
        expect(api.filters.map((entry) => entry.name)).toEqual(['paymentInformation']);
        expect(api.gates).toHaveLength(1);
        expect(api.evaluateGates()[0]).toEqual(expect.any(String));
        expect(api.problems).toEqual([]);
    });
});
