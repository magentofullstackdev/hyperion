// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * A payment module that creates the order when the shopper returns from the
 * gateway answers the order request with the id 0. The whole way is real
 * here, from the pipeline through the flow actions and the REST client to
 * the `redirect` element; only the server and the navigation are doubles.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../utils/navigate.js', () => ({ navigateTo: vi.fn() }));

import { configureApiClient, resetApiClientForTests } from '../../../api/client.js';
import { setCheckoutConfig } from '../../../bootstrap-config.js';
import paymentRenderers from '../../../fixtures/payment-renderers.json' with { type: 'json' };
import enUS from '../../../i18n/en_US.json' with { type: 'json' };
import { initFlowActions, resetFlowActionsForTests } from '../../../store/flow-actions.js';
import { resetFlowSelectorsForTests } from '../../../store/flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../../../store/index.js';
import { stopOrderRecovery } from '../../../store/recovery.js';
import { expectedAgreements } from '../../../store/selectors.js';
import type { CheckoutConfig } from '../../../types/config.js';
import type { ShippingMethod } from '../../../types/shipping.js';
import type { Totals } from '../../../types/totals.js';
import { setActiveCatalogForTests, t } from '../../../utils/i18n.js';
import { navigateTo } from '../../../utils/navigate.js';
import '../../payment-renderers/payment-redirect.js';
import type { PaymentRedirect } from '../../payment-renderers/payment-redirect.js';
import { createMockContext, mountPaymentElement } from '../../payment-renderers/__tests__/mock-context.js';
import { registerHosted, resetHostedForTests } from '../element-registry.js';
import type { PaymentEntry } from '../entries.js';
import { placeOrderFromButton, resetPipelineForTests } from '../pipeline.js';
import { patchEntry, patchRow, resetPaymentRowsForTests } from '../row-state.js';

const ORIGIN = window.location.origin;
const SUCCESS = `${ORIGIN}/checkout/onepage/success/`;
const ROUTE = `${ORIGIN}/vendorpsp/redirect/start/`;
const CODE = 'vendor_hosted';
const FLATRATE = { carrier_code: 'flatrate', method_code: 'flatrate' };

const ENTRY: PaymentEntry = {
    ...(paymentRenderers[0] as unknown as PaymentEntry),
    id: CODE,
    method: CODE,
    pattern: null,
    tag: null,
    builtin: 'redirect',
    moduleUrl: null,
    redirectHosts: [],
    redirect: { route: ROUTE, configPath: null },
} as unknown as PaymentEntry;

/** The two kinds of shopper: where the order goes, and what the quote answers while it is active. */
const SHOPPERS = [
    { shopper: 'guest', guest: true, cart: 'guest-carts/masked-1', active: { id: 464, is_active: true } },
    { shopper: 'customer', guest: false, cart: 'carts/mine', active: { id: 465, is_active: true } },
] as const;

type Answer = () => Promise<Response>;
const json = (body: unknown): Answer => async () => new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
});
const lost: Answer = async () => { throw new TypeError('Failed to fetch'); };

