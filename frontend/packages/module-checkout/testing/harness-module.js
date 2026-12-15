// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// @ts-check

/**
 * How the harness page loads the module it was opened with, like the
 * checkout: a module of the generic extension pool (a default export and a
 * named `hyperionApi` export) gets its `register(api)` call, with a mock
 * extension API, before the harness waits for the element's tag. A module
 * that defines its slot element inside `register()` is then mounted like
 * any other. Element modules (payment, shipping, express) are only
 * imported.
 */
import { createMockExtensionApi } from './extension-api.js';

/** How long `register(api)` and the definition of the tag may take, in milliseconds. */
export const HARNESS_TIMEOUT_MS = 5000;

/**
 * @template T
 * @param {Promise<T>} promise
 * @param {number} ms
 * @param {string} message
 * @returns {Promise<T>}
 */
function limit(promise, ms, message) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(message)), ms);
        promise.then(
            (value) => {
                clearTimeout(timer);
                resolve(value);
            },
            (error) => {
                clearTimeout(timer);
                reject(error);
            }
        );
    });
}

/**
 * True for a module of the generic extension pool: a default function and a
 * `hyperionApi` named export (`CheckoutExtensionModule`).
 *
 * @param {Record<string, unknown>} module
 */
export function isExtensionModule(module) {
    return typeof module?.default === 'function' && module.hyperionApi !== undefined;
}

/**
 * Import `moduleUrl`, run its `register(api)` when it is a module of the
 * generic pool, and wait for `tag` to be defined. Resolves with the mock API
 * the module registered with (null for an element module); rejects with what
 * failed.
 *
 * @param {string} moduleUrl
 * @param {string} tag
 * @param {{ importer?: (url: string) => Promise<any>; options?: Record<string, unknown>;
 *   snapshot?: Record<string, unknown>; timeoutMs?: number }} [init]
 */
export async function loadHarnessModule(moduleUrl, tag, init = {}) {
    const importer = init.importer ?? ((/** @type {string} */ url) => import(/* @vite-ignore */ url));
    const timeoutMs = init.timeoutMs ?? HARNESS_TIMEOUT_MS;
    const module = await importer(moduleUrl);
    /** @type {ReturnType<typeof createMockExtensionApi> | null} */
    let api = null;
    if (isExtensionModule(module)) {
        api = createMockExtensionApi({ options: init.options ?? {}, snapshot: init.snapshot ?? {} });
        const registered = api;
        await limit(
            Promise.resolve().then(() => module.default(registered)),
            timeoutMs,
            `register(api) did not settle within ${timeoutMs} ms`
        );
    }
    await limit(customElements.whenDefined(tag), timeoutMs, `<${tag}> was not defined within ${timeoutMs} ms`);
    return api;
}
