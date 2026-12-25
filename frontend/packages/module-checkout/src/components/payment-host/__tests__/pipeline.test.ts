// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const flow = vi.hoisted(() => ({
    prepareOrder: vi.fn(),
    submitOrder: vi.fn(),
    cancelOrder: vi.fn(),
    confirmOrderPlaced: vi.fn(),
    savePaymentInformation: vi.fn(),
    refreshPaymentInformation: vi.fn(),
    resolveLostOrder: vi.fn(),
}));
vi.mock('../../../store/flow-actions.js', () => ({ flowActions: () => flow }));
vi.mock('../../../utils/navigate.js', () => ({ navigateTo: vi.fn() }));

import type { PaymentElement } from '../../../../extension-api.js';
import paymentRenderers from '../../../fixtures/payment-renderers.json' with { type: 'json' };
import enUS from '../../../i18n/en_US.json' with { type: 'json' };
import { setCheckoutConfig } from '../../../bootstrap-config.js';
import { createStore, setStoreForTests, type Store } from '../../../store/index.js';
import type { CheckoutConfig } from '../../../types/config.js';
import { setActiveCatalogForTests, t } from '../../../utils/i18n.js';
import { navigateTo } from '../../../utils/navigate.js';
import { CALL_TIMEOUTS } from '../../../extension/call.js';
import { publicError } from '../../../extension/public-error.js';
import { renderSlotElements } from '../../../extension/slot-render.js';
import { reportFailure } from '../../../store/section-status.js';
import { validationRequests } from '../../../store/validation-request.js';
import { shippingExtensionView, type ShippingExtensionView } from '../../shipping-extension-view.js';
import { registerHosted, resetHostedForTests } from '../element-registry.js';
import type { PaymentEntry } from '../entries.js';
import {
    continueRecoveredOrder,
    noteOrderAnswer,
    notifyOrderNotPlaced,
    paymentPipelineFor,
    placeOrderForRow,
    requestCheckoutValidation,
    resetPipelineForTests,
    runOrder,
} from '../pipeline.js';
import { patchEntry, resetPaymentRowsForTests } from '../row-state.js';

const ORIGIN = window.location.origin;
const SUCCESS = `${ORIGIN}/checkout/onepage/success/`;

const VENDOR: PaymentEntry = {
    ...(paymentRenderers[0] as unknown as PaymentEntry),
    id: 'vendor_psp',
    method: 'vendor_psp',
    pattern: null,
    tag: 'vendor-psp-card',
    builtin: null,
    moduleUrl: `${ORIGIN}/static/Vendor_Psp/js/card.js`,
    redirectHosts: ['pay.vendor-psp.example'],
};

let store: Store;
let calls: string[];

/** A payment element double, hosted for the row `vendor_psp`. */
function host(element: Partial<PaymentElement>, entry: PaymentEntry = VENDOR): { element: PaymentElement; beats: Set<() => void> } {
    const beats = new Set<() => void>();
    const hosted = element as PaymentElement;
    registerHosted({ rowKey: 'vendor_psp', code: 'vendor_psp', entry, element: hosted, beats });
    return { element: hosted, beats };
}

