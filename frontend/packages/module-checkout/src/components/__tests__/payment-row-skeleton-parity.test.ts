// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// @vitest-environment jsdom

/**
 * The placeholder rows of the payment methods (checkout.phtml) against the
 * rows the application draws in their place: the same boxes, and the same
 * layout classes on the two boxes a description and a logo depend on (the
 * text column, whose width decides where the text wraps, and the logo).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../store/flow-actions.js', () => ({
    flowActions: () => ({ savePaymentMethod: vi.fn() }),
    reportPaymentStep: vi.fn(),
}));

import type { PaymentRendererConfig } from '../../../extension-api.js';
import guestFixture from '../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import paymentRenderers from '../../fixtures/payment-renderers.json' with { type: 'json' };
import enUS from '../../i18n/en_US.json' with { type: 'json' };
import { setCheckoutConfig } from '../../bootstrap-config.js';
import { createStore, setStoreForTests } from '../../store/index.js';
import type { CheckoutConfig } from '../../types/config.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import { resetPaymentRowsForTests } from '../payment-host/row-state.js';
import '../payment-method-list.js';
import type { PaymentMethodList } from '../payment-method-list.js';
import { boxes, renderTemplateBlock } from './kit-skeleton-template.js';

const ROWS_BLOCK = '<?php if ($paymentRows !== []): ?>';
const LOGO = `${window.location.origin}/static/wallet.svg`;
const DESCRIPTION = 'You leave the store to pay, and come back once the wallet has confirmed the payment.';

/** Classes that only paint. */
const INK = /^(?:text-(?:transparent|brand|secondary)|select-none|object-contain|block)$/;

interface ServerRow {
    title: string;
    supported: boolean;
    description?: string | null;
    logoUrl?: string | null;
}

const layout = (el: Element | null | undefined): string[] => [...(el?.classList ?? [])].filter((cls) => !INK.test(cls)).sort();

async function appRow(presentation: Partial<PaymentRendererConfig>): Promise<HTMLElement> {
    const base = guestFixture as unknown as CheckoutConfig;
    const entry = { ...paymentRenderers[0], id: 'vendor', method: 'vendor', pattern: null, builtin: null, type: 'redirect', ...presentation };
    setCheckoutConfig({ ...base, hyperion: { ...base.hyperion, paymentRenderers: [entry] } } as unknown as CheckoutConfig);
    const store = createStore();
    setStoreForTests(store);
    store.availablePaymentMethods.set([{ code: 'vendor', title: 'Wallet' }]);
    const list = document.createElement('payment-method-list') as PaymentMethodList;
    document.body.appendChild(list);
    await list.updateComplete;
    const row = list.querySelector('payment-method-row') as HTMLElement & { updateComplete: Promise<unknown> };
    await row.updateComplete;
    return row;
}

const serverRow = (row: ServerRow): HTMLElement =>
    renderTemplateBlock(ROWS_BLOCK, { paymentRows: [row] }).querySelector('[data-hyperion-skeleton-payment-row]') as HTMLElement;

describe('the server placeholder of a payment row (checkout.phtml)', () => {
    beforeEach(() => setActiveCatalogForTests(enUS as Record<string, string>, 'en_US'));

    afterEach(() => {
        document.body.replaceChildren();
        resetPaymentRowsForTests();
    });

    it.each([
        ['a description and a logo', { description: DESCRIPTION, logoUrl: LOGO }],
        ['a description', { description: DESCRIPTION, logoUrl: null }],
        ['a logo', { description: null, logoUrl: LOGO }],
        ['neither', { description: null, logoUrl: null }],
        ['neither key', {}],
    ])('has the boxes of the application with %s', async (_name, presentation) => {
        const app = await appRow(presentation);
        const holder = document.createElement('div');
        const server = serverRow({ title: 'Wallet', supported: true, ...presentation });
        holder.append(server);

        expect(boxes(holder, { edges: true })).toEqual(boxes(app, { edges: true }));
        const [appLabel, serverLabel] = [app.querySelector('label'), server.firstElementChild];
        expect(layout(serverLabel?.children[1])).toEqual(layout(appLabel?.children[1]));
        expect(layout(serverLabel?.children[2])).toEqual(layout(appLabel?.children[2]));
        const words = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
        expect(words(serverLabel)).toBe(words(appLabel));
    });

    it('loads no image and escapes the texts', () => {
        const server = serverRow({ title: 'A & B', supported: true, description: '<b>Pay</b>', logoUrl: LOGO });
        expect(server.querySelector('img, b')).toBeNull();
        expect(server.textContent).toContain('<b>Pay</b>');
    });
});
