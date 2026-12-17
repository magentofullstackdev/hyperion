// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Minimal typings for the parts of the Braintree JS SDK (braintree-web 3.x,
 * loaded from the CDN as standalone UMD scripts) and of the PayPal JS SDK
 * that the checkout renderers and the storefront elements call. Every SDK
 * method is used in its promise form (no callback argument).
 *
 * The `*Source` shapes describe the data the helpers read (quote items,
 * totals, addresses) in the Magento REST shape, structurally: the checkout
 * passes its own types, a storefront element the answers of its controller.
 */

/** What loads a classic script: the `loadScript()` of a checkout or express context. */
export interface ScriptLoader {
    loadScript(url: string, attributes?: Readonly<Record<string, string>>): Promise<void>;
}

/** The 3D Secure settings of PayPal_Braintree (`payment.three_d_secure` of the checkout configuration). */
export interface ThreeDSecureConfig {
    enabled: boolean;
    challengeRequested: boolean;
    thresholdAmount: number;
    specificCountries: readonly string[];
    useCvvVault: boolean;
    ipAddress: string;
}

/** An address in the Magento REST shape, as far as the gateway calls read it. */
export interface BraintreeAddressSource {
    readonly firstname: string;
    readonly lastname: string;
    readonly street: readonly string[];
    readonly city: string;
    readonly country_id: string;
    readonly postcode?: string | null;
    readonly telephone?: unknown;
    /** `{ region_code }` of the REST shape; anything else counts as no region. */
    readonly region?: unknown;
}

/** A quote item in the Magento REST shape, as far as the line items read it. */
export interface LineItemSource {
    readonly name: string;
    readonly sku: string;
    readonly qty: unknown;
    /** Unit price in the base currency. */
    readonly base_price?: unknown;
    readonly base_price_incl_tax?: unknown;
    readonly parent_item_id?: unknown;
}

/** The quote totals in the Magento REST shape, as far as the line items read them. */
export interface TotalsSource {
    readonly base_grand_total?: unknown;
    readonly total_segments?: readonly {
        readonly code: string;
        readonly value?: unknown;
        readonly extension_attributes?: unknown;
    }[];
    readonly [key: string]: unknown;
}

export interface BraintreeError extends Error {
    code?: string;
    type?: string;
    details?: {
        invalidFieldKeys?: readonly string[];
        originalError?: unknown;
        [key: string]: unknown;
    };
}

export interface BraintreeClient {
    getVersion?: () => string;
}

export interface BraintreeClientModule {
    create(options: { authorization: string }): Promise<BraintreeClient>;
}

export interface DataCollectorInstance {
    deviceData: string;
    teardown?: () => Promise<void>;
}

export interface DataCollectorModule {
    create(options: { client: BraintreeClient; paypal?: boolean }): Promise<DataCollectorInstance>;
}

export type HostedFieldName = 'number' | 'expirationDate' | 'cvv';

export interface HostedFieldOptions {
    container: HTMLElement;
    placeholder?: string;
    /** Title of the field's iframe. */
    iframeTitle?: string;
    /** Accessible name of the input inside the iframe. */
    internalLabel?: string;
}

export interface HostedFieldState {
    isValid: boolean;
    isPotentiallyValid: boolean;
    isEmpty: boolean;
    isFocused: boolean;
}

export interface HostedFieldsCard {
    type: string;
    niceType: string;
}

export interface HostedFieldsEvent {
    emittedBy: HostedFieldName;
    cards: readonly HostedFieldsCard[];
    fields: Partial<Record<HostedFieldName, HostedFieldState>>;
}

export type HostedFieldsEventName =
    | 'validityChange'
    | 'cardTypeChange'
    | 'focus'
    | 'blur'
    | 'empty'
    | 'notEmpty';

export interface HostedFieldsTokenizePayload {
    nonce: string;
    type?: string;
    description?: string;
    details: {
        bin?: string;
        cardType?: string;
        lastFour?: string;
        [key: string]: unknown;
    };
}

