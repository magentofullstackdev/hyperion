// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * 3D Secure 2 verification, a port of PayPal_Braintree
 * `view/frontend/web/js/view/payment/3d-secure.js`.
 *
 * Same gates as core:
 *   - skipped when `payment.three_d_secure.enabled` is off;
 *   - skipped for stored cards when the merchant verifies them by CVV
 *     (`useCvvVault`);
 *   - skipped below `thresholdAmount` (base grand total) and outside
 *     `specificCountries` (billing country; an empty list means all);
 *   - the liability result is accepted when the liability shifted, or when
 *     no shift was possible for the card.
 *
 * The challenge window is rendered by the SDK itself (3DS version 2).
 * Resolves with the nonce to send to Magento. A failed authentication, a
 * challenge the shopper closed and an address the lookup refuses reject with
 * a routine failure (`expected: true`, failure.ts) carrying the caller's
 * translated message; anything else rejects with an ordinary Error with the
 * same message, for the caller to log once.
 *
 * Nothing here reads a store: the caller hands in the configuration, the
 * amount, the addresses and the messages, and the script loader of its
 * context.
 *
 * `verifyCardAddThreeDSecure()` is the verification of a card the shopper
 * stores from the account, outside an order, with the parameters
 * PayPal_Braintree sends there (`customer/payment/braintree-card.js`): no
 * amount, a "card add" challenge, the vault flag, the device data and the
 * shopper's IP address; the merchant's threshold and countries do not
 * apply.
 */
import { expectedFailure } from '../failure.js';
import { getBraintreeClient } from './client.js';
import { digitsOnly, regionCodeOf } from './format.js';
import { loadBraintreeModule } from './sdk.js';
import type {
    BraintreeAddressSource,
    BraintreeError,
    ScriptLoader,
    ThreeDSecureAddress,
    ThreeDSecureCardAddOptions,
    ThreeDSecureConfig,
    ThreeDSecureInstance,
    ThreeDSecureVerifyOptions,
} from './types.js';

const MAX_ADDRESS_LINE_LENGTH = 50;

/** The codes the SDK rejects with when the shopper closed the challenge. */
const CANCELED_CODES: ReadonlySet<string> = new Set([
    'THREEDS_CARDINAL_SDK_CANCELED',
    'THREEDS_VERIFY_CARD_CANCELED_BY_MERCHANT',
]);

export interface ThreeDSecureRequest {
    authorization: string;
    nonce: string;
    bin: string;
    /** The nonce comes from a stored card (`braintree_cc_vault`). */
    storedCard: boolean;
    /** The shopper asked to store the card and the vault is enabled. */
    savingCard: boolean;
}

/** Everything the verification reads besides the card. */
export interface ThreeDSecureInput extends ThreeDSecureRequest {
    /** Loads the SDK scripts: the context of the caller. */
    loader: ScriptLoader;
    config: ThreeDSecureConfig | null;
    /** The base grand total, two decimals: the amount the gateway charges. */
    amount: string;
    billing: BraintreeAddressSource | null;
    shipping: BraintreeAddressSource | null;
    email: string;
    /** Translated messages: the card could not be verified, an address line is too long. */
    messages: { readonly failed: string; readonly addressTooLong: string };
}

export function isThreeDSecureRequired(
    config: ThreeDSecureConfig | null,
    amount: string,
    billingCountry: string,
    storedCard: boolean
): boolean {
    if (!config?.enabled) return false;
    if (storedCard && config.useCvvVault) return false;
    if (parseFloat(amount) < config.thresholdAmount) return false;
    return config.specificCountries.length === 0 || config.specificCountries.includes(billingCountry);
}

/** Braintree only accepts ISO 3166-2 style region codes of up to two characters. */
function shortRegion(address: BraintreeAddressSource): string | undefined {
    const code = regionCodeOf(address);
    return code !== undefined && code.length <= 2 ? code : undefined;
}

function toThreeDSecureAddress(address: BraintreeAddressSource): ThreeDSecureAddress {
    const out: ThreeDSecureAddress = {
        givenName: address.firstname,
        surname: address.lastname,
        phoneNumber: digitsOnly(address.telephone),
        locality: address.city,
        countryCodeAlpha2: address.country_id,
    };
    if (address.street[0]) out.streetAddress = address.street[0];
    if (address.street[1]) out.extendedAddress = address.street[1];
    if (address.postcode) out.postalCode = address.postcode;
    const region = shortRegion(address);
    if (region) out.region = region;
    return out;
}

function hasOverlongLine(address: BraintreeAddressSource | null): boolean {
    return (address?.street ?? []).slice(0, 2).some((line) => line.length > MAX_ADDRESS_LINE_LENGTH);
}

