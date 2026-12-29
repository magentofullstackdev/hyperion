// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { reload, savePaymentMethod } = vi.hoisted(() => ({ reload: vi.fn(), savePaymentMethod: vi.fn() }));
vi.mock('../../../store/flow-actions.js', () => ({
    flowActions: () => ({ savePaymentMethod }),
    reportPaymentStep: () => undefined,
}));
vi.mock('../../../utils/navigate.js', () => ({ navigateTo: vi.fn(), reloadPage: reload }));

import guestFixture from '../../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import paymentRenderers from '../../../fixtures/payment-renderers.json' with { type: 'json' };
import enUS from '../../../i18n/en_US.json' with { type: 'json' };
import { setCheckoutConfig } from '../../../bootstrap-config.js';
import { resetFlowSelectorsForTests } from '../../../store/flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../../../store/index.js';
import { clearFailure } from '../../../store/section-status.js';
import type { CheckoutConfig } from '../../../types/config.js';
import { setActiveCatalogForTests } from '../../../utils/i18n.js';
import '../../checkout-payment.js';
import '../../place-order-button.js';
import '../../section-status.js';
import {
    dropPaymentHostForTests,
    loadPaymentHost,
    paymentHostBeforeMount,
    placeOrderFromButton,
    prefetchSelected,
    registerHostImporter,
    resetPaymentHostForTests,
    type HostModule,
} from '../host.js';
import { resetPaymentRowsForTests } from '../row-state.js';

const NOT_LOADED = 'This payment method could not be loaded.';
const NOT_PLACED = 'We could not reach the store. Your order was not placed. Please try again.';

const refused = (): Promise<HostModule> => Promise.reject(new TypeError('Failed to fetch dynamically imported module'));
const arrives = (): Promise<HostModule> => import('../mount.js');

