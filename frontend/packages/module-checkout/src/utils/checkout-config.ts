// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Normalization of the raw `checkoutConfig` JSON island.
 *
 * Magento's config providers emit model data as it comes from the
 * database, so numeric fields can arrive as strings:
 * `Magento\CheckoutAgreements\Model\AgreementsConfigProvider` emits
 * `"mode": "1"` and `"agreementId": "2"`. The bundle compares `mode` with
 * the numeric `AGREEMENT_MODE_*` constants and keys the accepted set by
 * `agreementId`, so both are coerced to numbers once, here, and nothing
 * downstream has to care about the wire type.
 *
 * The keys of the extension API under `hyperion` are filled in when a page
 * does not carry them (a module older than the bundle): every list with an
 * empty one, the version with the bundle's own, the debug switch off when
 * absent.
 *
 * `persistenceConfig` (Remember Me of the login, `Magento_Persistent`) is
 * always present afterwards with two booleans: a store without the module
 * gets both off, so the checkbox stays hidden and the login request keeps its
 * fields.
 */
import type { Address, Region } from '../types/address.js';
import type {
    AgreementEntry,
    CheckoutConfig,
    HyperionConfig,
    PersistenceConfig,
    QuoteAddressConfig,
} from '../types/config.js';
import { EXTENSION_API } from '../extension/version.js';

/** `value` as a trimmed string, null when absent or blank. */
function text(value: unknown): string | null {
    if (value === null || value === undefined) return null;
    const s = String(value).trim();
    return s === '' ? null : s;
}

/**
 * The flat quote address of `hyperion.guestQuote` as the checkout's
 * `Address`: `street` as a list of non-empty lines, `region_id` as a string
 * plus the nested `region` object the saved-address shape carries when the
 * country has a region list, the typed region name otherwise. Null without
 * a country (the address was never entered).
 */
export function normaliseQuoteAddress(raw: QuoteAddressConfig | null | undefined): Address | null {
    if (!raw || typeof raw !== 'object') return null;
    const countryId = text(raw['country_id']);
    if (countryId === null) return null;
    const streetRaw = raw['street'];
    const street = (Array.isArray(streetRaw) ? streetRaw : [streetRaw])
        .map((line) => text(line))
        .filter((line): line is string => line !== null);
    const regionId = text(raw['region_id']);
    const regionName = text(raw['region']);
    const regionCode = text(raw['region_code']);
    const address: Address = {
        country_id: countryId,
        street,
        city: text(raw['city']) ?? '',
        firstname: text(raw['firstname']) ?? '',
        lastname: text(raw['lastname']) ?? '',
        telephone: text(raw['telephone']) ?? '',
        postcode: text(raw['postcode']),
        region_id: regionId,
        // A country without a region list keeps the typed name as a bare
        // string, the shape the address form and the payload mapper read.
        region: regionId !== null
            ? { region: regionName ?? '', region_code: regionCode ?? '', region_id: Number(regionId) }
            : (regionName as unknown as Partial<Region> | null),
    };
    for (const key of ['company', 'fax', 'vat_id', 'prefix', 'middlename', 'suffix'] as const) {
        const value = text(raw[key]);
        if (value !== null) address[key] = value;
    }
    return address;
}

const EXTENSION_LISTS = [
    'paymentRenderers',
    'expressButtons',
    'shippingExtensions',
    'extensions',
    'addressFields',
    'staticOrigins',
] as const;

/** Fill in the extension keys of `hyperion` in place (see above). */
export function normaliseExtensionConfig(hyperion: HyperionConfig): void {
    const target = hyperion as unknown as Record<string, unknown>;
    for (const key of EXTENSION_LISTS) {
        if (!Array.isArray(target[key])) target[key] = [];
    }
    if (typeof hyperion.extensionApi !== 'string' || hyperion.extensionApi === '') {
        target.extensionApi = EXTENSION_API;
    }
    target.debug ??= { showUnsupportedPayments: false };
}

/** A config flag as a boolean: `true`, `1` and `"1"` / `"true"` are on, anything else is off. */
function flag(value: unknown): boolean {
    if (typeof value === 'string') {
        const s = value.trim().toLowerCase();
        return s === '1' || s === 'true';
    }
    return value === true || value === 1;
}

/** Remember Me of the login as two booleans; both off when the key is absent or malformed. */
export function normalizePersistenceConfig(raw: unknown): PersistenceConfig {
    const source = raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    return {
        isRememberMeCheckboxVisible: flag(source['isRememberMeCheckboxVisible']),
        isRememberMeCheckboxChecked: flag(source['isRememberMeCheckboxChecked']),
    };
}

export function normaliseCheckoutConfig(config: CheckoutConfig): CheckoutConfig {
    if (config.hyperion && typeof config.hyperion === 'object') normaliseExtensionConfig(config.hyperion);
    const persistenceConfig = normalizePersistenceConfig(config.persistenceConfig);
    const agreements = config.checkoutAgreements;
    if (!agreements || !Array.isArray(agreements.agreements)) {
        return { ...config, persistenceConfig };
    }
    return {
        ...config,
        persistenceConfig,
        checkoutAgreements: {
            ...agreements,
            isEnabled: Boolean(agreements.isEnabled),
            agreements: agreements.agreements.map(normaliseAgreement),
        },
    };
}

function normaliseAgreement(entry: AgreementEntry): AgreementEntry {
    return {
        ...entry,
        agreementId: Number(entry.agreementId),
        mode: Number(entry.mode) as AgreementEntry['mode'],
    };
}
