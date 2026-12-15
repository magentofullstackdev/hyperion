// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * 3D Secure for the checkout's Braintree renderers: the shared verification
 * (`hyperion-shared/payments/braintree/three-d-secure`) fed from the
 * first-party context, with the configuration of the page, the base grand
 * total, the quote addresses, the shopper's email and the translated
 * messages.
 */
import type { PaymentContext } from '../../../../extension-api.js';
import {
    verifyThreeDSecure as verify,
    type ThreeDSecureRequest,
} from '@magentofullstackdev/hyperion-shared/payments/braintree/three-d-secure';
import { firstPartyOf } from '../first-party.js';
import { getThreeDSecureConfig } from './config.js';
import { getBaseGrandTotal } from './quote.js';

export function verifyThreeDSecure(context: PaymentContext, request: ThreeDSecureRequest): Promise<string> {
    const services = firstPartyOf(context);
    if (services === null) return Promise.reject(new Error('3-D Secure needs the first-party context'));
    const quote = services.quote();
    return verify({
        ...request,
        loader: context,
        config: getThreeDSecureConfig(services.config()),
        amount: getBaseGrandTotal(quote),
        billing: quote.billingAddress,
        shipping: quote.shippingAddress,
        email: context.snapshot().email,
        messages: {
            failed: context.t('Your card could not be verified. Please try again with another form of payment.'),
            addressTooLong: context.t('Each address line must be shorter than 50 characters for card verification. Please update the address and try again.'),
        },
    });
}
