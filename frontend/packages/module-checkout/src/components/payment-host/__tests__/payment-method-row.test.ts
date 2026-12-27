// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const savePaymentMethod = vi.fn();
vi.mock('../../../store/flow-actions.js', () => ({
    flowActions: () => ({ savePaymentMethod }),
    reportPaymentStep: () => undefined,
}));

import type { PaymentContext } from '../../../../extension-api.js';
import guestFixture from '../../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import paymentRenderers from '../../../fixtures/payment-renderers.json' with { type: 'json' };
import enUS from '../../../i18n/en_US.json' with { type: 'json' };
import { setCheckoutConfig } from '../../../bootstrap-config.js';
import { resetFlowSelectorsForTests, initFlowSelectors } from '../../../store/flow-selectors.js';
import { createStore, setStoreForTests, type Store } from '../../../store/index.js';
import { reportFailure } from '../../../store/section-status.js';
import type { CheckoutConfig } from '../../../types/config.js';
import { setActiveCatalogForTests, t } from '../../../utils/i18n.js';
import '../../payment-method-list.js';
import '../../section-status.js';
import type { PaymentMethodList } from '../../payment-method-list.js';
import { selectedOwnsPlaceOrder } from '../../place-order-button.js';
import { hostedElement, resetHostedForTests } from '../element-registry.js';
import type { PaymentEntry } from '../entries.js';
import { loadPaymentHost, resetPaymentHostForTests } from '../host.js';
import { READY_TIMEOUT_MS, resetMountForTests } from '../mount.js';
import { resetPaymentRowsForTests, rowState } from '../row-state.js';

const ORIGIN = window.location.origin;

/** What the element saw when it was connected. */
const connections: Array<{ context: unknown; options: unknown; method: unknown; config: unknown; token: unknown }> = [];

class VendorCard extends HTMLElement {
    public static readonly hyperionApi = '1';
    public context!: PaymentContext;
    public options: Readonly<Record<string, unknown>> = {};
    public method!: { code: string; title: string };
    public config: Readonly<Record<string, unknown>> = {};
    public token: unknown = null;
    public ownsPlaceOrder?: boolean;

    public connectedCallback(): void {
        connections.push({ context: this.context, options: this.options, method: this.method, config: this.config, token: this.token });
        if (!this.querySelector('[data-inner]')) {
            const inner = document.createElement('span');
            inner.setAttribute('data-inner', '');
            this.appendChild(inner);
        }
    }

    public emit(name: string, detail: Record<string, unknown> = {}): void {
        this.dispatchEvent(new CustomEvent(`hyperion-payment:${name}`, { bubbles: true, composed: true, detail }));
    }
}
customElements.define('vendor-psp-card', VendorCard);

const ENTRY: PaymentEntry = {
    ...(paymentRenderers[0] as unknown as PaymentEntry),
    id: 'vendor_psp',
    method: 'vendor_psp',
    pattern: null,
    tag: 'vendor-psp-card',
    builtin: null,
    moduleUrl: `${ORIGIN}/static/Vendor_Psp/js/card.js`,
    awaitsReady: true,
    options: { brand: 'Vendor' },
    phrases: { 'Card number': 'Numero di carta' },
};

