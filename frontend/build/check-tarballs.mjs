#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Inspects the npm tarballs of the workspace packages before they are
// published: every entry must sit under a path the package's `files` field
// allows (plus the package.json, README.md and LICENSE npm always adds), the
// LICENSE and README.md must be there, every file the manifest names (the
// `customElements` field, each export target without a wildcard) must ship,
// and no test, fixture of a sandbox or development only file may ship. The npm packages ship sources, not bundles:
// the third party license notices travel with the built assets of the
// Composer packages (THIRD_PARTY_LICENSES.txt, checked by the Satis build).
//
// Usage: node build/check-tarballs.mjs <directory with the .tgz files>
// Exit 1 on a problem, 2 on bad arguments.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const log = console;

const dir = process.argv[2];
if (!dir) {
    console.error('usage: node build/check-tarballs.mjs <directory with the .tgz files>');
    process.exit(2);
}

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packages = readdirSync(path.join(frontend, 'packages'), { withFileTypes: true })
    .map((d) => path.join(frontend, 'packages', d.name, 'package.json'))
    // A tool run from packages/ leaves its cache directory beside the packages.
    .filter((manifest) => existsSync(manifest))
    .map((manifest) => JSON.parse(readFileSync(manifest, 'utf8')))
    .filter((m) => !m.private);

const FORBIDDEN = [
    [/(^|\/)__tests__\//, 'a test directory'],
    [/\.(test|spec)\.[cm]?[jt]sx?$/, 'a test file'],
    [/(^|\/)node_modules\//, 'node_modules'],
    [/(^|\/)\.env(\.|$)/, 'an environment file'],
    [/(^|\/)vitest\.config\./, 'a test runner configuration'],
    [/(^|\/)payment\.braintree\.json$/, 'a payment sandbox fixture'],
    [/(^|\/)dev-harness\.css$/, 'a development stylesheet'],
];

/**
 * The files a manifest names: its `customElements` file and every export
 * target without a wildcard (conditional targets included).
 */
function namedFiles(manifest) {
    const targets = [];
    const collect = (value) => {
        if (typeof value === 'string') targets.push(value);
        else if (value && typeof value === 'object') Object.values(value).forEach(collect);
    };
    collect(manifest.exports);
    if (typeof manifest.customElements === 'string') targets.push(manifest.customElements);
    return [...new Set(targets.filter((target) => !target.includes('*')).map((target) => target.replace(/^\.\//, '')))];
}

const tarballs = readdirSync(dir).filter((f) => f.endsWith('.tgz'));
let failed = 0;
const fail = (message) => {
    log.error(`  FAIL ${message}`);
    failed += 1;
};

for (const manifest of packages) {
    const prefix = `${manifest.name.replace(/^@/, '').replace('/', '-')}-${manifest.version}.tgz`;
    const tarball = tarballs.find((t) => t === prefix);
    log.log(`${manifest.name}@${manifest.version}`);
    if (!tarball) {
        fail(`no tarball ${prefix} in ${dir}`);
        continue;
    }
    const entries = execFileSync('tar', ['-tzf', path.join(dir, tarball)], { encoding: 'utf8' })
        .split('\n')
        .filter((e) => e && !e.endsWith('/'))
        .map((e) => e.replace(/^package\//, ''));
    const allowed = new Set(['package.json', 'README.md', 'LICENSE']);
    for (const entry of manifest.files ?? []) {
        if (!entry.startsWith('!')) allowed.add(entry.split('/')[0]);
    }
    for (const required of ['package.json', 'README.md', 'LICENSE']) {
        if (!entries.includes(required)) fail(`${required} is missing`);
    }
    for (const entry of entries) {
        if (!allowed.has(entry.split('/')[0])) fail(`${entry} is outside the "files" of the package`);
        for (const [pattern, what] of FORBIDDEN) {
            if (pattern.test(entry)) fail(`${entry} is ${what}`);
        }
    }
    for (const named of namedFiles(manifest)) {
        if (!entries.includes(named)) fail(`${named} is named by package.json but missing`);
    }
    log.log(`  ${entries.length} files`);
}

for (const tarball of tarballs) {
    if (!packages.some((m) => tarball.startsWith(m.name.replace(/^@/, '').replace('/', '-') + '-'))) {
        fail(`${tarball} belongs to no package of the workspace`);
    }
}

if (failed > 0) {
    log.error(`${failed} problem(s)`);
    process.exit(1);
}
log.log('tarballs OK');
