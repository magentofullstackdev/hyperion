// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Direction guard of the storefront markup and styles: margins, paddings,
// offsets, borders, corners and text alignment are written with the logical
// utilities of Tailwind (the start / end forms of margin, padding, inset,
// border, radius and text alignment) and logical properties
// (`margin-inline-start`, `inset-inline-end`, `text-align: start`),
// which render exactly like their physical twins in a left to right document
// and follow the direction of a right to left one. A physical utility or
// declaration is only accepted where its meaning is physical; each of those is
// listed in KEPT with the reason and the number of occurrences, so a new one
// fails here and a converted one asks for its entry to be removed.
//
// The sample markup below writes every hyphen of a class as `~`, and the
// comments name utilities without writing them, so that this file never
// matches the patterns it searches the sources for.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

/** The repository root (theme-default/src/__tests__ -> four levels up). */
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../..');

/**
 * Where Tailwind class names are written: the theme templates and layouts,
 * the module templates and layouts, the PHP classes the Tailwind config scans
 * (blocks, view models, the mega menu renderer, the htmx response builders)
 * and the theme scripts.
 */
const UTILITY_SOURCES = [
    { dir: 'app/design/frontend/Magentofullstackdev/hyperion', file: /\.(phtml|xml)$/ },
    { dir: 'app/code/Magentofullstackdev', file: /\/view\/frontend\/.*\.(phtml|xml)$/ },
    { dir: 'app/code/Magentofullstackdev', file: /\/(Block|ViewModel)\/.*\.php$|\/Model\/.*Renderer\.php$|\/Model\/Htmx\/[^/]+\.php$/ },
    { dir: 'frontend/packages/theme-default/src/js', file: /\.(js|ts)$/ },
];

/**
 * Where CSS declarations are written: the stylesheets of the theme and the
 * shared tokens, the shadow sheets (`css` literals) and inline styles of the
 * theme scripts, and inline styles of the templates. The transactional email
 * sheets are left out: mail clients do not support the logical properties.
 */
