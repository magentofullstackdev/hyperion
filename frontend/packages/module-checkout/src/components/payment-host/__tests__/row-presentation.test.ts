// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../store/flow-actions.js', () => ({
    flowActions: () => ({ savePaymentMethod: vi.fn() }),
    reportPaymentStep: vi.fn(),
}));

import guestFixture from '../../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import paymentRenderers from '../../../fixtures/payment-renderers.json' with { type: 'json' };
import enUS from '../../../i18n/en_US.json' with { type: 'json' };
import { setCheckoutConfig } from '../../../bootstrap-config.js';
import { initFlowSelectors, resetFlowSelectorsForTests } from '../../../store/flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../../../store/index.js';
import type { CheckoutConfig } from '../../../types/config.js';
import { setActiveCatalogForTests } from '../../../utils/i18n.js';
import '../../payment-method-list.js';
import type { PaymentMethodList } from '../../payment-method-list.js';
import { resetHostedForTests } from '../element-registry.js';
import type { PaymentEntry } from '../entries.js';
import { loadPaymentHost, resetPaymentHostForTests } from '../host.js';
import { resetMountForTests } from '../mount.js';
import { resetPaymentRowsForTests } from '../row-state.js';

const ORIGIN = window.location.origin;
const LOGO = `${ORIGIN}/static/version1/frontend/Vendor/theme/en_US/Vendor_Psp/images/wallet.svg`;

/** What `canMakePayment()` of the element class was asked with. */
const asked: Array<{ method: { code: string; title: string }; options: unknown }> = [];

class FamilyElement extends HTMLElement {
    public static readonly hyperionApi = '1';
    public options: unknown;
    public method: unknown;
    public static canMakePayment(args: { method: { code: string; title: string }; options: unknown }): boolean {
        asked.push({ method: args.method, options: args.options });
        return true;
    }
}
customElements.define('vendor-family-card', FamilyElement);

/** An entry as a server without the row presentation keys emits it. */
function bareEntry(patch: Partial<PaymentEntry>): PaymentEntry {
    const base = { ...(paymentRenderers[0] as unknown as Record<string, unknown>) };
    for (const key of ['description', 'logoUrl', 'methods', 'withheld', 'fallbackUrl']) delete base[key];
    return { ...base, builtin: null, sortOrder: 5, ...patch } as unknown as PaymentEntry;
}

const FAMILY = bareEntry({
    id: 'vendor_family',
    pattern: 'vendor_.*',
    type: 'redirect',
    redirect: { route: `${ORIGIN}/vendor/redirect/start`, configPath: null },
});

