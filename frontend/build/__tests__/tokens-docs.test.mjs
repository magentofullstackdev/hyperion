// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Tests of the token references (build/tokens/render-docs.mjs) and of the
 * contrast arithmetic they share with the contrast gate
 * (build/tokens/contrast.mjs), on the small token set of `fixtures/tokens`
 * and a preset written in the test.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    CONTRAST_PAIRS,
    backgroundLabel,
    contrast,
    measurePairs,
    readColorTokens,
    tint,
    tinted,
} from '../tokens/contrast.mjs';
import {
    GENERATED_NOTICE,
    readPresetUsage,
    readSheets,
    readTokens,
    renderTokensDoc,
    toDesignTokens,
    tokenPath,
} from '../tokens/render-docs.mjs';

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'tokens');
const sheets = readSheets(FIXTURE);
const tokens = readTokens(sheets);

const PRESET = `
const preset = {
    theme: {
        extend: {
            colors: {
                ink: 'rgb(var(--color-ink) / <alpha-value>)',
                'sale-price': 'rgb(var(--color-sale) / <alpha-value>)',
                brand: 'rgb(var(--checkout-color-brand) / <alpha-value>)',
            },
            transitionDuration: {
                DEFAULT: 'var(--hyperion-motion-fast)',
                fast: 'var(--hyperion-motion-fast)',
            },
            transitionTimingFunction: {
                out: 'var(--hyperion-ease-out)',
            },
            typography: () => ({
                DEFAULT: { css: { '--tw-prose-body': 'rgb(var(--color-ink))' } },
            }),
        },
    },
};
export default preset;
`;

describe('readTokens', () => {
    it('reads the declarations of the top-level :root rules in cascade order', () => {
        assert.deepEqual(sheets.map((sheet) => sheet.file), ['colors.css', 'motion.css']);
        assert.deepEqual(tokens.map((token) => [token.name, token.value]), [
            ['--color-surface', '255 255 255'],
            ['--color-ink', '17 24 39'],
            ['--color-pale', '229 231 235'],
            ['--color-sale', 'var(--color-ink)'],
            ['--checkout-color-brand', 'var(--color-ink)'],
            ['--hyperion-motion-fast', '120ms'],
            ['--hyperion-ease-out', 'cubic-bezier(0.2, 0, 0, 1)'],
            ['--hyperion-ease-drawer', 'var(--hyperion-ease-out)'],
            ['--hyperion-motion-distance-sm', '4px'],
        ]);
    });

    it('takes the description from the comment above and the one on the line, without the hex', () => {
        const byName = new Map(tokens.map((token) => [token.name, token.description]));
        assert.equal(byName.get('--color-surface'), '');
        assert.equal(byName.get('--color-ink'), 'Text color of the fixture. gray-900: body copy');
        assert.equal(byName.get('--color-pale'), '');
        assert.equal(byName.get('--hyperion-motion-fast'), 'fades');
    });

    it('places a token by its prefix and refuses an unknown one', () => {
        assert.deepEqual(tokenPath('--checkout-color-brand'), ['checkout', 'color', 'brand']);
        assert.deepEqual(tokenPath('--hyperion-motion-distance-sm'), ['motion', 'distance', 'sm']);
        assert.deepEqual(tokenPath('--hyperion-motion-fast'), ['motion', 'duration', 'fast']);
        assert.throws(() => tokenPath('--shadow-card'), /no place in the token tree/);
    });
});

describe('toDesignTokens', () => {
    const document = toDesignTokens(tokens);

    it('writes colors, durations, curves and dimensions as W3C Design Tokens', () => {
        assert.deepEqual(document.color.ink.$value, { colorSpace: 'srgb', components: [0.0667, 0.0941, 0.1529], hex: '#111827' });
        assert.equal(document.color.ink.$type, 'color');
        assert.deepEqual(document.motion.duration.fast, {
            $type: 'duration',
            $value: { value: 120, unit: 'ms' },
            $description: 'fades',
            $extensions: { 'dev.hyperionfront.css-property': '--hyperion-motion-fast' },
        });
        assert.deepEqual(document.motion.easing.out.$value, [0.2, 0, 0, 1]);
        assert.deepEqual(document.motion.distance.sm.$value, { value: 4, unit: 'px' });
    });

    it('writes an alias as a reference to the token it names', () => {
        assert.equal(document.color.sale.$value, '{color.ink}');
        assert.equal(document.checkout.color.brand.$value, '{color.ink}');
        assert.equal(document.motion.easing.drawer.$value, '{motion.easing.out}');
        assert.equal(document.color.sale.$type, undefined);
    });

    it('keeps the overrides inside at-rules out of the defaults', () => {
        assert.deepEqual(document.color.surface.$value.hex, '#ffffff');
        assert.equal(document.motion.duration.fast.$value.value, 120);
    });

    it('refuses an alias of an unknown token and a value without a type', () => {
        assert.throws(() => toDesignTokens([{ name: '--color-x', value: 'var(--color-missing)', path: ['color', 'x'], description: '' }]),
            /alias of the unknown token --color-missing/);
        assert.throws(() => toDesignTokens([{ name: '--color-x', value: 'red', path: ['color', 'x'], description: '' }]),
            /no Design Tokens type/);
    });
});

