// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The header and the footer are printed on every page, so their templates
// write the markup flush left. These checks read the templates as text: what
// a template emits is its source with the PHP blocks taken out, and PHP drops
// the newline right after every closing tag, echo tags included. That is why
// an echo that prints attributes keeps the next attribute on its own line.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../../..');
const HTML = `${REPO}/app/design/frontend/Magentofullstackdev/hyperion/Magento_Theme/templates/html`;
const TEMPLATES = ['header.phtml', 'footer.phtml'];
const source = Object.fromEntries(TEMPLATES.map((name) => [name, readFileSync(`${HTML}/${name}`, 'utf8')]));

// The literal HTML of a template: an echo tag becomes a placeholder, every
// other PHP block (code, control structures, comments) disappears; both take
// the newline that follows them.
const literalHtml = (text) => text
    .replace(/<\?=[\s\S]*?\?>\n?/g, 'X')
    .replace(/<\?php[\s\S]*?\?>\n?/g, '');

const tags = (html) => html.match(/<[a-z][a-z-]*(?:\s[^>]*)?>/g) ?? [];
const openingTag = (html, marker) => tags(html).find((tag) => tag.includes(marker));
const attributeNames = (tag) => [...tag.replace(/="[^"]*"/g, '=""').matchAll(/\s([a-z][a-z-]*)(?==|\s|>)/g)].map((match) => match[1]);

describe('header and footer output', () => {
    test.each(TEMPLATES)('%s prints no line that starts with whitespace and no blank line', (name) => {
        const lines = literalHtml(source[name]).split('\n').slice(0, -1);
        expect(lines.length).toBeGreaterThan(20);
        expect(lines.filter((line) => /^\s/.test(line))).toEqual([]);
        expect(lines.filter((line) => line === '')).toEqual([]);
    });

    test.each(TEMPLATES)('every attribute of %s stays separated from the next one', (name) => {
        const html = literalHtml(source[name]);
        for (const tag of tags(html)) {
            expect(tag).not.toMatch(/="[^"]*"(?![\s>/])/);
            expect(tag).not.toMatch(/\sX[a-z]/);
        }
    });

    test('the placeholders the header state request fills out of band keep their ids and attributes', () => {
        const html = literalHtml(source['header.phtml']);
        const expected = {
            'hyperion-compare-count': ['id', 'href', 'data-hyperion-compare-count', 'data-hyperion-compare-ids', 'class', 'aria-label'],
            'hyperion-wishlist-count': ['id', 'href', 'data-hyperion-wishlist-count', 'data-hyperion-wishlist-items', 'class', 'aria-label'],
            'hyperion-account-menu': ['id', 'class'],
            'hyperion-welcome': ['class', 'id', 'data-hyperion-welcome'],
            'hyperion-mini-cart-count': ['id', 'class'],
        };
        for (const [id, attributes] of Object.entries(expected)) {
            expect(html.match(new RegExp(`\\sid="${id}"`, 'g'))).toHaveLength(1);
            expect(attributeNames(openingTag(html, `id="${id}"`))).toEqual(attributes);
        }
        const state = openingTag(html, 'hx-trigger="hyperion:header-state"');
        expect(attributeNames(state)).toEqual(['hidden', 'hx-get', 'hx-trigger', 'hx-swap']);
        expect(state).toContain('hx-swap="none"');
    });

    test('the account menu has one frame: the panel of the dropdown draws it, the boxes inside draw none', () => {
        const html = literalHtml(source['header.phtml']);
        const menu = html.slice(html.indexOf('<hyperion-dropdown placement="bottom-end"'));
        const boxes = [...menu.slice(0, menu.indexOf('</hyperion-dropdown>')).matchAll(/<div[^>]*class="([^"]*)"/g)].map((m) => m[1].split(/\s+/));
        expect(boxes.length).toBeGreaterThan(1);
        for (const classes of boxes) {
            expect(classes).not.toContain('border');
            expect(classes.filter((c) => /^(shadow|rounded)/.test(c))).toEqual([]);
        }
    });

    test('the mini-cart element keeps its attributes, the store setting flag included', () => {
        const tag = openingTag(literalHtml(source['header.phtml']), '<hyperion-mini-cart');
        expect(tag).toMatch(/\nX fragment-url="X">$/);
        expect(attributeNames(tag)).toEqual([
            'trigger-label', 'trigger-count-label', 'close-label', 'empty-message', 'trigger-url', 'remove-confirm',
            'title-label', 'error-label', 'retry-label', 'remove-label', 'empty-label', 'continue-label',
            'crosssell-label', 'line-updated-label', 'line-removed-label', 'fragment-url',
        ]);
    });
});
