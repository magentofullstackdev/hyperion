// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The order of a hosted page gateway continues on the gateway however the
 * checkout learned of it. A payment module that creates the order when the
 * shopper returns answers the order request with the id 0; an answer that
 * got lost leaves the quote to tell, at once or on a later read. The whole
 * way is real here, from the pipeline through the flow actions and the REST
 * client to the `redirect` element; only the server and the navigation are
 * doubles.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../utils/navigate.js', () => ({ navigateTo: vi.fn() }));

import paymentRenderers from '../../../fixtures/payment-renderers.json' with { type: 'json' };
import type { Store } from '../../../store/index.js';
import { CALL_TIMEOUTS } from '../../../extension/call.js';
import { RECHECK_DELAY_MS } from '../../../store/recovery.js';
import { t } from '../../../utils/i18n.js';
import { navigateTo } from '../../../utils/navigate.js';
import '../../payment-renderers/payment-redirect.js';
import type { PaymentRedirect } from '../../payment-renderers/payment-redirect.js';
import { createMockContext, mountPaymentElement } from '../../payment-renderers/__tests__/mock-context.js';
import type { PaymentEntry } from '../entries.js';
import { loadPaymentHost } from '../host.js';
import '../importer.js';
import { placeOrderFromButton } from '../pipeline.js';
import { closeOrderPage, gone, hostElement, json, lost, refused, openOrderPage, ORIGIN, SHOPPERS, SUCCESS, type Answer } from './order-page.js';

const ROUTE = `${ORIGIN}/vendorpsp/redirect/start/`;
const CODE = 'vendor_hosted';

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

const OTHER = 'vendor_other';
const OTHER_ROUTE = `${ORIGIN}/vendorother/redirect/start/`;
const OTHER_ENTRY: PaymentEntry = { ...ENTRY, id: OTHER, method: OTHER, redirect: { route: OTHER_ROUTE, configPath: null } };

