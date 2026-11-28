// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Every icon a template asks HyperionCore\ViewModel\Icon for must exist as a
// file in src/icons/: an unknown name renders nothing at run time, which no
// other check would notice. The calls are found in every template and PHP
// class that names the view model.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const ICONS = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** The repository root (theme-default/src/icons/__tests__ -> five levels up). */
const REPO = resolve(ICONS, '../../../../..');
const SOURCES = [
    'app/design/frontend/Magentofullstackdev/hyperion',
    'app/code/Magentofullstackdev',
];
const IGNORED = /\/(web|node_modules|Test|i18n)\//;
const USES_ICON = /ViewModel\\Icon\b/;
const RENDER_CALL = /->render\(\s*'([^']*)'([^;]*?)\)\s*(?:\?>|;)/g;

function walk(dir, out = []) {
    for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        if (IGNORED.test(path + '/')) continue;
        if (statSync(path).isDirectory()) walk(path, out);
        else if (/\.(phtml|php)$/.test(entry)) out.push(path);
    }
    return out;
}

const calls = SOURCES.flatMap((dir) => walk(resolve(REPO, dir)))
    .map((file) => ({ file: relative(REPO, file), text: readFileSync(file, 'utf8') }))
    .filter(({ text }) => USES_ICON.test(text))
    .flatMap(({ file, text }) => [...text.matchAll(RENDER_CALL)].map((m) => ({ file, name: m[1], rest: m[2] })));

describe('icon names in the templates', () => {
    test('the templates draw icons through the view model', () => {
        expect(calls.length).toBeGreaterThan(0);
    });

    test('every icon a template renders has a file in src/icons', () => {
        const missing = calls
            .filter(({ name }) => !existsSync(join(ICONS, `${name}.svg`)))
            .map(({ file, name }) => `${file}: ${name}`);
        expect(missing).toEqual([]);
    });

    test('every icon file is used by a template', () => {
        const used = new Set(calls.map(({ name }) => name));
        const unused = readdirSync(ICONS)
            .filter((file) => file.endsWith('.svg'))
            .map((file) => file.slice(0, -4))
            .filter((name) => !used.has(name));
        expect(unused).toEqual([]);
    });

    // The heart symbol sets no fill of its own, so the wish list toggles can
    // fill it when active; every other heart is an outline drawn with the
    // fill the referencing svg sets.
    test('every heart is rendered with fill none', () => {
        const unfilled = calls
            .filter(({ name, rest }) => name === 'heart' && !/'fill'\s*=>\s*'none'/.test(rest))
            .map(({ file }) => file);
        expect(unfilled).toEqual([]);
    });
});
