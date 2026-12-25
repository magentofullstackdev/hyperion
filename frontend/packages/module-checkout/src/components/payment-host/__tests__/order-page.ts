// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * A checkout ready for its order, for tests of the whole way of an order:
 * the pipeline, the flow actions and the REST client are the real ones, the
 * quote is confirmed (Place Order has nothing left to save), and the server
 * is a table of answers.
 */
import type { PaymentElement } from '../../../../extension-api.js';
import { configureApiClient, resetApiClientForTests } from '../../../api/client.js';
import { setCheckoutConfig } from '../../../bootstrap-config.js';
import guestFixture from '../../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import enUS from '../../../i18n/en_US.json' with { type: 'json' };
import { initFlowActions, resetFlowActionsForTests } from '../../../store/flow-actions.js';
import { resetFlowSelectorsForTests } from '../../../store/flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../../../store/index.js';
import { stopOrderRecovery } from '../../../store/recovery.js';
import { expectedAgreements } from '../../../store/selectors.js';
import type { CheckoutConfig } from '../../../types/config.js';
import type { ShippingMethod } from '../../../types/shipping.js';
import type { Totals } from '../../../types/totals.js';
import { setActiveCatalogForTests } from '../../../utils/i18n.js';
import { registerHosted, resetHostedForTests } from '../element-registry.js';
import type { PaymentEntry } from '../entries.js';
import { resetPipelineForTests } from '../pipeline.js';
import { patchEntry, patchRow, resetPaymentRowsForTests } from '../row-state.js';

export const ORIGIN = window.location.origin;
export const SUCCESS = `${ORIGIN}/checkout/onepage/success/`;

const FLATRATE = { carrier_code: 'flatrate', method_code: 'flatrate' };

export type Answer = () => Promise<Response>;
export const json = (body: unknown): Answer => async () => new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
});
/** The answer of core once the cart of the request is no longer there. */
export const gone: Answer = async () => new Response(JSON.stringify({
    message: 'No such entity with %fieldName = %fieldValue',
    parameters: { fieldName: 'cartId', fieldValue: 465 },
}), { status: 404, headers: { 'Content-Type': 'application/json' } });
/** A refusal of the order by the store. */
export const refused: Answer = async () => new Response(JSON.stringify({ message: 'The card was declined.' }), {
    status: 400,
    headers: { 'Content-Type': 'application/json' },
});
export const lost: Answer = async () => { throw new TypeError('Failed to fetch'); };

/** The two kinds of shopper: where the order goes, and what the quote answers while it is active and once it was ordered. */
export const SHOPPERS = [
    { shopper: 'guest', guest: true, cart: 'guest-carts/masked-1', active: { id: 464, is_active: true }, ordered: { id: 464, is_active: false } },
    { shopper: 'customer', guest: false, cart: 'carts/mine', active: { id: 465, is_active: true }, ordered: { id: 465, is_active: false } },
] as const;

export interface OrderPage {
    readonly store: Store;
    /** The requests sent, as `METHOD path`. */
    readonly requests: string[];
    /** What the server answers, by `METHOD path`; a request without an answer fails like a lost one. */
    readonly server: Record<string, Answer>;
}

/** `others`: the entries of the methods offered next to the selected one. */
export function openOrderPage(entry: PaymentEntry, others: readonly PaymentEntry[] = []): OrderPage {
    const code = entry.method ?? entry.id;
    const requests: string[] = [];
    const server: Record<string, Answer> = {};
    setActiveCatalogForTests(enUS);
    setCheckoutConfig({
        defaultSuccessPageUrl: SUCCESS,
        priceFormat: guestFixture.priceFormat,
        hyperion: { enabled: true, paymentRenderers: [entry, ...others] },
    } as unknown as CheckoutConfig);
    resetFlowSelectorsForTests();
    resetFlowActionsForTests();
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

    const store = createStore();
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
    store.availablePaymentMethods.set([entry, ...others].map(({ id, method }) => ({ code: method ?? id, title: method ?? id })));
    store.selectedPaymentMethod.set(code);
    store.totals.set({ grand_total: '57.00', base_grand_total: '57.00', items: [], total_segments: [] } as unknown as Totals);
    expectedAgreements.set([]);
    initFlowActions();
    return { store, requests, server };
}

/** Put `element` into the row of the entry, ready to pay with. */
export function hostElement(entry: PaymentEntry, element: PaymentElement): void {
    const code = entry.method ?? entry.id;
    registerHosted({ rowKey: code, code, entry, element, beats: new Set() });
    patchEntry(entry.id, { load: 'ready' });
    patchRow(code, { ready: true });
}

/** The store stays: a component taken out of the page may still render once. */
export function closeOrderPage(): void {
    document.body.innerHTML = '';
    stopOrderRecovery();
    resetHostedForTests();
    resetPaymentRowsForTests();
    resetPipelineForTests();
    resetFlowActionsForTests();
    resetApiClientForTests();
}
