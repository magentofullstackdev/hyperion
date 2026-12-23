// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Writes `packages/theme-default/src/js/lib/contract.json`, what `hyperion
 * doctor` compares the template overrides of a child theme with:
 *
 * - `attributes`: per template, the `data-hyperion-*` attributes it prints
 *   that a script or a stylesheet of the suite reads. An override without
 *   one of them renders, and the feature behind it stops working.
 * - `fold`: per page type, the templates its critical sheet is built from
 *   (`src/css/critical/tailwind.ts`).
 *
 * Templates are named by their Magento id. Committed, sorted and free of
 * anything machine dependent: the theme build runs this and CI compares.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { globSync } from 'glob';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const CRITICAL = 'frontend/packages/theme-default/src/css/critical';
export const OUTPUT = join(REPO, 'frontend/packages/theme-default/src/js/lib/contract.json');

const TEMPLATES = [
    'app/design/frontend/Magentofullstackdev/hyperion/*/templates/**/*.phtml',
    'app/code/Magentofullstackdev/*/view/frontend/templates/**/*.phtml',
];
const READERS = [
    'frontend/packages/{theme-default,module-checkout,shared}/src/**/*.{js,ts,css}',
    'app/code/Magentofullstackdev/*/view/frontend/templates/**/*.phtml',
];

const sorted = (values) => [...new Set(values)].sort();
const find = (patterns, cwd = REPO) => globSync(patterns, { cwd, posix: true, ignore: ['**/__tests__/**', '**/*.test.*', '**/node_modules/**'] }).sort();

/** The Magento id of a template file, null for any other file. */
export function templateId(file) {
    const theme = /app\/design\/frontend\/Magentofullstackdev\/hyperion\/([^/]+)\/templates\/(.+\.phtml)$/.exec(file);
    if (theme) return `${theme[1]}::${theme[2]}`;
    const module = /app\/code\/Magentofullstackdev\/([^/]+)\/view\/frontend\/templates\/(.+\.phtml)$/.exec(file);
    return module ? `Magentofullstackdev_${module[1]}::${module[2]}` : null;
}

/** The attribute names a template prints; its comments do not count, and what stands on the two sides of one stays apart. */
export function printedAttributes(template) {
    const markup = template
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/^\s*\/\/.*$/gm, '');
    return sorted(markup.match(/(?<![\w-])data-hyperion(?:-[a-z0-9]+)+(?![\w-])/g) ?? []);
}

/** The attribute names a source reads, as selectors, attribute names or `dataset` keys. */
export function readAttributes(source) {
    const dataset = [...source.matchAll(/\bdataset(?:\?)?\.(hyperion\w*)/g)]
        .map(([, key]) => `data-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`);
    return [...(source.match(/data-hyperion(?:-[a-z0-9]+)+(?![\w-])/g) ?? []), ...dataset];
}

export async function buildContract() {
    const read = (file) => readFileSync(join(REPO, file), 'utf8');
    // A template counts as a reader for its inline scripts only.
    const readers = new Set(find(READERS).flatMap((file) => (file.endsWith('.phtml')
        ? (read(file).match(/querySelector[^\n]*/g) ?? []).flatMap(readAttributes)
        : readAttributes(read(file)))));

    const attributes = {};
    for (const file of find(TEMPLATES)) {
        const names = printedAttributes(read(file)).filter((name) => readers.has(name));
        if (names.length) attributes[templateId(file)] = names;
    }

    const lists = await import(join(REPO, CRITICAL, 'tailwind.ts'));
    const templatesOf = (patterns) => sorted(find(patterns, join(REPO, CRITICAL))
        .map((file) => templateId(resolve(REPO, CRITICAL, file)))
        .filter(Boolean));
    const fold = {
        common: templatesOf(lists.FOLD_COMMON),
        cms: templatesOf(lists.FOLD_CMS),
        category: templatesOf(lists.FOLD_CATEGORY),
        product: templatesOf(lists.FOLD_PRODUCT),
    };
    return `${JSON.stringify({ attributes: Object.fromEntries(Object.entries(attributes).sort(([a], [b]) => (a < b ? -1 : 1))), fold }, null, 4)}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    writeFileSync(OUTPUT, await buildContract());
}
