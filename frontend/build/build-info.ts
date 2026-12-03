// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * BUILD_INFO.json of a Hyperion bundle.
 *
 * Records what produced the committed build assets: the npm package and its
 * version, and the toolchain (Node.js major.minor, pnpm, Vite). It holds no
 * commit hash, no time stamp and no path, so a fresh build of the same tree
 * with the same toolchain writes the same file, and the comparison of the
 * committed assets with a fresh build keeps working. Node.js is recorded to
 * its minor version only: `frontend/.nvmrc` pins that much, and patch
 * releases do not change the output.
 *
 * Like THIRD_PARTY_LICENSES.txt it is a plain file write once the bundle is
 * on disk, so it survives `emptyOutDir` and never enters the manifest; the
 * manifest readers (`HyperionCore\Block\AssetManifest`,
 * `HyperionCheckout\Block\Checkout`) open their manifest by name and ignore
 * any other file next to it.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { version as viteVersion } from 'vite';
import type { Plugin } from 'vite';

export interface BuildInfoOptions {
    /** Absolute path of the file to write, next to the manifest of the build. */
    file: string;
    /** Directory of the npm package being built (its package.json gives name and version). */
    packageDir: string;
    /** Directory of the pnpm workspace root (its package.json gives `packageManager`). */
    workspaceDir: string;
}

export interface BuildInfo {
    node: string;
    package: string;
    pnpm: string;
    version: string;
    vite: string;
}

interface Manifest {
    name?: string;
    version?: string;
    packageManager?: string;
}

function readManifest(dir: string): Manifest {
    return JSON.parse(readFileSync(resolve(dir, 'package.json'), 'utf8')) as Manifest;
}

/** The pnpm version of a `packageManager` field (`pnpm@10.33.2`, an optional `+sha512...` suffix dropped). */
export function pnpmVersionOf(packageManager: string | undefined): string {
    const match = /^pnpm@(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(?:\+.*)?$/.exec(packageManager ?? '');
    if (!match) throw new Error(`packageManager "${packageManager ?? ''}" does not name a pnpm version`);
    return match[1];
}

/** The content of BUILD_INFO.json, keys sorted. */
export function buildInfo(options: Omit<BuildInfoOptions, 'file'>, nodeVersion = process.versions.node): BuildInfo {
    const pkg = readManifest(options.packageDir);
    if (!pkg.name || !pkg.version) throw new Error(`${options.packageDir}/package.json has no name or version`);
    return {
        node: nodeVersion.split('.').slice(0, 2).join('.'),
        package: pkg.name,
        pnpm: pnpmVersionOf(readManifest(options.workspaceDir).packageManager),
        version: pkg.version,
        vite: viteVersion,
    };
}

export function buildInfoPlugin(options: BuildInfoOptions): Plugin {
    return {
        name: 'hyperion-build-info',
        apply: 'build',
        writeBundle() {
            mkdirSync(dirname(options.file), { recursive: true });
            writeFileSync(options.file, `${JSON.stringify(buildInfo(options), null, 2)}\n`);
        },
    };
}
