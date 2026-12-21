// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// How the shared component classes draw form controls and their states: the
// field classes and the switch draw their edge with the field token (3:1
// against the surface, color-contrast.test.js), the switch stays visible
// under forced colors, and primary text on its own tint uses the strong step.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import preset from '../../../../shared/src/tailwind/preset.ts';

const SOURCE = resolve(dirname(fileURLToPath(import.meta.url)), '../source');
const read = (file) => readFileSync(resolve(SOURCE, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the first rule whose selector list is exactly `selector`. */
function body(sheet, selector) {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    const match = sheet.match(new RegExp(`(?:^|[}{;])\\s*${escaped}\\s*\\{([^}]*)\\}`));
    return match ? match[1] : null;
}

/** The text of the first `@media (forced-colors: active)` block. */
function forcedColors(sheet) {
    const start = sheet.indexOf('@media (forced-colors: active)');
    expect(start).toBeGreaterThan(-1);
    let depth = 0;
    for (let i = sheet.indexOf('{', start); i < sheet.length; i += 1) {
        if (sheet[i] === '{') depth += 1;
        if (sheet[i] === '}' && --depth === 0) return sheet.slice(start, i + 1);
    }
    return sheet.slice(start);
}

describe('form control boundaries', () => {
    const components = read('_components.css');

    test('the field classes draw their edge with the field token, not the divider color', () => {
        const fields = body(components, '.field-input,\n    .field-select');
        expect(fields).not.toBeNull();
        expect(fields).toMatch(/\bborder-field\b/);
        expect(fields).not.toMatch(/\bborder-subtle\b/);
        // Hover, focus and error states keep their own colors.
        expect(fields).toMatch(/focus:border-primary/);
        expect(fields).toMatch(/aria-\[invalid=true\]:border-error/);
    });

    test('the switch track is drawn with the field token while off and the primary color while on', () => {
        expect(body(components, '.hyperion-switch')).toMatch(/background-color:\s*rgb\(var\(--color-field\)\)/);
        expect(body(components, '.peer:checked + .hyperion-switch')).toMatch(/background-color:\s*rgb\(var\(--color-primary\)\)/);
    });

    test('the Tailwind preset maps the field and strong tokens', () => {
        const colors = preset.theme.extend.colors;
        expect(colors.field).toBe('rgb(var(--color-field) / <alpha-value>)');
        expect(colors['primary-strong']).toBe('rgb(var(--color-primary-strong) / <alpha-value>)');
        expect(colors['info-strong']).toBe('rgb(var(--color-info-strong) / <alpha-value>)');
    });
});

describe('the switch under forced colors', () => {
    const forced = forcedColors(read('_forced-colors.css'));

    test('the track keeps an outline edge, without a box change', () => {
        const track = body(forced, '.hyperion-switch');
        expect(track).not.toBeNull();
        expect(track).toMatch(/outline:\s*1px solid ButtonText/);
        expect(track).not.toMatch(/border/);
    });

    test('the knob keeps a visible fill, and the checked knob takes the Highlight color', () => {
        const knob = body(forced, '.hyperion-switch__knob');
        expect(knob).toMatch(/forced-color-adjust:\s*none/);
        expect(knob).toMatch(/background-color:\s*ButtonText/);
        expect(body(forced, '.peer:checked + .hyperion-switch .hyperion-switch__knob')).toMatch(/background-color:\s*Highlight/);
    });

    test('the keyboard focus of the switch stays a Highlight outline', () => {
        expect(body(forced, '.peer:focus-visible + .hyperion-switch')).toMatch(/outline:\s*2px solid Highlight/);
    });
});

describe('selected states under forced colors', () => {
    const forced = forcedColors(read('_forced-colors.css'));

    test('a checked radio, a pressed toggle and a selected item keep a Highlight outline', () => {
        const at = forced.indexOf("[aria-checked='true']");
        expect(at).toBeGreaterThan(-1);
        const open = forced.indexOf('{', at);
        const selectors = forced.slice(forced.lastIndexOf('}', at) + 1, open).split(',').map((s) => s.trim());
        expect(selectors).toEqual(expect.arrayContaining(["[aria-checked='true']", "[aria-pressed='true']", "[aria-selected='true']"]));
        expect(forced.slice(open, forced.indexOf('}', open))).toMatch(/outline:\s*2px solid Highlight/);
    });
});

describe('primary text on its own tint', () => {
    test('an active list toggle paints its label with the strong primary step on the primary tint', () => {
        const active = body(read('_components.css'), 'hyperion-list-toggle[active] button');
        expect(active).toMatch(/color:\s*rgb\(var\(--color-primary-strong\)\)/);
        expect(active).toMatch(/background-color:\s*rgb\(var\(--color-primary\) \/ 0\.1\)/);
    });
});
