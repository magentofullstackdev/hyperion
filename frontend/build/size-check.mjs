#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * size-check.mjs compares the size of the main committed bundles with the
 * values recorded in `size-budget.json` and fails when one of them grows
 * more than 5 percent above its value.
 *
 * Measured, each as `zlib.gzipSync(file, { level: 9 })` (the sum when an
 * entry lists several stylesheets):
 *   theme-entry-js    the theme entry chunk (`src/js/entry.js` of the theme
 *                     `web/manifest.json`), the one file on every page
 *   theme-entry-css   the theme stylesheet, the `css` of that entry
 *   checkout-js       the entry file of the checkout Vite manifest
 *                     (`view/frontend/web/.vite/manifest.json`)
 *   checkout-css      the `css` of that entry
 * The figures are single files, not import closures: the checkout boot set
 * has its own budget (`packages/module-checkout/scripts/bundle-budget.mjs`).
 *
 * The recorded values change on purpose only, with a release: run with
 * `--update` after a deliberate growth and commit the JSON with it.
 *
 * Usage (from frontend/):
 *   node build/size-check.mjs                compare, exit 1 above budget + 5 percent
 *   node build/size-check.mjs --update       write the measured values into the budget
 *   --root <dir>      repository root holding the build output (default: this repository)
 *   --budget <file>   budget file (default: build/size-budget.json next to this script)
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const scriptDir = dirname(fileURLToPath(import.meta.url));

/** Allowed growth above a recorded value, as a fraction. */
export const TOLERANCE = 0.05;

const BUDGET_NOTE = 'gzip level 9 bytes of single files, measured by build/size-check.mjs; '
    + 'updated deliberately with a release (node build/size-check.mjs --update), never to make a check pass';

const THEME_MANIFEST = 'app/design/frontend/Magentofullstackdev/hyperion/web/manifest.json';
const THEME_ENTRY = 'src/js/entry.js';
const CHECKOUT_MANIFEST = 'app/code/Magentofullstackdev/HyperionCheckout/view/frontend/web/.vite/manifest.json';

class SizeError extends Error {}

function parseArgs(argv) {
    const args = { update: false, root: resolve(scriptDir, '../..'), budget: resolve(scriptDir, 'size-budget.json') };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        const value = () => {
            const next = argv[i + 1];
            if (next === undefined || next.startsWith('--')) throw new SizeError(`${arg} needs a value`);
            i++;
            return resolve(next);
        };
        if (arg === '--update') args.update = true;
        else if (arg === '--root') args.root = value();
        else if (arg === '--budget') args.budget = value();
        else throw new SizeError(`unknown argument: ${arg}`);
    }
    return args;
}

function readJson(path) {
    if (!existsSync(path)) throw new SizeError(`${path} not found (run pnpm -r build first)`);
    return JSON.parse(readFileSync(path, 'utf8'));
}

function gzipSize(path) {
    if (!existsSync(path)) throw new SizeError(`${path} not found`);
    return gzipSync(readFileSync(path), { level: 9 }).length;
}

/** The entry of a manifest: by key when given, otherwise the single `isEntry` chunk with a `.js` file. */
function entryOf(manifest, key, where) {
    if (key !== undefined) {
        if (!manifest[key]) throw new SizeError(`${where} has no "${key}" entry`);
        return manifest[key];
    }
    const entries = Object.values(manifest).filter((chunk) => chunk && chunk.isEntry && /\.js$/.test(chunk.file ?? ''));
    if (entries.length !== 1) throw new SizeError(`${where} has ${entries.length} script entries, expected one`);
    return entries[0];
}

/** Measure one manifest entry: its file and the sum of its stylesheets (null when it has none). */
function measureEntry(root, manifestPath, key) {
    const path = resolve(root, manifestPath);
    const manifest = readJson(path);
    const webDir = manifestPath.endsWith('/.vite/manifest.json') ? resolve(dirname(path), '..') : dirname(path);
    const entry = entryOf(manifest, key, manifestPath);
    const css = Array.isArray(entry.css) && entry.css.length
        ? entry.css.reduce((sum, file) => sum + gzipSize(resolve(webDir, file)), 0)
        : null;
    return { js: gzipSize(resolve(webDir, entry.file)), css, jsFile: entry.file, cssFiles: entry.css ?? [] };
}

