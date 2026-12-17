// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

import '../checkbox.js';
import type { Checkbox } from '../checkbox.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCE = resolve(HERE, '../../..');
const SKELETON = resolve(HERE, '../../../../../../../app/code/Magentofullstackdev/HyperionCheckout/view/frontend/templates/checkout.phtml');

/**
 * An inline-level label sits on the baseline of the line around it, so the
 * font decides the height of the row: 24px with one system font, 25px with
 * another, next to a skeleton row of 24px.
 */
describe('the checkbox line has the same height with every font', () => {
    afterEach(() => { document.body.replaceChildren(); });

    it('lays out its label as a block of one 24px line at least', async () => {
        const el = document.createElement('hc-checkbox') as Checkbox;
        el.label = 'Save in address book';
        el.name = 'save_in_address_book';
        document.body.append(el);
        await el.updateComplete;

        const label = el.querySelector('label');
        for (const name of ['flex', 'min-h-6', 'w-fit']) expect(label?.classList.contains(name), name).toBe(true);
        expect(label?.classList.contains('inline-flex')).toBe(false);
    });

    it('is drawn by the skeleton and by the declared address fields the same way', () => {
        const line = 'flex min-h-6 w-fit items-center gap-2';
        expect(readFileSync(resolve(SOURCE, 'components/address-fields.ts'), 'utf8')).toContain(`<label for=\${id} class="${line} `);
        const skeleton = readFileSync(SKELETON, 'utf8');
        expect(skeleton.split(`<span class="${line}">`)).toHaveLength(3);
        expect(skeleton).not.toContain('inline-flex items-center gap-2');
    });
});
