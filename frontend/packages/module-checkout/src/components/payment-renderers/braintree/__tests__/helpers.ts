// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Shared setup of the Braintree renderer tests: a checkout config built from
 * the customer capture plus the hand-written Braintree slice, a seeded store
 * the first-party context reads the quote from, and a `window.braintree`
 * double served through the context's script loader.
 */
import { vi, type Mock } from 'vitest';

import type { CheckoutSnapshot, PaymentElement, VaultTokenInfo } from '../../../../../extension-api.js';
import { createMockContext, mountPaymentElement, SNAPSHOT, type MockContext } from '../../__tests__/mock-context.js';
import type { FirstPartyServices } from '../../first-party.js';

import customerFixture from '../../../../fixtures/checkoutConfig.customer.json' with { type: 'json' };
import braintreeFixture from '../../../../fixtures/payment.braintree.json' with { type: 'json' };
import paymentRenderers from '../../../../fixtures/payment-renderers.json' with { type: 'json' };
import { setCheckoutConfig } from '../../../../bootstrap-config.js';
import { initFlowSelectors } from '../../../../store/flow-selectors.js';
import { placeOrderHint } from '../../../../store/place-order-hint.js';
import { createStore, setStoreForTests, type Store } from '../../../../store/index.js';
import type { Address } from '../../../../types/address.js';
import type { CheckoutConfig } from '../../../../types/config.js';
import type { Totals } from '../../../../types/totals.js';
import { resetBraintreeClientsForTests } from '@magentofullstackdev/hyperion-shared/payments/braintree/client';
import type {
    GooglePayButtonOptions,
    GooglePayPaymentDataRequest,
    HostedFieldsEvent,
    PayPalButtonsOptions,
} from '@magentofullstackdev/hyperion-shared/payments/braintree/types';

type Json = Record<string, unknown>;

export const DEVICE_DATA = '{"correlation_id":"fixture-device"}';

export const ITALIAN_ADDRESS: Address = {
    firstname: 'Veronica',
    lastname: 'Costello',
    street: ['Via Roma 1', 'Interno 4'],
    city: 'Milano',
    postcode: '20121',
    country_id: 'IT',
    telephone: '+39 02 1234567',
    region: { region: 'Milano', region_code: 'MI', region_id: 0 as never },
};

/** Customer capture + Braintree slice; `patch` overrides entries of `payment`. */
export function installCheckoutConfig(patch: Record<string, Json> = {}, extra: Json = {}): CheckoutConfig {
    const base = customerFixture as unknown as Json;
    const braintree = braintreeFixture as unknown as { payment: Record<string, Json>; vault: Json; paymentMethods: unknown };
    const payment: Record<string, Json> = { ...(base['payment'] as Record<string, Json>), ...braintree.payment };
    for (const [code, slice] of Object.entries(patch)) {
        payment[code] = { ...(payment[code] ?? {}), ...slice };
    }
    const config = {
        ...base,
        payment,
        vault: braintree.vault,
        paymentMethods: braintree.paymentMethods,
        hyperion: { ...(base['hyperion'] as Json), paymentRenderers },
        ...extra,
    } as unknown as CheckoutConfig;
    setCheckoutConfig(config);
    currentConfig = config;
    return config;
}

let currentConfig: CheckoutConfig | null = null;
let currentDouble: BraintreeDouble | null = null;

/**
 * A first-party payment context over `store`: the quote, the email, the
 * latch and the gate of the store (`blocker`, as the checkout computes it),
 * `setError()` writing the store's banner, the configuration installed
 * last, and the SDK double installed last as the script loader.
 */
export function braintreeContext(store: Store): MockContext {
    const mock = createMockContext();
    const services = mock.context.firstParty as { -readonly [K in keyof FirstPartyServices]: FirstPartyServices[K] };
    services.config = () => currentConfig as CheckoutConfig;
    services.quote = () => {
        const virtual = store.isVirtual.get();
        const shipping = virtual ? null : store.shippingAddress.get();
        return {
            items: store.items.get(),
            totals: store.totals.get(),
            shippingAddress: shipping,
            billingAddress: store.billingSameAsShipping.get() && !virtual ? shipping : store.billingAddress.get(),
        };
    };
    const context = mock.context as unknown as { snapshot: () => CheckoutSnapshot };
    context.snapshot = () => Object.freeze({
        ...SNAPSHOT,
        email: store.email.get(),
        isPlacingOrder: store.isPlacingOrder.get() || store.orderOutcome.get() !== 'none',
        blocker: placeOrderHint(store, initFlowSelectors(), { skipPaymentReady: true }),
    });
    mock.spies.setError.mockImplementation((message: string | null) => store.globalError.set(message));
    mock.spies.loadScript.mockImplementation((src: string) => (currentDouble === null
        ? Promise.reject(new Error('no SDK double'))
        : currentDouble.loader(src)));
    return mock;
}

