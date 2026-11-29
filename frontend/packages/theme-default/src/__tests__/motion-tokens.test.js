// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The motion tokens of the shared package and the places that must follow
// them: the token file (values, the reduced motion block, the drawer curve),
// the Tailwind preset keys, and the sources that may only name a duration
// through a token. No utility class is written here as a literal: the preset
// is read through its keys.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import resolveConfig from 'tailwindcss/resolveConfig';
import preset from '../../../shared/src/tailwind/preset';
import { reducedMotion } from '../js/lib/motion-styles.js';
import { HyperionDropdown } from '../js/components/dropdown.js';
import { HyperionMiniCart } from '../js/components/mini-cart.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHARED_TOKENS = resolve(HERE, '../../../shared/src/tokens');
const CSS_SOURCE = resolve(HERE, '../css/source');
const COMPONENTS = resolve(HERE, '../js/components');

const read = (path) => readFileSync(path, 'utf8');
const motionCss = read(join(SHARED_TOKENS, 'motion.css'));

/** The declarations of the first `:root` block that follows `from` in the text. */
function rootBlock(css, from = 0) {
    const start = css.indexOf(':root', from);
    const open = css.indexOf('{', start);
    const close = css.indexOf('}', open);
    const body = css.slice(open + 1, close).replace(/\/\*[\s\S]*?\*\//g, '');
    return Object.fromEntries(
        [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]),
    );
}

const DEFAULTS = {
    '--hyperion-motion-instant': '80ms',
    '--hyperion-motion-fast': '120ms',
    '--hyperion-motion-base': '200ms',
    '--hyperion-motion-slow': '320ms',
    '--hyperion-ease-standard': 'cubic-bezier(0.4, 0, 0.2, 1)',
    '--hyperion-ease-out': 'cubic-bezier(0.2, 0, 0, 1)',
    '--hyperion-ease-in': 'cubic-bezier(0.4, 0, 1, 1)',
    '--hyperion-ease-drawer': 'var(--hyperion-ease-out)',
    '--hyperion-motion-distance-sm': '4px',
    '--hyperion-motion-distance-md': '12px',
};