export async function verifyThreeDSecure(input: ThreeDSecureInput): Promise<string> {
    const { config, amount, billing, shipping } = input;
    if (!billing || !isThreeDSecureRequired(config, amount, billing.country_id, input.storedCard)) {
        return input.nonce;
    }

    let instance;
    try {
        const [client, threeDSecure] = await Promise.all([
            getBraintreeClient(input.loader, input.authorization),
            loadBraintreeModule(input.loader, 'three-d-secure'),
        ]);
        instance = await threeDSecure.create({ client, version: 2 });
    } catch (err) {
        throw new Error(input.messages.failed, { cause: err });
    }

    const additionalInformation: Record<string, unknown> = { ipAddress: config?.ipAddress ?? '' };
    if (shipping) {
        const shippingAddress = toThreeDSecureAddress(shipping);
        additionalInformation['shippingGivenName'] = shipping.firstname;
        additionalInformation['shippingSurname'] = shipping.lastname;
        additionalInformation['shippingPhone'] = digitsOnly(shipping.telephone);
        additionalInformation['shippingAddress'] = {
            streetAddress: shippingAddress.streetAddress,
            extendedAddress: shippingAddress.extendedAddress,
            locality: shippingAddress.locality,
            region: shippingAddress.region,
            postalCode: shippingAddress.postalCode,
            countryCodeAlpha2: shippingAddress.countryCodeAlpha2,
        };
    }

    const options: ThreeDSecureVerifyOptions = {
        amount,
        nonce: input.nonce,
        bin: input.bin,
        collectDeviceData: true,
        // Storing a card is a "card add" challenge; otherwise the merchant's
        // "always request a challenge" setting applies.
        challengeRequested: input.savingCard ? false : Boolean(config?.challengeRequested),
        cardAddChallengeRequested: input.savingCard,
        billingAddress: toThreeDSecureAddress(billing),
        additionalInformation,
        onLookupComplete: (_data, next) => next(),
        ...(input.email ? { email: input.email } : {}),
    };

    let response;
    try {
        response = await instance.verifyCard(options);
    } catch (err) {
        const code = (err as BraintreeError | null)?.code ?? '';
        if (CANCELED_CODES.has(code)) throw expectedFailure(input.messages.failed, 'canceled');
        if (code === 'THREEDS_LOOKUP_VALIDATION_ERROR' && (hasOverlongLine(billing) || hasOverlongLine(shipping))) {
            throw expectedFailure(input.messages.addressTooLong, 'incomplete');
        }
        throw new Error(input.messages.failed, { cause: err });
    } finally {
        void instance.teardown().catch(() => undefined);
    }
    if (response.liabilityShifted || !response.liabilityShiftPossible) return response.nonce;
    throw expectedFailure(input.messages.failed, 'authentication-failed');
}

/** The amount of a card add verification: nothing is charged. */
export const CARD_ADD_AMOUNT = '0.00';

/** What the verification of a card stored from the account reads. */
export interface CardAddThreeDSecureInput {
    /** Loads the SDK scripts: the context of the caller. */
    loader: ScriptLoader;
    authorization: string;
    nonce: string;
    bin: string;
    /** The shopper's IP address, as the gateway module reports it; empty when unknown. */
    ipAddress: string;
    /** Translated messages: the card could not be verified, the shopper closed the challenge. */
    messages: { readonly failed: string; readonly canceled: string };
    /** Aborting it tears the verification down (its challenge window included). */
    signal?: AbortSignal;
}

/**
 * 3D Secure for a card the shopper stores from the account. Resolves with
 * the nonce to store. A challenge the shopper closed rejects with a routine
 * failure of reason `canceled` and the `canceled` message, a refused
 * authentication with reason `authentication-failed` and the `failed`
 * message; anything else rejects with an ordinary Error with the `failed`
 * message, for the caller to log once.
 */
export async function verifyCardAddThreeDSecure(input: CardAddThreeDSecureInput): Promise<string> {
    let instance: ThreeDSecureInstance;
    try {
        const [client, threeDSecure] = await Promise.all([
            getBraintreeClient(input.loader, input.authorization),
            loadBraintreeModule(input.loader, 'three-d-secure'),
        ]);
        instance = await threeDSecure.create({ client, version: 2 });
    } catch (err) {
        throw new Error(input.messages.failed, { cause: err });
    }
    if (input.signal?.aborted) {
        void instance.teardown().catch(() => undefined);
        throw new Error(input.messages.failed);
    }
    const abort = (): void => {
        void instance.teardown().catch(() => undefined);
    };
    input.signal?.addEventListener('abort', abort, { once: true });

    const options: ThreeDSecureCardAddOptions = {
        amount: CARD_ADD_AMOUNT,
        nonce: input.nonce,
        bin: input.bin,
        collectDeviceData: true,
        cardAddChallengeRequested: true,
        vault: true,
        additionalInformation: { ipAddress: input.ipAddress },
        onLookupComplete: (_data, next) => next(),
    };

    let response;
    try {
        response = await instance.verifyCard(options);
    } catch (err) {
        const code = (err as BraintreeError | null)?.code ?? '';
        if (CANCELED_CODES.has(code)) throw expectedFailure(input.messages.canceled, 'canceled');
        throw new Error(input.messages.failed, { cause: err });
    } finally {
        input.signal?.removeEventListener('abort', abort);
        void instance.teardown().catch(() => undefined);
    }
    if (response.liabilityShifted || !response.liabilityShiftPossible) return response.nonce;
    throw expectedFailure(input.messages.failed, 'authentication-failed');
}
