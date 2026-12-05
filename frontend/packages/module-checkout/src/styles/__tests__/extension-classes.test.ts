// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The styling classes of the extension API (`hc-input`, `hc-select`,
 * `hc-button`) and the token aliases they rely on: a control edge in the
 * field color (3:1 against the surface), the button and the focus outline
 * in the checkout accent, which is the primary color and not the suite's
 * amber highlight.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const strip = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '');
const sheet = strip(readFileSync(resolve(HERE, '../tailwind.css'), 'utf8'));
const harness = strip(readFileSync(resolve(HERE, '../vars.css'), 'utf8'));
const tokens = strip(readFileSync(resolve(HERE, '../../../../shared/src/tokens/colors.css'), 'utf8'));

/** The declarations of the first rule whose selector list is exactly `selector`. */
function body(text: string, selector: string): string {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    const match = new RegExp(`(?:^|[}{;])\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(text);
    if (!match) throw new Error(`rule ${selector} not found`);
    return match[1]!;
}

describe('extension API classes', () => {
    it('text and select controls draw their edge with the field token', () => {
        const control = body(sheet, 'checkout-app .hc-input,\ncheckout-app .hc-select');
        expect(control).toMatch(/border:\s*1px solid rgb\(var\(--checkout-color-field\)\)/);
        expect(control).not.toMatch(/--color-subtle/);
    });

    it('the button and the focus outlines use the checkout accent, never the amber accent of the suite', () => {
        expect(body(sheet, 'checkout-app .hc-button')).toMatch(/background-color:\s*rgb\(var\(--checkout-color-accent\)\)/);
        expect(body(sheet, 'checkout-app .hc-button:focus-visible')).toMatch(/outline:\s*2px solid rgb\(var\(--checkout-color-accent\)\)/);
        expect(body(sheet, 'checkout-app .hc-input:focus,\ncheckout-app .hc-select:focus')).toMatch(
            /outline:\s*2px solid rgb\(var\(--checkout-color-accent\)\)/
        );
        expect(sheet).not.toMatch(/var\(--color-accent\)/);
    });
});

describe('checkout color aliases', () => {
    it('the field alias follows the suite token, with a dev harness fallback of the same value', () => {
        expect(tokens).toMatch(/--checkout-color-field:\s*var\(--color-field\);/);
        const field = /--color-field:\s*(\d+ \d+ \d+);/.exec(tokens)?.[1];
        expect(field).toBeDefined();
        expect(harness).toMatch(new RegExp(`--checkout-color-field:\\s*${field};`));
    });
});
