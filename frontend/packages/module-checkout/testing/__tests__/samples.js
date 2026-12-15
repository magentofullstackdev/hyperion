// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// @ts-check

/**
 * The sample modules of the repository (`dev/modules/`), imported by a
 * computed path: they are plain browser scripts, outside the type check of
 * the kit.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../dev/modules/Magentofullstackdev');

/** @type {Record<string, string>} */
export const SAMPLE_PATHS = {
    extension: 'HyperionSampleExtension/view/frontend/web/js/hyperion/checkout-extension.js',
    card: 'HyperionSamplePsp/view/frontend/web/js/hyperion/card.js',
    express: 'HyperionSamplePsp/view/frontend/web/js/hyperion/express.js',
    locker: 'HyperionSampleExtension/view/frontend/web/js/hyperion/locker-picker.js',
};

/**
 * @param {string} name a key of SAMPLE_PATHS
 * @returns {Promise<any>}
 */
export function importSample(name) {
    const path = SAMPLE_PATHS[name];
    if (path === undefined) return Promise.reject(new Error(`no sample named ${name}`));
    return import(/* @vite-ignore */ resolve(ROOT, path));
}