export interface HostedFieldsInstance {
    on(event: HostedFieldsEventName, handler: (event: HostedFieldsEvent) => void): void;
    tokenize(options?: Record<string, unknown>): Promise<HostedFieldsTokenizePayload>;
    teardown(): Promise<void>;
    focus(field: HostedFieldName): void;
    setAttribute(options: { field: HostedFieldName; attribute: string; value: string }): Promise<void>;
    removeAttribute(options: { field: HostedFieldName; attribute: string }): Promise<void>;
    /** A sentence for screen readers, tied to the input inside the frame; '' takes it away. */
    setMessage(options: { field: HostedFieldName; message: string }): void;
}

export interface HostedFieldsModule {
    create(options: {
        client: BraintreeClient;
        fields: Partial<Record<HostedFieldName, HostedFieldOptions>>;
        styles?: Record<string, Record<string, string>>;
    }): Promise<HostedFieldsInstance>;
}

export interface ThreeDSecureAddress {
    givenName?: string;
    surname?: string;
    phoneNumber?: string;
    streetAddress?: string;
    extendedAddress?: string;
    locality?: string;
    region?: string;
    postalCode?: string;
    countryCodeAlpha2?: string;
}

export interface ThreeDSecureVerifyOptions {
    amount: string;
    nonce: string;
    bin: string;
    email?: string;
    collectDeviceData: boolean;
    challengeRequested: boolean;
    cardAddChallengeRequested: boolean;
    billingAddress: ThreeDSecureAddress;
    additionalInformation: Record<string, unknown>;
    onLookupComplete: (data: unknown, next: () => void) => void;
}

/** `verifyCard()` options of a card stored outside an order (PayPal_Braintree `customer/payment/braintree-card.js`). */
export interface ThreeDSecureCardAddOptions {
    amount: string;
    nonce: string;
    bin: string;
    collectDeviceData: boolean;
    cardAddChallengeRequested: true;
    vault: true;
    additionalInformation: { ipAddress: string };
    onLookupComplete: (data: unknown, next: () => void) => void;
}

export interface ThreeDSecureVerifyPayload {
    nonce: string;
    liabilityShifted: boolean;
    liabilityShiftPossible: boolean;
}

export interface ThreeDSecureInstance {
    verifyCard(options: ThreeDSecureVerifyOptions | ThreeDSecureCardAddOptions): Promise<ThreeDSecureVerifyPayload>;
    teardown(): Promise<void>;
}

export interface ThreeDSecureModule {
    create(options: { client: BraintreeClient; version: 2 }): Promise<ThreeDSecureInstance>;
}

export interface PayPalShippingAddressOverride {
    recipientName: string;
    line1: string;
    line2: string;
    city: string;
    countryCode: string;
    postalCode: string;
    state: string;
}

export interface PayPalLineItem {
    name: string;
    kind: 'debit' | 'credit';
    quantity: string;
    unitAmount: string;
    productCode?: string;
    description?: string;
}

export interface PayPalCreatePaymentOptions {
    /** `vault` stores the account without a payment (a billing agreement). */
    flow: 'checkout' | 'vault';
    amount: string;
    currency: string;
    locale?: string;
    displayName?: string;
    requestBillingAgreement?: boolean;
    enableShippingAddress?: boolean;
    shippingAddressEditable?: boolean;
    shippingAddressOverride?: PayPalShippingAddressOverride;
    lineItems?: readonly PayPalLineItem[];
}

export interface PayPalTokenizePayload {
    nonce: string;
    type?: string;
    details: {
        email?: string;
        firstName?: string;
        lastName?: string;
        payerId?: string;
        [key: string]: unknown;
    };
}

/**
 * `loadPayPalSDK()` options: query parameters of the PayPal SDK URL, plus
 * `dataAttributes`, which become `data-*` attributes of its script tag.
 */
export interface PayPalSdkOptions {
    dataAttributes?: Readonly<Record<string, string>>;
    [parameter: string]: string | boolean | Readonly<Record<string, string>> | undefined;
}

export interface PayPalCheckoutInstance {
    loadPayPalSDK(options: PayPalSdkOptions): Promise<unknown>;
    /** The PayPal client id of the merchant's linked account, for loading the PayPal SDK by hand. */
    getClientId?: () => Promise<string>;
    createPayment(options: PayPalCreatePaymentOptions): Promise<string>;
    tokenizePayment(data: unknown): Promise<PayPalTokenizePayload>;
    teardown(): Promise<void>;
}

