// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Typed readers for the Braintree slices of `checkoutConfig` (the page's
 * configuration, handed in by the caller: `context.firstParty.config()`).
 *
 * Shapes follow the PHP providers of PayPal_Braintree 4.8:
 *   - `payment.braintree`          Model/Ui/ConfigProvider.php
 *   - `payment.braintree_paypal*`  Model/Ui/PayPal/ConfigProvider.php
 *   - `payment.braintree_googlepay` Model/GooglePay/Ui/ConfigProvider.php
 *   - `payment.three_d_secure`     Model/Ui/ThreeDeeSecure/ConfigProvider.php
 *   - `payment.braintree_cc_vault` Model/Ui/Vault/ConfigProvider.php
 *   - `payment.braintree_ach_direct_debit` Model/Ach/Ui/ConfigProvider.php
 *   - `payment.braintree_venmo`    Model/Venmo/Ui/ConfigProvider.php
 *   - `payment.braintree_local_payment` Model/Lpm/Ui/ConfigProvider.php
 *   - `vault.<code>.is_enabled`    Magento_Vault Model/Ui/VaultConfigProvider.php
 */
import type { ThreeDSecureConfig } from '@magentofullstackdev/hyperion-shared/payments/braintree/types';
import type { CheckoutConfig } from '../../../types/config.js';

export const BRAINTREE_CODE = 'braintree';
export const BRAINTREE_CC_VAULT_CODE = 'braintree_cc_vault';
export const BRAINTREE_PAYPAL_CODE = 'braintree_paypal';
export const BRAINTREE_PAYPAL_VAULT_CODE = 'braintree_paypal_vault';
export const BRAINTREE_GOOGLEPAY_CODE = 'braintree_googlepay';
export const BRAINTREE_GOOGLEPAY_VAULT_CODE = 'braintree_googlepay_vault';
export const BRAINTREE_ACH_CODE = 'braintree_ach_direct_debit';
export const BRAINTREE_ACH_VAULT_CODE = 'braintree_ach_direct_debit_vault';
export const BRAINTREE_VENMO_CODE = 'braintree_venmo';
export const BRAINTREE_VENMO_VAULT_CODE = 'braintree_venmo_vault';
export const BRAINTREE_LPM_CODE = 'braintree_local_payment';
const THREE_D_SECURE_CODE = 'three_d_secure';

export interface BraintreeCardConfig {
    isActive: boolean;
    clientToken: string;
    ccTypesMapper: Readonly<Record<string, string>>;
    countrySpecificCardTypes: Readonly<Record<string, readonly string[]>>;
    availableCardTypes: readonly string[];
    useCvv: boolean;
    environment: string;
    ccVaultCode: string;
}

export interface PayPalButtonStyle {
    label?: string;
    color?: string;
    shape?: string;
}

export interface BraintreePayPalConfig {
    isActive: boolean;
    clientToken: string;
    title: string;
    isAllowShippingAddressOverride: boolean;
    merchantName: string;
    environment: string;
    merchantCountry: string | null;
    locale: string;
    vaultCode: string;
    style: PayPalButtonStyle;
    canSendLineItems: boolean;
    /** Nonce of the page's Content Security Policy, for the scripts the PayPal SDK adds. */
    cspNonce: string;
}

export interface BraintreeGooglePayConfig {
    isActive: boolean;
    clientToken: string;
    /** Google's environment names, derived by the provider from the Braintree one. */
    environment: 'TEST' | 'PRODUCTION';
    merchantId: string;
    /** Google card network names (`VISA`, `MASTERCARD`, ...); empty = the gateway's defaults. */
    cardTypes: readonly string[];
    buttonColor: 'black' | 'white';
    vaultCode: string;
    priceIncludesTax: boolean;
}

export interface BraintreeAchConfig {
    isActive: boolean;
    clientToken: string;
    /** The store name the mandate names (the base URL when the store has no name). */
    storeName: string;
    vaultCode: string;
}

export interface BraintreeVenmoConfig {
    /** The merchant country allows Venmo. */
    isAllowed: boolean;
    clientToken: string;
    vaultCode: string;
}

/** One local payment method the merchant enabled, with the rules of `Model/Lpm/Config.php`. */
export interface LocalPaymentMethodConfig {
    method: string;
    label: string;
    /** Billing countries it serves; empty = every country. */
    countries: readonly string[];
    /** Base currencies it accepts; empty = every currency. */
    currencies: readonly string[];
    /** Base grand total bounds. */
    threshold: { readonly min?: number; readonly max?: number };
    /** The shipping country must be one of `countries` too. */
    checkShipping: boolean;
}

export interface BraintreeLpmConfig {
    clientToken: string;
    merchantAccountId: string;
    allowedMethods: readonly LocalPaymentMethodConfig[];
    /** Icon URL by method. */
    paymentIcons: Readonly<Record<string, string>>;
    fallbackUrl: string;
    fallbackButtonText: string;
}