/** Mount a Braintree element over `store`, its properties set before it connects. */
export function mountBraintreeElement<T extends PaymentElement>(
    tag: string,
    code: string,
    store: Store,
    token: VaultTokenInfo | null = null
): { element: T; events: Array<{ type: string; detail: unknown }>; mock: MockContext } {
    const mock = braintreeContext(store);
    const payment = (currentConfig?.payment ?? {}) as Record<string, Json>;
    const { element, events } = mountPaymentElement<T>(tag, {
        context: mock.context,
        method: { code, title: code },
        config: payment[code] ?? {},
        token,
    });
    return { element, events, mock };
}

export function installStore(): Store {
    const store = createStore();
    setStoreForTests(store);
    const config = customerFixture as unknown as CheckoutConfig;
    store.isGuest.set(false);
    store.email.set('roni_cost@example.com');
    store.shippingAddress.set(ITALIAN_ADDRESS);
    store.billingSameAsShipping.set(true);
    store.items.set(config.quoteItemData);
    store.totals.set(config.totalsData);
    return store;
}

export function setBaseGrandTotal(store: Store, amount: string): void {
    store.totals.set({ ...(store.totals.get() as Totals), base_grand_total: amount });
}

export interface BraintreeDouble {
    loader: Mock<(url: string) => Promise<void>>;
    clientCreate: Mock;
    hostedFieldsCreate: Mock;
    hostedFields: {
        on: Mock;
        tokenize: Mock;
        teardown: Mock;
        focus: Mock;
        setAttribute: Mock;
        removeAttribute: Mock;
        setMessage: Mock;
        emit: (event: string, payload: Partial<HostedFieldsEvent>) => void;
    };
    dataCollectorCreate: Mock;
    threeDSecureCreate: Mock;
    threeDSecure: { verifyCard: Mock; teardown: Mock };
    paypalCheckoutCreate: Mock;
    paypalCheckout: { loadPayPalSDK: Mock; createPayment: Mock; tokenizePayment: Mock; teardown: Mock };
    /** Options of every `paypal.Buttons()` call, by funding source. */
    buttons: Map<string, PayPalButtonsOptions>;
    buttonRender: Mock;
    googlePaymentCreate: Mock;
    googlePayment: { createPaymentDataRequest: Mock; parseResponse: Mock; teardown: Mock };
    /** The `PaymentsClient` double installed with `pay.js`. */
    googlePay: { isReadyToPay: Mock; createButton: Mock; loadPaymentData: Mock; environment: string | null };
    /** Options of the last `createButton()` call. */
    googlePayButton: { options: GooglePayButtonOptions | null; element: HTMLButtonElement };
    usBankAccountCreate: Mock;
    usBankAccount: { tokenize: Mock; teardown: Mock };
    venmoCreate: Mock;
    venmo: { isBrowserSupported: Mock; hasTokenizationResult: Mock; tokenize: Mock; teardown: Mock };
    localPaymentCreate: Mock;
    localPayment: { startPayment: Mock; hasTokenizationParams: Mock; tokenize: Mock; teardown: Mock };
}

