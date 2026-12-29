// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Section status types: the parts of the checkout that can show a failed
 * request next to the controls it belongs to, and what such a failure
 * looks like in the store (`store.sectionStatus`).
 */
import type { CheckoutErrorKind } from './errors.js';

/**
 * `payment-host` is the script of the payment section (the bodies of the
 * rows and the order pipeline): it shows in the payment section, apart from
 * its requests, so a payment method that was saved does not take the message
 * away while the script is still missing.
 */
export type SectionId =
    | 'contact'
    | 'shipping-address'
    | 'shipping-methods'
    | 'billing'
    | 'payment'
    | 'payment-host'
    | 'coupon'
    | 'gift'
    | 'order';

/**
 * Who caused the failed request: `action` for something the shopper
 * pressed (announced as an alert), `background` for a request the checkout
 * started by itself (announced as a status, never focused).
 */
export type SectionStatusSource = 'action' | 'background';

export interface SectionStatus {
    kind: CheckoutErrorKind;
    /** Translated, ready to show. */
    message: string;
    /** Runs the failed request again; absent when a retry makes no sense. `pressed`: the shopper asked for it. */
    retry?: (pressed?: boolean) => void;
    source: SectionStatusSource;
    /** Epoch milliseconds before which the server asked not to be called again. */
    retryAt?: number;
}

export type SectionStatusMap = Readonly<Record<SectionId, SectionStatus | null>>;
