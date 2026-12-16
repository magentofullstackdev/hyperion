// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Braintree JS SDK loader, for the checkout and the storefront alike.
 *
 * The SDK is never bundled and never requested with a page: each standalone
 * UMD script is loaded through the script loader the caller hands in (the
 * `loadScript()` of its context: once per URL, with the page's CSP nonce, a
 * failed load forgotten so a later call retries) the first time a payment
 * element asks for it.
 *
 * All scripts come from ONE pinned SDK version: the one PayPal_Braintree 4.8
 * pins in `view/base/requirejs-config.js` (3.123.1), which keeps the client
 * in step with the server-side integration.
 *
 * The PayPal JS SDK is not loaded here: the Braintree `paypal-checkout`
 * component loads it itself through `loadPayPalSDK()`. The Google Pay API
 * (`pay.js`) goes through the same loader (`loadGooglePayLibrary()`).
 */
import type {
    BraintreeClientModule,
    BraintreeGlobal,
    DataCollectorModule,
    GooglePayGlobal,
    GooglePaymentModule,
    HostedFieldsModule,
    LocalPaymentModule,
    PayPalCheckoutModule,
    ScriptLoader,
    ThreeDSecureModule,
    UsBankAccountModule,
    VenmoModule,
} from './types.js';

export type { ScriptLoader } from './types.js';

export const BRAINTREE_SDK_VERSION = '3.123.1';

const SDK_BASE_URL = `https://js.braintreegateway.com/web/${BRAINTREE_SDK_VERSION}/js`;

export interface BraintreeModules {
    'client': BraintreeClientModule;
    'hosted-fields': HostedFieldsModule;
    'data-collector': DataCollectorModule;
    'three-d-secure': ThreeDSecureModule;
    'paypal-checkout': PayPalCheckoutModule;
    'google-payment': GooglePaymentModule;
    'us-bank-account': UsBankAccountModule;
    'venmo': VenmoModule;
    'local-payment': LocalPaymentModule;
}

export type BraintreeModuleName = keyof BraintreeModules;

/** Property each script adds to `window.braintree`. */
const GLOBAL_KEYS: Readonly<Record<BraintreeModuleName, keyof BraintreeGlobal>> = {
    'client': 'client',
    'hosted-fields': 'hostedFields',
    'data-collector': 'dataCollector',
    'three-d-secure': 'threeDSecure',
    'paypal-checkout': 'paypalCheckout',
    'google-payment': 'googlePayment',
    'us-bank-account': 'usBankAccount',
    'venmo': 'venmo',
    'local-payment': 'localPayment',
};

export const GOOGLE_PAY_LIBRARY_URL = 'https://pay.google.com/gp/p/js/pay.js';

export class BraintreeSdkLoadError extends Error {
    public constructor(public readonly src: string) {
        super(`failed to load ${src}`);
        this.name = 'BraintreeSdkLoadError';
    }
}

export function braintreeScriptUrl(name: BraintreeModuleName): string {
    return `${SDK_BASE_URL}/${name}.min.js`;
}

export async function loadBraintreeModule<K extends BraintreeModuleName>(
    loader: ScriptLoader,
    name: K
): Promise<BraintreeModules[K]> {
    const src = braintreeScriptUrl(name);
    try {
        await loader.loadScript(src);
    } catch {
        throw new BraintreeSdkLoadError(src);
    }
    const mod = window.braintree?.[GLOBAL_KEYS[name]];
    if (!mod) throw new BraintreeSdkLoadError(src);
    return mod as BraintreeModules[K];
}

/** The Google Pay API, loaded once. */
export async function loadGooglePayLibrary(loader: ScriptLoader): Promise<GooglePayGlobal> {
    try {
        await loader.loadScript(GOOGLE_PAY_LIBRARY_URL);
    } catch {
        throw new BraintreeSdkLoadError(GOOGLE_PAY_LIBRARY_URL);
    }
    const google = window.google;
    if (!google?.payments?.api?.PaymentsClient) throw new BraintreeSdkLoadError(GOOGLE_PAY_LIBRARY_URL);
    return google;
}

/** The loaders bound to one script loader. */
export interface BraintreeSdk {
    loadModule<K extends BraintreeModuleName>(name: K): Promise<BraintreeModules[K]>;
    loadGooglePay(): Promise<GooglePayGlobal>;
}

/** The SDK loaders of a script loader: `createBraintreeSdk(context)`, or `createBraintreeSdk({ loadScript })`. */
export function createBraintreeSdk(loader: ScriptLoader): BraintreeSdk {
    return {
        loadModule: (name) => loadBraintreeModule(loader, name),
        loadGooglePay: () => loadGooglePayLibrary(loader),
    };
}
