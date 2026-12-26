// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'lit';
import { readFileSync } from 'node:fs';

const flow = {
    saveShippingAndEstimateTotals: vi.fn().mockResolvedValue(undefined),
    estimateShippingNow: vi.fn().mockResolvedValue(undefined),
    estimateShipping: vi.fn().mockResolvedValue(undefined),
    refreshPaymentInformation: vi.fn().mockResolvedValue(undefined),
    invalidateBillingSync: vi.fn(),
    flushShippingForm: vi.fn(),
};
vi.mock('../../store/flow-actions.js', () => ({
    flowActions: () => flow,
}));

import type { ShippingExtensionConfig } from '../../../extension-api.js';
import guestFixture from '../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import enUS from '../../i18n/en_US.json' with { type: 'json' };
import { setCheckoutConfig } from '../../bootstrap-config.js';
import { resetCheckoutContextForTests } from '../../extension/context.js';
import { resetGatesForTests } from '../../extension/gates.js';
import { resetExtensionLoaderForTests, setModuleImporterForTests } from '../../extension/loader.js';
import { resetFiltersForTests } from '../../extension/request-filters.js';
import { restoredShippingExtensions } from '../../store/drafts.js';
import { resetFlowSelectorsForTests } from '../../store/flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../../store/index.js';
import { resetValidationRequestsForTests } from '../../store/validation-request.js';
import type { CheckoutConfig } from '../../types/config.js';
import type { ShippingMethod } from '../../types/shipping.js';
import type { TotalSegment, Totals } from '../../types/totals.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import { installShippingExtensions, resetShippingExtensionsForTests } from '../shipping-extension-host.js';
import { cleanSummary, shippingExtensionView, summaryLine } from '../shipping-extension-view.js';
import '../summary-totals.js';
import type { SummaryTotals } from '../summary-totals.js';
import { CHECKOUT_TEMPLATE, boxFacts, boxes, renderTemplateBlock } from './kit-skeleton-template.js';

const ORIGIN = 'https://shop.example';
const TOTALS_BLOCK = '<?php for ($i = 0; $i < $totalsRows; $i++): ?>';
const BAR_BLOCK = '<?php for ($line = 0; $line < $summaryLines; $line++): ?>';
const EDGES = { edges: true } as const;
const SUMMARY = { label: 'Delivery date', lines: ['Tuesday, December 8', 'Morning (9:00 to 13:00)'] };
const TEXT = 'Delivery date, Tuesday, December 8, Morning (9:00 to 13:00)';

const seg = (code: string, title: string, value: string): TotalSegment => ({ code, title, value, area: null });

const TOTALS = {
    ...(guestFixture.totalsData as unknown as Totals),
    subtotal: '52.00', subtotal_incl_tax: '52.00', shipping_amount: '5.00', shipping_incl_tax: '5.00',
    tax_amount: '4.29', grand_total: '61.29',
    total_segments: [
        seg('subtotal', 'Subtotal', '52.00'),
        seg('shipping', 'Shipping & Handling (Flat Rate - Fixed)', '5.00'),
        seg('tax', 'Tax', '4.29'),
        seg('grand_total', 'Grand Total', '61.29'),
    ],
} as Totals;

const rate = (carrier: string, method: string): ShippingMethod => ({
    carrier_code: carrier, method_code: method, carrier_title: carrier, method_title: method,
    amount: 5, base_amount: 5, available: true, error_message: '', price_excl_tax: 5, price_incl_tax: 5,
});
const FLAT = rate('flatrate', 'flatrate');
const TABLE = rate('tablerate', 'bestway');

const created: HTMLElement[] = [];

class TestDate extends HTMLElement {
    public static hyperionApi = '1';
    public context: unknown = null;
    public options: unknown = null;
    public method: unknown = null;
    public value: unknown = null;

    public constructor() {
        super();
        created.push(this);
    }
}

function entry(overrides: Partial<ShippingExtensionConfig> = {}): ShippingExtensionConfig {
    return {
        id: 'vendor_delivery_date',
        match: { carrier: 'flatrate', method: null },
        slot: 'after-methods',
        tag: 'test-summary-date',
        moduleUrl: `${ORIGIN}/static/Vendor_Date/js/date.js`,
        kit: null,
        apiVersion: '1',
        required: false,
        sortOrder: 10,
        options: {},
        phrases: {},
        value: { information: { delivery_date: '2026-12-08' }, summary: SUMMARY },
        ...overrides,
    };
}

