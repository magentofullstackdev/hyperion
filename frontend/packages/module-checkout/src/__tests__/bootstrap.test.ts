// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import guestFixture from '../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import enUS from '../i18n/en_US.json' with { type: 'json' };
import { bootstrap } from '../bootstrap.js';
import { releaseSkeletons, skeletonNode } from '../components/shipping-extension-view.js';
import { renderKitSkeleton } from '../components/__tests__/kit-skeleton-template.js';
import { setActiveCatalogForTests } from '../utils/i18n.js';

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
    afterEach(() => {
        document.body.innerHTML = '';
        releaseSkeletons();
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
});
