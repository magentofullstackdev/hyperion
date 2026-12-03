#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/*
 * Upstream drift report of the theme's module overrides.
 *
 * The theme overrides core files module by module
 * (`<Vendor_Module>/templates/...`, `layout/...`, `page_layout/...`). This
 * script takes two Magento projects (two versions, or Magento against
 * Mage-OS), finds the upstream file of every override in each one and tells
 * whether the upstream changed between them, so a maintainer knows which
 * overrides to read again when a new platform version comes out.
 *
 * Usage: node upstream-drift.mjs <projectA> <projectB> [--json <file>] [--theme <dir>]
 *
 * It is a report, not a gate: exit 0 after a report, 2 on bad arguments.
 * The functions are exported for build/contract-check.mjs and the tests.
 */

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_THEME = resolve(HERE, '../../app/design/frontend/Magentofullstackdev/hyperion');

/** Theme directories named after a module (`Magento_Catalog`, `PayPal_Braintree`). */
export const MODULE_DIR = /^[A-Z][A-Za-z0-9]*_[A-Za-z0-9]+$/;
/** Composer vendor of the Hyperion packages: their upstream is the repository itself. */
export const HYPERION_VENDOR = 'magentofullstackdev';
export const HYPERION_MODULE_PREFIX = 'Magentofullstackdev_';
/** Theme subdirectories whose files mirror a module's `view/<area>/<subdir>/`. */
export const VIEW_SUBDIRS = ['templates', 'layout', 'page_layout'];