describe('the row of a payment entry', () => {
    let store: Store;
    let list: PaymentMethodList;

    beforeAll(async () => {
        await loadPaymentHost();
    });

    beforeEach(() => {
        setActiveCatalogForTests(enUS as Record<string, string>, 'en_US');
        asked.length = 0;
    });

    afterEach(() => {
        document.body.replaceChildren();
        resetPaymentRowsForTests();
        resetHostedForTests();
        resetMountForTests();
        resetPaymentHostForTests();
        vi.restoreAllMocks();
    });

    async function settle(): Promise<void> {
        for (let i = 0; i < 5; i += 1) {
            await list.updateComplete;
            await Promise.all(Array.from(list.querySelectorAll('payment-method-row'))
                .map((row) => (row as unknown as { updateComplete: Promise<unknown> }).updateComplete));
            await new Promise((resolve) => setTimeout(resolve, 0));
        }
    }

    /** Every page gets an entry id of its own: a page taken down may still answer for the entries it loaded. */
    let pages = 0;

    async function show(
        presented: PaymentEntry,
        codes: readonly string[],
        extra: { selected?: string; hyperion?: Record<string, unknown>; payment?: Record<string, unknown>; vault?: Record<string, unknown> } = {}
    ): Promise<void> {
        const base = guestFixture as unknown as CheckoutConfig;
        pages += 1;
        const entry = { ...presented, id: `${presented.id}_${pages}` };
        setCheckoutConfig({
            ...base,
            payment: extra.payment ?? {},
            ...(extra.vault ? { vault: extra.vault } : {}),
            hyperion: { ...base.hyperion, paymentRenderers: [...paymentRenderers, entry], ...extra.hyperion },
        } as unknown as CheckoutConfig);
        store = createStore();
        setStoreForTests(store);
        resetFlowSelectorsForTests();
        store.appliedShippingMethod.set({ carrier_code: 'flatrate', method_code: 'flatrate' });
        store.availablePaymentMethods.set(codes.map((code) => ({ code, title: `Method ${code}` })));
        store.selectedPaymentMethod.set(extra.selected ?? null);
        list = document.createElement('payment-method-list') as PaymentMethodList;
        document.body.appendChild(list);
        await settle();
    }

    const radio = (code: string): HTMLInputElement | null => list.querySelector(`input[id="hc-pay-${code}"]`);
    const label = (code: string): HTMLElement => list.querySelector(`label[for="hc-pay-${code}"]`) as HTMLElement;
    const text = (el: Element | null | undefined): string => (el?.textContent ?? '').trim();
    const named = (code: string, attribute: string): string =>
        text(document.getElementById(radio(code)?.getAttribute(attribute) ?? ''));

    describe('title', () => {
        it('is the one the entry gives the method code, else the title of the method', async () => {
            await show({ ...FAMILY, methods: { vendor_a: { title: 'Wallet A' }, vendor_c: {} } }, ['vendor_a', 'vendor_b', 'vendor_c']);
            expect(text(label('vendor_a'))).toBe('Wallet A');
            expect(text(label('vendor_b'))).toBe('Method vendor_b');
            expect(text(label('vendor_c'))).toBe('Method vendor_c');
        });

        it('of a stored token keeps its own rule', async () => {
            const entry = bareEntry({
                id: 'vendor_vault', pattern: null, method: 'vendor_vault', type: 'element', tag: 'vendor-family-card',
                moduleUrl: `${ORIGIN}/static/family.js`, methods: { vendor_vault: { title: 'Stored wallet' } },
            });
            await show(entry, ['vendor_vault'], {
                vault: { vendor_vault: {} },
                payment: { vault: { vendor_vault_0: { config: {
                    code: 'vendor_vault', publicHash: 'hash-1', details: { payerEmail: 'a@example.com' },
                } } } },
            });
            expect(text(list.querySelector('label'))).toBe('PayPal account a@example.com');
        });
    });

    describe('description', () => {
        it('of the method code comes before the one of the entry, as the description of the radio', async () => {
            await show(
                { ...FAMILY, description: 'You leave the store to pay.', methods: { vendor_a: { description: 'Pay with the A app.' } } },
                ['vendor_a', 'vendor_b']
            );
            expect(named('vendor_a', 'aria-labelledby')).toBe('Method vendor_a');
            expect(named('vendor_a', 'aria-describedby')).toBe('Pay with the A app.');
            expect(named('vendor_b', 'aria-describedby')).toBe('You leave the store to pay.');
            expect(label('vendor_a').contains(document.getElementById('hc-pay-vendor_a-description'))).toBe(true);
        });

        it('is plain text', async () => {
            await show({ ...FAMILY, description: '<b>Pay</b> later' }, ['vendor_a']);
            expect(label('vendor_a').querySelector('b')).toBeNull();
            expect(named('vendor_a', 'aria-describedby')).toBe('<b>Pay</b> later');
        });

        it('uses the text color that stays readable on the tint of the selected row', async () => {
            await show({ ...FAMILY, description: 'You leave the store to pay.' }, ['vendor_a'], { selected: 'vendor_a' });
            const line = document.getElementById('hc-pay-vendor_a-description') as HTMLElement;
            expect(line.classList.contains('text-secondary')).toBe(true);
            expect(line.classList.contains('text-muted')).toBe(false);
        });
    });

    describe('logo', () => {
        it('is a decorative image in a fixed box at the end of the label', async () => {
            await show({ ...FAMILY, logoUrl: LOGO, methods: { vendor_b: { logoUrl: `${LOGO}?b` } } }, ['vendor_a', 'vendor_b']);
            const image = label('vendor_a').lastElementChild as HTMLImageElement;
            expect(image.localName).toBe('img');
            expect(image.getAttribute('src')).toBe(LOGO);
            expect(image.getAttribute('alt')).toBe('');
            expect([image.getAttribute('width'), image.getAttribute('height')]).toEqual(['40', '24']);
            expect(['h-6', 'w-10', 'shrink-0', 'object-contain'].every((cls) => image.classList.contains(cls))).toBe(true);
            expect(label('vendor_b').querySelector('img')?.getAttribute('src')).toBe(`${LOGO}?b`);
        });

        it('may come from a static origin of the configuration', async () => {
            const url = 'https://static.shop.example/images/wallet.svg';
            await show({ ...FAMILY, logoUrl: url }, ['vendor_a'], { hyperion: { staticOrigins: ['https://static.shop.example'] } });
            expect(label('vendor_a').querySelector('img')?.getAttribute('src')).toBe(url);
        });

        it.each([
            'https://tracker.example/pixel.gif',
            'javascript:alert(1)',
            'data:image/svg+xml,<svg/>',
        ])('is left out when its URL is %s, with one console warning', async (url) => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            await show({ ...FAMILY, logoUrl: url }, ['vendor_a', 'vendor_b']);
            store.selectedPaymentMethod.set('vendor_a');
            await settle();
            expect(radio('vendor_a')).not.toBeNull();
            expect(list.querySelector('img')).toBeNull();
            expect(warn.mock.calls.filter(([line]) => String(line).includes(url))).toHaveLength(1);
        });
    });

    it('of an element entry shows its logo as a decoration, never a description', async () => {
        const entry = bareEntry({
            id: 'vendor_family', pattern: 'vendor_.*', type: 'element', tag: 'vendor-family-card', moduleUrl: `${ORIGIN}/static/family.js`,
            description: 'Text', logoUrl: LOGO, methods: { vendor_a: { description: 'Text A', logoUrl: LOGO } },
        });
        await show(entry, ['vendor_a']);
        expect(text(label('vendor_a'))).toBe('Method vendor_a');
        expect(radio('vendor_a')?.hasAttribute('aria-describedby')).toBe(false);
        const image = label('vendor_a').querySelector('img') as HTMLImageElement;
        expect(image.getAttribute('src')).toBe(LOGO);
        expect([image.getAttribute('alt'), image.getAttribute('width'), image.getAttribute('height')]).toEqual(['', '40', '24']);
    });

    it('of a stored card shows no logo, also when its entry has one', async () => {
        const entry = bareEntry({
            id: 'vendor_vault', pattern: null, method: 'vendor_vault', type: 'element', tag: 'vendor-family-card',
            moduleUrl: `${ORIGIN}/static/family.js`, logoUrl: LOGO, methods: { vendor_vault: { logoUrl: LOGO } },
        });
        await show(entry, ['vendor_vault'], {
            vault: { vendor_vault: {} },
            payment: { vault: { vendor_vault_0: { config: { code: 'vendor_vault', publicHash: 'hash-1', details: {} } } } },
        });
        expect(list.querySelectorAll('input[name="payment_method"]')).toHaveLength(1);
        expect(list.querySelector('img')).toBeNull();
    });

    it.each([
        ['without the keys', FAMILY],
        ['with empty ones', { ...FAMILY, description: null, logoUrl: null, methods: {}, withheld: [] }],
    ])('keeps its markup %s', async (_name, entry) => {
        await show(entry, ['vendor_a']);
        const markup = (list.querySelector('payment-method-row') as HTMLElement).innerHTML
            .replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').replace(/> </g, '><').trim();
        expect(markup).toBe('<div class="rounded-md border border-subtle bg-surface">'
            + '<label for="hc-pay-vendor_a" class="flex items-start gap-3 p-3 cursor-pointer ">'
            + '<input type="radio" name="payment_method" class="mt-0.5 h-4 w-4 text-accent focus:ring-2 focus:ring-accent" id="hc-pay-vendor_a">'
            + '<span class="text-sm"><span class="font-medium text-brand">Method vendor_a</span></span>'
            + '</label></div>');
    });

    describe('options', () => {
        const entry = bareEntry({
            id: 'vendor_family', pattern: 'vendor_.*', type: 'element', tag: 'vendor-family-card', eager: true,
            moduleUrl: `${ORIGIN}/static/family.js`,
            options: { mode: 'sandbox', issuer: 'none' },
            methods: { vendor_a: { title: 'Wallet A', options: { issuer: 'a' } } },
        });

        it('of the method code are merged over those of the entry, for the element of its row only', async () => {
            await show(entry, ['vendor_a', 'vendor_b'], { selected: 'vendor_a' });
            const first = list.querySelector('vendor-family-card') as FamilyElement;
            expect(first.options).toEqual({ mode: 'sandbox', issuer: 'a' });
            expect(Object.isFrozen(first.options)).toBe(true);
            expect(first.method).toEqual({ code: 'vendor_a', title: 'Wallet A' });

            store.selectedPaymentMethod.set('vendor_b');
            await settle();
            const second = Array.from(list.querySelectorAll('vendor-family-card')).pop() as FamilyElement;
            expect(second.method).toEqual({ code: 'vendor_b', title: 'Method vendor_b' });
            expect(second.options).toEqual({ mode: 'sandbox', issuer: 'none' });
        });

        it('and the title of the method code reach canMakePayment()', async () => {
            await show(entry, ['vendor_a', 'vendor_b']);
            expect(asked).toEqual([
                { method: { code: 'vendor_a', title: 'Wallet A' }, options: { mode: 'sandbox', issuer: 'a' } },
                { method: { code: 'vendor_b', title: 'Method vendor_b' }, options: { mode: 'sandbox', issuer: 'none' } },
            ]);
        });

        it('never replace what a generic entry declares', async () => {
            await show(
                { ...FAMILY, methods: { vendor_a: { options: { issuer: 'a', redirect: { route: 'https://evil.example/' } } } } },
                ['vendor_a'],
                { selected: 'vendor_a' }
            );
            await vi.waitFor(() => expect(list.querySelector('hc-payment-redirect')).not.toBeNull());
            const options = (list.querySelector('hc-payment-redirect') as unknown as { options: Record<string, unknown> }).options;
            expect(options.issuer).toBe('a');
            expect(options.redirect).toEqual(FAMILY.redirect);
        });
    });

    describe('a withheld method code', () => {
        const entry = { ...FAMILY, withheld: ['vendor_b'] };

        it('has no row, not even a diagnostic one, and the other codes of the entry stay', async () => {
            await show(entry, ['vendor_a', 'vendor_b', 'unserved'], { hyperion: { debug: { showUnsupportedPayments: true } } });
            expect(radio('vendor_a')).not.toBeNull();
            expect(radio('vendor_b')).toBeNull();
            expect(Array.from(list.querySelectorAll('[data-payment-unsupported]')).map((row) => row.getAttribute('data-payment-unsupported')))
                .toEqual(['unserved']);
        });

        it('has no diagnostic row when the module of its entry failed either', async () => {
            const failing = bareEntry({
                id: 'vendor_family', pattern: 'vendor_.*', type: 'element', tag: null, eager: true, withheld: ['vendor_b'],
            });
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            await show(failing, ['vendor_a', 'vendor_b'], { hyperion: { debug: { showUnsupportedPayments: true } } });
            expect(Array.from(list.querySelectorAll('[data-payment-unsupported]')).map((row) => row.getAttribute('data-payment-unsupported')))
                .toEqual(['vendor_a']);
        });

        it('does not count as a selected method', async () => {
            await show(entry, ['vendor_a', 'vendor_b'], { selected: 'vendor_b' });
            expect(initFlowSelectors().paymentMethodSelected.get()).toBe(false);
            store.selectedPaymentMethod.set('vendor_a');
            expect(initFlowSelectors().paymentMethodSelected.get()).toBe(true);
        });

        it('is not asked canMakePayment()', async () => {
            const eager = bareEntry({
                id: 'vendor_family', pattern: 'vendor_.*', type: 'element', tag: 'vendor-family-card', eager: true,
                moduleUrl: `${ORIGIN}/static/family.js`, withheld: ['vendor_b'],
            });
            await show(eager, ['vendor_a', 'vendor_b']);
            expect(asked.map(({ method }) => method.code)).toEqual(['vendor_a']);
        });
    });
});