const STYLE_SOURCES = [
    { dir: 'frontend/packages/theme-default/src/css', file: /\.css$/, skip: /\/css\/email\// },
    { dir: 'frontend/packages/shared/src', file: /\.css$/ },
    { dir: 'frontend/packages/theme-default/src/js', file: /\.(js|ts)$/ },
    { dir: 'app/design/frontend/Magentofullstackdev/hyperion', file: /\.phtml$/ },
    { dir: 'app/code/Magentofullstackdev', file: /\/view\/frontend\/.*\.phtml$/ },
];

/** Never scanned: build output, dependencies, tests and translations. */
const IGNORED = /\/(web|node_modules|__tests__|Test|i18n)\//;

/** Physical Tailwind utilities, matched on the class without its variant prefixes. */
const PHYSICAL_UTILITY = new RegExp(
    '^!?-?(?:'
        + '(?:m|p|scroll-m|scroll-p)[lr]-(?:\\d[\\w.]*|px|auto|\\[[^\\]]+\\])'
        + '|(?:left|right)-(?:\\d[\\w./]*|px|auto|full|\\[[^\\]]+\\])'
        + '|text-(?:left|right)'
        + '|(?:float|clear)-(?:left|right)'
        + '|border-(?:l|r)(?:-[\\w./]+|-\\[[^\\]]+\\])?'
        + '|rounded-(?:l|r|tl|tr|bl|br)(?:-[\\w]+|-\\[[^\\]]+\\])?'
        + '|(?:space|divide)[-]x(?:-[\\w]+)?'
        + ')$',
);

/** Physical CSS properties, and the physical values of `text-align`, `float` and `clear`. */
const PHYSICAL_DECLARATION = new RegExp(
    '(?<![\\w-])(?:'
        + '((?:margin|padding|scroll-margin|scroll-padding)-(?:left|right)'
        + '|left|right'
        + '|border-(?:left|right)(?:-(?:width|style|color))?'
        + '|border-(?:top|bottom)-(?:left|right)-radius)\\s*:'
        + '|((?:text-align|float|clear)\\s*:\\s*(?:left|right))(?![\\w-])'
        + ')',
    'g',
);

/** A class written with `~` for its hyphens, as markup would carry it. */
const unmask = (masked) => masked.replaceAll('~', '-');

/**
 * Physical utilities and declarations that stay physical, per file, with the
 * number of occurrences. Paths are relative to the repository root.
 */
const KEPT = [
    {
        file: 'app/code/Magentofullstackdev/HyperionSearch/view/frontend/templates/suggest.phtml',
        found: { [unmask('lg:divide~x')]: 1 },
        reason: 'Tailwind 3.4 draws the horizontal divide utilities with physical borders and has no logical variant; it changes with the direction-aware behavior.',
    },
    {
        file: 'frontend/packages/theme-default/src/css/source/_components.css',
        found: { 'border-left-width': 1 },
        reason: 'Cancels the physical border the horizontal divide utility draws next to a hidden suggest column, so it names the same physical side.',
    },
    {
        file: 'frontend/packages/theme-default/src/css/source/_checkout-link.css',
        found: { left: 1 },
        reason: 'The busy spinner is centered with `left: 50%` and a negative margin of half its width: both halves of the centering stay physical.',
    },
    {
        file: 'frontend/packages/theme-default/src/css/source/_widgets.css',
        found: { 'border-right': 2, left: 1, right: 1 },
        reason: 'Two rules undo physical declarations of the Luma sample data stylesheet (they must name the same sides); the collapsible navigation chevron is drawn with a right and a bottom border rotated by 45 degrees.',
    },
    {
        file: 'frontend/packages/theme-default/src/css/source/_pagebuilder.css',
        found: {
            'float: left': 1,
            'margin-left': 7,
            'margin-right': 5,
            'padding-left': 2,
            'padding-right': 2,
            left: 4,
            right: 1,
            'border-bottom-left-radius': 1,
            'border-bottom-right-radius': 1,
            'border-top-left-radius': 1,
            'border-top-right-radius': 1,
            'border-left-width': 1,
            'border-right-width': 1,
            'text-align: left': 1,
        },
        reason: 'The port of the PageBuilder structural stylesheet keeps the selectors and declarations of core, next to the physical styles the admin editor writes into the content; the video background is centered with `left: 50%` and a translate.',
    },
    {
        file: 'frontend/packages/theme-default/src/js/components/dropdown.js',
        found: { left: 1, right: 1 },
        reason: 'The drawer placement sits on the right edge and slides in with `translateX(100%)`: the side and the slide change together with the direction-aware behavior.',
    },
    {
        file: 'frontend/packages/theme-default/src/js/components/mini-cart.js',
        found: { right: 1 },
        reason: 'The drawer sits on the right edge and slides in with `translateX(100%)`: the side and the slide change together with the direction-aware behavior.',
    },
    {
        file: 'frontend/packages/theme-default/src/js/components/carousel.js',
        found: { left: 1, right: 1 },
        reason: 'The previous and next buttons follow the physical scroll direction of the track (`scrollLeft`).',
    },
    {
        file: 'frontend/packages/theme-default/src/js/components/slider.js',
        found: { left: 1, right: 1 },
        reason: 'The previous and next buttons follow the physical slide direction of the track (`translateX`).',
    },
    {
        file: 'frontend/packages/theme-default/src/js/components/gallery.js',
        found: { left: 2 },
        reason: 'The play buttons are centered with `left: 50%` and `translate(-50%, -50%)`: both halves of the centering stay physical.',
    },
];

function* walk(dir) {
    for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (IGNORED.test(`${path}/`)) continue;
        if (statSync(path).isDirectory()) yield* walk(path);
        else yield path;
    }
}

function filesOf(sources) {
    const files = new Set();
    for (const { dir, file, skip } of sources) {
        for (const path of walk(join(REPO, dir))) {
            const rel = relative(REPO, path);
            if (file.test(`/${rel}`) && !(skip && skip.test(`/${rel}`))) files.add(rel);
        }
    }
    return [...files].sort();
}

