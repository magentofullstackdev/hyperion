// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Value helpers of the Braintree calls, ports of the PayPal_Braintree
 * helpers of the same names.
 */

/** Core helper `format-amount.js`: two decimals, 0.00 for anything that is not a number. */
export function formatAmount(value: unknown): string {
    const amount = parseFloat(String(value ?? 0));
    return (Number.isFinite(amount) ? amount : 0).toFixed(2);
}

/** The `region_code` of a REST address region, undefined when there is none. */
export function regionCodeOf(address: { readonly region?: unknown }): string | undefined {
    const region = address.region;
    const code = region && typeof region === 'object' ? (region as { region_code?: unknown }).region_code : undefined;
    return typeof code === 'string' && code.length > 0 ? code : undefined;
}

/** Core helper `remove-non-digit-characters.js`. */
export function digitsOnly(value: unknown): string {
    return typeof value === 'string' ? value.replace(/\D/g, '') : '';
}