export interface PayPalFundingConfig {
    isActive: boolean;
    style: PayPalButtonStyle;
}

type Slice = Readonly<Record<string, unknown>>;

/** The part of the checkout configuration the readers use. */
export type BraintreeSource = Pick<CheckoutConfig, 'payment'> & { readonly vault?: unknown };

function paymentSlice(config: BraintreeSource, code: string): Slice | null {
    const slice = config.payment?.[code];
    return slice && typeof slice === 'object' ? slice : null;
}

function str(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

/** Magento serializes scope flags as booleans, "1"/"0" strings or integers. */
function flag(value: unknown): boolean {
    return value === true || value === 1 || value === '1';
}

function stringList(value: unknown): readonly string[] {
    const list = Array.isArray(value) ? value : value && typeof value === 'object' ? Object.values(value) : [];
    return list.filter((entry): entry is string => typeof entry === 'string');
}

function buttonStyle(value: unknown): PayPalButtonStyle {
    const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
    const style: PayPalButtonStyle = {};
    if (typeof raw['label'] === 'string' && raw['label']) style.label = raw['label'];
    if (typeof raw['color'] === 'string' && raw['color']) style.color = raw['color'];
    if (typeof raw['shape'] === 'string' && raw['shape']) style.shape = raw['shape'];
    return style;
}

export function getBraintreeCardConfig(config: BraintreeSource): BraintreeCardConfig | null {
    const slice = paymentSlice(config, BRAINTREE_CODE);
    if (!slice) return null;
    const countrySpecific: Record<string, readonly string[]> = {};
    const rawCountry = slice['countrySpecificCardTypes'];
    if (rawCountry && typeof rawCountry === 'object') {
        for (const [country, types] of Object.entries(rawCountry)) {
            countrySpecific[country] = stringList(types);
        }
    }
    const mapper: Record<string, string> = {};
    const rawMapper = slice['ccTypesMapper'];
    if (rawMapper && typeof rawMapper === 'object') {
        for (const [braintreeType, mageType] of Object.entries(rawMapper)) {
            if (typeof mageType === 'string') mapper[braintreeType] = mageType;
        }
    }
    return {
        isActive: flag(slice['isActive']),
        clientToken: str(slice['clientToken']),
        ccTypesMapper: mapper,
        countrySpecificCardTypes: countrySpecific,
        availableCardTypes: stringList(slice['availableCardTypes']),
        useCvv: flag(slice['useCvv']),
        environment: str(slice['environment']),
        ccVaultCode: str(slice['ccVaultCode']) || BRAINTREE_CC_VAULT_CODE,
    };
}

export function getThreeDSecureConfig(config: BraintreeSource): ThreeDSecureConfig | null {
    const slice = paymentSlice(config, THREE_D_SECURE_CODE);
    if (!slice) return null;
    const threshold = parseFloat(String(slice['thresholdAmount'] ?? 0));
    return {
        enabled: flag(slice['enabled']),
        challengeRequested: flag(slice['challengeRequested']),
        thresholdAmount: Number.isFinite(threshold) ? threshold : 0,
        specificCountries: stringList(slice['specificCountries']),
        useCvvVault: flag(slice['useCvvVault']),
        ipAddress: str(slice['ipAddress']),
    };
}

export function getBraintreePayPalConfig(config: BraintreeSource): BraintreePayPalConfig | null {
    const slice = paymentSlice(config, BRAINTREE_PAYPAL_CODE);
    if (!slice) return null;
    const merchantCountry = str(slice['merchantCountry']);
    return {
        isActive: flag(slice['isActive']),
        clientToken: str(slice['clientToken']),
        title: str(slice['title']),
        isAllowShippingAddressOverride: flag(slice['isAllowShippingAddressOverride']),
        merchantName: str(slice['merchantName']),
        environment: str(slice['environment']),
        merchantCountry: merchantCountry || null,
        locale: str(slice['locale']),
        vaultCode: str(slice['vaultCode']) || BRAINTREE_PAYPAL_VAULT_CODE,
        style: buttonStyle(slice['style']),
        // `canSendLineItems` is the name older module versions emit.
        canSendLineItems: flag(slice['canSendCartLineItems'] ?? slice['canSendLineItems']),
        cspNonce: str(slice['cspNonce']),
    };
}

export function getBraintreeGooglePayConfig(config: BraintreeSource): BraintreeGooglePayConfig | null {
    const slice = paymentSlice(config, BRAINTREE_GOOGLEPAY_CODE);
    if (!slice) return null;
    return {
        isActive: flag(slice['isActive']),
        clientToken: str(slice['clientToken']),
        environment: str(slice['environment']) === 'PRODUCTION' ? 'PRODUCTION' : 'TEST',
        merchantId: str(slice['merchantId']),
        cardTypes: stringList(slice['cardTypes']).map((type) => type.toUpperCase()),
        // The provider's `btn_color` option: 1 is black, anything else white.
        buttonColor: String(slice['btnColor']) === '1' ? 'black' : 'white',
        vaultCode: str(slice['vaultCode']) || BRAINTREE_GOOGLEPAY_VAULT_CODE,
        priceIncludesTax: flag(slice['priceIncludesTax']),
    };
}

export function getBraintreeAchConfig(config: BraintreeSource): BraintreeAchConfig | null {
    const slice = paymentSlice(config, BRAINTREE_ACH_CODE);
    if (!slice) return null;
    return {
        isActive: flag(slice['isActive']),
        clientToken: str(slice['clientToken']),
        storeName: str(slice['storeName']),
        vaultCode: str(slice['vaultCode']) || BRAINTREE_ACH_VAULT_CODE,
    };
}

export function getBraintreeVenmoConfig(config: BraintreeSource): BraintreeVenmoConfig | null {
    const slice = paymentSlice(config, BRAINTREE_VENMO_CODE);
    if (!slice) return null;
    return {
        isAllowed: flag(slice['isAllowed']),
        clientToken: str(slice['clientToken']),
        vaultCode: str(slice['vaultCode']) || BRAINTREE_VENMO_VAULT_CODE,
    };
}

function amountOrUndefined(value: unknown): number | undefined {
    const amount = typeof value === 'number' ? value : typeof value === 'string' && value !== '' ? Number(value) : NaN;
    return Number.isFinite(amount) ? amount : undefined;
}

function localPaymentMethod(value: unknown): LocalPaymentMethodConfig | null {
    if (!value || typeof value !== 'object') return null;
    const raw = value as Record<string, unknown>;
    const method = str(raw['method']);
    if (method === '') return null;
    // PHP emits an empty threshold as a list (`[]`), a filled one as an object.
    const rawThreshold = raw['threshold'] && typeof raw['threshold'] === 'object' && !Array.isArray(raw['threshold'])
        ? raw['threshold'] as Record<string, unknown>
        : {};
    const min = amountOrUndefined(rawThreshold['min']);
    const max = amountOrUndefined(rawThreshold['max']);
    return {
        method,
        label: str(raw['label']) || method,
        countries: stringList(raw['countries']),
        currencies: stringList(raw['currencies']),
        threshold: { ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) },
        checkShipping: flag(raw['checkShipping']),
    };
}

