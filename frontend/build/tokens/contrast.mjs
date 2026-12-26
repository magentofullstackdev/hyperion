// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The contrast pairs of the semantic color tokens and the arithmetic that
 * measures them (WCAG 2.x relative luminance and contrast ratio). One list
 * for two readers: the contrast gate of the theme
 * (`packages/theme-default/src/js/lib/__tests__/color-contrast.test.js`)
 * asserts every pair, and `./render-docs.mjs` prints them with their ratios
 * in `docs/tokens.md`.
 *
 * A pair names an ink token, a background and the minimum: 4.5 for text
 * under 24px, 3 for a control boundary or a focus indicator. A background is
 * a token, or a tint: `bg-<tone>/<alpha>` painted over a surface (white by
 * default), rounded to whole channels as the browser paints it. A pair with
 * `below: true` documents a color that must NOT be used that way: it holds
 * only while the ratio stays under the minimum.
 */

/**
 * The `--color-*` channel triplets of a stylesheet (`37 99 235`), by name
 * without the prefix. Aliases (`var(--color-error)`) are no triplet and are
 * left out.
 *
 * @param {string} css
 * @returns {Map<string, number[]>}
 */
export function readColorTokens(css) {
    const tokens = new Map();
    for (const match of String(css).matchAll(/--color-([a-z0-9-]+):\s*(\d+)\s+(\d+)\s+(\d+)\s*;/g)) {
        if (!tokens.has(match[1])) tokens.set(match[1], [Number(match[2]), Number(match[3]), Number(match[4])]);
    }
    return tokens;
}

/**
 * A reader of one token that fails on an unknown name.
 *
 * @param {Map<string, number[]>} tokens
 * @returns {(name: string) => number[]}
 */
export function tokenReader(tokens) {
    return (name) => {
        const value = tokens.get(name);
        if (!value) throw new Error(`token --color-${name} not found`);
        return value;
    };
}

