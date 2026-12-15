#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Writes the package copies of the component manifest into the theme
 * package root: `custom-elements.json` (the file the `customElements` field
 * of package.json names) and `vscode.html-custom-data.json` (VS Code HTML
 * custom data: tags, attributes and their descriptions for `.phtml` files).
 * Run by `build:cem`, which `prepack` runs; both files are generated, so they
 * are ignored by git and shipped in the tarball.
 *
 * Usage: node build/cem/write-package.mjs [<package directory>]
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createManifest, serialize, toVsCodeCustomData } from './manifest.mjs';

const packageDir = resolve(process.argv[2] ?? process.cwd());

try {
    const manifest = await createManifest({ packageDir });
    writeFileSync(resolve(packageDir, 'custom-elements.json'), serialize(manifest));
    writeFileSync(resolve(packageDir, 'vscode.html-custom-data.json'), serialize(toVsCodeCustomData(manifest)));
    process.stdout.write(`custom-elements.json and vscode.html-custom-data.json written to ${packageDir}\n`);
} catch (error) {
    console.error(error);
    process.exit(1);
}
