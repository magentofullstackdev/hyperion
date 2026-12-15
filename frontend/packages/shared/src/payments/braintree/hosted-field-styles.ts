// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Styles for Braintree Hosted Fields.
 *
 * Hosted Fields are iframes: page CSS and its custom properties cannot reach
 * them, so the literal text color, muted and danger colors and the font come
 * from the caller (the checkout context's `designTokens`, or values a
 * storefront element resolved from its own page).
 */

/** Literal values by name: `color`, `colorMuted`, `colorDanger`, `fontFamily`, `fontSize`. */
export interface HostedFieldTokens {
    readonly designTokens: Readonly<Record<string, string>>;
}

export function resolveHostedFieldStyles(source: HostedFieldTokens): Record<string, Record<string, string>> {
    const tokens = source.designTokens;
    return {
        'input': {
            'font-size': tokens['fontSize'] || '16px',
            'font-family': tokens['fontFamily'] || 'system-ui, sans-serif',
            'color': tokens['color'] || '#1f2937',
        },
        '::placeholder': { color: tokens['colorMuted'] || '#6b7280' },
        '.invalid': { color: tokens['colorDanger'] || '#dc2626' },
    };
}