function configure(entries: ShippingExtensionConfig[]): void {
    const base = guestFixture as unknown as CheckoutConfig;
    setCheckoutConfig({
        ...base,
        storeCode: 'default',
        hyperion: { ...base.hyperion, enabled: true, extensionApi: '1.0-beta', shippingExtensions: entries },
    } as unknown as CheckoutConfig);
}

async function flush(): Promise<void> {
    for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('the summary line of a shipping extension under the shipping total', () => {
    let store: Store;
    let el: SummaryTotals;

    const lines = (): HTMLElement[] => [...el.querySelectorAll<HTMLElement>('[data-shipping-extension-summary]')];

    async function mount(): Promise<void> {
        el = document.createElement('summary-totals') as SummaryTotals;
        document.body.appendChild(el);
        await el.updateComplete;
    }

    beforeEach(() => {
        for (const fn of Object.values(flow)) fn.mockClear();
        created.length = 0;
        setActiveCatalogForTests(enUS as Record<string, string>, 'en_US');
        configure([entry()]);
        store = createStore();
        setStoreForTests(store);
        store.totals.set(TOTALS);
        store.availableShippingMethods.set([FLAT, TABLE]);
        store.estimateState.set('ready');
        store.selectedShippingMethod.set({ carrier_code: 'flatrate', method_code: 'flatrate' });
        store.appliedShippingMethod.set({ carrier_code: 'flatrate', method_code: 'flatrate' });
        resetFlowSelectorsForTests();
        resetCheckoutContextForTests();
        resetExtensionLoaderForTests(() => ORIGIN);
        setModuleImporterForTests(() => {
            if (!customElements.get('test-summary-date')) customElements.define('test-summary-date', class extends TestDate {});
            return Promise.resolve({});
        });
        resetGatesForTests();
        resetFiltersForTests();
        resetValidationRequestsForTests();
        restoredShippingExtensions.set({});
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(async () => {
        document.body.innerHTML = '';
        resetShippingExtensionsForTests();
        setModuleImporterForTests(null);
        resetFiltersForTests();
        resetGatesForTests();
        await flush();
        setStoreForTests(null);
        vi.restoreAllMocks();
    });

    it('is reserved by the server with a bar of its height: one line of 1rem, no margin, no padding', () => {
        const bar = renderTemplateBlock(BAR_BLOCK, { summaryLines: 1 }).firstElementChild!;
        expect(bar.hasAttribute('data-hyperion-skeleton-summary-line')).toBe(true);
        expect(bar.hasAttribute('data-hyperion-skeleton-total')).toBe(false);
        const dl = document.createElement('dl');
        render(summaryLine(SUMMARY), dl);
        const line = dl.querySelector('[data-shipping-extension-summary]')!;
        // The bar: a box of a fixed 16px. The line: one line of text at 12/16 that never wraps.
        expect(boxFacts(bar, EDGES)).toEqual({ display: 'flex', h: '16', align: 'center' });
        expect(boxFacts(line, EDGES)).toEqual({ display: 'block', font: '12/16' });
        expect(boxes(bar, EDGES)).toEqual([]);
        // The label and the text run on one line, cut instead of wrapped: no box of their own, no margin, no padding.
        expect(line.classList.contains('truncate')).toBe(true);
        expect([...line.children].map((child) => [child.localName, child.className])).toEqual([['dt', 'inline'], ['dd', 'inline']]);
    });

    it('is printed by the server under the shipping row, after the rows the totals sort puts before it', () => {
        const kinds = (scope: Record<string, unknown>): string[] => [...renderTemplateBlock(TOTALS_BLOCK, scope).children]
            .map((child) => (child.hasAttribute('data-hyperion-skeleton-summary-line') ? 'line' : 'total'));
        expect(kinds({ totalsRows: 3, shippingTotalIndex: 1, summaryLines: 1 })).toEqual(['total', 'total', 'line', 'total']);
        expect(kinds({ totalsRows: 4, shippingTotalIndex: 2, summaryLines: 2 })).toEqual(['total', 'total', 'total', 'line', 'line', 'total']);
        expect(kinds({ totalsRows: 2, shippingTotalIndex: 1, summaryLines: 0 })).toEqual(['total', 'total']);
        const source = readFileSync(CHECKOUT_TEMPLATE, 'utf8');
        expect(source).toContain('$summaryLines = $isVirtual ? 0 : $skeleton->getShippingSummaryLineCount($config);');
        expect(source).toContain("foreach (['subtotal' => 10, 'discount' => 20, 'tax' => 40] as $totalCode => $defaultPosition) {");
        expect(source).toContain("(float) ($totalsSort['shipping'] ?? 30)");
    });

    it('is drawn from the first frame, from the value the quote holds, before the shipping extensions are loaded', async () => {
        await mount();
        expect(shippingExtensionView.get()).toBeNull();
        const [line] = lines();
        expect(lines()).toHaveLength(1);
        expect(line!.previousElementSibling).toBe(el.querySelector('[data-total="shipping"]'));
        expect(line!.textContent).toBe(TEXT);
    });

    it('keeps the same node when the shipping extensions take over, and shows no line once the host cleared the value', async () => {
        await mount();
        const first = lines()[0]!;
        installShippingExtensions([entry()]);
        await flush();
        await el.updateComplete;
        expect(shippingExtensionView.get()).not.toBeNull();
        expect(lines()).toEqual([first]);
        expect(first.isConnected).toBe(true);
        expect(first.textContent).toBe(TEXT);

        shippingExtensionView.get()!.clearValue!('vendor_delivery_date');
        await flush();
        await el.updateComplete;
        expect(lines()).toHaveLength(0);
    });

    it('draws no line for an entry the selected rate does not fit, and none on a quote that does not ship', async () => {
        store.selectedShippingMethod.set({ carrier_code: 'tablerate', method_code: 'bestway' });
        await mount();
        expect(lines()).toHaveLength(0);
        store.selectedShippingMethod.set({ carrier_code: 'flatrate', method_code: 'flatrate' });
        await el.updateComplete;
        expect(lines()).toHaveLength(1);
        store.isVirtual.set(true);
        await el.updateComplete;
        expect(lines()).toHaveLength(0);
    });

    it('draws the lines of the entries that say something, lowest sortOrder first, with the real matcher', async () => {
        configure([
            entry({ id: 'b', sortOrder: 30, match: { carrier: '/flat\\w+/', method: null }, value: { summary: { label: 'Note', lines: ['Leave at the door'] } } }),
            entry({ id: 'a', sortOrder: 20 }),
            entry({ id: 'c', sortOrder: 10, value: { information: { x: 1 } } }),
            entry({ id: 'd', sortOrder: 5, match: { carrier: '/flat/', method: null }, value: { summary: { label: 'Never', lines: [] } } }),
            entry({ id: 'e', sortOrder: 1, value: { summary: { label: '  ', lines: [' '] } } }),
        ]);
        await mount();
        expect(lines().map((line) => line.textContent)).toEqual([TEXT, 'Note, Leave at the door']);
    });

    it('says the label once: it is the term, and the description holds what follows it', () => {
        const drawn = (summary: { label: string; lines: string[] }): Array<string | null> => {
            const dl = document.createElement('dl');
            render(summaryLine(summary), dl);
            return [dl.querySelector('dt')!.textContent, dl.querySelector('dd')!.textContent];
        };
        expect(drawn(SUMMARY)).toEqual(['Delivery date, ', 'Tuesday, December 8, Morning (9:00 to 13:00)']);
        expect(drawn({ label: 'Delivery date', lines: [] })).toEqual(['Delivery date', '']);
        expect(drawn({ label: '', lines: ['Leave at the door'] })).toEqual(['', 'Leave at the door']);
    });

    it('never wraps: the text is cut, the whole of it in the title', async () => {
        const long = { label: 'Delivery date', lines: ['Tuesday, December 8, 2026, between nine in the morning and one in the afternoon, at the back door'] };
        configure([entry({ value: { summary: long } })]);
        await mount();
        const line = lines()[0]!;
        expect(line.classList.contains('truncate')).toBe(true);
        expect(line.title).toBe(`Delivery date, ${long.lines[0]}`);
    });

    it('cleans a summary as the server counts it: control characters dropped, blanks out, three lines at most', () => {
        expect(cleanSummary({ label: ' Date\u0007 ', lines: ['a', ' ', 'b', 'c', 'd', 4] })).toEqual({ label: 'Date', lines: ['a', 'b', 'c'] });
        expect(cleanSummary({ label: '', lines: [] })).toBeNull();
        expect(cleanSummary(['Date'])).toBeNull();
        expect(cleanSummary(null)).toBeNull();
    });
});