export interface PayPalCheckoutModule {
    create(options: { client: BraintreeClient }): Promise<PayPalCheckoutInstance>;
}

export interface GooglePayDisplayItem {
    label: string;
    type: 'LINE_ITEM' | 'SUBTOTAL' | 'TAX';
    price: string;
}

export interface GooglePayTransactionInfo {
    currencyCode: string;
    totalPrice: string;
    totalPriceStatus: 'FINAL' | 'ESTIMATED';
    totalPriceLabel?: string;
    displayItems?: readonly GooglePayDisplayItem[];
}

export interface GooglePayCardParameters {
    allowedCardNetworks?: readonly string[];
    allowedAuthMethods?: readonly string[];
    billingAddressRequired?: boolean;
    billingAddressParameters?: { format?: 'MIN' | 'FULL'; phoneNumberRequired?: boolean };
}

export interface GooglePayAllowedPaymentMethod {
    type: 'CARD';
    parameters: GooglePayCardParameters;
    tokenizationSpecification?: Record<string, unknown>;
}

/** The request `createPaymentDataRequest()` builds; `overrides` take the same shape. */
export interface GooglePayPaymentDataRequest {
    apiVersion: number;
    apiVersionMinor: number;
    allowedPaymentMethods: GooglePayAllowedPaymentMethod[];
    transactionInfo?: GooglePayTransactionInfo;
    merchantInfo?: { merchantId?: string; merchantName?: string };
    emailRequired?: boolean;
    shippingAddressRequired?: boolean;
}

export interface GooglePayPaymentData {
    apiVersion: number;
    apiVersionMinor: number;
    paymentMethodData: {
        type: string;
        description?: string;
        info?: { cardNetwork?: string; cardDetails?: string; billingAddress?: Record<string, unknown> };
        tokenizationData: { type: string; token: string };
    };
    email?: string;
}

export interface GooglePaymentTokenizePayload {
    nonce: string;
    type?: string;
    details: {
        bin?: string;
        cardType?: string;
        lastFour?: string;
        lastTwo?: string;
        isNetworkTokenized?: boolean;
        [key: string]: unknown;
    };
}

export interface GooglePaymentInstance {
    createPaymentDataRequest(overrides?: Partial<GooglePayPaymentDataRequest>): GooglePayPaymentDataRequest;
    parseResponse(paymentData: GooglePayPaymentData): Promise<GooglePaymentTokenizePayload>;
    teardown?: () => Promise<void>;
}

export interface GooglePaymentModule {
    create(options: {
        client: BraintreeClient;
        googlePayVersion: 2;
        googleMerchantId?: string;
    }): Promise<GooglePaymentInstance>;
}

/** `bankDetails` of a US bank account (ACH) tokenization. */
export interface UsBankAccountDetails {
    routingNumber: string;
    accountNumber: string;
    accountType: 'checking' | 'savings';
    ownershipType: 'personal' | 'business';
    firstName?: string;
    lastName?: string;
    businessName?: string;
    billingAddress: {
        streetAddress: string;
        extendedAddress?: string;
        locality: string;
        region: string;
        postalCode: string;
    };
}

export interface UsBankAccountTokenizePayload {
    nonce: string;
    type?: string;
    description?: string;
    details: Record<string, unknown>;
}

export interface UsBankAccountInstance {
    tokenize(options: { bankDetails: UsBankAccountDetails; mandateText: string }): Promise<UsBankAccountTokenizePayload>;
    teardown(): Promise<void>;
}

export interface UsBankAccountModule {
    create(options: { client: BraintreeClient }): Promise<UsBankAccountInstance>;
}

export interface VenmoCreateOptions {
    client: BraintreeClient;
    allowDesktop?: boolean;
    allowDesktopWebLogin?: boolean;
    mobileWebFallBack?: boolean;
    paymentMethodUsage?: 'multi_use' | 'single_use';
    allowNewBrowserTab?: boolean;
}

export interface VenmoTokenizePayload {
    nonce: string;
    type?: string;
    details: {
        username?: string;
        [key: string]: unknown;
    };
}

export interface VenmoInstance {
    isBrowserSupported(): boolean;
    hasTokenizationResult?: () => boolean;
    tokenize(): Promise<VenmoTokenizePayload>;
    teardown(): Promise<void>;
}