const REGISTER = /ComponentRegistrar::register\s*\(\s*(?:\\?(?:Magento\\Framework\\Component\\)?ComponentRegistrar)::MODULE\s*,\s*['"]([A-Za-z0-9_]+)['"]\s*,\s*__DIR__(?:\s*\.\s*['"]([^'"]*)['"])?\s*\)/g;

/** `statSync` follows symbolic links, so a linked package directory counts as a directory. */
export function isDir(path) {
    try {
        return statSync(path).isDirectory();
    } catch (_error) {
        return false;
    }
}

export function isFile(path) {
    try {
        return statSync(path).isFile();
    } catch (_error) {
        return false;
    }
}

function subdirs(path) {
    if (!isDir(path)) {
        return [];
    }
    return readdirSync(path).sort().filter((name) => isDir(join(path, name)));
}

/** Every file below `root`, as paths relative to it with `/` separators, sorted. */
export function walkFiles(root, skip = () => false) {
    const out = [];
    const visit = (dir, prefix) => {
        for (const name of readdirSync(dir).sort()) {
            const path = join(dir, name);
            const rel = prefix === '' ? name : `${prefix}/${name}`;
            if (skip(rel)) {
                continue;
            }
            if (isDir(path)) {
                visit(path, rel);
            } else if (isFile(path)) {
                out.push(rel);
            }
        }
    };
    if (isDir(root)) {
        visit(root, '');
    }
    return out;
}

/** Module registrations of one `registration.php` text: `[{ name, suffix }]`. */
export function parseRegistration(text) {
    const found = [];
    for (const match of text.matchAll(REGISTER)) {
        found.push({ name: match[1], suffix: match[2] ?? '' });
    }
    return found;
}

/**
 * Enabled flags of `app/etc/config.php` (`'Magento_X' => 1`), or null when the
 * project has no such file (every registered module then counts as enabled).
 */
export function readEnabledModules(projectRoot) {
    const file = join(projectRoot, 'app/etc/config.php');
    if (!isFile(file)) {
        return null;
    }
    const flags = new Map();
    for (const match of readFileSync(file, 'utf8').matchAll(/['"]([A-Za-z0-9]+_[A-Za-z0-9]+)['"]\s*=>\s*([01])\b/g)) {
        flags.set(match[1], match[2] === '1');
    }
    return flags;
}

/**
 * Module name to directory map of a Magento project, read from the
 * `registration.php` files Composer installed (`vendor/<vendor>/<package>/`,
 * one level deeper for packages that keep their code in `src/`) and from
 * `app/code/<Vendor>/<Module>/`. `excludeVendors` drops whole Composer vendors
 * (the Hyperion copies). With `enabledOnly`, modules disabled in
 * `app/etc/config.php` are returned in `disabled`, not in `modules`.
 */
export function buildModuleMap(projectRoot, { excludeVendors = [], enabledOnly = true } = {}) {
    const modules = new Map();
    const disabled = new Map();
    const files = [];
    const vendorRoot = join(projectRoot, 'vendor');
    for (const vendor of subdirs(vendorRoot)) {
        if (excludeVendors.includes(vendor)) {
            continue;
        }
        for (const pkg of subdirs(join(vendorRoot, vendor))) {
            const pkgDir = join(vendorRoot, vendor, pkg);
            if (isFile(join(pkgDir, 'registration.php'))) {
                files.push(join(pkgDir, 'registration.php'));
                continue;
            }
            for (const nested of subdirs(pkgDir)) {
                if (isFile(join(pkgDir, nested, 'registration.php'))) {
                    files.push(join(pkgDir, nested, 'registration.php'));
                }
            }
        }
    }
    const appCode = join(projectRoot, 'app/code');
    for (const vendor of subdirs(appCode)) {
        for (const module of subdirs(join(appCode, vendor))) {
            if (isFile(join(appCode, vendor, module, 'registration.php'))) {
                files.push(join(appCode, vendor, module, 'registration.php'));
            }
        }
    }
    const enabled = enabledOnly ? readEnabledModules(projectRoot) : null;
    for (const file of files) {
        for (const { name, suffix } of parseRegistration(readFileSync(file, 'utf8'))) {
            const dir = resolve(dirname(file), `.${suffix.startsWith('/') ? suffix : `/${suffix}`}`);
            if (enabled !== null && enabled.get(name) !== true) {
                disabled.set(name, dir);
            } else if (!modules.has(name)) {
                modules.set(name, dir);
            }
        }
    }
    return { modules, disabled, registrationFiles: files.length };
}

/**
 * Classifies one file of a theme module directory. `rel` is relative to the
 * module directory (`templates/product/list.phtml`). Returns null for files
 * outside the view subdirectories.
 *
 * - `override` false: a file at the module's own path, `upstreamRest` is
 *   that path under `view/<area>/<subdir>/`.
 * - `override` `base`: `layout/override/base/x.xml` (or `page_layout/...`)
 *   replaces the module's `x.xml` instead of being merged with it.
 * - `override` `theme`: `override/theme/<Vendor>/<theme>/x.xml` replaces a
 *   parent theme's file; `upstreamRest` is null.
 */
export function classifyThemeFile(rel) {
    const parts = rel.split('/');
    const subdir = parts[0];
    if (!VIEW_SUBDIRS.includes(subdir) || parts.length < 2) {
        return null;
    }
    const rest = parts.slice(1).join('/');
    if (subdir !== 'templates' && parts[1] === 'override') {
        if (parts[2] === 'base' && parts.length > 3) {
            return { subdir, rest, override: 'base', upstreamRest: parts.slice(3).join('/') };
        }
        return { subdir, rest, override: 'theme', upstreamRest: null };
    }
    return { subdir, rest, override: false, upstreamRest: rest };
}

/** Files of the theme's module directories, with their upstream lookup data. */
export function listThemeFiles(themeDir, { includeHyperion = false } = {}) {
    const entries = [];
    const other = [];
    for (const module of subdirs(themeDir)) {
        if (!MODULE_DIR.test(module)) {
            continue;
        }
        if (!includeHyperion && module.startsWith(HYPERION_MODULE_PREFIX)) {
            continue;
        }
        for (const rel of walkFiles(join(themeDir, module))) {
            const info = classifyThemeFile(rel);
            if (info === null) {
                other.push(`${module}/${rel}`);
                continue;
            }
            entries.push({ module, path: `${module}/${rel}`, file: join(themeDir, module, rel), ...info });
        }
    }
    return { entries, other };
}

/** Upstream file of a module: `view/frontend/<subdir>/<rest>`, then `view/base/...`. */
export function findUpstream(moduleDir, subdir, rest) {
    for (const area of ['frontend', 'base']) {
        const candidate = join(moduleDir, 'view', area, subdir, ...rest.split('/'));
        if (isFile(candidate)) {
            return candidate;
        }
    }
    return null;
}

/**
 * Lines of a file to compare: the license header removed (the first block
 * comment, `/* ... *\/` or `<!-- ... -->`, when it carries a copyright),
 * every whitespace character dropped inside a line (`git diff -w`) and blank
 * lines dropped.
 */
export function normalizeForDiff(text) {
    let body = text.replace(/\r\n?/g, '\n');
    const first = /<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//.exec(body);
    if (first !== null && /copyright/i.test(first[0])) {
        body = body.slice(0, first.index) + body.slice(first.index + first[0].length);
    }
    return body
        .split('\n')
        .map((line) => line.replace(/\s+/g, ''))
        .filter((line) => line !== '');
}

/**
 * Line diff of two normalized line lists through the longest common
 * subsequence: `removed` lines of `a` and `added` lines of `b` that are not
 * in it. The common prefix and suffix are cut first, the rest is a dynamic
 * program over two rows.
 */
export function lineDiff(a, b) {
    let start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) {
        start++;
    }
    let endA = a.length;
    let endB = b.length;
    while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
        endA--;
        endB--;
    }
    const x = a.slice(start, endA);
    const y = b.slice(start, endB);
    let previous = new Uint32Array(y.length + 1);
    let current = new Uint32Array(y.length + 1);
    for (let i = 1; i <= x.length; i++) {
        for (let j = 1; j <= y.length; j++) {
            current[j] = x[i - 1] === y[j - 1] ? previous[j - 1] + 1 : Math.max(previous[j], current[j - 1]);
        }
        [previous, current] = [current, previous];
    }
    const common = previous[y.length];
    return { removed: x.length - common, added: y.length - common };
}

/** State of one override's upstream in one project: `present`, `missing` or `module absent`. */
function upstreamState(map, entry) {
    const moduleDir = map.modules.get(entry.module);
    if (moduleDir === undefined) {
        return { state: 'module absent', file: null };
    }
    if (entry.upstreamRest === null) {
        return { state: 'missing', file: null };
    }
    const file = findUpstream(moduleDir, entry.subdir, entry.upstreamRest);
    return file === null ? { state: 'missing', file: null } : { state: 'present', file };
}

/**
 * Drift of every theme override between project A and project B.
 * Status: `unchanged` / `changed` (upstream in both), `missing upstream`
 * (upstream in one project only), `theme-own` (upstream in neither).
 */
export function driftReport({ projectA, projectB, themeDir = DEFAULT_THEME }) {
    // A file comparison: a module disabled in the project still has its files.
    const options = { excludeVendors: [HYPERION_VENDOR], enabledOnly: false };
    const mapA = buildModuleMap(projectA, options);
    const mapB = buildModuleMap(projectB, options);
    const { entries, other } = listThemeFiles(themeDir);
    const rows = entries.map((entry) => {
        const a = upstreamState(mapA, entry);
        const b = upstreamState(mapB, entry);
        const row = {
            path: entry.path,
            kind: entry.subdir,
            override: entry.override,
            a: a.state,
            b: b.state,
            upstreamA: a.file === null ? null : relative(projectA, a.file).split(sep).join('/'),
            upstreamB: b.file === null ? null : relative(projectB, b.file).split(sep).join('/'),
            added: null,
            removed: null,
            linesChanged: null,
        };
        if (a.file !== null && b.file !== null) {
            const diff = lineDiff(
                normalizeForDiff(readFileSync(a.file, 'utf8')),
                normalizeForDiff(readFileSync(b.file, 'utf8')),
            );
            row.added = diff.added;
            row.removed = diff.removed;
            row.linesChanged = diff.added + diff.removed;
            row.status = row.linesChanged === 0 ? 'unchanged' : 'changed';
        } else if (a.file === null && b.file === null) {
            row.status = 'theme-own';
        } else {
            row.status = 'missing upstream';
        }
        return row;
    });
    const counts = { unchanged: 0, changed: 0, 'missing upstream': 0, 'theme-own': 0 };
    for (const row of rows) {
        counts[row.status]++;
    }
    return {
        projectA: resolve(projectA),
        projectB: resolve(projectB),
        theme: resolve(themeDir),
        registrationFiles: { a: mapA.registrationFiles, b: mapB.registrationFiles },
        modules: { a: mapA.modules.size, b: mapB.modules.size },
        counts,
        overrides: rows.filter((row) => row.status !== 'theme-own'),
        themeOwn: rows.filter((row) => row.status === 'theme-own'),
        notChecked: other,
    };
}

function pad(value, width) {
    const text = String(value);
    return text.length >= width ? text : text + ' '.repeat(width - text.length);
}

/** Plain text table of a drift report. */
export function formatReport(report) {
    const lines = [];
    lines.push(`A: ${report.projectA}`);
    lines.push(`B: ${report.projectB}`);
    lines.push(`Theme: ${report.theme}`);
    lines.push('');
    const order = { changed: 0, 'missing upstream': 1, unchanged: 2 };
    const rows = [...report.overrides].sort((x, y) => order[x.status] - order[y.status] || x.path.localeCompare(y.path));
    lines.push(`${pad('STATUS', 17)}${pad('+/-', 10)}${pad('A', 15)}${pad('B', 15)}PATH`);
    for (const row of rows) {
        const delta = row.linesChanged === null ? '' : `+${row.added}/-${row.removed}`;
        lines.push(`${pad(row.status, 17)}${pad(delta, 10)}${pad(row.a, 15)}${pad(row.b, 15)}${row.path}`);
    }
    lines.push('');
    lines.push(`Theme-own files (no upstream in either project): ${report.themeOwn.length}`);
    for (const row of report.themeOwn) {
        lines.push(`  ${row.path}`);
    }
    if (report.notChecked.length > 0) {
        lines.push('');
        lines.push(`Files of module directories outside templates, layout and page_layout (not compared): ${report.notChecked.length}`);
        for (const path of report.notChecked) {
            lines.push(`  ${path}`);
        }
    }
    lines.push('');
    const c = report.counts;
    lines.push(`SUMMARY unchanged ${c.unchanged}, changed ${c.changed}, missing upstream ${c['missing upstream']}, theme-own ${c['theme-own']}`);
    return lines.join('\n') + '\n';
}

export const USAGE = [
    'Usage: node upstream-drift.mjs <projectA> <projectB> [--json <file>] [--theme <dir>]',
    '',
    'Compares the upstream file of every theme override (module directories of the',
    'theme: templates, layout, page_layout) between two Magento projects, each given',
    'as the directory that holds vendor/. Whitespace and license headers are ignored.',
    'The Hyperion packages under vendor/magentofullstackdev/ are not part of the map.',
    '',
    '  --json <file>   also write the report as JSON',
    '  --theme <dir>   theme directory (default: the theme of this repository)',
    '',
    'This is a report, not a gate: it exits 0 after a report and 2 on bad arguments.',
].join('\n');

/** Parses the command line; returns `{ error }` on a usage problem. */
export function parseArgs(argv, valueFlags, defaults = {}) {
    const positional = [];
    const flags = { ...defaults };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--help' || arg === '-h') {
            return { help: true };
        }
        if (arg.startsWith('--')) {
            const name = arg.slice(2);
            if (!valueFlags.includes(name)) {
                return { error: `Unknown option ${arg}.` };
            }
            const value = argv[i + 1];
            if (value === undefined || value.startsWith('--')) {
                return { error: `Option ${arg} needs a value.` };
            }
            flags[name] = value;
            i++;
            continue;
        }
        positional.push(arg);
    }
    return { positional, flags };
}

export function writeJson(file, data) {
    mkdirSync(dirname(resolve(file)), { recursive: true });
    writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

export function main(argv) {
    const parsed = parseArgs(argv, ['json', 'theme'], { theme: DEFAULT_THEME });
    if (parsed.help) {
        process.stdout.write(USAGE + '\n');
        return 0;
    }
    const fail = (message) => {
        process.stderr.write(`${message}\n${USAGE}\n`);
        return 2;
    };
    if (parsed.error) {
        return fail(parsed.error);
    }
    if (parsed.positional.length !== 2) {
        return fail('Two project directories are required.');
    }
    const [projectA, projectB] = parsed.positional;
    for (const project of [projectA, projectB]) {
        if (!isDir(join(project, 'vendor'))) {
            return fail(`No vendor/ directory in ${project}.`);
        }
    }
    if (!isDir(parsed.flags.theme)) {
        return fail(`No theme directory at ${parsed.flags.theme}.`);
    }
    const report = driftReport({ projectA, projectB, themeDir: parsed.flags.theme });
    process.stdout.write(formatReport(report));
    if (parsed.flags.json) {
        writeJson(parsed.flags.json, report);
    }
    return 0;
}

/** True when the module is the script node was started with (not an import). */
export function isEntryPoint(url) {
    if (!process.argv[1] || !existsSync(process.argv[1])) {
        return false;
    }
    return pathToFileURL(realpathSync(process.argv[1])).href === url;
}

if (isEntryPoint(import.meta.url)) {
    process.exitCode = main(process.argv.slice(2));
}