async function settle(el: PaymentMethodList): Promise<void> {
    for (let i = 0; i < 4; i += 1) {
        await el.updateComplete;
        await Promise.all(Array.from(el.querySelectorAll('payment-method-row'))
            .map((row) => (row as unknown as { updateComplete: Promise<unknown> }).updateComplete));
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
}

describe('<payment-method-row> as the host of a payment element', () => {
    let store: Store;
    let list: PaymentMethodList;

    beforeAll(async () => {
        await loadPaymentHost();
    });

    beforeEach(async () => {
        setActiveCatalogForTests(enUS as Record<string, string>, 'en_US');
        connections.length = 0;
        setCheckoutConfig({
            ...(guestFixture as unknown as CheckoutConfig),
            payment: { vendor_psp: { publishableKey: 'pk-1' } },
            hyperion: { ...(guestFixture as unknown as CheckoutConfig).hyperion, paymentRenderers: [...paymentRenderers, ENTRY] },
        } as unknown as CheckoutConfig);
        store = createStore();
        setStoreForTests(store);
        resetFlowSelectorsForTests();
        store.appliedShippingMethod.set({ carrier_code: 'flatrate', method_code: 'flatrate' });
        store.availablePaymentMethods.set([{ code: 'checkmo', title: 'Check' }, { code: 'vendor_psp', title: 'Vendor card' }]);
        store.selectedPaymentMethod.set('vendor_psp');
        list = document.createElement('payment-method-list') as PaymentMethodList;
        document.body.appendChild(list);
        await vi.waitFor(() => expect(list.querySelector('vendor-psp-card')).not.toBeNull());
        await settle(list);
    });

    afterEach(() => {
        resetPaymentRowsForTests();
        resetHostedForTests();
        resetMountForTests();
        resetPaymentHostForTests();
        document.body.replaceChildren();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    function element(): VendorCard {
        return list.querySelector('vendor-psp-card') as VendorCard;
    }

    it('sets context, options, method, config and token before the element is connected', () => {
        expect(connections).toHaveLength(1);
        const seen = connections[0]!;
        expect(seen.method).toEqual({ code: 'vendor_psp', title: 'Vendor card' });
        expect(seen.options).toEqual({ brand: 'Vendor' });
        expect(seen.config).toEqual({ publishableKey: 'pk-1' });
        expect(seen.token).toBeNull();
        expect(Object.isFrozen(seen.config)).toBe(true);
        expect(typeof (seen.context as PaymentContext).placeOrder).toBe('function');
        expect((seen.context as PaymentContext).t('Card number')).toBe('Numero di carta');
        expect((seen.context as unknown as Record<string, unknown>)['firstParty']).toBeUndefined();
    });

    it('shows a placeholder of a fixed height until the element reports ready', async () => {
        const row = list.querySelector('payment-method-row')!;
        expect(list.querySelector('[data-payment-skeleton]')).not.toBeNull();
        expect(list.querySelector('[data-payment-body]')?.classList.contains('invisible')).toBe(true);

        element().emit('ready');
        await settle(list);

        expect(row.isConnected).toBe(true);
        expect(list.querySelector('[data-payment-skeleton]')).toBeNull();
        expect(list.querySelector('[data-payment-body]')?.classList.contains('invisible')).toBe(false);
    });

    it('offers a retry when the element does not report ready in time, and starts the element over', async () => {
        vi.useFakeTimers();
        resetHostedForTests();
        resetMountForTests();
        resetPaymentRowsForTests();
        list.remove();
        list = document.createElement('payment-method-list') as PaymentMethodList;
        document.body.appendChild(list);
        await vi.waitFor(() => expect(list.querySelector('vendor-psp-card')).not.toBeNull());
        const first = element();
        vi.spyOn(console, 'error').mockImplementation(() => undefined);

        await vi.advanceTimersByTimeAsync(READY_TIMEOUT_MS + 1);
        vi.useRealTimers();
        await settle(list);
        const error = list.querySelector('[data-payment-load-error]');
        expect(error?.textContent).toContain(t('Hyperion_Checkout::payment_renderer_failed'));
        expect(initFlowSelectors().paymentMethodReady.get()).toBe(false);

        error?.querySelector('button')?.click();
        await vi.waitFor(() => expect(element()).not.toBe(first));
        expect(list.querySelector('[data-payment-load-error]')).toBeNull();
    });

    it('takes events only from the element itself, and follows valid, invalid and busy', async () => {
        const selectors = initFlowSelectors();
        element().querySelector('[data-inner]')?.dispatchEvent(new CustomEvent('hyperion-payment:invalid', {
            bubbles: true, composed: true, detail: { message: 'From a child' },
        }));
        expect(rowState('vendor_psp').valid).toBe(true);

        element().emit('invalid', { message: '  Enter the card number.  ' });
        expect(rowState('vendor_psp')).toMatchObject({ valid: false, message: 'Enter the card number.' });
        expect(selectors.paymentMethodReady.get()).toBe(false);

        element().emit('valid');
        expect(selectors.paymentMethodReady.get()).toBe(true);

        element().emit('ready');
        element().emit('busy', { busy: true, label: 'Checking the card' });
        await settle(list);
        expect(list.querySelector('[data-payment-busy]')?.textContent).toContain('Checking the card');
        element().emit('busy', { busy: false });
        await settle(list);
        expect(list.querySelector('[data-payment-busy]')).toBeNull();
    });

    it('keeps the element and what it reported when another method is selected and back', async () => {
        const kept = element();
        kept.emit('ready');
        kept.emit('invalid', { message: 'Authorize first.' });

        store.selectedPaymentMethod.set('checkmo');
        await settle(list);
        expect(kept.isConnected).toBe(false);

        store.selectedPaymentMethod.set('vendor_psp');
        await settle(list);
        expect(element()).toBe(kept);
        expect(connections).toHaveLength(2);
        expect(connections[1]?.context).toBe(connections[0]?.context);
        expect(rowState('vendor_psp')).toMatchObject({ valid: false, message: 'Authorize first.' });
    });

    it('reads ownsPlaceOrder from the element, else the entry', async () => {
        expect(selectedOwnsPlaceOrder('vendor_psp')).toBe(false);
        element().ownsPlaceOrder = true;
        element().emit('ready');
        expect(selectedOwnsPlaceOrder('vendor_psp')).toBe(true);
    });

    it('shows a message of the element in the payment section', () => {
        element().emit('error', { message: 'The wallet is busy.' });
        expect(store.globalError.get()).toBe('The wallet is busy.');
    });

    it('retires the row for the page lifetime on a fatal error, and drops the selection', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        element().emit('error', { message: 'Gateway unavailable.', fatal: true });
        await settle(list);

        expect(store.selectedPaymentMethod.get()).toBeNull();
        expect(list.querySelector('#hc-pay-vendor_psp')).toBeNull();
        expect(list.querySelector('#hc-pay-checkmo')).not.toBeNull();
        expect(hostedElement('vendor_psp')).not.toBeNull();
    });

    describe('an error of the element', () => {
        let field: HTMLInputElement;
        let status: HTMLElement;
        let logged: ReturnType<typeof vi.spyOn>;

        beforeEach(() => {
            logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
            field = document.createElement('input');
            status = document.createElement('hc-section-status');
            status.setAttribute('section', 'payment');
            document.body.prepend(field);
            document.body.append(status);
        });

        const box = (): HTMLElement | null => status.querySelector('[data-section-status]');

        /** Fields of the element take the focus, as the hosted fields of a gateway do. */
        function focusInside(): void {
            const input = document.createElement('input');
            element().appendChild(input);
            input.focus();
            expect(document.activeElement).toBe(input);
        }

        async function withdraw(detail: Record<string, unknown> = { message: 'The gateway is down.' }): Promise<void> {
            element().emit('error', { ...detail, fatal: true });
            await settle(list);
            await vi.waitFor(() => expect(list.querySelector('#hc-pay-vendor_psp')).toBeNull());
            await new Promise((resolve) => setTimeout(resolve, 20));
        }

        it('that is fatal is announced in the payment section, once', async () => {
            await withdraw();
            expect(box()?.getAttribute('role')).toBe('alert');
            expect(box()?.textContent?.trim()).toBe('The gateway is down.');
            expect(store.globalError.get()).toBeNull();
        });

        it('that is fatal and was already given to setError() is shown in one place', async () => {
            element().context.setError('The gateway is down.');
            expect(store.globalError.get()).toBe('The gateway is down.');
            await withdraw();
            expect(box()?.textContent?.trim()).toBe('The gateway is down.');
            expect(store.globalError.get()).toBeNull();
        });

        it.each([[{}], [{ message: '' }], [{ message: 42 }]])('that is fatal without a usable message (%o) shows a general sentence', async (detail) => {
            await withdraw(detail);
            expect(box()?.textContent?.trim()).toBe(t('Hyperion_Checkout::payment_method_gone'));
        });

        it('that is fatal leaves its message until another method is chosen', async () => {
            await withdraw();
            store.selectedPaymentMethod.set('checkmo');
            await settle(list);
            expect(store.sectionStatus.get().payment).toBeNull();
            expect(box()).toBeNull();
        });

        it('that withdraws the selected method leaves the only offline method unchosen and the message on screen until the shopper chooses', async () => {
            const { reconcilePaymentSelection } = await vi.importActual<typeof import('../../../store/flow-actions.js')>('../../../store/flow-actions.js');
            const refresh = (): void => store.selectedPaymentMethod.set(
                reconcilePaymentSelection(store.selectedPaymentMethod.get(), store.availablePaymentMethods.get(), null)
            );
            await withdraw();
            refresh();
            await settle(list);
            expect(store.selectedPaymentMethod.get()).toBeNull();
            expect(list.querySelector<HTMLInputElement>('#hc-pay-checkmo')?.checked).toBe(false);
            expect(box()?.textContent?.trim()).toBe('The gateway is down.');

            list.querySelector<HTMLInputElement>('#hc-pay-checkmo')?.click();
            await settle(list);
            expect(store.selectedPaymentMethod.get()).toBe('checkmo');
            expect(box()).toBeNull();
            store.selectedPaymentMethod.set(null);
            refresh();
            expect(store.selectedPaymentMethod.get()).toBe('checkmo');
        });

        it('that withdraws the selected method is not answered by the free method the checkout selects at a zero total', async () => {
            const { reconcilePaymentSelection } = await vi.importActual<typeof import('../../../store/flow-actions.js')>('../../../store/flow-actions.js');
            await withdraw();
            store.selectedPaymentMethod.set('free');
            await settle(list);
            expect(box()).toBeNull();
            store.selectedPaymentMethod.set(null);
            expect(reconcilePaymentSelection(null, store.availablePaymentMethods.get(), null)).toBeNull();

            list.querySelector<HTMLInputElement>('#hc-pay-checkmo')?.click();
            await settle(list);
            store.selectedPaymentMethod.set(null);
            expect(reconcilePaymentSelection(null, store.availablePaymentMethods.get(), null)).toBe('checkmo');
        });

        it('that is fatal in a row that is not the selected one still lets the checkout choose the only offline method left', async () => {
            const { reconcilePaymentSelection } = await vi.importActual<typeof import('../../../store/flow-actions.js')>('../../../store/flow-actions.js');
            const kept = element();
            store.selectedPaymentMethod.set(null);
            await settle(list);
            kept.emit('error', { message: 'The gateway is down.', fatal: true });
            await settle(list);
            expect(list.querySelector('#hc-pay-vendor_psp')).toBeNull();
            expect(reconcilePaymentSelection(null, store.availablePaymentMethods.get(), null)).toBe('checkmo');
        });

        it('that is fatal does not take away a later failure of the section with its own message', async () => {
            await withdraw();
            reportFailure('payment', { kind: 'network', message: 'The methods could not be read.' }, { source: 'background' });
            store.selectedPaymentMethod.set('checkmo');
            await settle(list);
            expect(store.sectionStatus.get().payment?.message).toBe('The methods could not be read.');
        });

        it('that is fatal in a row that is not the selected one withdraws it without a message', async () => {
            const kept = element();
            store.selectedPaymentMethod.set('checkmo');
            await settle(list);
            field.focus();
            kept.emit('error', { message: 'The gateway is down.', fatal: true });
            await settle(list);
            expect(list.querySelector('#hc-pay-vendor_psp')).toBeNull();
            expect(store.selectedPaymentMethod.get()).toBe('checkmo');
            expect(store.sectionStatus.get().payment).toBeNull();
            expect(document.activeElement).toBe(field);
        });

        it('that withdraws a stored token leaves nothing selected, never the next token', async () => {
            const token = (publicHash: string): unknown => ({ config: { code: 'vendor_vault', publicHash, details: {} } });
            setCheckoutConfig({
                ...(guestFixture as unknown as CheckoutConfig),
                payment: { vault: { vendor_vault_0: token('hash-1'), vendor_vault_1: token('hash-2') } },
                hyperion: { paymentRenderers: [...paymentRenderers, ENTRY, { ...ENTRY, id: 'vendor_vault', method: 'vendor_vault' }] },
            } as unknown as CheckoutConfig);
            store.availablePaymentMethods.set([{ code: 'checkmo', title: 'Check' }, { code: 'vendor_vault', title: 'Stored card' }]);
            store.selectedPaymentMethod.set('vendor_vault');
            await vi.waitFor(() => expect(hostedElement('hash-1')?.element.isConnected).toBe(true));
            await settle(list);

            element().emit('error', { message: 'The card was removed.', fatal: true });
            await settle(list);
            expect(store.selectedPaymentMethod.get()).toBeNull();
            expect(box()?.textContent?.trim()).toBe('The card was removed.');
            expect(list.querySelector('#hc-pay-vendor_vault_0')).toBeNull();
            expect(list.querySelector<HTMLInputElement>('#hc-pay-vendor_vault_1')?.checked).toBe(false);
        });

        it('that withdraws the row with the focus inside moves the focus to the first method left, not chosen', async () => {
            focusInside();
            await withdraw();
            const radio = list.querySelector<HTMLInputElement>('#hc-pay-checkmo');
            expect(document.activeElement).toBe(radio);
            expect(radio?.checked).toBe(false);
            expect(store.selectedPaymentMethod.get()).toBeNull();
        });

        it('that withdraws the only row moves the focus to the message', async () => {
            store.availablePaymentMethods.set([{ code: 'vendor_psp', title: 'Vendor card' }]);
            await settle(list);
            focusInside();
            await withdraw();
            expect(document.activeElement).toBe(box());
        });

        it('that withdraws the row leaves a focus that is somewhere else alone', async () => {
            field.focus();
            await withdraw();
            expect(document.activeElement).toBe(field);
        });

        it('before ready, not fatal: the row offers Retry at once and the message is shown', async () => {
            element().emit('error', { message: 'The fields could not be drawn.' });
            await settle(list);
            expect(list.querySelector('[data-payment-skeleton]')).toBeNull();
            expect(list.querySelector('[data-payment-load-error] button')?.textContent?.trim()).toBe(t('Hyperion_Checkout::payment_retry'));
            expect(rowState('vendor_psp').failure).toBe('not-ready');
            expect(store.globalError.get()).toBe('The fields could not be drawn.');
        });

        it('after ready, not fatal: the element stays on screen', async () => {
            element().emit('ready');
            element().emit('error', { message: 'The wallet is busy.' });
            await settle(list);
            expect(rowState('vendor_psp').failure).toBeNull();
            expect(list.querySelector('[data-payment-load-error]')).toBeNull();
        });

        it.each([[true], [false]])('before ready (fatal: %s) leaves no late "did not report ready" behind', async (fatal) => {
            vi.useFakeTimers();
            resetHostedForTests();
            resetMountForTests();
            resetPaymentRowsForTests();
            list.remove();
            list = document.createElement('payment-method-list') as PaymentMethodList;
            document.body.appendChild(list);
            await vi.waitFor(() => expect(list.querySelector('vendor-psp-card')).not.toBeNull());
            element().emit('error', { message: 'The gateway is down.', fatal });
            await vi.advanceTimersByTimeAsync(READY_TIMEOUT_MS + 1);
            expect(logged.mock.calls.flat().join(' ')).not.toContain('did not report ready in time');
        });
    });
});
