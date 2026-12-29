// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Shared plumbing of the `hyperion` CLI: the error every command raises for
 * a wrong use, the package's own manifest, the version range written into
 * scaffolds and the file writer.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** A wrong use or a refused write: printed without a stack, exit code 1. */
export class CliError extends Error {}

export function fail(message) {
    throw new CliError(message);
}

/** The root of the installed `@magentofullstackdev/hyperion-theme` package. */
export const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export const ownPackage = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8'));
export const HYPERION_VERSION = ownPackage.version;

export const PARENT_THEME = 'Magentofullstackdev/hyperion';

/**
 * The range a scaffold asks for: this version or later, up to the next
 * major after 1. A caret on a 0.x prerelease would stop before 0.10.0, so a
 * theme scaffolded on a beta would never reach 1.0.0. npm and Composer read
 * the same text.
 */
export const HYPERION_RANGE = `>=${HYPERION_VERSION} <2`;

/** The range this package itself uses for a build or test tool. */
export function toolRange(name) {
    const range = ownPackage.devDependencies?.[name] ?? ownPackage.dependencies?.[name];
    if (!range) throw new Error(`${ownPackage.name} declares no range for ${name}`);
    return range;
}

// Pins that keep the dependency graph of a scaffold clear of the advisories
// of the Hyperion workspace (frontend/package.json, `pnpm.overrides`): the
// first two are build-time dependencies of Tailwind / PostCSS, the other two
// belong to the test runner. Written as npm `overrides` and for pnpm
// (`PNPM_FIELD`, `PNPM_WORKSPACE`) so both package managers honor them.
export const DEPENDENCY_OVERRIDES = {
    'source-map-js': '>=1.2.2',
    'postcss-selector-parser': '^6.1.6',
    tinypool: '>=2.1.2',
    'minimatch@9': '>=9.0.9',
};

/**
 * The same for npm, plus one Vite for the build and the tests: without it
 * npm 10, the version Node 22 ships, stopped on the peer dependencies of
 * Vitest 4 ("Cannot read properties of null (reading 'edgesOut')").
 */
export const NPM_OVERRIDES = { ...DEPENDENCY_OVERRIDES, vite: '$vite' };

/**
 * The dependencies whose install script pnpm may run (it runs none that is
 * not named): esbuild's only places its native binary, which Vite needs.
 */
const BUILT_DEPENDENCIES = ['esbuild'];

/** The `pnpm` field of a scaffold's package.json: what pnpm 10 reads, and a later one no longer. */
export const PNPM_FIELD = { overrides: DEPENDENCY_OVERRIDES, onlyBuiltDependencies: BUILT_DEPENDENCIES };

/**
 * The same settings where pnpm 11 and later look for them; without them the
 * install stops on ERR_PNPM_IGNORED_BUILDS. Only settings every pnpm knows:
 * 12 refuses `onlyBuiltDependencies` here, and the first 10 releases refuse
 * the file without `packages`.
 */
export const PNPM_WORKSPACE = `# Settings of pnpm; npm does not read this file.
packages:
  - '.'
# The install scripts pnpm may run: esbuild's places its native binary, which Vite needs.
allowBuilds:
${BUILT_DEPENDENCIES.map((name) => `  ${name}: true\n`).join('')}# The same pins as "overrides" of package.json.
overrides:
${Object.entries(DEPENDENCY_OVERRIDES).map(([name, range]) => `  '${name}': '${range}'\n`).join('')}`;

export const toJson = (value) => `${JSON.stringify(value, null, 4)}\n`;

/**
 * Write a set of files below a directory. Without `force` nothing is written
 * when one of them exists, so a refused command leaves no half of its work.
 *
 * @param {string} directory
 * @param {Record<string, string>} files relative path => content
 * @param {{force?: boolean, log?: (line: string) => void}} options
 */
export function writeFiles(directory, files, { force = false, log = () => {} } = {}) {
    if (!force) {
        const taken = Object.keys(files).filter((file) => existsSync(join(directory, file)));
        if (taken.length) fail(`${taken.map((file) => join(directory, file)).join(', ')} already exists (use --force to overwrite).`);
    }
    for (const [relative, content] of Object.entries(files)) {
        const absolute = join(directory, relative);
        mkdirSync(dirname(absolute), { recursive: true });
        writeFileSync(absolute, content);
        log(`  + ${relative}`);
    }
}