export function installBraintreeDouble(options: { eligible?: readonly string[] } = {}): BraintreeDouble {
    const eligible = options.eligible ?? ['paypal', 'credit', 'paylater'];
    const handlers = new Map<string, (event: HostedFieldsEvent) => void>();
    const hostedFields = {
        on: vi.fn((event: string, handler: (e: HostedFieldsEvent) => void) => { handlers.set(event, handler); }),
        tokenize: vi.fn(),
        teardown: vi.fn().mockResolvedValue(undefined),
        focus: vi.fn(),
        setAttribute: vi.fn().mockResolvedValue(undefined),
        removeAttribute: vi.fn().mockResolvedValue(undefined),
        setMessage: vi.fn(),
        emit: (event: string, payload: Partial<HostedFieldsEvent>): void => {
            handlers.get(event)?.({ emittedBy: 'number', cards: [], fields: {}, ...payload });
        },
    };
    const threeDSecure = {
        verifyCard: vi.fn(),
        teardown: vi.fn().mockResolvedValue(undefined),
    };
    const buttons = new Map<string, PayPalButtonsOptions>();
    const buttonRender = vi.fn().mockResolvedValue(undefined);
    const paypalCheckout = {
        loadPayPalSDK: vi.fn(async () => {
            window.paypal = {
                Buttons: (buttonOptions: PayPalButtonsOptions) => {
                    buttons.set(buttonOptions.fundingSource, buttonOptions);
                    return {
                        isEligible: () => eligible.includes(buttonOptions.fundingSource),
                        render: buttonRender,
                        close: vi.fn().mockResolvedValue(undefined),
                    };
                },
            };
        }),
        createPayment: vi.fn().mockResolvedValue('PAYPAL-ORDER-ID'),
        tokenizePayment: vi.fn(),
        teardown: vi.fn().mockResolvedValue(undefined),
    };
    const googlePayment = {
        createPaymentDataRequest: vi.fn((overrides: Partial<GooglePayPaymentDataRequest> = {}) => ({
            apiVersion: 2,
            apiVersionMinor: 0,
            ...overrides,
            allowedPaymentMethods: (overrides.allowedPaymentMethods ?? [{ type: 'CARD', parameters: {} }]).map((method) => ({
                ...method,
                tokenizationSpecification: { type: 'PAYMENT_GATEWAY', parameters: { gateway: 'braintree' } },
            })),
        })),
        parseResponse: vi.fn(),
        teardown: vi.fn().mockResolvedValue(undefined),
    };
    const googlePayButton: BraintreeDouble['googlePayButton'] = {
        options: null,
        element: document.createElement('button'),
    };
    const googlePay: BraintreeDouble['googlePay'] = {
        isReadyToPay: vi.fn().mockResolvedValue({ result: true }),
        createButton: vi.fn((buttonOptions: GooglePayButtonOptions) => {
            googlePayButton.options = buttonOptions;
            googlePayButton.element.addEventListener('click', buttonOptions.onClick);
            return googlePayButton.element;
        }),
        loadPaymentData: vi.fn(),
        environment: null,
    };
    const googlePaymentCreate = vi.fn().mockResolvedValue(googlePayment);
    const clientCreate = vi.fn().mockResolvedValue({ getVersion: () => '3.123.1' });
    const hostedFieldsCreate = vi.fn().mockResolvedValue(hostedFields);
    const dataCollectorCreate = vi.fn().mockResolvedValue({ deviceData: DEVICE_DATA });
    const threeDSecureCreate = vi.fn().mockResolvedValue(threeDSecure);
    const paypalCheckoutCreate = vi.fn().mockResolvedValue(paypalCheckout);
    const usBankAccount = {
        tokenize: vi.fn().mockResolvedValue({ nonce: 'ach-nonce', details: {} }),
        teardown: vi.fn().mockResolvedValue(undefined),
    };
    const usBankAccountCreate = vi.fn().mockResolvedValue(usBankAccount);
    const venmo = {
        isBrowserSupported: vi.fn().mockReturnValue(true),
        hasTokenizationResult: vi.fn().mockReturnValue(false),
        tokenize: vi.fn().mockResolvedValue({ nonce: 'venmo-nonce', type: 'VenmoAccount', details: { username: '@roni-cost' } }),
        teardown: vi.fn().mockResolvedValue(undefined),
    };
    const venmoCreate = vi.fn().mockResolvedValue(venmo);
    const localPayment = {
        startPayment: vi.fn().mockResolvedValue({ nonce: 'lpm-nonce', type: 'LocalPayment', details: {} }),
        hasTokenizationParams: vi.fn().mockReturnValue(false),
        tokenize: vi.fn().mockResolvedValue({ nonce: 'lpm-nonce', type: 'LocalPayment', details: {} }),
        teardown: vi.fn().mockResolvedValue(undefined),
    };
    const localPaymentCreate = vi.fn().mockResolvedValue(localPayment);

    const loader = vi.fn(async (src: string): Promise<void> => {
        if (src.includes('pay.google.com')) {
            window.google = {
                payments: {
                    api: {
                        PaymentsClient: class {
                            public constructor(options: { environment: string }) {
                                googlePay.environment = options.environment;
                            }
                            public isReadyToPay = googlePay.isReadyToPay;
                            public createButton = googlePay.createButton;
                            public loadPaymentData = googlePay.loadPaymentData;
                        },
                    },
                },
            };
            return;
        }
        window.braintree = {
            client: { create: clientCreate },
            hostedFields: { create: hostedFieldsCreate },
            dataCollector: { create: dataCollectorCreate },
            threeDSecure: { create: threeDSecureCreate },
            paypalCheckout: { create: paypalCheckoutCreate },
            googlePayment: { create: googlePaymentCreate },
            usBankAccount: { create: usBankAccountCreate },
            venmo: { create: venmoCreate },
            localPayment: { create: localPaymentCreate },
        };
    });
    resetBraintreeClientsForTests();

    const double: BraintreeDouble = {
        loader,
        clientCreate,
        hostedFieldsCreate,
        hostedFields,
        dataCollectorCreate,
        threeDSecureCreate,
        threeDSecure,
        paypalCheckoutCreate,
        paypalCheckout,
        buttons,
        buttonRender,
        googlePaymentCreate,
        googlePayment,
        googlePay,
        googlePayButton,
        usBankAccountCreate,
        usBankAccount,
        venmoCreate,
        venmo,
        localPaymentCreate,
        localPayment,
    };
    currentDouble = double;
    return double;
}

export function uninstallBraintreeDouble(): void {
    currentDouble = null;
    resetBraintreeClientsForTests();
    delete window.braintree;
    delete window.paypal;
    delete window.google;
    document.body.replaceChildren();
}
