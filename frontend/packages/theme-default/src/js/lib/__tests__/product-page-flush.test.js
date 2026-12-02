// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The product page templates (and the review, breadcrumb and related product
// templates around them) print their markup flush left: indentation would be
// a large share of the document. These checks read the templates as text: what
// a template emits is its source with every PHP block taken out together with
// the newline that follows it (PHP drops the newline right after a closing
// tag, after an echo tag too), an echo standing for its value.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../../..');
const THEME = `${REPO}/app/design/frontend/Magentofullstackdev/hyperion`;
const read = (path) => readFileSync(`${THEME}/${path}`, 'utf8');

const TEMPLATES = [
    'Magento_Catalog/templates/product/view.phtml',
    'Magento_Catalog/templates/product/view/attributes.phtml',
    'Magento_Catalog/templates/product/view/details.phtml',
    'Magento_Catalog/templates/product/view/addtocart.phtml',
    'Magento_Catalog/templates/product/view/sendfriend.phtml',
    'Magento_Catalog/templates/product/view/options.phtml',
    'Magento_Catalog/templates/product/view/sticky-bar.phtml',
    'Magento_Catalog/templates/product/view/description.phtml',
    'Magento_Catalog/templates/product/view/swatches.phtml',
    'Magento_Catalog/templates/product/view/options/type/date.phtml',
    'Magento_Catalog/templates/product/view/options/type/default.phtml',
    'Magento_Catalog/templates/product/view/options/type/file.phtml',
    'Magento_Catalog/templates/product/view/options/type/select.phtml',
    'Magento_Catalog/templates/product/view/options/type/text.phtml',
    'Magento_Catalog/templates/product/swatches/skeleton.phtml',
    'Magento_Catalog/templates/product/list/items.phtml',
    'Magento_Catalog/templates/product/list/related.phtml',
    'Magento_Theme/templates/html/breadcrumbs.phtml',
    'Magento_Review/templates/view.phtml',
    'Magento_Review/templates/form.phtml',
    'Magento_Review/templates/helper/summary.phtml',
    'Magento_Review/templates/customer/list.phtml',
    'Magento_Review/templates/customer/view.phtml',
    'Magento_Review/templates/customer/recent.phtml',
    'Magento_Review/templates/product/view/list.phtml',
    'Magento_Review/templates/product/view/toolbar.phtml',
    'Magento_Review/templates/product/view/tab.phtml',
];
const source = Object.fromEntries(TEMPLATES.map((path) => [path, read(path)]));

// The literal output of a template: an echo tag becomes `X`, every other PHP
// block disappears, each with the newline PHP drops after its closing tag.
const emitted = (text) => text.replace(/<\?(?:php|=)[\s\S]*?\?>\n?/g, (block) => (block.startsWith('<?=') ? 'X' : ''));

describe('product page output', () => {
    test.each(TEMPLATES)('%s prints no line that starts with whitespace and no blank line', (path) => {
        const lines = emitted(source[path]).split('\n').slice(0, -1);
        expect(lines.length).toBeGreaterThan(0);
        expect(lines.filter((line) => /^\s/.test(line))).toEqual([]);
        expect(lines.filter((line) => line === '')).toEqual([]);
    });

    test.each(TEMPLATES)('%s keeps its HTML out of the indentation of the PHP lines', (path) => {
        // A PHP tag indented in the source would print its indentation.
        const indented = source[path].split('\n').filter((line) => /^[ \t]+<\?(?:php|=)/.test(line));
        expect(indented).toEqual([]);
    });

    test('the repeated blocks print flush left: gallery skeletons, super attribute inputs, tabs, swatch skeleton rows', () => {
        const view = emitted(source['Magento_Catalog/templates/product/view.phtml']);
        expect(view).toContain('\n<span class="h-20 w-20');
        expect(view).toMatch(/\n<input type="hidden"\nname="super_attribute\[X\]"/);
        expect(view).toContain('\n<hyperion-tab label="X">');
        const skeleton = emitted(source['Magento_Catalog/templates/product/swatches/skeleton.phtml']);
        expect(skeleton).toContain('\n<span class="inline-flex h-8 min-w-8');
        const reviews = emitted(source['Magento_Review/templates/product/view/list.phtml']);
        expect(reviews).toContain('\n<article ');
    });

    test('a label and the element after it stay separated by one space', () => {
        // An echo at the end of a line drops that newline: the space the text needs is written out.
        const pairs = [
            ['Magento_Catalog/templates/product/view.phtml', "__('SKU:')) ?> <span>"],
            ['Magento_Review/templates/form.phtml', "__(\"You're reviewing:\")) ?> <strong "],
            ['Magento_Review/templates/form.phtml', "__('Your Rating')) ?> <span aria-hidden=\"true\""],
            ['Magento_Review/templates/form.phtml', "__('Nickname')) ?> <span aria-hidden=\"true\""],
            ['Magento_Review/templates/product/view/list.phtml', "__('Review by')) ?> <strong>"],
        ];
        for (const [path, text] of pairs) expect(source[path], path).toContain(text);
    });
});
