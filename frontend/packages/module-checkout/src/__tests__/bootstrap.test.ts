// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import guestFixture from '../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import paymentRenderers from '../fixtures/payment-renderers.json' with { type: 'json' };
import enUS from '../i18n/en_US.json' with { type: 'json' };
import { bootstrap } from '../bootstrap.js';
import { releaseSkeletons, skeletonNode } from '../components/shipping-extension-view.js';
import { renderKitSkeleton } from '../components/__tests__/kit-skeleton-template.js';
import { resetFlowActionsForTests } from '../store/flow-actions.js';
import { resetFlowSelectorsForTests } from '../store/flow-selectors.js';
import { setStoreForTests } from '../store/index.js';
import { setActiveCatalogForTests } from '../utils/i18n.js';
import { setPaymentVisibility } from '../utils/payment-offer.js';

describe('bootstrap failure', () => {
    beforeEach(() => {
        setActiveCatalogForTests(enUS as Record<string, string>, 'en_US');
        document.body.innerHTML = '<div id="checkout-root"><p>skeleton</p></div>';
    });

    afterEach(() => {
        document.body.innerHTML = '';
        vi.restoreAllMocks();
    });

    it('shows one translated line and sends the reason to the console only', async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const island = document.createElement('script');
        island.type = 'application/json';
        island.id = 'checkout-config';
        island.textContent = '{"broken": <html>Backend fetch failed</html>';
        document.body.appendChild(island);

        await expect(bootstrap()).rejects.toThrow();

        const root = document.getElementById('checkout-root')!;
        expect(root.querySelector('[role="alert"]')?.textContent).toBe(enUS['Hyperion_Checkout::bootstrap_error']);
        expect(root.textContent).not.toMatch(/JSON|checkout-config|Backend fetch failed|skeleton/);
        expect(logged).toHaveBeenCalledTimes(1);
        expect(String(logged.mock.calls[0]?.[1])).toContain('checkout-config');
    });
});

describe('bootstrap mount', () => {
    beforeEach(() => {
        // The mount prefetches the payment host when the browser is idle and
        // reads the store then: by that time a test has ended and reset it.
        vi.stubGlobal('requestIdleCallback', vi.fn());
    });

    afterEach(() => {
        document.body.innerHTML = '';
        releaseSkeletons();
        setPaymentVisibility(null);
        resetFlowActionsForTests();
        resetFlowSelectorsForTests();
        setStoreForTests(null);
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('keeps the server placeholders of the shipping kits and draws them under the method list in the first frame', async () => {
        vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('{}', { status: 200 }))));
        document.body.innerHTML = '<div id="checkout-root"><div data-hyperion-checkout-skeleton aria-hidden="true"></div></div>';
        const part = renderKitSkeleton([{ id: 'hyperion_delivery_note', kit: 'delivery-note', label: '', leaveSafe: false }])!;
        document.querySelector('[data-hyperion-checkout-skeleton]')!.appendChild(part);
        const node = part.firstElementChild;
        const island = document.createElement('script');
        island.type = 'application/json';
        island.id = 'checkout-config';
        island.textContent = JSON.stringify(guestFixture);
        document.body.appendChild(island);

        await bootstrap();
        const shipping = document.querySelector('#checkout-root > checkout-app checkout-shipping')!;
        await (shipping as unknown as { updateComplete: Promise<boolean> }).updateComplete;

        expect(document.querySelector('[data-hyperion-checkout-skeleton]')).toBeNull();
        expect(skeletonNode('hyperion_delivery_note')).toBe(node);
        expect(shipping.querySelector('shipping-method-list')?.nextElementSibling).toBe(part);
        expect(part.getAttribute('aria-hidden')).toBe('true');
    });

    it('selects the only method with a row in the first frame when a gateway without credentials is offered next to it', async () => {
        const flatRate = { carrier_code: 'flatrate', method_code: 'flatrate' };
        const rate = { ...flatRate, carrier_title: 'Flat', method_title: 'Fixed', amount: 5, base_amount: 5, available: true };
        // The rates of a confirmed quote are read again after the first
        // paint: the store answers the list the page was built with.
        vi.stubGlobal('fetch', vi.fn((url: RequestInfo | URL) => Promise.resolve(
            new Response(JSON.stringify(String(url).includes('estimate-shipping-methods') ? [rate] : {}), { status: 200 })
        )));
        document.body.innerHTML = '<div id="checkout-root"></div>';
        const config = {
            ...guestFixture,
            payment: { ...guestFixture.payment, braintree: { isActive: true, clientToken: '' } },
            selectedShippingMethod: { ...flatRate, amount: 5 },
            hyperion: {
                ...guestFixture.hyperion,
                paymentRenderers,
                guestQuote: {
                    email: 'guest@example.com',
                    shippingAddress: {
                        firstname: 'Jane', lastname: 'Doe', street: ['1 Main St'], city: 'Austin', postcode: '78701',
                        country_id: 'US', region: 'Texas', region_code: 'TX', region_id: '57', telephone: '5125550100',
                        same_as_billing: '1',
                    },
                    billingAddress: null,
                },
                initial: {
                    shippingMethods: [rate],
                    paymentMethods: [{ code: 'checkmo', title: 'Check' }, { code: 'braintree', title: 'Card' }],
                    appliedShippingMethod: flatRate,
                    quoteAddresses: null,
                    fingerprint: 'f00d',
                },
            },
        };
        const island = document.createElement('script');
        island.type = 'application/json';
        island.id = 'checkout-config';
        island.textContent = JSON.stringify(config);
        document.body.appendChild(island);

        await bootstrap();
        const list = document.querySelector('#checkout-root > checkout-app payment-method-list')!;
        await (list as unknown as { updateComplete: Promise<boolean> }).updateComplete;

        const radios = [...list.querySelectorAll<HTMLInputElement>('input[name="payment_method"]')];
        expect(radios.map((radio) => [radio.id, radio.checked])).toEqual([['hc-pay-checkmo', true]]);
    });
});