describe('an order request answered with the id 0', () => {
    let store: Store;
    let afterPlaceOrder: ReturnType<typeof vi.spyOn>;
    /** The requests sent, as `METHOD path`. */
    let requests: string[];
    /** What the server answers, by `METHOD path`; a request without an answer fails the test. */
    let server: Record<string, Answer>;

    beforeEach(() => {
        setActiveCatalogForTests(enUS);
        setCheckoutConfig({
            defaultSuccessPageUrl: SUCCESS,
            hyperion: { enabled: true, paymentRenderers: [ENTRY] },
        } as unknown as CheckoutConfig);
        resetFlowSelectorsForTests();
        resetFlowActionsForTests();
        requests = [];
        server = {};
        configureApiClient({
            baseUrl: ORIGIN,
            storeCode: 'default',
            readFormKey: () => '',
            fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
                const request = `${init?.method ?? 'GET'} ${String(input).replace(`${ORIGIN}/rest/default/V1/`, '')}`;
                requests.push(request);
                const answer = server[request];
                if (answer === undefined) throw new Error(`no answer prepared for ${request}`);
                return answer();
            }) as typeof fetch,
        });

        // A quote the server confirmed: Place Order has nothing left to save.
        store = createStore();
        setStoreForTests(store);
        store.maskedQuoteId.set('masked-1');
        store.quoteId.set('465' as never);
        store.email.set('ok@example.com');
        store.shippingAddress.set({
            country_id: 'US',
            city: 'Calder',
            firstname: 'Veronica',
            lastname: 'Costello',
            telephone: '555',
            postcode: '49628',
            street: ['6146 Honey Bluff Parkway'],
        });
        store.billingSameAsShipping.set(true);
        store.availableShippingMethods.set([{
            ...FLATRATE, carrier_title: 'Flat Rate', method_title: 'Fixed', amount: 5, base_amount: 5,
            available: true, error_message: '', price_excl_tax: 5, price_incl_tax: 5,
        } as ShippingMethod]);
        store.selectedShippingMethod.set(FLATRATE);
        store.appliedShippingMethod.set(FLATRATE);
        store.availablePaymentMethods.set([{ code: CODE, title: 'Pay on the gateway page' }]);
        store.selectedPaymentMethod.set(CODE);
        store.totals.set({ grand_total: '57.00', base_grand_total: '57.00', items: [], total_segments: [] } as unknown as Totals);
        expectedAgreements.set([]);
        initFlowActions();

        const { element } = mountPaymentElement<PaymentRedirect>('hc-payment-redirect', {
            context: createMockContext().context,
            method: { code: CODE, title: 'Pay on the gateway page' },
            options: { redirect: { route: ROUTE, configPath: null } },
        });
        afterPlaceOrder = vi.spyOn(element, 'afterPlaceOrder');
        registerHosted({ rowKey: CODE, code: CODE, entry: ENTRY, element, beats: new Set() });
        patchEntry(CODE, { load: 'ready' });
        patchRow(CODE, { ready: true });
        vi.mocked(navigateTo).mockClear();
    });

    afterEach(() => {
        stopOrderRecovery();
        resetHostedForTests();
        resetPaymentRowsForTests();
        resetPipelineForTests();
        resetFlowActionsForTests();
        resetApiClientForTests();
        setStoreForTests(null);
        document.body.innerHTML = '';
        vi.restoreAllMocks();
    });

    describe.each(SHOPPERS)('$shopper', ({ guest, cart, active }) => {
        const order = `POST ${cart}/payment-information`;

        beforeEach(() => { store.isGuest.set(guest); });

        it.each([
            ['the number 0', 0],
            ['the string "0"', '0'],
        ])('%s: the redirect entry sends the browser to its route, and the order counts as placed without an id', async (_label, answer) => {
            server[order] = json(answer);

            const result = await placeOrderFromButton();

            expect(result).toEqual({ status: 'done', outcome: { status: 'placed' } });
            expect(requests).toEqual([order]);
            expect(afterPlaceOrder).toHaveBeenCalledTimes(1);
            expect(afterPlaceOrder).toHaveBeenCalledWith({ orderId: 0, successUrl: SUCCESS });
            expect(vi.mocked(navigateTo).mock.calls).toEqual([[ROUTE]]);
            // The cart is handed over: the latch holds while the browser leaves.
            expect(store.orderOutcome.get()).toBe('placed');
            expect(store.isPlacingOrder.get()).toBe(true);
        });

        it('a lost answer with the quote still active goes nowhere, and Place Order can be pressed again', async () => {
            server[order] = lost;
            server[`GET ${cart}`] = json(active);

            const result = await placeOrderFromButton();

            expect(result.status === 'done' && result.outcome.status).toBe('failed');
            expect(requests).toEqual([order, `GET ${cart}`]);
            expect(afterPlaceOrder).not.toHaveBeenCalled();
            expect(navigateTo).not.toHaveBeenCalled();
            expect(store.orderOutcome.get()).toBe('none');
            expect(store.isPlacingOrder.get()).toBe(false);
            expect(store.sectionStatus.get().order?.message).toBe(t('Hyperion_Checkout::order_not_placed_network'));

            server[order] = json(0);
            expect(await placeOrderFromButton()).toEqual({ status: 'done', outcome: { status: 'placed' } });
            expect(vi.mocked(navigateTo).mock.calls).toEqual([[ROUTE]]);
        });
    });
});
