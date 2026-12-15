// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Vite plugin of the theme build that writes `custom-elements.json` into the
 * theme `web/`, without a hash: the Custom Elements Manifest of the theme
 * components (`./manifest.mjs`), next to the assets it describes, for the
 * Composer consumers who never install the npm package. It is emitted in
 * `generateBundle` like the email stylesheets, so `emptyOutDir` does not
 * remove it, and it never enters manifest.json. The manifest depends on the
 * sources alone, so a second build writes the same bytes.
 */
import type { Plugin } from 'vite';
import { createManifest, serialize } from './manifest.mjs';

export interface CustomElementsPluginOptions {
    /** Directory of the theme package (holds `custom-elements-manifest.config.mjs`). */
    packageDir: string;
    /** Name of the file inside the output directory. */
    fileName?: string;
}

export function hyperionCustomElementsPlugin({ packageDir, fileName = 'custom-elements.json' }: CustomElementsPluginOptions): Plugin {
    return {
        name: 'hyperion-custom-elements',
        apply: 'build',
        async generateBundle() {
            const manifest = await createManifest({ packageDir });
            this.emitFile({ type: 'asset', fileName, source: serialize(manifest) });
        },
    };
}