/** Line number (1 based) of an offset. */
const lineOf = (text, offset) => text.slice(0, offset).split('\n').length;

/** Strips the variant prefixes of a class name, arbitrary variants in brackets included. */
function baseUtility(token) {
    let depth = 0;
    let start = 0;
    for (let i = 0; i < token.length; i += 1) {
        if (token[i] === '[') depth += 1;
        else if (token[i] === ']') depth -= 1;
        else if (token[i] === ':' && depth === 0) start = i + 1;
    }
    return token.slice(start);
}

/** The physical utilities of a text: `{ kind, line }`, kind being the class as written. */
export function physicalUtilities(text) {
    const hits = [];
    for (const match of text.matchAll(/[^\s"'`<>=,;{}()]+/g)) {
        if (PHYSICAL_UTILITY.test(baseUtility(match[0]))) {
            hits.push({ kind: match[0], line: lineOf(text, match.index) });
        }
    }
    return hits;
}

/** The physical declarations of a CSS text: `{ kind, line }`, kind being the property (or `property: value`). */
export function physicalDeclarations(css) {
    const hits = [];
    for (const match of css.matchAll(PHYSICAL_DECLARATION)) {
        const kind = match[1] ?? match[2].replace(/\s*:\s*/, ': ');
        hits.push({ kind, offset: match.index });
    }
    return hits;
}

/** The CSS a file holds, as `{ css, offset }` pieces (comments blanked so offsets keep their lines). */
function stylePieces(rel, text) {
    const blank = (s) => s.replace(/[^\n]/g, ' ');
    if (rel.endsWith('.css')) return [{ css: text.replace(/\/\*[\s\S]*?\*\//g, blank), offset: 0 }];
    const pieces = [];
    // `(?<![\w-])`: a comment that quotes `data-theme-css` must not open a literal.
    const patterns = [/(?<![\w-])css`([^`]*)`/g, /(?<![\w-])style="([^"]*)"/g, /<style\b[^>]*>([\s\S]*?)<\/style>/g];
    for (const pattern of patterns) {
        for (const match of text.matchAll(pattern)) {
            const body = match[1].replace(/\/\*[\s\S]*?\*\//g, blank);
            pieces.push({ css: body, offset: match.index + match[0].indexOf(match[1]) });
        }
    }
    return pieces;
}

/** Every physical occurrence of the sources: `{ file, kind, line }`. */
function scan() {
    const hits = [];
    for (const file of filesOf(UTILITY_SOURCES)) {
        const text = readFileSync(join(REPO, file), 'utf8');
        for (const hit of physicalUtilities(text)) hits.push({ file, ...hit });
    }
    for (const file of filesOf(STYLE_SOURCES)) {
        const text = readFileSync(join(REPO, file), 'utf8');
        for (const { css, offset } of stylePieces(file, text)) {
            for (const hit of physicalDeclarations(css)) {
                hits.push({ file, kind: hit.kind, line: lineOf(text, offset + hit.offset) });
            }
        }
    }
    return hits;
}

describe('logical properties', () => {
    test('the detectors find physical utilities and declarations and leave logical ones alone', () => {
        const physical = [
            'ml~4', 'md:pr~2', '~right~1', 'text~left', 'border~l~2', 'hover:ml~2',
            'rounded~tr~lg', '[&_img]:float~left', 'space~x~3', 'left~[3px]',
        ].map(unmask);
        expect(physicalUtilities(`<p class="${physical.join(' ')}">`).map((hit) => hit.kind)).toEqual(physical);
        const logical = [
            'ms~4', 'md:pe~2', '~end~1', 'text~start', 'border~s~2', 'rounded~se~lg',
            'mx~auto', 'px~4', 'inset~x~0', '2columns~left', 'right',
        ].map(unmask);
        expect(physicalUtilities(`<div class="${logical.join(' ')}">`)).toEqual([]);

        const declarations = physicalDeclarations(
            'a { margin-left: 1rem; right: 0; border-left: 1px solid; text-align: right; float: left; border-top-left-radius: 2px; }',
        ).map((hit) => hit.kind);
        expect(declarations).toEqual(['margin-left', 'right', 'border-left', 'text-align: right', 'float: left', 'border-top-left-radius']);
        expect(physicalDeclarations(
            'a { margin-inline-start: 1rem; inset-inline-end: 0; border-inline-start: 1px solid; text-align: end; text-align: center; inset: 0; }',
        )).toEqual([]);
    });

    test('the scanned sources exist', () => {
        expect(filesOf(UTILITY_SOURCES).filter((file) => file.endsWith('.phtml')).length).toBeGreaterThan(100);
        expect(filesOf(STYLE_SOURCES).filter((file) => file.endsWith('.css')).length).toBeGreaterThan(10);
    });

    test('templates, scripts and stylesheets use logical utilities and properties outside the kept list', () => {
        const kept = new Map(KEPT.map((entry) => [entry.file, entry.found]));
        const unexpected = scan()
            .filter((hit) => !(kept.get(hit.file)?.[hit.kind] > 0))
            .map((hit) => `${hit.file}:${hit.line} ${hit.kind}`);
        expect(unexpected).toEqual([]);
    });

    test('the kept list matches the physical occurrences one for one', () => {
        const counts = {};
        for (const { file, kind } of scan()) {
            counts[file] ??= {};
            counts[file][kind] = (counts[file][kind] ?? 0) + 1;
        }
        for (const entry of KEPT) {
            expect(entry.reason.length, entry.file).toBeGreaterThan(20);
            const found = Object.fromEntries(Object.keys(entry.found).map((kind) => [kind, counts[entry.file]?.[kind] ?? 0]));
            expect(found, entry.file).toEqual(entry.found);
        }
    });

    // A `th` inherits the alignment of its row only when it differs from the
    // initial value: under a table aligned `start` the header cells fall back
    // to centered. Start alignment is set on the cells, never on the table
    // alone.
    test('header cells carry their own start alignment when their table is aligned to the start', () => {
        const templates = filesOf(UTILITY_SOURCES).filter((file) => file.endsWith('.phtml'))
            .map((file) => ({ file, text: readFileSync(join(REPO, file), 'utf8') }));
        const tableTag = /<(?:table|thead|tbody|tfoot|tr)\b[^>]*\bclass="([^"]*)"/g;
        const tableClasses = new Set();
        const startOnTable = [];
        for (const { file, text } of templates) {
            for (const match of text.matchAll(tableTag)) {
                const classes = match[1].split(/\s+/).filter(Boolean);
                classes.forEach((name) => tableClasses.add(name));
                if (classes.some((name) => /^(?:[\w-]+:)*text-start$/.test(name))) {
                    startOnTable.push(`${file}:${lineOf(text, match.index)}`);
                }
            }
        }
        expect(startOnTable).toEqual([]);

        const rules = [];
        for (const file of filesOf(STYLE_SOURCES).filter((path) => path.endsWith('.css'))) {
            const css = readFileSync(join(REPO, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
            for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
                rules.push({ selectors: match[1].split(',').map((s) => s.trim()), body: match[2] });
            }
        }
        const startRules = rules.filter((rule) => /text-align\s*:\s*start\b/.test(rule.body));
        const missing = [];
        for (const rule of startRules) {
            for (const selector of rule.selectors) {
                const owner = selector.match(/(?:^|\s)\.([\w-]+)$/)?.[1];
                if (owner === undefined || !tableClasses.has(owner)) continue;
                const cells = startRules.some((other) => other.selectors.some(
                    (s) => s.includes(`.${owner}`) && /(?:^|\s|>)th(?::[\w-]+(?:\([^)]*\))?)*$/.test(s),
                ));
                if (!cells) missing.push(selector);
            }
        }
        expect(missing).toEqual([]);
    });
});