describe('the payment host cannot be loaded', () => {
    let store: Store;
    let importer: ReturnType<typeof vi.fn<() => Promise<HostModule>>>;
    let storeAnswers: ReturnType<typeof vi.fn<typeof fetch>>;

    async function settle(): Promise<void> {
        for (let i = 0; i < 5; i += 1) {
            await new Promise((resolve) => { setTimeout(resolve, 0); });
            await Promise.all(Array.from(document.body.querySelectorAll('*'))
                .map((el) => (el as unknown as { updateComplete?: Promise<unknown> }).updateComplete ?? null));
        }
    }

    async function mount(tag: string): Promise<HTMLElement> {
        const el = document.createElement(tag);
        document.body.appendChild(el);
        await settle();
        return el;
    }

    const messages = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('checkout-payment [data-section-status]'));
    const tryAgain = (scope = 'checkout-payment'): HTMLButtonElement =>
        document.querySelector(`${scope} [data-section-status-action]`) as HTMLButtonElement;

    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        setActiveCatalogForTests(enUS as Record<string, string>, 'en_US');
        setCheckoutConfig({
            ...(guestFixture as unknown as CheckoutConfig),
            hyperion: { ...(guestFixture as unknown as CheckoutConfig).hyperion, paymentRenderers },
        } as unknown as CheckoutConfig);
        store = createStore();
        setStoreForTests(store);
        resetFlowSelectorsForTests();
        store.availablePaymentMethods.set([{ code: 'checkmo', title: 'Check' }, { code: 'purchaseorder', title: 'Purchase Order' }]);
        importer = vi.fn(refused);
        registerHostImporter(importer);
        reload.mockReset();
        storeAnswers = vi.fn<typeof fetch>().mockResolvedValue(new Response(null));
        vi.stubGlobal('fetch', storeAnswers);
    });

    afterEach(() => {
        document.body.replaceChildren();
        dropPaymentHostForTests();
        resetPaymentHostForTests();
        resetPaymentRowsForTests();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('says so once in the payment section when a method is selected, without taking the focus', async () => {
        await mount('checkout-payment');
        expect(messages()).toHaveLength(0);

        store.selectedPaymentMethod.set('purchaseorder');
        await settle();

        expect(messages()).toHaveLength(1);
        expect(messages()[0]?.querySelector('p')?.textContent).toBe(NOT_LOADED);
        expect(messages()[0]?.getAttribute('role')).toBe('status');
        expect(tryAgain().textContent).toBe('Try again');
        expect(document.activeElement).toBe(document.body);
    });

    it('says so in the first frame when a method was selected before the mount', async () => {
        store.selectedPaymentMethod.set('checkmo');
        await paymentHostBeforeMount();
        await mount('checkout-payment');

        expect(messages()).toHaveLength(1);
    });

    it('stays silent while no method needs it: the prefetch only logs', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        prefetchSelected();
        await vi.runAllTimersAsync();
        vi.useRealTimers();
        await mount('checkout-payment');

        expect(importer).toHaveBeenCalled();
        expect(console.error).toHaveBeenCalled();
        expect(messages()).toHaveLength(0);
    });

    it('keeps the message when the save of the selected method goes through', async () => {
        await mount('checkout-payment');
        store.selectedPaymentMethod.set('checkmo');
        await settle();
        clearFailure('payment');
        await settle();

        expect(messages()).toHaveLength(1);
    });

    it('says the same while the browser is offline, which the failed save of the method already says', async () => {
        vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
        await mount('checkout-payment');
        store.selectedPaymentMethod.set('checkmo');
        await settle();

        expect(messages().map((message) => message.querySelector('p')?.textContent)).toEqual([NOT_LOADED]);
        expect(store.sectionStatus.get()['payment-host']?.kind).toBe('offline');
    });

    it('tells the listeners of the page once, however often the rows render', async () => {
        const app = document.createElement('checkout-app');
        const heard = vi.fn();
        app.addEventListener('hyperion:checkout:error', heard);
        document.body.appendChild(app);
        await mount('checkout-payment');
        store.selectedPaymentMethod.set('checkmo');
        await settle();
        store.availablePaymentMethods.set([{ code: 'checkmo', title: 'Check' }, { code: 'purchaseorder', title: 'Order' }]);
        await settle();
        store.selectedPaymentMethod.set('purchaseorder');
        await settle();

        expect(messages()).toHaveLength(1);
        expect(heard).toHaveBeenCalledTimes(1);
        expect((heard.mock.calls[0]?.[0] as CustomEvent).detail).toMatchObject({ section: 'payment' });
    });

    it('"Try again" loads it: the message goes, the row gets its body and the chosen method the focus', async () => {
        await mount('checkout-payment');
        store.selectedPaymentMethod.set('checkmo');
        await settle();
        importer.mockImplementation(arrives);
        tryAgain().focus();
        tryAgain().click();
        await vi.waitFor(() => expect(messages()).toHaveLength(0));
        await settle();

        expect(document.querySelector('[data-payment-body]')).not.toBeNull();
        expect((document.activeElement as HTMLElement).id).toBe('hc-pay-checkmo');
        expect(reload).not.toHaveBeenCalled();
        expect(storeAnswers).not.toHaveBeenCalled();
    });

    it('"Try again" gives the focus to a method that can be chosen while the chosen one is still getting ready', async () => {
        await mount('checkout-payment');
        store.selectedPaymentMethod.set('checkmo');
        await settle();
        importer.mockImplementation(async () => {
            (document.getElementById('hc-pay-checkmo') as HTMLInputElement).disabled = true;
            return arrives();
        });
        tryAgain().focus();
        tryAgain().click();
        await vi.waitFor(() => expect(messages()).toHaveLength(0));
        await settle();

        expect((document.activeElement as HTMLElement).id).toBe('hc-pay-purchaseorder');
    });

    it('"Try again" reloads the page when the import fails again and the store answers', async () => {
        await mount('checkout-payment');
        store.selectedPaymentMethod.set('checkmo');
        await settle();
        tryAgain().click();
        await settle();

        expect(storeAnswers).toHaveBeenCalledTimes(1);
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it('reads the preloaded files before the reload, also when one is still refused: Safari keeps the failure otherwise', async () => {
        const steps: string[] = [];
        for (const file of ['payment-host-a.js', 'context-b.js']) {
            const link = document.createElement('link');
            link.setAttribute('rel', 'modulepreload');
            link.setAttribute('href', `https://shop.test/${file}`);
            document.body.appendChild(link);
        }
        storeAnswers.mockImplementation(async (url, init) => {
            steps.push(init?.method === 'HEAD' ? 'page' : String(url));
            if (String(url).includes('context-b')) throw new TypeError('Failed to fetch');
            return new Response('');
        });
        reload.mockImplementation(() => { steps.push('reload'); });
        await mount('checkout-payment');
        store.selectedPaymentMethod.set('checkmo');
        await settle();
        tryAgain().click();
        await settle();

        expect(steps).toEqual(['https://shop.test/payment-host-a.js', 'https://shop.test/context-b.js', 'page', 'reload']);
    });

    it.each([
        ['does not answer', () => Promise.reject(new TypeError('Failed to fetch'))],
        ['answers with an error page', () => Promise.resolve(new Response(null, { status: 503 }))],
    ])('"Try again" never leaves the page while the store %s: the message takes the focus', async (_, answer) => {
        storeAnswers.mockImplementation(answer);
        await mount('checkout-payment');
        store.selectedPaymentMethod.set('checkmo');
        await settle();
        tryAgain().click();
        await settle();

        expect(reload).not.toHaveBeenCalled();
        expect(messages()).toHaveLength(1);
        expect(document.activeElement).toBe(messages()[0]);
        expect(messages()[0]?.getAttribute('role')).toBe('alert');
    });

    it('a retry the checkout starts by itself never reloads the page nor moves the focus', async () => {
        await mount('checkout-payment');
        store.selectedPaymentMethod.set('checkmo');
        await settle();
        const asked = importer.mock.calls.length;
        const { retry } = store.sectionStatus.get()['payment-host'] ?? {};
        expect(retry).toBeTypeOf('function');
        retry?.();
        await settle();

        expect(importer.mock.calls.length).toBe(asked + 1);
        expect(storeAnswers).not.toHaveBeenCalled();
        expect(reload).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(document.body);
    });

    it('takes the message away when the host arrives by another way', async () => {
        await mount('checkout-payment');
        store.selectedPaymentMethod.set('checkmo');
        await settle();
        expect(messages()).toHaveLength(1);
        importer.mockImplementation(arrives);
        await loadPaymentHost();
        await settle();

        expect(messages()).toHaveLength(0);
        expect(document.activeElement).toBe(document.body);
    });

    it('Place Order says that the order was not placed and why, and the press ends there', async () => {
        const order = document.createElement('hc-section-status');
        order.setAttribute('section', 'order');
        document.body.appendChild(order);
        store.selectedPaymentMethod.set('checkmo');

        await expect(placeOrderFromButton()).resolves.toEqual({ status: 'blocked', reason: 'write-failed' });
        await settle();

        const message = order.querySelector<HTMLElement>('[data-section-status]');
        expect(message?.querySelector('p')?.textContent).toBe(NOT_PLACED);
        expect(message?.getAttribute('role')).toBe('alert');
        expect(document.activeElement).toBe(message);
        expect(store.orderOutcome.get()).toBe('none');
    });

    it('"Try again" of a refused press presses Place Order again once the host is there', async () => {
        const order = document.createElement('hc-section-status');
        order.setAttribute('section', 'order');
        const button = document.createElement('div');
        button.setAttribute('data-hyperion-place-order', '');
        const pressed = vi.fn();
        button.appendChild(document.createElement('button')).addEventListener('click', pressed);
        document.body.append(order, button);
        await placeOrderFromButton();
        await settle();
        importer.mockImplementation(arrives);
        tryAgain('hc-section-status[section="order"]').click();

        await vi.waitFor(() => expect(pressed).toHaveBeenCalledTimes(1));
        expect(reload).not.toHaveBeenCalled();
    });

    it('a host that arrives while "Try again" still asks the store keeps the page, and the press goes on once', async () => {
        const order = document.createElement('hc-section-status');
        order.setAttribute('section', 'order');
        const button = document.createElement('div');
        button.setAttribute('data-hyperion-place-order', '');
        const pressed = vi.fn();
        button.appendChild(document.createElement('button')).addEventListener('click', pressed);
        document.body.append(order, button);
        await placeOrderFromButton();
        await settle();
        let answer: (value: Response) => void = () => undefined;
        storeAnswers.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
        const again = tryAgain('hc-section-status[section="order"]');
        again.click();
        await settle();
        expect(storeAnswers).toHaveBeenCalledTimes(1);
        importer.mockImplementation(arrives);
        again.click();
        await loadPaymentHost();
        await settle();
        expect(order.querySelector('[data-section-status]')).toBeNull();
        answer(new Response(null));
        await settle();

        expect(reload).not.toHaveBeenCalled();
        expect(pressed).toHaveBeenCalledTimes(1);
    });

    it('a store that never answers gives "Try again" back', async () => {
        await mount('checkout-payment');
        store.selectedPaymentMethod.set('checkmo');
        await settle();
        storeAnswers.mockReturnValue(new Promise(() => undefined));
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        tryAgain().click();
        await vi.advanceTimersByTimeAsync(10_000);
        vi.useRealTimers();
        await settle();
        expect(messages()[0]?.getAttribute('role')).toBe('alert');
        const asked = importer.mock.calls.length;
        tryAgain().click();
        await settle();

        expect(importer.mock.calls.length).toBe(asked + 1);
        expect(reload).not.toHaveBeenCalled();
    });

    it('an import another listener called off counts as failed', async () => {
        importer.mockResolvedValue(undefined as unknown as HostModule);
        await mount('checkout-payment');
        store.selectedPaymentMethod.set('checkmo');
        await settle();

        expect(messages()).toHaveLength(1);
    });

    it('answers for a failed import on the page: the listener of the theme does not say it again', async () => {
        const theme = vi.fn();
        window.addEventListener('vite:preloadError', theme);
        importer.mockImplementation(() => {
            window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));
            return refused();
        });
        await loadPaymentHost().catch(() => undefined);
        expect(theme).toHaveBeenCalledTimes(1);

        await mount('checkout-payment');
        store.selectedPaymentMethod.set('checkmo');
        await settle();
        expect(theme).toHaveBeenCalledTimes(1);

        window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));
        expect(theme).toHaveBeenCalledTimes(2);
        window.removeEventListener('vite:preloadError', theme);
    });
});