describe('the order of a redirect entry', () => {
    let store: Store;
    let element: PaymentRedirect;
    let otherAfterPlaceOrder: ReturnType<typeof vi.spyOn>;
    let afterPlaceOrder: ReturnType<typeof vi.spyOn>;
    let requests: string[];
    let server: Record<string, Answer>;

    function hostRedirect(entry: PaymentEntry): PaymentRedirect {
        const { element: hosted } = mountPaymentElement<PaymentRedirect>('hc-payment-redirect', {
            context: createMockContext().context,
            method: { code: entry.id, title: entry.id },
            options: { redirect: entry.redirect },
        });
        hostElement(entry, hosted);
        return hosted;
    }

    beforeEach(async () => {
        // The page has the payment host before the first press.
        await loadPaymentHost();
        ({ store, requests, server } = openOrderPage(ENTRY, [OTHER_ENTRY]));
        element = hostRedirect(ENTRY);
        afterPlaceOrder = vi.spyOn(element, 'afterPlaceOrder');
        otherAfterPlaceOrder = vi.spyOn(hostRedirect(OTHER_ENTRY), 'afterPlaceOrder');
        vi.mocked(navigateTo).mockClear();
    });

    afterEach(() => {
        closeOrderPage();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    describe.each(SHOPPERS)('$shopper', ({ guest, cart, active, ordered }) => {
        const order = `POST ${cart}/payment-information`;

        beforeEach(() => { store.isGuest.set(guest); });

        it.each([
            ['the number 0', 0],
            ['the string "0"', '0'],
        ])('answered with %s: the browser goes to the route, and the order counts as placed without an id', async (_label, answer) => {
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

        it('a lost answer whose order the quote confirms opens the route', async () => {
            server[order] = lost;
            server[`GET ${cart}`] = json(ordered);

            const result = await placeOrderFromButton();

            expect(result).toEqual({ status: 'done', outcome: { status: 'placed' } });
            expect(requests).toEqual([order, `GET ${cart}`]);
            expect(vi.mocked(navigateTo).mock.calls).toEqual([[ROUTE]]);
        });

        it('a quote that confirms the order only on a later read opens the route too', async () => {
            vi.useFakeTimers();
            server[order] = lost;
            server[`GET ${cart}`] = lost;
            await placeOrderFromButton();
            expect(store.orderOutcome.get()).toBe('unknown');
            expect(navigateTo).not.toHaveBeenCalled();

            server[`GET ${cart}`] = json(ordered);
            await vi.advanceTimersByTimeAsync(RECHECK_DELAY_MS);

            expect(store.orderOutcome.get()).toBe('placed');
            expect(afterPlaceOrder).toHaveBeenCalledTimes(1);
            expect(afterPlaceOrder).toHaveBeenCalledWith({ orderId: 0, successUrl: SUCCESS });
            expect(vi.mocked(navigateTo).mock.calls).toEqual([[ROUTE]]);
        });

        it('a later read after another method was selected still opens the route: the order belongs to the request that was sent', async () => {
            vi.useFakeTimers();
            server[order] = lost;
            server[`GET ${cart}`] = lost;
            await placeOrderFromButton();
            store.selectedPaymentMethod.set(OTHER);

            server[`GET ${cart}`] = json(ordered);
            await vi.advanceTimersByTimeAsync(RECHECK_DELAY_MS);

            expect(afterPlaceOrder).toHaveBeenCalledTimes(1);
            expect(otherAfterPlaceOrder).not.toHaveBeenCalled();
            expect(vi.mocked(navigateTo).mock.calls).toEqual([[ROUTE]]);
        });

        it('a later read whose element left the page and cannot finish ends with the payment open, never on the success page', async () => {
            vi.useFakeTimers();
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            server[order] = lost;
            server[`GET ${cart}`] = lost;
            await placeOrderFromButton();
            element.remove();
            afterPlaceOrder.mockImplementation(() => new Promise(() => undefined));

            server[`GET ${cart}`] = json(ordered);
            await vi.advanceTimersByTimeAsync(RECHECK_DELAY_MS + CALL_TIMEOUTS.afterPlaceOrder + 1);

            expect(navigateTo).not.toHaveBeenCalled();
            expect(store.orderContinuation.get()).toBe('open');
        });

        describe('once the quote is gone', () => {
            /** The first order request loses its answer and the quote is read as still active. */
            async function firstAttemptJudgedNotPlaced(): Promise<void> {
                server[order] = lost;
                server[`GET ${cart}`] = json(active);
                await placeOrderFromButton();
                expect(store.orderOutcome.get()).toBe('none');
                expect(navigateTo).not.toHaveBeenCalled();
            }

            /** The next press, with the other method; the store completed the first order meanwhile. */
            async function secondPress(answer: Answer, read: Answer = json(ordered)): Promise<void> {
                store.selectedPaymentMethod.set(OTHER);
                server[order] = answer;
                server[`GET ${cart}`] = read;
                await placeOrderFromButton();
                await new Promise((resolve) => setTimeout(resolve, 0));
            }

            it('a second press with another method continues the order of the first one, with the id 0', async () => {
                await firstAttemptJudgedNotPlaced();
                await secondPress(gone);

                expect(store.orderOutcome.get()).toBe('placed');
                expect(afterPlaceOrder).toHaveBeenCalledTimes(1);
                expect(afterPlaceOrder).toHaveBeenCalledWith({ orderId: 0, successUrl: SUCCESS });
                expect(otherAfterPlaceOrder).not.toHaveBeenCalled();
                expect(vi.mocked(navigateTo).mock.calls).toEqual([[ROUTE]]);
            });

            it('without an earlier attempt the order was placed elsewhere: the success page', async () => {
                await secondPress(gone);

                expect(afterPlaceOrder).not.toHaveBeenCalled();
                expect(otherAfterPlaceOrder).not.toHaveBeenCalled();
                expect(vi.mocked(navigateTo).mock.calls).toEqual([[SUCCESS]]);
            });

            it('a second order request the store refused ends the record of the first one', async () => {
                await firstAttemptJudgedNotPlaced();
                await secondPress(refused);
                expect(store.globalError.get()).toBe('The card was declined.');
                await secondPress(gone);

                expect(afterPlaceOrder).not.toHaveBeenCalled();
                expect(vi.mocked(navigateTo).mock.calls).toEqual([[SUCCESS]]);
            });

            it('a second order request the store placed continues with its own element only', async () => {
                await firstAttemptJudgedNotPlaced();
                await secondPress(json(100002));

                expect(afterPlaceOrder).not.toHaveBeenCalled();
                expect(otherAfterPlaceOrder).toHaveBeenCalledWith({ orderId: 100002, successUrl: SUCCESS });
                expect(vi.mocked(navigateTo).mock.calls).toEqual([[OTHER_ROUTE]]);
            });
        });
    });
});
