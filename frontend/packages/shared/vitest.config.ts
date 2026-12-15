// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Vitest config of the shared package. The HTML helpers parse with
 * DOMParser and resolve links against `window.location`, so the tests run
 * in a DOM environment with a page URL of its own (a document without one
 * has the opaque origin, against which no relative link resolves). The
 * tests stay out of the npm tarball (`files`).
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'happy-dom',
        environmentOptions: {
            happyDOM: { url: 'https://shop.example/catalog/page.html' },
        },
        include: ['src/**/__tests__/**/*.test.ts'],
    },
});