describe('the order pipeline', () => {
    beforeEach(() => {
        setActiveCatalogForTests(enUS);
        setCheckoutConfig({
            defaultSuccessPageUrl: SUCCESS,
            hyperion: { paymentRenderers: [...paymentRenderers, VENDOR] },
        } as unknown as CheckoutConfig);
        store = createStore();
        setStoreForTests(store);
        store.availablePaymentMethods.set([{ code: 'vendor_psp', title: 'Vendor' }, { code: 'checkmo', title: 'Check' }]);
        store.selectedPaymentMethod.set('vendor_psp');
        patchEntry('vendor_psp', { load: 'ready' });
        calls = [];
        flow.prepareOrder.mockReset().mockImplementation(async () => { calls.push('prepare'); return { status: 'ready' }; });
        flow.submitOrder.mockReset().mockImplementation(async () => { calls.push('submit'); return 100001; });
        flow.cancelOrder.mockReset().mockImplementation(() => { calls.push('cancel'); });
        flow.confirmOrderPlaced.mockReset().mockImplementation(() => { calls.push('confirm'); });
        flow.savePaymentInformation.mockReset().mockResolvedValue(true);
        flow.resolveLostOrder.mockReset().mockResolvedValue(null);
        vi.mocked(navigateTo).mockClear();
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        resetHostedForTests();
        resetPaymentRowsForTests();
        resetPipelineForTests();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('prepares, validates, collects the data on the settled quote, orders with it and continues on the success page', async () => {
        host({
            validate: vi.fn(async () => { calls.push('validate'); return true; }),
            getPaymentData: vi.fn(async () => { calls.push('data'); return { additional_data: { nonce: 'n-1' } }; }),
        });

        const result = await runOrder(null, null);

        expect(calls).toEqual(['prepare', 'validate', 'data', 'submit']);
        expect(flow.submitOrder).toHaveBeenCalledWith({ additional_data: { nonce: 'n-1' } });
        expect(result).toEqual({ status: 'done', outcome: { status: 'placed', orderId: 100001 } });
        expect(navigateTo).toHaveBeenCalledWith(SUCCESS);
    });

    it('dispatches no event of its own: the one before-place-order is the one prepareOrder sends', async () => {
        const listener = vi.fn();
        document.addEventListener('hyperion:checkout:before-place-order', listener);
        host({});
        await runOrder(null, null);
        document.removeEventListener('hyperion:checkout:before-place-order', listener);
        expect(listener).not.toHaveBeenCalled();
        expect(flow.prepareOrder).toHaveBeenCalledTimes(1);
    });

    it('stops at a closed gate without asking the element anything', async () => {
        const getPaymentData = vi.fn();
        host({ getPaymentData });
        flow.prepareOrder.mockResolvedValue({ status: 'blocked', reason: 'agreements' });

        expect(await runOrder(null, null)).toEqual({ status: 'blocked', reason: 'agreements' });
        expect(getPaymentData).not.toHaveBeenCalled();
        expect(flow.submitOrder).not.toHaveBeenCalled();
    });

    it('asks the element to show what it misses when the gate found its own step incomplete', async () => {
        const validate = vi.fn().mockResolvedValue(false);
        host({ validate });
        flow.prepareOrder.mockResolvedValue({ status: 'blocked', reason: 'payment-not-ready' });

        expect(await runOrder(null, null)).toEqual({ status: 'blocked', reason: 'payment-not-ready' });
        expect(validate).toHaveBeenCalledTimes(1);
    });

    it('gives the latch back when the element is not valid', async () => {
        host({ validate: () => false, getPaymentData: vi.fn() });
        expect(await runOrder(null, null)).toEqual({ status: 'blocked', reason: 'payment-not-ready' });
        expect(calls).toEqual(['prepare', 'cancel']);
    });

    it('a payment step that fails gives the latch back, shows its message and sends no order', async () => {
        const orderFailed = vi.fn();
        host({ getPaymentData: () => Promise.reject(new Error('The card was declined.')), orderFailed });

        const result = await runOrder(null, null);

        expect(calls).toEqual(['prepare', 'cancel']);
        expect(store.globalError.get()).toBe('The card was declined.');
        expect(result).toEqual({ status: 'done', outcome: { status: 'failed', message: 'The card was declined.' } });
        expect(orderFailed).not.toHaveBeenCalled();
    });

    it('does not ask for data the element handed in itself', async () => {
        const getPaymentData = vi.fn();
        host({ getPaymentData });
        await runOrder('vendor_psp', { additional_data: { wallet: 'w-1' } });
        expect(getPaymentData).not.toHaveBeenCalled();
        expect(flow.submitOrder).toHaveBeenCalledWith({ additional_data: { wallet: 'w-1' } });
    });

    it('a method that leaves the offer while its data is collected ends the attempt', async () => {
        let resolve: (value: unknown) => void = () => undefined;
        host({ getPaymentData: (signal: AbortSignal) => new Promise((done) => { resolve = done; void signal; }) as never });

        const running = runOrder(null, null);
        await vi.waitFor(() => expect(calls).toEqual(['prepare']));
        store.availablePaymentMethods.set([{ code: 'checkmo', title: 'Check' }]);
        const result = await running;
        resolve({});

        expect(calls).toEqual(['prepare', 'cancel']);
        expect(flow.submitOrder).not.toHaveBeenCalled();
        expect(store.globalError.get()).toBe(t('Hyperion_Checkout::payment_method_gone'));
        expect(result.status).toBe('done');
    });

    it('a busy report keeps a long payment step alive past the time limit', async () => {
        vi.useFakeTimers();
        const { beats } = host({ getPaymentData: () => new Promise((done) => setTimeout(() => done({}), 200000)) as never });
        const running = runOrder(null, null);
        await vi.advanceTimersByTimeAsync(100000);
        for (const beat of beats) beat();
        await vi.advanceTimersByTimeAsync(100001);
        const result = await running;
        expect(result).toEqual({ status: 'done', outcome: { status: 'placed', orderId: 100001 } });
    });

    describe('an element that places the order itself', () => {
        it('continues on a same-origin URL and keeps the latch while the browser leaves', async () => {
            host({ placeOrder: async () => ({ status: 'redirect', url: '/vendor/start' }) });
            const result = await runOrder(null, null);
            expect(navigateTo).toHaveBeenCalledWith(`${ORIGIN}/vendor/start`);
            expect(flow.cancelOrder).not.toHaveBeenCalled();
            expect(flow.submitOrder).not.toHaveBeenCalled();
            expect(result).toEqual({ status: 'done', outcome: { status: 'redirect', url: `${ORIGIN}/vendor/start` } });
        });

        it('follows a host its entry lists and refuses any other', async () => {
            host({ placeOrder: async () => ({ status: 'redirect', url: 'https://pay.vendor-psp.example/start' }) });
            await runOrder(null, null);
            expect(navigateTo).toHaveBeenCalledWith('https://pay.vendor-psp.example/start');

            vi.mocked(navigateTo).mockClear();
            const orderFailed = vi.fn();
            resetHostedForTests();
            host({ placeOrder: async () => ({ status: 'redirect', url: 'https://evil.example/' }), orderFailed });
            await runOrder(null, null);
            expect(navigateTo).not.toHaveBeenCalled();
            expect(flow.cancelOrder).toHaveBeenCalledTimes(1);
            expect(store.globalError.get()).toBe(t('Hyperion_Checkout::unexpected_error'));
            expect(orderFailed).toHaveBeenCalledTimes(1);
        });

        it('an order placed elsewhere closes the latch for good and continues where afterPlaceOrder says', async () => {
            host({
                placeOrder: async () => ({ status: 'placed', orderId: 7 }),
                afterPlaceOrder: async (order) => ({ action: 'redirect', url: `https://pay.vendor-psp.example/3ds?o=${order.orderId}` }),
            });
            await runOrder(null, null);
            expect(flow.confirmOrderPlaced).toHaveBeenCalledTimes(1);
            expect(navigateTo).toHaveBeenCalledWith('https://pay.vendor-psp.example/3ds?o=7');
        });

        it('canceled gives the latch back without a message, failed shows its message and tells the element', async () => {
            const orderFailed = vi.fn();
            host({ placeOrder: async () => ({ status: 'canceled' }), orderFailed });
            await runOrder(null, null);
            expect(flow.cancelOrder).toHaveBeenCalledTimes(1);
            expect(store.globalError.get()).toBeNull();
            expect(orderFailed).not.toHaveBeenCalled();

            resetHostedForTests();
            host({ placeOrder: async () => ({ status: 'failed', message: 'Declined by the bank.' }), orderFailed });
            await runOrder(null, null);
            expect(flow.cancelOrder).toHaveBeenCalledTimes(2);
            expect(store.globalError.get()).toBe('Declined by the bank.');
            expect(orderFailed).toHaveBeenCalledTimes(1);
        });
    });

    describe('a refusal of getPaymentData()', () => {
        it('shows a decline the element marks as expected and writes nothing at error level', async () => {
            host({
                getPaymentData: () => Promise.reject(Object.assign(new Error('Your card was declined.'), {
                    expected: true,
                    reason: 'declined',
                })),
            });
            const result = await runOrder(null, null);
            expect(result).toEqual({ status: 'done', outcome: { status: 'failed', message: 'Your card was declined.' } });
            expect(store.globalError.get()).toBe('Your card was declined.');
            expect(flow.submitOrder).not.toHaveBeenCalled();
            expect(console.error).not.toHaveBeenCalled();
        });

        it('shows a payment the shopper canceled the same way', async () => {
            host({
                getPaymentData: () => Promise.reject(Object.assign(new Error('The payment was canceled.'), {
                    expected: true,
                    reason: 'canceled',
                })),
            });
            await runOrder(null, null);
            expect(store.globalError.get()).toBe('The payment was canceled.');
            expect(console.error).not.toHaveBeenCalled();
        });

        it('logs an unexpected failure once, with no card data or nonce in the arguments', async () => {
            const raw = { nonce: 'tokencc_abc', details: { bin: '411111', cardNumber: '4111111111111111' } };
            host({ getPaymentData: () => Promise.reject(new Error('The card could not be read.', { cause: raw })) });
            await runOrder(null, null);
            expect(store.globalError.get()).toBe('The card could not be read.');
            expect(console.error).toHaveBeenCalledTimes(1);
            // Plain text only: an error object would carry its cause (the raw gateway answer) into the console.
            const args = vi.mocked(console.error).mock.calls[0] ?? [];
            expect(args.every((arg) => typeof arg === 'string')).toBe(true);
            const logged = args.join(' ');
            expect(logged).not.toContain('tokencc_abc');
            expect(logged).not.toContain('4111111111111111');
            expect(logged).not.toContain('411111');
        });
    });

    describe('after the order', () => {
        it('an element without a step after the order continues on the success page, also after a lost answer', async () => {
            host({});
            await runOrder(null, null);
            flow.submitOrder.mockResolvedValue('placed-unconfirmed');
            const result = await runOrder(null, null);
            expect(vi.mocked(navigateTo).mock.calls).toEqual([[SUCCESS], [SUCCESS]]);
            expect(store.orderContinuation.get()).toBe('none');
            expect(result).toEqual({ status: 'done', outcome: { status: 'placed' } });
        });

        it('an order the quote confirmed after a lost answer runs afterPlaceOrder with the id 0 and follows its redirect', async () => {
            const afterPlaceOrder = vi.fn(async () => ({ action: 'redirect' as const, url: 'https://pay.vendor-psp.example/finish' }));
            host({ afterPlaceOrder });
            flow.submitOrder.mockResolvedValue('placed-unconfirmed');
            const result = await runOrder(null, null);
            expect(afterPlaceOrder).toHaveBeenCalledWith({ orderId: 0, successUrl: SUCCESS });
            expect(vi.mocked(navigateTo).mock.calls).toEqual([['https://pay.vendor-psp.example/finish']]);
            expect(result).toEqual({ status: 'done', outcome: { status: 'placed' } });
        });

        it('while the step after the order runs, the checkout says so', async () => {
            let answer: (value: unknown) => void = () => undefined;
            host({ afterPlaceOrder: () => new Promise((resolve) => { answer = resolve as typeof answer; }) });
            const running = runOrder(null, null);
            await vi.waitFor(() => expect(store.orderContinuation.get()).toBe('running'));
            expect(navigateTo).not.toHaveBeenCalled();
            answer(undefined);
            await running;
            expect(vi.mocked(navigateTo).mock.calls).toEqual([[SUCCESS]]);
            expect(store.orderContinuation.get()).toBe('running');
        });

        describe.each<[string, () => unknown]>([
            ['throws', () => { throw new Error('3DS crashed'); }],
            ['rejects', () => Promise.reject(new Error('3DS crashed'))],
            ['never answers', () => new Promise(() => undefined)],
            ['redirects to a host its entry does not list', () => ({ action: 'redirect', url: 'https://evil.example/' })],
            ['redirects without a URL', () => ({ action: 'redirect' })],
            ['posts to a host its entry does not list', () => ({ action: 'post', url: 'https://evil.example/', fields: {} })],
            ['posts without fields', () => ({ action: 'post', url: 'https://pay.vendor-psp.example/post' })],
            ['answers an unknown action', () => ({ action: 'teleport' })],
            ['answers something that is no outcome', () => 'done'],
        ])('a step after the order that %s', (_label, afterPlaceOrder) => {
            async function run(fallbackUrl?: string | null): Promise<unknown> {
                vi.useFakeTimers();
                host({ afterPlaceOrder: afterPlaceOrder as never }, { ...VENDOR, ...(fallbackUrl === undefined ? {} : { fallbackUrl }) });
                const running = runOrder(null, null);
                await vi.advanceTimersByTimeAsync(CALL_TIMEOUTS.afterPlaceOrder + 1);
                return running;
            }

            it('goes to the fallback URL of the entry, never to the success page', async () => {
                const result = await run(`${ORIGIN}/vendorpsp/checkout/resume/`);
                expect(vi.mocked(navigateTo).mock.calls).toEqual([[`${ORIGIN}/vendorpsp/checkout/resume/`]]);
                expect(store.orderContinuation.get()).toBe('running');
                expect(result).toEqual({ status: 'done', outcome: { status: 'placed', orderId: 100001 } });
            });

            it.each([
                ['no fallback URL', undefined],
                ['a null one', null],
                ['one of another origin', 'https://evil.example/resume/'],
            ])('stays on the page with the payment open when the entry has %s', async (_case, fallbackUrl) => {
                const result = await run(fallbackUrl);
                expect(navigateTo).not.toHaveBeenCalled();
                expect(store.orderContinuation.get()).toBe('open');
                expect(store.globalError.get()).toBeNull();
                expect(flow.cancelOrder).not.toHaveBeenCalled();
                expect(result).toEqual({ status: 'done', outcome: { status: 'placed', orderId: 100001 } });
            });
        });

        it.each([
            ['the number 0', 0],
            ['the string "0"', '0'],
            ['an empty string', ''],
        ])('a placed order the server answered with %s still runs afterPlaceOrder, with orderId 0, and follows its redirect', async (_label, answer) => {
            const afterPlaceOrder = vi.fn(async () => ({ action: 'redirect' as const, url: 'https://pay.vendor-psp.example/finish' }));
            host({ afterPlaceOrder });
            flow.submitOrder.mockResolvedValue(answer as unknown as number);
            const result = await runOrder(null, null);
            expect(afterPlaceOrder).toHaveBeenCalledWith({ orderId: 0, successUrl: SUCCESS });
            expect(navigateTo).toHaveBeenCalledWith('https://pay.vendor-psp.example/finish');
            expect(result).toEqual({ status: 'done', outcome: { status: 'placed' } });
        });

        it('a placed order the server answered with null still runs afterPlaceOrder and follows its redirect', async () => {
            const afterPlaceOrder = vi.fn(async () => ({ action: 'redirect' as const, url: 'https://pay.vendor-psp.example/finish' }));
            host({ afterPlaceOrder });
            // The order request succeeded (the checkout counts the order as placed) with an empty answer.
            flow.submitOrder.mockImplementation(async () => { store.orderOutcome.set('placed'); return null; });
            const result = await runOrder(null, null);
            expect(afterPlaceOrder).toHaveBeenCalledWith({ orderId: 0, successUrl: SUCCESS });
            expect(navigateTo).toHaveBeenCalledWith('https://pay.vendor-psp.example/finish');
            expect(result).toEqual({ status: 'done', outcome: { status: 'placed' } });
        });

        it('an element that placed the order itself without a usable id still gets afterPlaceOrder', async () => {
            const afterPlaceOrder = vi.fn(async () => ({ action: 'redirect' as const, url: 'https://pay.vendor-psp.example/finish' }));
            host({ placeOrder: async () => ({ status: 'placed', orderId: '0' as unknown as number }), afterPlaceOrder });
            await runOrder(null, null);
            expect(afterPlaceOrder).toHaveBeenCalledWith({ orderId: 0, successUrl: SUCCESS });
            expect(navigateTo).toHaveBeenCalledWith('https://pay.vendor-psp.example/finish');
        });
    });

    it('tells the element once that its order failed, also when the quote says so later', async () => {
        const orderFailed = vi.fn();
        host({ orderFailed });
        flow.submitOrder.mockResolvedValue(null);
        store.globalError.set('The order was refused.');

        const result = await runOrder(null, null);
        notifyOrderNotPlaced();

        expect(orderFailed).toHaveBeenCalledTimes(1);
        expect(orderFailed.mock.calls[0]?.[0]).toMatchObject({ kind: 'server', message: 'The order was refused.' });
        expect(result).toEqual({ status: 'done', outcome: { status: 'failed', message: 'The order was refused.' } });
    });

    it('keeps no single-use payment data in the checkout state, after a failed and after a placed order', async () => {
        host({ getPaymentData: async () => ({ additional_data: { payment_method_nonce: 'single-use-nonce' } }) });
        flow.submitOrder.mockResolvedValueOnce(null);
        await runOrder(null, null);
        flow.submitOrder.mockResolvedValueOnce(100002);
        await runOrder(null, null);

        expect(flow.submitOrder).toHaveBeenCalledWith({ additional_data: { payment_method_nonce: 'single-use-nonce' } });
        const state = Object.fromEntries(Object.entries(store).map(([key, signal]) => [key, (signal as { get(): unknown }).get()]));
        expect(JSON.stringify(state)).not.toContain('single-use-nonce');
    });

    it('waits with orderFailed while the outcome of a lost answer is unknown', async () => {
        const orderFailed = vi.fn();
        host({ orderFailed });
        flow.submitOrder.mockImplementation(async () => { store.orderOutcome.set('unknown'); return null; });

        await runOrder(null, null);
        expect(orderFailed).not.toHaveBeenCalled();

        notifyOrderNotPlaced();
        expect(orderFailed).toHaveBeenCalledTimes(1);
    });

    it('refuses an order asked by an element whose row is not the selected one', async () => {
        host({});
        store.selectedPaymentMethod.set('checkmo');
        expect(await placeOrderForRow('vendor_psp', {})).toEqual({
            status: 'failed',
            message: t('Hyperion_Checkout::checkout_incomplete_payment_method'),
        });
        expect(flow.prepareOrder).not.toHaveBeenCalled();
    });

    it('an element whose order is blocked learns why, and the checkout shows it', async () => {
        host({});
        flow.prepareOrder.mockResolvedValue({ status: 'blocked', reason: 'shipping-method' });
        const outcome = await placeOrderForRow('vendor_psp', {});
        expect(outcome).toEqual({ status: 'failed', message: t('Hyperion_Checkout::checkout_incomplete_shipping_method') });
        expect(store.globalError.get()).toBe(t('Hyperion_Checkout::checkout_incomplete_shipping_method'));
    });

    describe('the shipping extension elements', () => {
        function view(validate: () => Promise<boolean>): void {
            shippingExtensionView.set({
                address: (editor) => editor, afterMethods: () => null, summary: () => null, holdsSave: () => false, validate,
            } as ShippingExtensionView);
        }

        afterEach(() => {
            shippingExtensionView.set(null);
        });

        it('are asked after the payment element and before the slots and the data; valid lets the order go on', async () => {
            view(async () => { calls.push('shipping'); return true; });
            host({
                validate: async () => { calls.push('validate'); return true; },
                getPaymentData: async () => { calls.push('data'); return {}; },
            });
            await runOrder(null, null);
            expect(calls).toEqual(['prepare', 'validate', 'shipping', 'data', 'submit']);
        });

        it.each<[string, () => Promise<boolean>]>([
            ['invalid', async () => false],
            ['a host that rejects', () => Promise.reject(new Error('boom'))],
        ])('%s stops the order before any request and gives the latch back', async (_label, validate) => {
            const getPaymentData = vi.fn();
            view(validate);
            host({ getPaymentData });
            expect(await runOrder(null, null)).toEqual({ status: 'blocked', reason: 'extension' });
            expect(flow.cancelOrder).toHaveBeenCalledTimes(1);
            expect(getPaymentData).not.toHaveBeenCalled();
            expect(flow.submitOrder).not.toHaveBeenCalled();
        });

        it('requestCheckoutValidation() asks them too, answers what the order will find and reveals a block once', async () => {
            const validate = vi.fn(async () => false);
            view(validate);
            const before = validationRequests.get();
            expect(await requestCheckoutValidation()).toBe(false);
            expect(validate).toHaveBeenCalledTimes(1);
            expect(flow.cancelOrder).toHaveBeenCalledTimes(1);
            expect(validationRequests.get()).toBe(before + 1);
            expect(store.globalError.get()).toBe(t('Hyperion_Checkout::extension_blocked'));

            validate.mockResolvedValue(true);
            expect(await requestCheckoutValidation()).toBe(true);
            expect(flow.cancelOrder).toHaveBeenCalledTimes(2);
        });

        it('a host that rejects during requestCheckoutValidation() still gives the latch back', async () => {
            view(() => Promise.reject(new Error('boom')));
            expect(await requestCheckoutValidation()).toBe(false);
            expect(flow.cancelOrder).toHaveBeenCalledTimes(1);
        });

        it('with the host not loaded the step asks nothing', async () => {
            host({});
            expect(await runOrder(null, null)).toEqual({ status: 'done', outcome: { status: 'placed', orderId: 100001 } });
        });
    });

    describe('the slot elements', () => {
        let tagIndex = 0;

        /** A slot element in an outlet on the page, rendered as the slot binding renders it. */
        async function slotElement(validate?: () => boolean | Promise<boolean>): Promise<HTMLElement> {
            tagIndex += 1;
            const tag = `vendor-pipeline-slot-${tagIndex}`;
            class Slot extends HTMLElement {
                public static hyperionApi = '1';
            }
            if (validate) (Slot.prototype as unknown as { validate: typeof validate }).validate = validate;
            customElements.define(tag, Slot);
            const outlet = document.createElement('hc-slot-outlet');
            outlet.setAttribute('name', 'before-place-order');
            document.body.appendChild(outlet);
            await renderSlotElements(outlet, [{
                key: tagIndex, slot: 'before-place-order', tag, sortOrder: 0, owner: 'vendor_slot', options: {}, phrases: {}, internal: false,
            }]);
            const el = outlet.querySelector<HTMLElement>(tag);
            expect(el).not.toBeNull();
            return el as HTMLElement;
        }

        afterEach(() => {
            document.body.innerHTML = '';
        });

        it('a valid slot lets the order go on, a slot without validate() is ignored', async () => {
            const validate = vi.fn(() => { calls.push('slot'); return true; });
            await slotElement(validate);
            await slotElement();
            host({ getPaymentData: async () => { calls.push('data'); return {}; } });

            const result = await runOrder(null, null);

            expect(calls).toEqual(['prepare', 'slot', 'data', 'submit']);
            expect(result).toEqual({ status: 'done', outcome: { status: 'placed', orderId: 100001 } });
        });

        it.each<[string, () => boolean | Promise<boolean>]>([
            ['answers false', () => false],
            ['throws', () => { throw new Error('boom'); }],
            ['never answers', () => new Promise<boolean>(() => undefined)],
        ])('a slot that %s stops the order before any request and gives the latch back', async (_label, validate) => {
            vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
            const getPaymentData = vi.fn();
            await slotElement(validate);
            await slotElement(() => true);
            host({ getPaymentData });

            const pending = runOrder(null, null);
            await vi.advanceTimersByTimeAsync(CALL_TIMEOUTS.validate + 1);
            const result = await pending;

            expect(result).toEqual({ status: 'blocked', reason: 'extension' });
            expect(flow.cancelOrder).toHaveBeenCalledTimes(1);
            expect(getPaymentData).not.toHaveBeenCalled();
            expect(flow.submitOrder).not.toHaveBeenCalled();
        });

        it('requestCheckoutValidation() asks them, so a wallet is told before its sheet opens', async () => {
            const validate = vi.fn(() => false);
            await slotElement(validate);
            expect(await requestCheckoutValidation()).toBe(false);
            expect(validate).toHaveBeenCalledTimes(1);
            expect(flow.cancelOrder).toHaveBeenCalledTimes(1);
            expect(flow.submitOrder).not.toHaveBeenCalled();
        });

        it('an element that asked for the order itself learns why it is blocked', async () => {
            await slotElement(() => false);
            host({});
            const outcome = await placeOrderForRow('vendor_psp', {});
            expect(outcome).toEqual({ status: 'failed', message: t('Hyperion_Checkout::extension_blocked') });
            expect(flow.submitOrder).not.toHaveBeenCalled();
        });
    });

    describe('data an element hands in', () => {
        it.each([['a string', 'tok_1'], ['an array', ['tok_1']], ['a number', 7]])(
            'refuses %s before the latch is taken',
            async (_label, data) => {
                host({ placeOrder: vi.fn() });
                const pipeline = paymentPipelineFor('vendor_psp', VENDOR);
                const outcome = await pipeline.placeOrder(data as never);
                expect(outcome).toEqual({ status: 'failed', message: t('Hyperion_Checkout::unexpected_error') });
                expect(flow.prepareOrder).not.toHaveBeenCalled();
                expect(flow.submitOrder).not.toHaveBeenCalled();
            }
        );

        it('null orders with empty data, without asking the element for more', async () => {
            const getPaymentData = vi.fn();
            host({ getPaymentData });
            const outcome = await paymentPipelineFor('vendor_psp', VENDOR).placeOrder(null as never);
            expect(outcome).toEqual({ status: 'placed', orderId: 100001 });
            expect(flow.submitOrder).toHaveBeenCalledWith({});
            expect(getPaymentData).not.toHaveBeenCalled();
        });
    });

    describe('a step that throws after the latch was taken', () => {
        const steps: Array<[string, () => void]> = [
            ['validate', () => host({ validate: () => { throw new Error('boom'); } })],
            ['getPaymentData', () => host({ getPaymentData: () => { throw new Error('boom'); } })],
            ['the payment data it returns', () => host({ getPaymentData: async () => 'tok_1' as never })],
            ['placeOrder of the element', () => host({ placeOrder: () => { throw new Error('boom'); } })],
            ['the order request', () => {
                host({});
                flow.submitOrder.mockImplementation(async () => { throw new Error('boom'); });
            }],
            ['the answer of the element', () => host({ placeOrder: async () => ({ get status(): never { throw new Error('boom'); } }) })],
        ];

        it.each(steps)('%s: the latch is given back and no order is sent unchecked', async (_label, arrange) => {
            arrange();
            const result = await runOrder(null, null);
            if (result.status === 'done') expect(result.outcome.status).toBe('failed');
            else expect(result).toEqual({ status: 'blocked', reason: 'payment-not-ready' });
            expect(flow.cancelOrder).toHaveBeenCalled();
            expect(navigateTo).not.toHaveBeenCalled();
        });
    });

    it('a method its entry serves is never ordered without its element', async () => {
        const result = await runOrder(null, null);
        expect(result).toEqual({ status: 'done', outcome: { status: 'failed', message: t('Hyperion_Checkout::unexpected_error') } });
        expect(flow.submitOrder).not.toHaveBeenCalled();
        expect(flow.cancelOrder).toHaveBeenCalledTimes(1);
        expect(store.globalError.get()).toBe(t('Hyperion_Checkout::unexpected_error'));
    });

    describe('an order the quote reports while its answer is missing', () => {
        const FINISH = { action: 'redirect' as const, url: '/vendor/finish' };

        /** An order request of `element` that ends without an id, `kind` being what became of it. */
        async function attemptEnding(kind: Parameters<typeof noteOrderAnswer>[0], element: Partial<PaymentElement>): Promise<void> {
            resetHostedForTests();
            host(element);
            flow.submitOrder.mockImplementationOnce(async () => { noteOrderAnswer(kind); return null; });
            await runOrder(null, null);
        }

        it.each(['quote-gone', 'session-expired', 'rate-limited', 'blocked', 'captcha', 'cart-locked'] as const)(
            'a later request that ended with "%s" keeps the first one on record',
            async (kind) => {
                const first = vi.fn(async () => FINISH);
                const second = vi.fn(async () => FINISH);
                await attemptEnding('order-unknown', { afterPlaceOrder: first });
                await attemptEnding(kind, { afterPlaceOrder: second });
                expect(continueRecoveredOrder()).toBe(true);
                await vi.waitFor(() => expect(navigateTo).toHaveBeenCalledTimes(1));
                expect(first).toHaveBeenCalledWith({ orderId: 0, successUrl: SUCCESS });
                expect(second).not.toHaveBeenCalled();
            }
        );

        it('an order found at once behind a cart an earlier request held is continued by the element of that request', async () => {
            const first = vi.fn(async () => FINISH);
            const second = vi.fn(async () => FINISH);
            await attemptEnding('order-unknown', { afterPlaceOrder: first });
            resetHostedForTests();
            host({ afterPlaceOrder: second });
            flow.submitOrder.mockImplementation(async () => { noteOrderAnswer('cart-locked'); return 'placed-unconfirmed'; });
            await runOrder(null, null);
            expect(first).toHaveBeenCalledTimes(1);
            expect(second).not.toHaveBeenCalled();
        });

        it.each(['validation', 'stock', 'unexpected'] as const)('a later request the store refused with "%s" ends the record', async (kind) => {
            await attemptEnding('order-unknown', { afterPlaceOrder: vi.fn() });
            await attemptEnding(kind, { afterPlaceOrder: vi.fn() });
            expect(continueRecoveredOrder()).toBe(false);
        });

        it('while the element places the order itself, that element continues it, once', async () => {
            let answer: (value: unknown) => void = () => undefined;
            const afterPlaceOrder = vi.fn(async () => FINISH);
            host({ placeOrder: () => new Promise((resolve) => { answer = resolve as typeof answer; }), afterPlaceOrder });
            const running = runOrder(null, null);
            await vi.waitFor(() => expect(calls).toEqual(['prepare']));
            await new Promise((resolve) => setTimeout(resolve, 0));

            expect(continueRecoveredOrder()).toBe(true);
            answer({ status: 'placed', orderId: 7 });
            expect(await running).toEqual({ status: 'done', outcome: { status: 'placed' } });
            expect(afterPlaceOrder).toHaveBeenCalledTimes(1);
            expect(vi.mocked(navigateTo).mock.calls).toEqual([[`${ORIGIN}/vendor/finish`]]);
        });

        it('while the order request is out, its element continues it, once', async () => {
            let answer: (id: number) => void = () => undefined;
            const afterPlaceOrder = vi.fn(async () => FINISH);
            host({ afterPlaceOrder });
            flow.submitOrder.mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
            const running = runOrder(null, null);
            await vi.waitFor(() => expect(flow.submitOrder).toHaveBeenCalled());

            expect(continueRecoveredOrder()).toBe(true);
            answer(91);
            await running;
            expect(afterPlaceOrder).toHaveBeenCalledTimes(1);
            expect(vi.mocked(navigateTo).mock.calls).toEqual([[`${ORIGIN}/vendor/finish`]]);
        });

        it('an own order request of the element that found no network is on record too', async () => {
            const afterPlaceOrder = vi.fn(async () => FINISH);
            host({ placeOrder: () => Promise.reject(publicError('network', 'The store cannot be reached.')), afterPlaceOrder });
            await runOrder(null, null);
            expect(continueRecoveredOrder()).toBe(true);
            await vi.waitFor(() => expect(navigateTo).toHaveBeenCalledWith(`${ORIGIN}/vendor/finish`));
        });

        it('an order whose step already runs or did not finish is not sent to the success page by a later report', async () => {
            const afterPlaceOrder = vi.fn(() => { throw new Error('boom'); });
            host({ afterPlaceOrder });
            await runOrder(null, null);
            expect(store.orderContinuation.get()).toBe('open');
            expect(continueRecoveredOrder()).toBe(true);
            expect(afterPlaceOrder).toHaveBeenCalledTimes(1);
            expect(navigateTo).not.toHaveBeenCalled();
        });

        it('an order found while the payment data is collected sends no second one', async () => {
            host({ getPaymentData: async () => { store.orderPlaced.set(true); return {}; } });
            expect(await runOrder(null, null)).toEqual({ status: 'done', outcome: { status: 'placed' } });
            expect(flow.submitOrder).not.toHaveBeenCalled();
            expect(navigateTo).not.toHaveBeenCalled();
        });
    });

    describe('an element whose own order does not answer in time', () => {
        function stalled(): { orderFailed: ReturnType<typeof vi.fn> } {
            const orderFailed = vi.fn();
            host({ placeOrder: () => new Promise(() => undefined), orderFailed });
            return { orderFailed };
        }

        it('an order the quote finds goes on with the step after the order', async () => {
            vi.useFakeTimers();
            const afterPlaceOrder = vi.fn(async () => ({ action: 'redirect' as const, url: '/vendor/finish' }));
            host({ placeOrder: () => new Promise(() => undefined), afterPlaceOrder });
            flow.resolveLostOrder.mockResolvedValue('placed-unconfirmed');
            const pending = runOrder(null, null);
            await vi.advanceTimersByTimeAsync(CALL_TIMEOUTS.paymentData + 1);
            await pending;
            expect(afterPlaceOrder).toHaveBeenCalledWith({ orderId: 0, successUrl: SUCCESS });
            expect(vi.mocked(navigateTo).mock.calls).toEqual([[`${ORIGIN}/vendor/finish`]]);
        });

        it('asks the quote, and an order it finds continues on the success page', async () => {
            vi.useFakeTimers();
            stalled();
            flow.resolveLostOrder.mockResolvedValue('placed-unconfirmed');
            const pending = runOrder(null, null);
            await vi.advanceTimersByTimeAsync(CALL_TIMEOUTS.paymentData + 1);
            const result = await pending;
            expect(flow.resolveLostOrder).toHaveBeenCalledWith('unavailable');
            expect(flow.cancelOrder).not.toHaveBeenCalled();
            expect(flow.confirmOrderPlaced).toHaveBeenCalledTimes(1);
            expect(result).toEqual({ status: 'done', outcome: { status: 'placed' } });
            expect(navigateTo).toHaveBeenCalledWith(SUCCESS);
        });

        it('no order on the quote: the latch is the recovery\'s to give back, and the element learns it failed', async () => {
            vi.useFakeTimers();
            const { orderFailed } = stalled();
            flow.resolveLostOrder.mockImplementation(async () => {
                store.globalError.set('Your order was not placed.');
                return null;
            });
            const pending = runOrder(null, null);
            await vi.advanceTimersByTimeAsync(CALL_TIMEOUTS.paymentData + 1);
            const result = await pending;
            expect(flow.resolveLostOrder).toHaveBeenCalledWith('unavailable');
            expect(flow.cancelOrder).not.toHaveBeenCalled();
            expect(result).toEqual({ status: 'done', outcome: { status: 'failed', message: 'Your order was not placed.' } });
            expect(orderFailed).toHaveBeenCalledTimes(1);
            expect(navigateTo).not.toHaveBeenCalled();
        });

        it('while the quote cannot tell, the element is not told yet', async () => {
            vi.useFakeTimers();
            const { orderFailed } = stalled();
            flow.resolveLostOrder.mockImplementation(async () => {
                store.orderOutcome.set('unknown');
                return null;
            });
            const pending = runOrder(null, null);
            await vi.advanceTimersByTimeAsync(CALL_TIMEOUTS.paymentData + 1);
            await pending;
            expect(orderFailed).not.toHaveBeenCalled();
            notifyOrderNotPlaced();
            expect(orderFailed).toHaveBeenCalledTimes(1);
        });
    });

    describe('the payment context', () => {
        it('checks the gate without announcing an order and gives the latch back', async () => {
            expect(await requestCheckoutValidation()).toBe(true);
            expect(flow.prepareOrder).toHaveBeenCalledWith({ skipPaymentReady: true, announce: false });
            expect(flow.cancelOrder).toHaveBeenCalledTimes(1);

            flow.prepareOrder.mockResolvedValue({ status: 'blocked', reason: 'email' });
            expect(await requestCheckoutValidation()).toBe(false);
            expect(store.globalError.get()).toBe(t('Hyperion_Checkout::checkout_incomplete_email'));
        });

        it('saves the payment information with clean data, re-reads the totals and sets the payment message', async () => {
            const pipeline = paymentPipelineFor('vendor_psp', VENDOR);
            expect(await pipeline.savePaymentInformation({ additional_data: { a: 1 }, junk: 'x' } as never)).toBe(true);
            expect(flow.savePaymentInformation).toHaveBeenCalledWith({ additional_data: { a: 1 } });
            expect(await pipeline.savePaymentInformation('nope' as never)).toBe(false);

            flow.refreshPaymentInformation.mockResolvedValue(undefined);
            await pipeline.refreshTotals();
            expect(flow.refreshPaymentInformation).toHaveBeenCalledTimes(1);

            pipeline.setError('  The wallet is not available.  ');
            expect(store.globalError.get()).toBe('The wallet is not available.');
            pipeline.setError(null);
            expect(store.globalError.get()).toBeNull();
        });

        it('does not repeat in the banner a sentence the payment section already shows', () => {
            reportFailure('payment', { kind: 'unavailable', message: 'The gateway is down.' }, { source: 'action' });
            const pipeline = paymentPipelineFor('vendor_psp', VENDOR);
            pipeline.setError('The gateway is down.');
            expect(store.globalError.get()).toBeNull();
            pipeline.setError('Try again in a minute.');
            expect(store.globalError.get()).toBe('Try again in a minute.');
        });
    });
});