/** Relative luminance of an sRGB triplet (0 to 255 per channel). */
export function luminance([r, g, b]) {
    const channel = (value) => {
        const c = value / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Contrast ratio of two triplets, from 1 to 21, in either order. */
export function contrast(a, b) {
    const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
}

/** A color painted at `alpha` over another, whole channels. */
export function tint(rgb, alpha, over) {
    return rgb.map((channel, index) => Math.round(channel * alpha + over[index] * (1 - alpha)));
}

/**
 * A tint background: `bg-<tone>/<alpha * 100>` over `over`.
 *
 * @param {string} tone
 * @param {number} alpha
 * @param {string} [over]
 * @returns {{tone: string, alpha: number, over: string}}
 */
export const tinted = (tone, alpha = 0.1, over = 'surface') => ({ tone, alpha, over });

/** The triplet of a background: a token name or a tint. */
export function resolveBackground(background, token) {
    if (typeof background === 'string') return token(background);
    return tint(token(background.tone), background.alpha, token(background.over));
}

/** How a background reads in a test title or a table. */
export function backgroundLabel(background) {
    if (typeof background === 'string') return background;
    const label = `bg-${background.tone}/${Math.round(background.alpha * 100)}`;
    return background.over === 'surface' ? label : `${label} over ${background.over}`;
}

/** The light surfaces text and controls sit on. */
export const SURFACES = ['surface', 'surface-raised', 'surface-sunken', 'surface-overlay'];

/**
 * The tints templates and components paint under text, over the white
 * surface. The checkout maps its `accent` to the primary color, so its
 * selected rows (`bg-accent/5`) are the primary/5 entry.
 */
export const TINTS = [
    tinted('primary', 0.05),
    tinted('primary', 0.1),
    tinted('primary', 0.2),
    tinted('accent', 0.1),
    tinted('warning', 0.1),
    tinted('warning', 0.15),
    tinted('error', 0.1),
    tinted('success', 0.1),
    tinted('info', 0.1),
];

const TEXT = 4.5;
const NON_TEXT = 3;

const pair = (group, ink, background, min, use, below = false) => ({ group, ink, background, min, use, below });

/**
 * Every pair the gate asserts, in groups.
 *
 * @type {Array<{group: string, ink: string, background: string | {tone: string, alpha: number, over: string}, min: number, use: string, below: boolean}>}
 */
export const CONTRAST_PAIRS = [
    // Semantic text tokens.
    pair('Semantic text', 'warning-strong', tinted('accent'), TEXT, 'notices of the search results page'),
    pair('Semantic text', 'accent', tinted('accent'), TEXT, 'the accent is no text color on its tint', true),
    pair('Semantic text', 'warning-strong', 'surface', TEXT, 'warning text'),
    pair('Semantic text', 'warning-strong', tinted('warning'), TEXT, 'warning text on its tint ("Only N left")'),
    pair('Semantic text', 'success', 'surface', TEXT, 'success text'),
    pair('Semantic text', 'error', 'surface', TEXT, 'error text'),
    pair('Semantic text', 'success-strong', 'surface', TEXT, 'success text of the page messages'),
    pair('Semantic text', 'success-strong', tinted('success'), TEXT, 'success page message and gift message pill'),
    pair('Semantic text', 'error-strong', 'surface', TEXT, 'error text of the page messages'),
    pair('Semantic text', 'error-strong', tinted('error'), TEXT, 'error page message'),
    pair('Semantic text', 'warning', tinted('warning'), TEXT, 'the warning tone is no text color on its tint', true),

    // Headings and content typography.
    pair('Headings and content', 'heading', 'surface', TEXT, 'headings'),
    pair('Headings and content', 'heading', 'surface-raised', TEXT, 'headings'),
    pair('Headings and content', 'heading', 'surface-sunken', TEXT, 'headings'),
    pair('Headings and content', 'text-secondary', 'surface', TEXT, 'prose body text'),
    pair('Headings and content', 'muted', 'surface', TEXT, 'captions'),
    pair('Headings and content', 'primary', 'surface', TEXT, 'links'),
    pair('Headings and content', 'primary', 'surface-raised', TEXT, 'links'),

    // Component classes.
    pair('Component classes', 'on-primary', 'primary', TEXT, 'btn-primary label'),
    pair('Component classes', 'on-primary', 'primary-hover', TEXT, 'btn-primary label on hover'),
    pair('Component classes', 'muted', 'surface', NON_TEXT, 'btn-secondary border'),
    pair('Component classes', 'muted', 'surface-raised', NON_TEXT, 'btn-secondary border'),

    // Filled toasts: the tone is the fill, the on-token the text.
    pair('Filled toasts', 'on-success', 'success', TEXT, 'success toast'),
    pair('Filled toasts', 'on-error', 'error', TEXT, 'error toast'),
    pair('Filled toasts', 'on-warning', 'warning-strong', TEXT, 'warning toast (strong amber fill)'),
    pair('Filled toasts', 'on-info', 'info', TEXT, 'info toast'),
    pair('Filled toasts', 'on-warning', 'warning', TEXT, 'the plain warning amber is no toast fill', true),

    // Form control boundaries: `border-field` on text fields, selects and
    // custom drawn checkboxes; cards, dividers and table rules keep `subtle`.
    ...SURFACES.map((surface) => pair('Form control boundaries', 'field', surface, NON_TEXT, 'field boundary')),
    pair('Form control boundaries', 'field', tinted('primary', 0.05), NON_TEXT, 'field boundary in a selected option row'),
    pair('Form control boundaries', 'subtle', 'surface', NON_TEXT, 'the decorative border is no control boundary', true),
    pair('Form control boundaries', 'on-inverted-muted', 'surface-inverted', NON_TEXT, 'footer field boundary on the inverted band'),
    pair('Form control boundaries', 'on-inverted-muted', tinted('surface', 0.1, 'surface-inverted'), NON_TEXT, 'footer field boundary on the field fill'),
    pair('Form control boundaries', 'field', 'surface', NON_TEXT, 'switch: off track'),
    pair('Form control boundaries', 'primary', 'surface', NON_TEXT, 'switch: on track'),
    pair('Form control boundaries', 'surface', 'field', NON_TEXT, 'switch: knob on the off track'),
    pair('Form control boundaries', 'surface', 'primary', NON_TEXT, 'switch: knob on the on track'),
    // The two dots differ in size as well: their colors are close to each other.
    ...['carousel', 'slider'].flatMap((name) => [
        pair('Form control boundaries', 'field', 'surface', NON_TEXT, `${name} dot`),
        pair('Form control boundaries', 'primary', 'surface', NON_TEXT, `current ${name} dot`),
    ]),

    // Focus indicators.
    pair('Focus indicators', 'primary', 'surface', NON_TEXT, 'primary focus ring'),
    pair('Focus indicators', 'primary', 'surface-raised', NON_TEXT, 'primary focus ring'),
    pair('Focus indicators', 'error', 'surface', NON_TEXT, 'error focus ring'),
    pair('Focus indicators', 'error', 'surface-raised', NON_TEXT, 'error focus ring'),
    pair('Focus indicators', 'primary', tinted('primary'), NON_TEXT, 'focus ring of an active chip'),

    // Secondary text on every surface and tint.
    ...['secondary', 'text-secondary'].flatMap((ink) => [...SURFACES, ...TINTS]
        .map((background) => pair('Secondary text', ink, background, TEXT, 'supporting text'))),
    pair('Secondary text', 'secondary', tinted('primary', 0.1, 'surface-raised'), TEXT, 'checkout selected row on a raised card'),

    // Muted text: captions, counts and placeholders; not on a tint or the overlay.
    ...['surface', 'surface-raised', 'surface-sunken'].map((surface) => pair('Muted text', 'muted', surface, TEXT, 'captions, counts, placeholders')),

    // Strong inks on their own tints: the brand blue itself is 4.49:1 on its /10 tint.
    pair('Strong inks', 'primary-strong', tinted('primary', 0.05), TEXT, 'active chip, current menu entry'),
    pair('Strong inks', 'primary-strong', tinted('primary', 0.1), TEXT, 'active chip, current menu entry'),
    pair('Strong inks', 'primary-strong', tinted('primary', 0.2), TEXT, 'active chip, current menu entry'),
    pair('Strong inks', 'info-strong', tinted('info', 0.1), TEXT, 'notice message tone'),
    pair('Strong inks', 'warning-strong', tinted('warning', 0.1), TEXT, 'stock pill'),
    pair('Strong inks', 'error-strong', tinted('error', 0.1), TEXT, 'error pill'),
    pair('Strong inks', 'success-strong', tinted('success', 0.1), TEXT, 'success pill'),
    pair('Strong inks', 'primary-strong', 'surface', TEXT, 'strong primary text'),
    pair('Strong inks', 'info-strong', 'surface', TEXT, 'strong info text'),

    // Other text pairs in use.
    pair('Other text pairs', 'primary-hover', tinted('primary'), TEXT, 'hovered link on a primary tint'),
    pair('Other text pairs', 'primary', tinted('primary', 0.05), TEXT, 'current page of the pager'),
    pair('Other text pairs', 'error', 'surface-raised', TEXT, 'error text on a raised card'),
    pair('Other text pairs', 'on-error', 'error-strong', TEXT, 'tile badge'),
    pair('Other text pairs', 'on-inverted', 'surface-inverted', TEXT, 'footer text'),
    pair('Other text pairs', 'on-inverted-muted', 'surface-inverted', TEXT, 'footer secondary text'),
    pair('Other text pairs', 'on-inverted-muted', tinted('surface', 0.1, 'surface-inverted'), TEXT, 'footer field placeholder'),
    pair('Other text pairs', 'success-strong', 'surface', TEXT, 'success text'),
    pair('Other text pairs', 'error-strong', 'surface', TEXT, 'error text'),
];

/**
 * The measured pairs: ratio, and whether the pair holds (at least the
 * minimum, or under it for a `below` pair).
 *
 * @param {Map<string, number[]>} tokens
 * @param {typeof CONTRAST_PAIRS} [pairs]
 */
export function measurePairs(tokens, pairs = CONTRAST_PAIRS) {
    const token = tokenReader(tokens);
    return pairs.map((entry) => {
        const ratio = contrast(token(entry.ink), resolveBackground(entry.background, token));
        return { ...entry, ratio, holds: entry.below ? ratio < entry.min : ratio >= entry.min };
    });
}
