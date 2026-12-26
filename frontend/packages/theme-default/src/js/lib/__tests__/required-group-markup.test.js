// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// A required checkbox group carries one mark on its group element, which
// lib/required-options.js reads. `required` on the boxes would ask for every
// box. These checks read the templates as text.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../../..');
const THEME = `${REPO}/app/design/frontend/Magentofullstackdev/hyperion`;
const read = (path) => readFileSync(`${THEME}/${path}`, 'utf8');

const customOption = read('Magento_Catalog/templates/product/view/options/type/select.phtml');
const links = read('Magento_Downloadable/templates/catalog/product/links.phtml');
const bundle = read('Magento_Bundle/templates/catalog/product/view/type/bundle/options.phtml');

describe('required checkbox groups in the templates', () => {
    test('a required checkbox custom option marks its fieldset', () => {
        expect(customOption).toMatch(/<fieldset class="space-y-2"<\?php if \(\$isRequired && \$type === Option::OPTION_TYPE_CHECKBOX\): \?> data-hyperion-required-group<\?php endif; \?>>/);
        expect(customOption).toMatch(/if \(\$isRequired && \$type === Option::OPTION_TYPE_RADIO\): \?>required</);
    });

    test('a required selection of downloadable links marks the section and keeps the description of its boxes', () => {
        expect(links).toMatch(/<section [^>]*<\?php if \(\$linksPurchasedSeparately && \$isRequired\): \?> data-hyperion-required-group<\?php endif; \?>/);
        expect(links).toContain('aria-describedby="hyperion-downloadable-links-title"');
        expect(links).not.toMatch(/^\s*required\s*$/m);
    });

    test('a required checkbox option of a bundle marks its fieldset, and the element carries the message', () => {
        expect(bundle).toMatch(/<fieldset .*<\?php if \(\$required && \$type === 'checkbox'\): \?> data-hyperion-required-group<\?php endif; \?>/);
        expect(bundle).toContain("$required && !$isCheckbox ? 'required' : ''");
        const host = bundle.slice(bundle.indexOf('<hyperion-bundle-options class'), bundle.indexOf('product_info_bundle_options_top\') ?>'));
        expect(host).toContain("required-message=\"<?= $escaper->escapeHtmlAttr(__('This is a required field.')) ?>\"");
    });
});
