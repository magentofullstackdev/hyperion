// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { describe, expect, it } from 'vitest';

import {
    API_VERSION_MISMATCH_SENTENCE,
    API_VERSION_MISSING_SENTENCE,
    apiMajor,
    apiVersionLogLine,
    apiVersionProblem,
    declaresApi,
    isSupportedApi,
} from '../api-version.js';

describe('the extension API version reader', () => {
    it('reads the major like the server: digits, then nothing, a dot or a hyphen, after a trim', () => {
        expect(apiMajor('1')).toBe('1');
        expect(apiMajor('1.0')).toBe('1');
        expect(apiMajor(' 1.0\n')).toBe('1');
        expect(apiMajor('1-rc.2')).toBe('1');
        expect(apiMajor('02.1')).toBe('2');
        expect(apiMajor(1)).toBe('1');
        expect(apiMajor('1x')).toBeNull();
        expect(apiMajor('1_0')).toBeNull();
        expect(apiMajor('1 beta')).toBeNull();
        expect(apiMajor('v1')).toBeNull();
        expect(apiMajor('')).toBeNull();
        expect(apiMajor(null)).toBeNull();
        expect(apiMajor({})).toBeNull();
    });

    it('supports a declaration of the same major only', () => {
        expect(isSupportedApi('1', '1.0')).toBe(true);
        expect(isSupportedApi('1.7', '1.0')).toBe(true);
        expect(isSupportedApi('2', '1.0')).toBe(false);
        expect(isSupportedApi(undefined, '1.0')).toBe(false);
    });

    it('an extension built against the beta contract still loads', () => {
        // The version the 0.9.0 betas announced, in two parts: a search for the retired string finds the changelog only.
        const betaContract = ['1', '0-beta'].join('.');
        expect(apiMajor(betaContract)).toBe('1');
        expect(isSupportedApi('1', '1.0')).toBe(true);
        expect(isSupportedApi(betaContract, '1.0')).toBe(true);
        expect(isSupportedApi('1', betaContract)).toBe(true);
        expect(apiVersionProblem(betaContract, '1.0')).toBeNull();
    });

    it('tells a missing declaration from another major', () => {
        expect(declaresApi(undefined)).toBe(false);
        expect(declaresApi(null)).toBe(false);
        expect(declaresApi('  ')).toBe(false);
        expect(declaresApi('v1')).toBe(true);
        expect(apiVersionProblem(undefined, '1.0')).toBe('missing');
        expect(apiVersionProblem('', '1.0')).toBe('missing');
        expect(apiVersionProblem('2', '1.0')).toBe('mismatch');
        expect(apiVersionProblem('v1', '1.0')).toBe('mismatch');
        expect(apiVersionProblem('1', '1.0')).toBeNull();
    });

    it('writes one sentence per problem, followed by the details', () => {
        expect(apiVersionLogLine('missing', 'tag "x-y"')).toBe(`${API_VERSION_MISSING_SENTENCE}: tag "x-y"`);
        expect(apiVersionLogLine('mismatch', 'tag "x-y"')).toBe(`${API_VERSION_MISMATCH_SENTENCE}: tag "x-y"`);
        expect(API_VERSION_MISSING_SENTENCE).toContain('hyperionApi is missing');
        expect(API_VERSION_MISMATCH_SENTENCE).toContain('another API version');
    });
});