/** Every measured value by name, sorted by name. */
export function measure(root) {
    const theme = measureEntry(root, THEME_MANIFEST, THEME_ENTRY);
    const checkout = measureEntry(root, CHECKOUT_MANIFEST, undefined);
    const values = {
        'checkout-css': { bytes: checkout.css, files: checkout.cssFiles },
        'checkout-js': { bytes: checkout.js, files: [checkout.jsFile] },
        'theme-entry-css': { bytes: theme.css, files: theme.cssFiles },
        'theme-entry-js': { bytes: theme.js, files: [theme.jsFile] },
    };
    if (values['theme-entry-css'].bytes === null) throw new SizeError(`${THEME_MANIFEST}: the entry lists no stylesheet`);
    return values;
}

export function limitOf(budget) {
    return Math.floor(budget * (1 + TOLERANCE));
}

function formatDelta(current, budget) {
    const percent = ((current - budget) / budget) * 100;
    return `${current - budget >= 0 ? '+' : ''}${current - budget} B (${percent >= 0 ? '+' : ''}${percent.toFixed(1)}%)`;
}

export function main(argv, log = console) {
    try {
        const args = parseArgs(argv);
        const values = measure(args.root);

        if (args.update) {
            const budget = { note: BUDGET_NOTE };
            for (const [name, value] of Object.entries(values)) {
                if (value.bytes !== null) budget[name] = value.bytes;
            }
            const sorted = Object.fromEntries(Object.keys(budget).sort().map((key) => [key, budget[key]]));
            writeFileSync(args.budget, `${JSON.stringify(sorted, null, 4)}\n`);
            for (const [name, value] of Object.entries(values)) log.info(`${name.padEnd(16)} ${String(value.bytes ?? 'absent').padStart(8)}`);
            log.info(`recorded in ${args.budget}`);
            return 0;
        }

        const budget = readJson(args.budget);
        const header = ['bundle', 'current', 'budget', 'limit', 'delta'];
        const rows = [];
        const failures = [];
        for (const [name, value] of Object.entries(values)) {
            const recorded = budget[name];
            if (value.bytes === null) {
                rows.push([name, 'absent', String(recorded ?? '-'), '-', '-']);
                if (typeof recorded === 'number') log.warn(`warning: ${name} has a budget but the build has no such file`);
                continue;
            }
            if (typeof recorded !== 'number') {
                rows.push([name, String(value.bytes), '-', '-', '-']);
                failures.push(`${name}: no recorded value (run node build/size-check.mjs --update)`);
                continue;
            }
            const limit = limitOf(recorded);
            rows.push([name, String(value.bytes), String(recorded), String(limit), formatDelta(value.bytes, recorded)]);
            if (value.bytes > limit) {
                failures.push(`${name}: ${value.bytes} B gzip is over the limit ${limit} B (budget ${recorded} B + ${TOLERANCE * 100}%), files: ${value.files.join(', ')}`);
            }
        }
        const widths = header.map((title, column) => Math.max(title.length, ...rows.map((row) => row[column].length)));
        const line = (cells) => cells.map((cell, column) => (column === 0 ? cell.padEnd(widths[column]) : cell.padStart(widths[column]))).join('  ');
        log.info(line(header));
        for (const row of rows) log.info(line(row));
        if (failures.length) {
            for (const failure of failures) log.error(failure);
            return 1;
        }
        log.info(`every bundle is within ${TOLERANCE * 100}% of its budget (gzip level 9 bytes)`);
        return 0;
    } catch (error) {
        if (error instanceof SizeError || error instanceof SyntaxError) {
            log.error(`size-check: ${error.message}`);
            return 1;
        }
        throw error;
    }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    process.exitCode = main(process.argv.slice(2));
}