describe('motion tokens', () => {
    test('the token file declares the four durations, the easings and the distances with their values', () => {
        expect(rootBlock(motionCss)).toEqual(DEFAULTS);
    });

    test('every duration is 0.01ms under reduced motion', () => {
        const media = motionCss.indexOf('@media (prefers-reduced-motion: reduce)');
        expect(media).toBeGreaterThan(0);
        expect(rootBlock(motionCss, media)).toEqual({
            '--hyperion-motion-instant': '0.01ms',
            '--hyperion-motion-fast': '0.01ms',
            '--hyperion-motion-base': '0.01ms',
            '--hyperion-motion-slow': '0.01ms',
        });
    });

    test('the drawer curve is a linear() spring behind a feature query and overshoots its end by less than 2%', () => {
        const supports = motionCss.indexOf('@supports (transition-timing-function: linear(0, 1))');
        expect(supports).toBeGreaterThan(0);
        const curve = rootBlock(motionCss, supports)['--hyperion-ease-drawer'];
        expect(curve).toMatch(/^linear\(0,.*1\)$/);
        const outputs = curve.slice('linear('.length, -1).split(',').map((stop) => parseFloat(stop.trim()));
        expect(outputs[0]).toBe(0);
        expect(outputs.at(-1)).toBe(1);
        expect(Math.max(...outputs)).toBeGreaterThan(1);
        expect(Math.max(...outputs)).toBeLessThan(1.02);
        expect(Math.min(...outputs)).toBeGreaterThanOrEqual(0);
    });

    test('the token barrel imports the motion tokens, so the theme and the checkout share them', () => {
        expect(read(join(SHARED_TOKENS, 'index.css'))).toMatch(/@import "\.\/motion\.css";/);
    });

    test('the theme stylesheet does not declare a duration token again after the import', () => {
        // A later :root declaration would win over the reduced motion block of the token file.
        const theme = read(join(CSS_SOURCE, '_theme.css'));
        expect(theme).toMatch(/@import "@magentofullstackdev\/hyperion-shared\/tokens\/index\.css";/);
        expect(theme).not.toMatch(/--hyperion-motion-(?:instant|fast|base|slow)\s*:/);
        expect(theme).toMatch(/--slide-transition-duration:\s*var\(--hyperion-motion-slow\);/);
    });

    test('the generic critical sheet imports the motion tokens before any rule', () => {
        const critical = read(join(CSS_SOURCE, 'critical.css')).replace(/\/\*[\s\S]*?\*\//g, '').trim();
        expect(critical.startsWith('@import "@magentofullstackdev/hyperion-shared/tokens/motion.css";')).toBe(true);
    });
});

describe('Tailwind preset motion keys', () => {
    const { theme } = resolveConfig({ content: [], presets: [preset] });

    test('the transition utilities default to the fast token and the standard curve', () => {
        expect(theme.transitionDuration.DEFAULT).toBe('var(--hyperion-motion-fast)');
        expect(theme.transitionTimingFunction.DEFAULT).toBe('var(--hyperion-ease-standard)');
    });

    test('the named durations and curves map to the tokens', () => {
        expect(theme.transitionDuration).toMatchObject({
            instant: 'var(--hyperion-motion-instant)',
            fast: 'var(--hyperion-motion-fast)',
            base: 'var(--hyperion-motion-base)',
            slow: 'var(--hyperion-motion-slow)',
        });
        expect(theme.transitionTimingFunction).toMatchObject({
            standard: 'var(--hyperion-ease-standard)',
            out: 'var(--hyperion-ease-out)',
            in: 'var(--hyperion-ease-in)',
        });
    });

    test('the numeric durations and the other Tailwind curves keep resolving', () => {
        expect(theme.transitionDuration[150]).toBe('150ms');
        expect(theme.transitionDuration[200]).toBe('200ms');
        expect(theme.transitionDuration[300]).toBe('300ms');
        expect(theme.transitionTimingFunction.linear).toBe('linear');
        expect(theme.transitionTimingFunction['in-out']).toBe('cubic-bezier(0.4, 0, 0.2, 1)');
    });
});

/** A number with a time unit that is not zero (`0s` switches a property at once, it is no motion). */
const NONZERO_TIME = /(?<![\w.-])(\d*\.?\d+)(ms|s)\b/g;
const literalTimes = (value) => [...value.replace(/var\([^()]*\)/g, '').matchAll(NONZERO_TIME)]
    .map((m) => m[0])
    .filter((time) => parseFloat(time) !== 0);

/** The `transition` and `animation` declarations of a source text, with their values. */
const motionDeclarations = (text) => [...text.matchAll(/(?<![\w-])((?:transition|animation)(?:-duration|-delay)?)\s*:\s*([^;`]+);/g)]
    .map((m) => ({ property: m[1], value: m[2] }));

const componentFiles = readdirSync(COMPONENTS).filter((name) => /\.(js|ts)$/.test(name));

describe('durations in sources', () => {
    test('no component names a transition or animation duration other than through a token', () => {
        const offenders = [];
        for (const name of componentFiles) {
            for (const { property, value } of motionDeclarations(read(join(COMPONENTS, name)))) {
                const times = literalTimes(value);
                if (times.length) offenders.push(`${name}: ${property}: ${value}`);
            }
        }
        expect(offenders).toEqual([]);
    });

    test('every shadow sheet of a component lists the shared reduced motion fragment last', () => {
        const missing = [];
        let sheets = 0;
        for (const name of componentFiles) {
            const source = read(join(COMPONENTS, name));
            if (/@media \(prefers-reduced-motion/.test(source)) missing.push(`${name}: hand-written reduced motion block`);
            for (const match of source.matchAll(/static styles = (\[?)css`/g)) {
                const tail = source.slice(match.index);
                // A component rendering into the light DOM keeps an empty sheet.
                if (tail.startsWith('static styles = css``')) continue;
                sheets += 1;
                const end = tail.indexOf('\n    `');
                if (match[1] !== '[' || !tail.slice(end).startsWith('\n    `, reducedMotion];')) missing.push(name);
            }
        }
        expect(missing).toEqual([]);
        expect(sheets).toBeGreaterThanOrEqual(11);
    });

    test('the shared fragment cuts every duration and delay to near zero with important declarations', () => {
        const text = reducedMotion.cssText;
        expect(text).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
        expect(text).toMatch(/\*, ::before, ::after/);
        for (const declaration of [
            'transition-duration: 0.01ms !important',
            'transition-delay: 0s !important',
            'animation-duration: 0.01ms !important',
            'animation-delay: 0s !important',
            'animation-iteration-count: 1 !important',
            'scroll-behavior: auto !important',
        ]) expect(text).toContain(declaration);
        expect(text).not.toMatch(/transition:\s*none|transform:\s*none/);
    });

    test('the theme partials name their durations through tokens, except the kept ones', () => {
        // Kept: the port of the PageBuilder structural stylesheet carries core's
        // own durations, the busy spinner of the checkout link is a loop
        // period, not a transition, and the reduced motion block of
        // `_motion.css` sets the near-zero duration itself.
        const KEPT = {
            '_checkout-link.css': ['0.75s'],
            '_motion.css': ['0.01ms', '0.01ms'],
            '_pagebuilder.css': ['500ms', '500ms', '0.3s'],
        };
        const found = {};
        for (const name of readdirSync(CSS_SOURCE).filter((file) => file.endsWith('.css'))) {
            const css = read(join(CSS_SOURCE, name)).replace(/\/\*[\s\S]*?\*\//g, '');
            const times = motionDeclarations(css).flatMap(({ value }) => literalTimes(value));
            if (times.length) found[name] = times;
        }
        expect(found).toEqual(KEPT);
    });
});

