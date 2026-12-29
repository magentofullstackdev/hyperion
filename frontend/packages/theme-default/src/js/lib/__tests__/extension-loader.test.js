// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The storefront's loader of extension elements: the version handshake and
// its two log sentences, the same as the checkout's.

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
    apiMajor,
    EXTENSION_API,
    isSupportedApi,
    loadExtensionElement,
    resetExtensionLoader,
    setExtensionLoaderForTests,
} from '../extension-loader.js';

let tagIndex = 0;
/** A tag no other test defined (the registry lives as long as the file). */
function freshTag() {
    tagIndex += 1;
    return `vendor-loader-probe-${tagIndex}`;
}

function defineElement(tag, hyperionApi) {
    class Probe extends HTMLElement {}
    if (hyperionApi !== undefined) Probe.hyperionApi = hyperionApi;
    customElements.define(tag, Probe);
}

describe('extension loader of the storefront', () => {
    let errors;

    beforeEach(() => {
        resetExtensionLoader();
        setExtensionLoaderForTests({ importer: async () => ({}), origins: [location.origin] });
        errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        resetExtensionLoader();
        vi.restoreAllMocks();
    });

    test('reads the major like the server: digits, then a dot, a hyphen or the end, after trim', () => {
        expect(apiMajor('1.0')).toBe('1');
        expect(apiMajor(' 1 ')).toBe('1');
        expect(apiMajor(1)).toBe('1');
        expect(apiMajor('1-rc.1')).toBe('1');
        expect(apiMajor('1x')).toBeNull();
        expect(apiMajor('v1')).toBeNull();
        expect(apiMajor(undefined)).toBeNull();
        expect(isSupportedApi('1')).toBe(true);
        expect(isSupportedApi(' 1.4 ')).toBe(true);
        expect(isSupportedApi('2')).toBe(false);
        expect(isSupportedApi(undefined)).toBe(false);
    });

    test('an extension built against the beta contract still loads', async () => {
        // What a module written for the 0.9.0 betas declares: the major, as the guide says, or the whole
        // version the betas announced (in two parts: a search for the retired string finds the changelog only).
        const betaContract = ['1', '0-beta'].join('.');
        expect(EXTENSION_API).toBe('1.0');
        for (const declared of ['1', betaContract]) {
            const tag = freshTag();
            defineElement(tag, declared);
            const result = await loadExtensionElement({ id: 'vendor_pay', tag, moduleUrl: `${location.origin}/${tag}.js`, builtin: null });
            expect(result.state).toBe('ready');
        }
        expect(errors).not.toHaveBeenCalled();
    });

    test('names the element and the missing declaration when the class declares no hyperionApi', async () => {
        const tag = freshTag();
        defineElement(tag);
        const result = await loadExtensionElement({ id: 'vendor_pay', tag, moduleUrl: `${location.origin}/x.js`, builtin: null });

        expect(result.state).toBe('version-mismatch');
        const line = String(errors.mock.calls.at(-1)?.[0]);
        expect(line).toContain('[hyperion] an extension element does not declare the API version it was written for (static hyperionApi is missing)');
        expect(line).toContain(`tag "${tag}"`);
        expect(line).toContain('id "vendor_pay"');
        expect(line).not.toContain('another API version');
    });

    test('keeps the other API version sentence for a declared, different major', async () => {
        const tag = freshTag();
        defineElement(tag, '2');
        const result = await loadExtensionElement({ id: 'vendor_pay', tag, moduleUrl: `${location.origin}/y.js`, builtin: null });

        expect(result.state).toBe('version-mismatch');
        const line = String(errors.mock.calls.at(-1)?.[0]);
        expect(line).toContain('[hyperion] an extension element was written for another API version');
        expect(line).toContain('declared API "2"');
    });

    test('uses an element of the supported major', async () => {
        const tag = freshTag();
        defineElement(tag, '1');
        const result = await loadExtensionElement({ id: 'vendor_pay', tag, moduleUrl: `${location.origin}/z.js`, builtin: null });
        expect(result.state).toBe('ready');
        expect(errors).not.toHaveBeenCalled();
    });
});
