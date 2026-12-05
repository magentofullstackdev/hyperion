// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Contrast gate of the semantic text tokens (WCAG 2.1 AA, 4.5:1 for text under
// 24px): the tokens are read from the shared colors.css so a rebrand of the
// defaults that fails on white or on the `/10` tint fails here first. The
// `success` token moved to green-700 and the warning, success and error texts
// on their tints got their own tokens (`*-strong`) for this reason: the axe
// gate flagged green-600 at 3.3:1 and amber-600 at 2.86:1 on the "Only N left"
// pill, and the computed check found the page message tones at 4.38 / 4.13:1.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// theme-default/src/js/lib/__tests__ -> packages/shared/src/tokens/colors.css
const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../shared/src/tokens/colors.css'), 'utf8');

const token = (name) => {
    const match = css.match(new RegExp(`--color-${name}:\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)`));
    if (!match) throw new Error(`token --color-${name} not found`);
    return match.slice(1, 4).map(Number);
};
const luminance = ([r, g, b]) => {
    const channel = (v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};
const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
};
// `bg-<tone>/10` over the white surface, what the pills and the page messages paint.
const tint = (rgb, alpha = 0.1, over = token('surface')) => rgb.map((c, i) => Math.round(c * alpha + over[i] * (1 - alpha)));

// The light surfaces text and controls sit on.
const SURFACES = ['surface', 'surface-raised', 'surface-sunken', 'surface-overlay'];
// The tints templates and components paint under text, as `[tone, alpha]`
// over the white surface. The checkout maps its `accent` to the primary
// color, so its selected rows (`bg-accent/5`) are the primary/5 entry.
const TINTS = [
    ['primary', 0.05],
    ['primary', 0.1],
    ['primary', 0.2],
    ['accent', 0.1],
    ['warning', 0.1],
    ['warning', 0.15],
    ['error', 0.1],
    ['success', 0.1],
    ['info', 0.1],
];
const tintLabel = ([tone, alpha]) => `bg-${tone}/${Math.round(alpha * 100)}`;
const cross = (inks, backgrounds) => inks.flatMap((ink) => backgrounds.map((background) => [ink, background]));

describe('semantic text tokens', () => {
    // The notices of the search results page (Magento_CatalogSearch::result.phtml) sit on the
    // accent tint: the accent itself is no text color there.
    test('notice text (warning-strong) reaches 4.5:1 on the bg-accent/10 tint', () => {
        expect(contrast(token('warning-strong'), tint(token('accent')))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(token('accent'), tint(token('accent')))).toBeLessThan(4.5);
    });

    test('warning text (warning-strong) reaches 4.5:1 on white and on the bg-warning/10 tint', () => {
        const ink = token('warning-strong');
        expect(contrast(ink, token('surface'))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(ink, tint(token('warning')))).toBeGreaterThanOrEqual(4.5);
    });

    test('success and error text reach 4.5:1 on white', () => {
        expect(contrast(token('success'), token('surface'))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(token('error'), token('surface'))).toBeGreaterThanOrEqual(4.5);
    });

    // On their own `/10` tints the plain success and error inks measure 4.38:1
    // and 4.13:1, so the page message tones (messages.phtml, hyperion-messages.js)
    // and the gift message pill paint their text with the `-strong` steps.
    test('success text (success-strong) reaches 4.5:1 on white and on the bg-success/10 tint', () => {
        const ink = token('success-strong');
        expect(contrast(ink, token('surface'))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(ink, tint(token('success')))).toBeGreaterThanOrEqual(4.5);
    });

    test('error text (error-strong) reaches 4.5:1 on white and on the bg-error/10 tint', () => {
        const ink = token('error-strong');
        expect(contrast(ink, token('surface'))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(ink, tint(token('error')))).toBeGreaterThanOrEqual(4.5);
    });

    test('the warning tone itself is NOT a text color on the tint', () => {
        expect(contrast(token('warning'), tint(token('warning')))).toBeLessThan(4.5);
    });
});

