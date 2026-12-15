// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// @ts-check

/**
 * The harness loads a module like the checkout: a module of the generic
 * extension pool is registered with a mock API before the harness waits for
 * its tag, so a slot element defined inside `register()` mounts. Element
 * modules are only imported. Every sample mounts with no console error.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadHarnessModule, isExtensionModule } from '../harness-module.js';
import { mountExpressElement, mountPaymentElement, mountShippingElement, mountSlotElement } from '../index.js';
import { importSample } from './samples.js';

const importer = importSample;

afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
});

/** @param {() => Promise<unknown>} run */
async function consoleErrorsOf(run) {
    const errors = vi.spyOn(console, 'error');
    /** @type {unknown[]} */
    const reported = [];
    const onError = (/** @type {ErrorEvent} */ event) => reported.push(event.error ?? event.message);
    window.addEventListener('error', onError);
    try {
        await run();
        await new Promise((resolve) => setTimeout(resolve, 20));
    } finally {
        window.removeEventListener('error', onError);
    }
    return [...errors.mock.calls, ...reported];
}

describe('harness module loading', () => {
    it('tells a module of the generic pool from an element module', () => {
        expect(isExtensionModule({ default: () => undefined, hyperionApi: '1' })).toBe(true);
        expect(isExtensionModule({ default: () => undefined })).toBe(false);
        expect(isExtensionModule({ hyperionApi: '1' })).toBe(false);
    });

    it('registers the sample extension before waiting for its slot element, which then mounts with no console error', async () => {
        const errors = await consoleErrorsOf(async () => {
            const api = await loadHarnessModule(
                'extension',
                'sample-checkout-confirmation',
                { importer, timeoutMs: 1000 }
            );
            expect(api?.filters.map((entry) => entry.name)).toEqual(['paymentInformation']);
            const mounted = mountSlotElement('sample-checkout-confirmation');
            expect(mounted.element.isConnected).toBe(true);
            mounted.unmount();
        });
        expect(errors).toEqual([]);
    });

    it.each([
        ['payment', 'card', 'sample-psp-card'],
        ['express', 'express', 'sample-psp-express'],
        ['shipping', 'locker', 'sample-locker-picker'],
    ])('still imports and mounts the %s sample with no console error', async (type, name, tag) => {
        const errors = await consoleErrorsOf(async () => {
            const api = await loadHarnessModule(name, tag, { importer, timeoutMs: 1000 });
            expect(api).toBeNull();
            const mount = { payment: mountPaymentElement, express: mountExpressElement, shipping: mountShippingElement }[type];
            const mounted = /** @type {NonNullable<typeof mount>} */ (mount)(tag);
            expect(mounted.element.isConnected).toBe(true);
            mounted.unmount();
        });
        expect(errors).toEqual([]);
    });

    it('rejects when the tag is never defined', async () => {
        await expect(loadHarnessModule('unused', 'never-defined-tag', {
            importer: async () => ({}),
            timeoutMs: 50,
        })).rejects.toThrow('<never-defined-tag> was not defined within 50 ms');
    });
});
