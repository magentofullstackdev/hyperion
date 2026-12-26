// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Contrast gate of the semantic color tokens (WCAG 2.1 AA: 4.5:1 for text
// under 24px, 3:1 for control boundaries and focus indicators). The tokens
// are read from the shared colors.css, so a rebrand of the defaults that
// fails on white or on a tint fails here first. The pairs and the arithmetic
// live in frontend/build/tokens/contrast.mjs, which also prints them with
// their ratios in docs/tokens.md. The `success` token is green-700 and the
// warning, success and error texts on their tints have their own tokens
// (`*-strong`) for this reason: green-600 measures 3.3:1 on white, amber-600
// 2.86:1 on the "Only N left" pill, and the plain success and error inks
// 4.38 / 4.13:1 on their own tints.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    CONTRAST_PAIRS,
    backgroundLabel,
    contrast,
    readColorTokens,
    resolveBackground,
    tokenReader,
} from '../../../../../../build/tokens/contrast.mjs';

// theme-default/src/js/lib/__tests__ -> packages/shared/src/tokens/colors.css
const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../shared/src/tokens/colors.css'), 'utf8');
const token = tokenReader(readColorTokens(css));

const groups = [...new Set(CONTRAST_PAIRS.map((entry) => entry.group))];

describe('the pair list', () => {
    test('names only tokens that exist', () => {
        for (const entry of CONTRAST_PAIRS) {
            expect(() => token(entry.ink), entry.ink).not.toThrow();
            expect(() => resolveBackground(entry.background, token), backgroundLabel(entry.background)).not.toThrow();
        }
    });

    test('covers every group the gate checks', () => {
        expect(groups).toEqual([
            'Semantic text',
            'Headings and content',
            'Component classes',
            'Filled toasts',
            'Form control boundaries',
            'Focus indicators',
            'Secondary text',
            'Muted text',
            'Strong inks',
            'Other text pairs',
        ]);
        expect(CONTRAST_PAIRS.length).toBeGreaterThanOrEqual(92);
    });
});

describe.each(groups)('%s', (group) => {
    const rows = CONTRAST_PAIRS
        .filter((entry) => entry.group === group)
        .map((entry) => [entry.ink, entry.below ? 'stays under' : 'reaches', entry.min, backgroundLabel(entry.background), entry.use, entry]);

    test.each(rows)('%s %s %s:1 on %s (%s)', (_ink, _verb, _min, _background, _use, entry) => {
        const ratio = contrast(token(entry.ink), resolveBackground(entry.background, token));
        if (entry.below) {
            expect(ratio).toBeLessThan(entry.min);
        } else {
            expect(ratio).toBeGreaterThanOrEqual(entry.min);
        }
    });
});

describe('relations between tokens', () => {
    test('the heading color is darker than the secondary text color', () => {
        expect(contrast(token('heading'), token('surface'))).toBeGreaterThan(contrast(token('secondary'), token('surface')));
    });

    test('the destructive hover is a distinct, darker step of the error fill', () => {
        expect(token('error-hover')).not.toEqual(token('error'));
        expect(contrast(token('on-error'), token('error-hover'))).toBeGreaterThan(contrast(token('on-error'), token('error')));
    });
});

describe.each(['carousel', 'slider'])('the dots of the %s', (name) => {
    const source = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), `../../components/${name}.js`), 'utf8');
    const rule = (selector) => {
        const start = source.indexOf(`${selector} {`);
        expect(start, selector).toBeGreaterThan(-1);
        return source.slice(start, source.indexOf('}', start));
    };
    const colorToken = (property) => new RegExp(`--${name}-${property}: rgb\\(var\\(--color-([a-z-]+)\\)\\);`).exec(source)?.[1];

    test.each(['dot-color', 'dot-active-color'])('take a --%s of at least 3:1 that is a listed control pair', (property) => {
        const ink = colorToken(property);
        expect(ink, property).toBeTruthy();
        expect(contrast(token(ink), token('surface')), ink).toBeGreaterThanOrEqual(3);
        expect(CONTRAST_PAIRS.some((entry) => entry.ink === ink && !entry.below && entry.use.includes(`${name} dot`)), ink).toBe(true);
    });

    test('differ in size, not in color alone, and keep one box so a move shifts nothing', () => {
        const dot = rule('[part="dot"]');
        const current = rule('[part="dot"][aria-current="true"]');
        expect(dot).toContain(`background: var(--${name}-dot-color) content-box;`);
        expect(dot).toMatch(/padding: [1-9]\d*px;/);
        // The shorthand without a box paints the whole button.
        expect(current).toContain(`background: var(--${name}-dot-active-color);`);
        expect(current).not.toMatch(/width|height|padding|inline-size|block-size/);
    });
});