describe('headings and content typography', () => {
    test('the heading color reaches 4.5:1 on every light surface', () => {
        for (const surface of ['surface', 'surface-raised', 'surface-sunken']) {
            expect(contrast(token('heading'), token(surface))).toBeGreaterThanOrEqual(4.5);
        }
    });

    test('the heading color is darker than the secondary text color', () => {
        expect(contrast(token('heading'), token('surface'))).toBeGreaterThan(contrast(token('secondary'), token('surface')));
    });

    test('prose body text (text-secondary) and muted captions reach 4.5:1 on white', () => {
        expect(contrast(token('text-secondary'), token('surface'))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(token('muted'), token('surface'))).toBeGreaterThanOrEqual(4.5);
    });

    test('links (primary) reach 4.5:1 on white and on the raised surface', () => {
        expect(contrast(token('primary'), token('surface'))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(token('primary'), token('surface-raised'))).toBeGreaterThanOrEqual(4.5);
    });
});

describe('component classes', () => {
    test('btn-primary label reaches 4.5:1 on the primary fill and its hover', () => {
        expect(contrast(token('on-primary'), token('primary'))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(token('on-primary'), token('primary-hover'))).toBeGreaterThanOrEqual(4.5);
    });

    test('btn-secondary border (muted) reaches 3:1 against the surface, as a control boundary must', () => {
        expect(contrast(token('muted'), token('surface'))).toBeGreaterThanOrEqual(3);
        expect(contrast(token('muted'), token('surface-raised'))).toBeGreaterThanOrEqual(3);
    });

    test('the destructive hover is a distinct, darker step of the error fill', () => {
        expect(token('error-hover')).not.toEqual(token('error'));
        expect(contrast(token('on-error'), token('error-hover'))).toBeGreaterThan(contrast(token('on-error'), token('error')));
    });
});

describe('filled toasts', () => {
    // hyperion-notification paints its tone as a fill with the tone's on-token
    // (_components.css); the warning toast fills with the strong amber.
    test.each([
        ['success', 'on-success'],
        ['error', 'on-error'],
        ['warning-strong', 'on-warning'],
        ['info', 'on-info'],
    ])('the %s fill carries %s text at 4.5:1', (fill, ink) => {
        expect(contrast(token(ink), token(fill))).toBeGreaterThanOrEqual(4.5);
    });

    test('the plain warning amber would fail as a toast fill', () => {
        expect(contrast(token('on-warning'), token('warning'))).toBeLessThan(4.5);
    });
});

describe('form control boundaries', () => {
    // Text fields, selects and custom drawn checkboxes draw their edge with
    // the field token (`border-field`): a control boundary needs 3:1 against
    // what surrounds it. Cards, dividers and table rules keep `subtle`.
    test.each(SURFACES)('the field boundary reaches 3:1 against %s', (surface) => {
        expect(contrast(token('field'), token(surface))).toBeGreaterThanOrEqual(3);
    });

    test('the field boundary keeps 3:1 inside a selected option row (bg-primary/5)', () => {
        expect(contrast(token('field'), tint(token('primary'), 0.05))).toBeGreaterThanOrEqual(3);
    });

    test('the decorative border color (subtle) is no control boundary', () => {
        expect(contrast(token('subtle'), token('surface'))).toBeLessThan(3);
    });

    // The newsletter field of the inverted footer: a translucent white fill
    // (bg-surface/10) on the dark band, its edge in on-inverted-muted.
    test('the footer field boundary (on-inverted-muted) reaches 3:1 against the inverted band and the field fill', () => {
        const band = token('surface-inverted');
        expect(contrast(token('on-inverted-muted'), band)).toBeGreaterThanOrEqual(3);
        expect(contrast(token('on-inverted-muted'), tint(token('surface'), 0.1, band))).toBeGreaterThanOrEqual(3);
    });

    // .hyperion-switch: the off track is the field color, the knob the
    // surface color, the on track the primary color.
    test('the switch track reaches 3:1 against the surface in both states, and the knob against the track', () => {
        expect(contrast(token('field'), token('surface'))).toBeGreaterThanOrEqual(3);
        expect(contrast(token('primary'), token('surface'))).toBeGreaterThanOrEqual(3);
        expect(contrast(token('surface'), token('field'))).toBeGreaterThanOrEqual(3);
        expect(contrast(token('surface'), token('primary'))).toBeGreaterThanOrEqual(3);
    });
});

