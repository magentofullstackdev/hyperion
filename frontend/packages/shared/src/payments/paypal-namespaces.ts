// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The globals the PayPal JS SDK is bound to on a Hyperion page, one per
 * configuration (`data-namespace` on its script tag). PayPal Express,
 * Braintree PayPal and the Payment Services components each load the SDK
 * with other parameters, and a store may offer several of them on one page:
 * without a namespace of its own the last script would replace the global
 * the others render with.
 *
 * Plain strings in a module of their own, so a bundle that needs only a name
 * takes no loader code with it.
 */

/** PayPal Express of Magento_Paypal: the storefront buttons and messages, the checkout method. */
export const PAYPAL_EXPRESS_NAMESPACE = 'hyperionPaypalExpress';
/** PayPal through Braintree. */
export const BRAINTREE_PAYPAL_NAMESPACE = 'hyperionBraintreePaypal';
/** Adobe Payment Services: the smart buttons. */
export const PAYMENT_SERVICES_BUTTONS_NAMESPACE = 'hyperionPsButtons';
/** Adobe Payment Services: the Pay Later messages. */
export const PAYMENT_SERVICES_MESSAGES_NAMESPACE = 'hyperionPsMessages';
/** Adobe Payment Services: Google Pay. */
export const PAYMENT_SERVICES_GOOGLE_PAY_NAMESPACE = 'hyperionPsGooglePay';
/** Adobe Payment Services: Apple Pay. */
export const PAYMENT_SERVICES_APPLE_PAY_NAMESPACE = 'hyperionPsApplePay';
