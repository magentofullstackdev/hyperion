// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Analytics events a script of the page dispatches while the chunk of
// <hyperion-gtag> is still on its way: the entry keeps them, the component
// takes them when it starts, and each one is sent once.
const tag = () => {
    const el = document.createElement('hyperion-gtag');
    el.setAttribute('measurement-id', 'G-TEST12345');
    return el;
};
const dispatch = (name) => document.dispatchEvent(new CustomEvent('hyperion:gtag', { detail: { name, payload: { currency: 'USD' } } }));
const sent = () => (window.dataLayer || []).map((entry) => Array.from(entry)).filter(([kind]) => kind === 'event').map(([, name]) => name);

describe('entry: analytics events before <hyperion-gtag> listens', () => {
    beforeAll(() => {
        delete window.dataLayer;
        delete window.gtag;
        document.body.appendChild(tag());
        document.body.insertAdjacentHTML('beforeend', '<span data-hyperion-gtag-event="begin_checkout" data-hyperion-gtag-payload="{&quot;value&quot;:1}" hidden></span>');
        // The script of Google itself never loads here.
        vi.spyOn(document.head, 'appendChild').mockImplementation((node) => node);
    });

    afterAll(() => {
        document.body.innerHTML = '';
        vi.restoreAllMocks();
    });

    it('are sent once when it starts, after the records of the page and before what follows', async () => {
        await import('../../entry.js');
        expect(customElements.get('hyperion-gtag')).toBeUndefined();
        dispatch('add_shipping_info');
        dispatch('add_payment_info');
        await customElements.whenDefined('hyperion-gtag');
        await vi.waitFor(() => expect(sent()).toContain('begin_checkout'));
        dispatch('view_promotion');
        expect(sent()).toEqual(['begin_checkout', 'add_shipping_info', 'add_payment_info', 'view_promotion']);

        // An element that starts again (moved in the page) finds nothing left.
        const el = document.querySelector('hyperion-gtag');
        el.remove();
        document.body.appendChild(el);
        dispatch('view_cart');
        expect(sent()).toEqual(['begin_checkout', 'add_shipping_info', 'add_payment_info', 'view_promotion', 'view_cart']);
    });
});