export function getBraintreeLpmConfig(config: BraintreeSource): BraintreeLpmConfig | null {
    const slice = paymentSlice(config, BRAINTREE_LPM_CODE);
    if (!slice) return null;
    const listed = Array.isArray(slice['allowedMethods'])
        ? slice['allowedMethods']
        : slice['allowedMethods'] && typeof slice['allowedMethods'] === 'object' ? Object.values(slice['allowedMethods']) : [];
    const icons: Record<string, string> = {};
    const rawIcons = slice['paymentIcons'];
    if (rawIcons && typeof rawIcons === 'object') {
        for (const [method, url] of Object.entries(rawIcons)) {
            if (typeof url === 'string' && url !== '') icons[method] = url;
        }
    }
    return {
        clientToken: str(slice['clientToken']),
        merchantAccountId: str(slice['merchantAccountId']),
        allowedMethods: listed.map(localPaymentMethod).filter((entry): entry is LocalPaymentMethodConfig => entry !== null),
        paymentIcons: icons,
        fallbackUrl: str(slice['fallbackUrl']),
        fallbackButtonText: str(slice['fallbackButtonText']),
    };
}

/** `braintree_paypal_credit` / `braintree_paypal_paylater`: extra buttons of the PayPal method. */
export function getPayPalFundingConfig(config: BraintreeSource, funding: 'credit' | 'paylater'): PayPalFundingConfig | null {
    const slice = paymentSlice(config, `${BRAINTREE_PAYPAL_CODE}_${funding}`);
    if (!slice) return null;
    return { isActive: flag(slice['isActive']), style: buttonStyle(slice['style']) };
}

export function isCcVaultCvvVerifyEnabled(config: BraintreeSource): boolean {
    return flag(paymentSlice(config, BRAINTREE_CC_VAULT_CODE)?.['cvvVerify']);
}

/**
 * Mirror of Magento_Vault `vault-enabler.js::isVaultEnabled()`: the "save for
 * later" choice only exists for logged-in customers of an active vault method.
 */
export function isVaultEnabledFor(config: BraintreeSource, vaultCode: string): boolean {
    const vault = config.vault;
    if (!vault || typeof vault !== 'object') return false;
    const entry = (vault as Record<string, unknown>)[vaultCode];
    if (!entry || typeof entry !== 'object') return false;
    return (entry as Record<string, unknown>)['is_enabled'] === true;
}