describe('focus indicators', () => {
    test.each([
        ['primary', 'surface'],
        ['primary', 'surface-raised'],
        ['error', 'surface'],
        ['error', 'surface-raised'],
    ])('a %s focus ring reaches 3:1 against %s', (ring, surface) => {
        expect(contrast(token(ring), token(surface))).toBeGreaterThanOrEqual(3);
    });

    test('a primary focus ring reaches 3:1 on the bg-primary/10 tint of an active chip', () => {
        expect(contrast(token('primary'), tint(token('primary')))).toBeGreaterThanOrEqual(3);
    });
});

describe('secondary text on every surface and tint', () => {
    test.each(cross(['secondary', 'text-secondary'], SURFACES))('%s text reaches 4.5:1 on %s', (ink, surface) => {
        expect(contrast(token(ink), token(surface))).toBeGreaterThanOrEqual(4.5);
    });

    test.each(cross(['secondary', 'text-secondary'], TINTS).map(([ink, t]) => [ink, tintLabel(t), t]))(
        '%s text reaches 4.5:1 on the %s tint',
        (ink, _label, [tone, alpha]) => {
            expect(contrast(token(ink), tint(token(tone), alpha))).toBeGreaterThanOrEqual(4.5);
        },
    );

    // The checkout's selected rows sit on a raised card in some layouts.
    test('secondary text reaches 4.5:1 on bg-primary/10 over the raised surface', () => {
        expect(contrast(token('secondary'), tint(token('primary'), 0.1, token('surface-raised')))).toBeGreaterThanOrEqual(4.5);
    });
});

describe('muted text', () => {
    // Captions, counts and placeholders: on the page, raised and sunken
    // surfaces. Muted is not a text color on a tint or on the overlay.
    test.each(['surface', 'surface-raised', 'surface-sunken'])('muted text reaches 4.5:1 on %s', (surface) => {
        expect(contrast(token('muted'), token(surface))).toBeGreaterThanOrEqual(4.5);
    });
});

describe('strong inks on their own tints', () => {
    // Primary and info text on a primary or info tint (active chips, the
    // current entry of a menu, status pills, the notice message tone) use
    // the strong steps: the brand blue itself is 4.49:1 on its /10 tint.
    test.each([
        ['primary-strong', ['primary', 0.05]],
        ['primary-strong', ['primary', 0.1]],
        ['primary-strong', ['primary', 0.2]],
        ['info-strong', ['info', 0.1]],
        ['warning-strong', ['warning', 0.1]],
        ['error-strong', ['error', 0.1]],
        ['success-strong', ['success', 0.1]],
    ].map(([ink, t]) => [ink, tintLabel(t), t]))('%s text reaches 4.5:1 on the %s tint', (ink, _label, [tone, alpha]) => {
        expect(contrast(token(ink), tint(token(tone), alpha))).toBeGreaterThanOrEqual(4.5);
    });

    test.each(['primary-strong', 'info-strong'])('%s text reaches 4.5:1 on white', (ink) => {
        expect(contrast(token(ink), token('surface'))).toBeGreaterThanOrEqual(4.5);
    });
});

describe('other text pairs in use', () => {
    test.each([
        ['primary-hover', 'the bg-primary/10 tint', tint(token('primary'))],
        ['primary', 'the bg-primary/5 tint (current page of the pager)', tint(token('primary'), 0.05)],
        ['error', 'the raised surface', token('surface-raised')],
        ['on-error', 'the error-strong fill (tile badge)', token('error-strong')],
        ['on-inverted', 'the inverted band', token('surface-inverted')],
        ['on-inverted-muted', 'the inverted band', token('surface-inverted')],
        ['on-inverted-muted', 'the footer field fill (placeholder)', tint(token('surface'), 0.1, token('surface-inverted'))],
        ['success-strong', 'white', token('surface')],
        ['error-strong', 'white', token('surface')],
    ])('%s text reaches 4.5:1 on %s', (ink, _where, background) => {
        expect(contrast(token(ink), background)).toBeGreaterThanOrEqual(4.5);
    });
});
