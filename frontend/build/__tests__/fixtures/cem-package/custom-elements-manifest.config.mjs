// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/** Analyzer configuration of the three-element fixture package. */
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hyperionCemPlugins } from '../../../cem/manifest.mjs';

const packageDir = dirname(fileURLToPath(import.meta.url));

export default {
    globs: ['src/js/components/*.js'],
    exclude: ['src/**/__tests__/**'],
    litelement: true,
    packagejson: false,
    plugins: hyperionCemPlugins({ packageDir }),
};
