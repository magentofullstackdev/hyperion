// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// What the page type critical sheets leave to the theme stylesheet: the
// partials of the states after an interaction, the class candidates of the
// interaction variants, and the typography a fold does not use. Whatever a
// critical sheet leaves out must still reach the theme stylesheet.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import categoryConfig from '../tailwind.category.ts';
import cmsConfig from '../tailwind.cms.ts';
import productConfig from '../tailwind.product.ts';
import {
    criticalConfig,
    isInteractionCandidate,
    FOLD_CMS,
    FOLD_COMMON,
    PROSE_BEYOND_FOLD,
    PROSE_DEFINITION_LISTS,
    PROSE_TABLES,
    variantsOf,
    withoutInteractionCandidates,
} from '../tailwind.ts';

const CSS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const imports = (file) => [...readFileSync(resolve(CSS_DIR, file), 'utf8').matchAll(/@import '\.{1,2}\/(?:source\/)?(_[\w-]+\.css)';/g)]
    .map((match) => match[1]);

const SHEETS = ['critical/category.css', 'critical/cms.css', 'critical/product.css'];
const AFTER_INTERACTION = ['_header.css', '_topmenu-open.css', '_component-states.css', '_cart-account.css', '_motion-patterns.css', '_prose.css'];

describe('critical sheet imports', () => {
    test.each(SHEETS)('%s imports no partial of the states after an interaction', (sheet) => {
        expect(imports(sheet).filter((partial) => AFTER_INTERACTION.includes(partial))).toEqual([]);
    });

    test('the theme stylesheet imports every partial a critical sheet leaves out, each right after its first paint half', () => {
        const entry = imports('source/entry.css');
        for (const partial of AFTER_INTERACTION) expect(entry, partial).toContain(partial);
        expect(entry.indexOf('_topmenu-open.css')).toBe(entry.indexOf('_topmenu.css') + 1);
        expect(entry.indexOf('_component-states.css')).toBe(entry.indexOf('_components.css') + 1);
        expect(entry.indexOf('_header.css')).toBe(entry.indexOf('_announcement.css') + 1);
    });

    test('every partial of the source directory reaches the theme stylesheet', () => {
        const entry = imports('source/entry.css');
        const partials = readdirSync(resolve(CSS_DIR, 'source')).filter((file) => /^_[\w-]+\.css$/.test(file));
        // The content typography core only stands in for _prose.css in the critical sheets.
        expect(partials.filter((file) => !['_prose-core.css', '_prose-tables.css'].includes(file) && !entry.includes(file))).toEqual([]);
    });

    test('the content typography core keeps the roots of the full content typography', () => {
        const roots = (file) => readFileSync(resolve(CSS_DIR, 'source', file), 'utf8')
            .match(/:where\(\s*:is\(\.cms-page-view[\s\S]*?\):not\(\.not-prose\) \{\s*@apply prose;/)?.[0].replace(/\s+/g, ' ');
        expect(roots('_prose-core.css')).toBeTruthy();
        expect(roots('_prose-core.css')).toBe(roots('_prose.css'));
    });
});

describe('first paint rules the critical inputs keep', () => {
    // Every partial a sheet imports, with the rules of the files read as text.
    const source = (sheet) => imports(sheet).map((partial) => readFileSync(resolve(CSS_DIR, 'source', partial), 'utf8')).join('\n');

    test.each(SHEETS)('%s underlines the current item and branch of the top menu at rest', (sheet) => {
        const css = source(sheet);
        expect(css).toMatch(/\[data-hyperion-topmenu\] > li a\[aria-current="page"\],\s*\[data-hyperion-topmenu\] > li a\[data-hyperion-current-branch\] \{[^}]*text-decoration-line: underline;/);
    });

    test('the CMS sheet styles the tables of admin content, from the scale and from the content rules', () => {
        expect(imports('critical/cms.css')).toContain('_prose-tables.css');
        const css = cmsConfig.theme.extend.typography.DEFAULT.css;
        for (const key of PROSE_TABLES) expect(css[key], key).toBeUndefined();
        const tables = readFileSync(resolve(CSS_DIR, 'source', '_prose-tables.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
        const full = readFileSync(resolve(CSS_DIR, 'source', '_prose.css'), 'utf8').replace(/\s+/g, ' ');
        for (const rule of tables.match(/[^{}]+\{[^}]*\}/g)) expect(full).toContain(rule.trim().replace(/\s+/g, ' '));
    });

    test('the CMS sheet styles the definition lists of the page not found content', () => {
        const css = cmsConfig.theme.extend.typography.DEFAULT.css;
        for (const key of PROSE_DEFINITION_LISTS) expect(css[key], key).toBeUndefined();
    });

    test('the page not found template and the footer are read by the CMS pass', () => {
        const lists = [...FOLD_COMMON, ...FOLD_CMS];
        expect(lists).toContain(lists.find((entry) => entry.endsWith('/Magento_Cms/**/*.phtml')));
        expect(lists.some((entry) => entry.endsWith('/Magento_Theme/templates/html/footer.phtml'))).toBe(true);
    });

    test('nested lists of admin content keep the spacing of the full content typography', () => {
        const rule = (file) => readFileSync(resolve(CSS_DIR, 'source', file), 'utf8').replace(/\s+/g, ' ')
            .match(/:where\(li > ul, li > ol\)[^{]*\{[^}]*\}/)?.[0];
        expect(rule('_prose-core.css')).toBeTruthy();
        expect(rule('_prose-core.css')).toBe(rule('_prose.css'));
    });

    test('the category and product sheets leave the tables and definition lists to the theme stylesheet', () => {
        for (const config of [categoryConfig, productConfig]) {
            for (const key of [...PROSE_TABLES, ...PROSE_DEFINITION_LISTS]) expect(config.theme.extend.typography.DEFAULT.css[key], key).toBeNull();
        }
        expect(imports('critical/category.css')).not.toContain('_prose-tables.css');
    });
});

describe('interaction candidates', () => {
    test('splits the variants of a candidate at the top level colons only', () => {
        expect(variantsOf('md:hover:bg-primary')).toEqual(['md', 'hover']);
        expect(variantsOf('[&_a:focus]:ring-2')).toEqual(['[&_a:focus]']);
        expect(variantsOf('bg-[url(a:b)]')).toEqual([]);
    });

    test.each([
        'hover:bg-primary', 'focus:ring-2', 'focus-visible:outline-none', 'focus-within:ring', 'active:scale-95',
        'group-hover:text-primary', 'peer-focus:ring', 'md:hover:underline', '!hover:bg-primary', 'group-hover/tile:opacity-100',
        '[&_a:hover]:text-primary', '[&:focus-visible]:ring', 'group-[.htmx-request]:hidden',
    ])('%s applies only after an interaction', (candidate) => {
        expect(isInteractionCandidate(candidate)).toBe(true);
    });

    test.each([
        'bg-primary', 'md:flex', 'disabled:opacity-50', 'aria-disabled:opacity-50', 'group-open:rotate-180',
        'peer-checked:bg-primary', 'placeholder:text-muted', 'visited:text-primary', 'data-[active]:font-bold',
        'a:hover', 'hover', 'focus',
    ])('%s can paint the first screen', (candidate) => {
        expect(isInteractionCandidate(candidate)).toBe(false);
    });

    test('the transform drops interaction candidates and keeps the rest of the source', () => {
        const source = '<a class="text-primary hover:underline focus-visible:ring-2 md:block">x</a>';
        expect(withoutInteractionCandidates(source)).toBe('<a class="text-primary   md:block">x</a>');
    });

    test('a class list that reveals a skip link on focus is kept whole', () => {
        const skip = ['sr-only', 'focus:not-sr-only', 'focus:fixed', 'focus:top-2'].join(' ');
        const source = `<a class="${skip}">Skip</a><b class="hover:underline">`;
        expect(withoutInteractionCandidates(source)).toBe(`<a class="${skip}">Skip</a><b class="">`);
    });
});

describe('typography of the critical passes', () => {
    test('drops the elements a fold of content does not use and keeps the core of the scale', () => {
        const config = criticalConfig([]);
        const css = config.theme.extend.typography.DEFAULT.css;
        for (const key of ['kbd', 'pre', 'code', 'blockquote', 'hr', 'figure', '--tw-prose-invert-body']) expect(css[key], key).toBeNull();
        for (const key of ['p', 'a', 'strong', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'img', 'picture']) {
            expect(PROSE_BEYOND_FOLD, key).not.toContain(key);
        }
        // A link keeps its rule; only its hover color goes.
        expect(css.a).toEqual({ '&:hover': null });
        expect(config.theme.extend.typography.sm.css).toBe(css);
    });

    test('applies the extra keys of one pass only to that pass', () => {
        expect(criticalConfig([], ['> :first-child']).theme.extend.typography.DEFAULT.css['> :first-child']).toBeNull();
        expect(criticalConfig([]).theme.extend.typography.DEFAULT.css['> :first-child']).toBeUndefined();
    });

    test('reads the fold files through the interaction transform', () => {
        expect(criticalConfig(['x.phtml']).content.transform).toBe(withoutInteractionCandidates);
    });
});
