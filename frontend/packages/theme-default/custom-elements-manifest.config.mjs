// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Configuration of `@custom-elements-manifest/analyzer` for the theme
 * components. The build reads it through `../../build/cem/manifest.mjs`
 * (the Vite plugin writes `web/custom-elements.json`, `build:cem` the package
 * copies); `cem analyze` run in this directory reads it too. The plugins
 * link each class to the tag its registration module defines, keep the
 * public members only and sort the manifest, so the output depends on the
 * sources alone.
 */
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hyperionCemPlugins } from '../../build/cem/manifest.mjs';

const packageDir = dirname(fileURLToPath(import.meta.url));

export default {
    globs: ['src/js/components/*.js'],
    exclude: ['src/**/__tests__/**', 'src/**/*.test.js', 'src/**/*.spec.js'],
    litelement: true,
    packagejson: false,
    plugins: hyperionCemPlugins({ packageDir }),
};
