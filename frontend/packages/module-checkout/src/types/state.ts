// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Store state shape.
 *
 * The real signal store (`store/index.ts`) decomposes this into
 * individual `Signal.State` slices.
 * This interface exists so actions, selectors, and component
 * templates can reason about "the whole state" as one typed object
 * when needed (debug logging, persistence hooks, tests).
 */
import type { Address } from './address.js';
import type {
    AddressId,
    MaskedQuoteId,
    QuoteId,
} from './common.js';
import type { CustomerDataAuthenticated } from './customer.js';
import type {
    PaymentMethodConfig,
} from './payment.js';
import type { CartItem } from './quote.js';
import type {
    SelectedShippingMethod,
    ShippingMethod,
} from './shipping.js';
import type { Totals } from './totals.js';

export interface CheckoutState {
    // Identity
    quoteId: QuoteId | null;
    maskedQuoteId: MaskedQuoteId | null;
    isGuest: boolean;
    customer: CustomerDataAuthenticated | null;

    // Cart
    items: readonly CartItem[];
    isVirtual: boolean;

    // Contact
    email: string;
    emailExists: boolean | null;
    password: string;
    loginError: string | null;

    // Addresses
    shippingAddress: Address | null;
    billingAddress: Address | null;
    billingSameAsShipping: boolean;
    savedAddresses: readonly Address[];
    selectedShippingAddressId: AddressId | null;
    selectedBillingAddressId: AddressId | null;

    // Shipping
    availableShippingMethods: readonly ShippingMethod[];
    selectedShippingMethod: SelectedShippingMethod | null;
    isLoadingShippingMethods: boolean;
    appliedShippingMethod: SelectedShippingMethod | null;
    isSavingShipping: boolean;
    shippingDirty: boolean;
    isSavingBilling: boolean;
    billingSynced: boolean;

    // Payment
    availablePaymentMethods: readonly PaymentMethodConfig[];
    selectedPaymentMethod: string | null;

    // Coupon
    appliedCoupon: string | null;
    couponError: string | null;

    // Totals
    totals: Totals | null;

    // UI
    isPlacingOrder: boolean;
    orderPlaced: boolean;
    globalError: string | null;
    fieldErrors: Readonly<Record<string, string>>;

    // Agreements
    acceptedAgreements: readonly number[];
}

/** Where the shipping rate list stands for the address in the form. */
export type EstimateState = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

/**
 * Where the order stands: `placing` from the press until an answer,
 * `placed` once the order exists, `unknown` while a lost answer has not
 * been resolved by reading the quote. `placed` and `unknown` keep Place
 * Order latched.
 */
export type OrderOutcomeState = 'none' | 'placing' | 'placed' | 'unknown';

/**
 * What an order attempt is doing right now: `preparing` while the pending
 * saves are put on the quote, `payment` while the payment method does its
 * own step (a tokenization, a challenge, a wallet sheet: the page must stay
 * usable), `submitting` while the order request is out, `confirming` while
 * the quote is read to learn what became of a request that lost its answer.
 */
export type OrderStep = 'idle' | 'preparing' | 'payment' | 'submitting' | 'confirming';

/**
 * The step of the payment method after the order (`afterPlaceOrder()`, the
 * route of a `redirect` entry): `none` without one, `running` from its call
 * until the browser leaves, `open` when it did not finish and its entry
 * names no other page: the order exists, its payment is not complete, and
 * the shopper stays on a page that says so.
 */
export type OrderContinuation = 'none' | 'running' | 'open';