describe('drawer enter and exit', () => {
    const sheet = (Component) => [].concat(Component.styles).map((style) => style.cssText).join('\n');
    const rule = (css, selector) => {
        const start = css.indexOf(`${selector} {`);
        expect(start).toBeGreaterThanOrEqual(0);
        return css.slice(start, css.indexOf('}', start));
    };
    const cases = [
        ['hyperion-dropdown', HyperionDropdown, ':host([placement="drawer"])', ':host([placement="drawer"][open])'],
        ['hyperion-mini-cart', HyperionMiniCart, '', ':host([open])'],
    ];

    test.each(cases)('%s enters at the slow token on the drawer curve and leaves at the base token on the exit curve', (_name, Component, closed, open) => {
        const css = sheet(Component);
        expect(css).toMatch(/--transition-duration:\s*var\(--hyperion-motion-slow\);/);
        expect(css).toMatch(/--transition-exit-duration:\s*var\(--hyperion-motion-base\);/);
        const prefix = closed ? `${closed} ` : '';
        expect(rule(css, `${prefix}[part="panel"]`)).toMatch(/transition: transform var\(--transition-exit-duration\) var\(--hyperion-ease-in\), display var\(--transition-exit-duration\) allow-discrete;/);
        expect(rule(css, `${open} [part="panel"]`)).toMatch(/transition: transform var\(--transition-duration\) var\(--hyperion-ease-drawer\), display var\(--transition-duration\) allow-discrete;/);
        expect(rule(css, `${prefix}[part="backdrop"]`)).toMatch(/transition: opacity var\(--transition-exit-duration\) var\(--hyperion-ease-in\), visibility var\(--transition-exit-duration\);/);
        expect(rule(css, `${open} [part="backdrop"]`)).toMatch(/transition: opacity var\(--transition-duration\) var\(--hyperion-ease-out\), visibility 0s;/);
    });

    test.each(cases)('%s paints a strip of the panel color past its edge, wider than the overshoot of the curve', (_name, Component, closed) => {
        const css = sheet(Component);
        const prefix = closed ? `${closed} ` : '';
        // 1rem is 16px, more than 2% of the widest panel (32rem, 10px).
        expect(rule(css, `${prefix}[part="panel"]`)).toMatch(/box-shadow: 1rem 0 0 var\(--(?:dropdown|panel)-overshoot-color\), var\(--(?:drawer|panel)-shadow\);/);
        // A plain color of its own, by default the color of the panel: a
        // gradient or an image as the panel background keeps the shadow.
        const host = rule(css, ':host');
        const background = /--(?:dropdown|panel)-background:\s*([^;]+);/.exec(host)[1];
        expect(/--(?:dropdown|panel)-overshoot-color:\s*([^;]+);/.exec(host)[1]).toBe(background);
    });
});