export interface VenmoModule {
    create(options: VenmoCreateOptions): Promise<VenmoInstance>;
}

/** The address of a local payment: the street address of the shipping address, or only its country. */
export interface LocalPaymentAddress {
    streetAddress?: string;
    extendedAddress?: string;
    locality?: string;
    postalCode?: string;
    region?: string;
    countryCode: string;
}

export interface LocalPaymentStartOptions {
    paymentType: string;
    amount: string;
    currencyCode: string;
    email?: string;
    givenName?: string;
    surname?: string;
    phone?: string;
    address: LocalPaymentAddress;
    fallback: { url: string; buttonText: string };
    onPaymentStart: (data: { paymentId?: string }, start: () => void) => void;
}

export interface LocalPaymentTokenizePayload {
    nonce: string;
    type?: string;
    correlationId?: string;
    details: Record<string, unknown>;
}

export interface LocalPaymentInstance {
    startPayment(options: LocalPaymentStartOptions): Promise<LocalPaymentTokenizePayload>;
    hasTokenizationParams(): boolean;
    tokenize(params?: Record<string, string>): Promise<LocalPaymentTokenizePayload>;
    teardown(): Promise<void>;
}

export interface LocalPaymentModule {
    create(options: { client: BraintreeClient; merchantAccountId?: string; redirectUrl?: false | string }): Promise<LocalPaymentInstance>;
}

export interface BraintreeGlobal {
    client?: BraintreeClientModule;
    hostedFields?: HostedFieldsModule;
    dataCollector?: DataCollectorModule;
    threeDSecure?: ThreeDSecureModule;
    paypalCheckout?: PayPalCheckoutModule;
    googlePayment?: GooglePaymentModule;
    usBankAccount?: UsBankAccountModule;
    venmo?: VenmoModule;
    localPayment?: LocalPaymentModule;
}

/** The parts of the Google Pay API (`pay.js`) the renderer calls. */
export interface GooglePayButtonOptions {
    onClick: (event: Event) => void;
    buttonColor?: 'default' | 'black' | 'white';
    buttonType?: 'book' | 'buy' | 'checkout' | 'donate' | 'order' | 'pay' | 'plain' | 'subscribe';
    buttonSizeMode?: 'static' | 'fill';
    buttonLocale?: string;
    /** The root that receives the button's style sheet; needed inside a shadow root. */
    buttonRootNode?: Node;
    allowedPaymentMethods?: readonly GooglePayAllowedPaymentMethod[];
}

export interface GooglePayIsReadyToPayRequest {
    apiVersion: number;
    apiVersionMinor: number;
    allowedPaymentMethods: readonly GooglePayAllowedPaymentMethod[];
}

export interface GooglePaymentsClient {
    isReadyToPay(request: GooglePayIsReadyToPayRequest): Promise<{ result: boolean }>;
    createButton(options: GooglePayButtonOptions): HTMLElement;
    loadPaymentData(request: GooglePayPaymentDataRequest): Promise<GooglePayPaymentData>;
}

export interface GooglePayGlobal {
    payments: {
        api: {
            PaymentsClient: new (options: { environment: 'TEST' | 'PRODUCTION' }) => GooglePaymentsClient;
        };
    };
}

/** `loadPaymentData()` rejects with this shape when the shopper closes the sheet. */
export interface GooglePayError {
    statusCode?: string;
    statusMessage?: string;
}

export interface PayPalClickActions {
    resolve(): unknown;
    reject(): unknown;
}

export interface PayPalButtonsOptions {
    fundingSource: string;
    style: { label?: string; color?: string; shape?: string };
    onClick?: (data: unknown, actions: PayPalClickActions) => unknown;
    createOrder: () => Promise<string>;
    onApprove: (data: unknown) => Promise<void>;
    onCancel?: (data: unknown) => void;
    onError?: (err: unknown) => void;
}

export interface PayPalButtonsInstance {
    isEligible(): boolean;
    render(container: HTMLElement): Promise<void>;
    close?: () => Promise<void>;
}

export interface PayPalGlobal {
    Buttons(options: PayPalButtonsOptions): PayPalButtonsInstance;
}

declare global {
    interface Window {
        braintree?: BraintreeGlobal;
        paypal?: PayPalGlobal;
        google?: GooglePayGlobal;
    }
}