describe('readPresetUsage', () => {
    it('names the utilities of the preset that read each token', () => {
        const usage = readPresetUsage(PRESET);
        assert.deepEqual(usage.get('--color-ink'), ['*-ink', 'prose']);
        assert.deepEqual(usage.get('--color-sale'), ['*-sale-price']);
        assert.deepEqual(usage.get('--checkout-color-brand'), ['*-brand']);
        assert.deepEqual(usage.get('--hyperion-motion-fast'), ['transition (default duration)', 'duration-fast']);
        assert.deepEqual(usage.get('--hyperion-ease-out'), ['ease-out']);
        assert.equal(usage.get('--color-pale'), undefined);
    });
});

describe('contrast arithmetic', () => {
    it('measures black on white at 21:1, in either order, and a color on itself at 1:1', () => {
        assert.equal(contrast([0, 0, 0], [255, 255, 255]), 21);
        assert.equal(contrast([255, 255, 255], [0, 0, 0]), 21);
        assert.equal(contrast([37, 99, 235], [37, 99, 235]), 1);
    });

    it('paints a tint in whole channels over its surface', () => {
        assert.deepEqual(tint([37, 99, 235], 0.1, [255, 255, 255]), [233, 239, 253]);
        assert.equal(backgroundLabel(tinted('primary', 0.05)), 'bg-primary/5');
        assert.equal(backgroundLabel(tinted('surface', 0.1, 'surface-inverted')), 'bg-surface/10 over surface-inverted');
    });

    it('reads the color triplets and leaves the aliases out', () => {
        assert.deepEqual([...readColorTokens(sheets[0].css).keys()], ['surface', 'ink', 'pale']);
    });

    it('tells a pair that holds from one that does not, also for a color that must stay under', () => {
        const colors = readColorTokens(sheets[0].css);
        const measured = measurePairs(colors, [
            { group: 'G', ink: 'ink', background: 'surface', min: 4.5, use: 'text', below: false },
            { group: 'G', ink: 'pale', background: 'surface', min: 3, use: 'boundary', below: false },
            { group: 'G', ink: 'pale', background: 'surface', min: 3, use: 'decoration', below: true },
        ]);
        assert.deepEqual(measured.map((entry) => entry.holds), [true, false, true]);
        assert.throws(() => measurePairs(colors, [{ group: 'G', ink: 'nope', background: 'surface', min: 3, use: '', below: false }]),
            /token --color-nope not found/);
    });

    it('lists every pair once per group with a known minimum', () => {
        for (const entry of CONTRAST_PAIRS) assert.ok(entry.min === 4.5 || entry.min === 3, `${entry.ink}: ${entry.min}`);
    });
});

describe('renderTokensDoc', () => {
    const colors = readColorTokens(sheets[0].css);
    const pairs = measurePairs(colors, [
        { group: 'Fixture pairs', ink: 'ink', background: 'surface', min: 4.5, use: 'body | text', below: false },
        { group: 'Fixture pairs', ink: 'pale', background: 'surface', min: 3, use: 'decoration', below: true },
    ]);
    const doc = renderTokensDoc({ tokens, usage: readPresetUsage(PRESET), pairs });

    it('starts with the line that says it is generated, and by which script', () => {
        assert.equal(doc.split('\n')[0], GENERATED_NOTICE);
        assert.match(GENERATED_NOTICE, /Generated by frontend\/build\/tokens\/render-docs\.mjs/);
    });

    it('prints one table per stylesheet with value, utility and description', () => {
        assert.ok(doc.includes('\n## Colors\n'));
        assert.ok(doc.includes('\n## Motion\n'));
        assert.ok(doc.includes('| `--color-ink` | `#111827` (`17 24 39`) | `*-ink`, `prose` | Text color of the fixture. gray-900: body copy |'));
        assert.ok(doc.includes('| `--color-sale` | alias of `--color-ink` | `*-sale-price` |  |'));
        assert.ok(doc.includes('| `--hyperion-motion-fast` | `120ms` | `transition (default duration)`, `duration-fast` | fades |'));
    });

    it('prints the contrast pairs with their ratios, escaping a pipe', () => {
        assert.ok(doc.includes('### Fixture pairs'));
        assert.ok(doc.includes('| `ink` | `surface` | 17.74:1 | at least 4.5:1 | body \\| text |'));
        assert.ok(doc.includes('| `pale` | `surface` | 1.24:1 | must stay under 3:1 | decoration |'));
    });

    it('is the same text on every run', () => {
        assert.equal(renderTokensDoc({ tokens, usage: readPresetUsage(PRESET), pairs }), doc);
    });
});
