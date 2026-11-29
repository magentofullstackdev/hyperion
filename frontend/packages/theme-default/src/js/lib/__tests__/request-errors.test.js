// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The texts of a failed request, shared by the page toast and the quick add
// dialog, and the two answers the page treats apart.

import { beforeEach, describe, expect, it } from 'vitest';
import { errorPhrase, isToastRefusal, isUnselectedFullPage, readErrorPhrases, requestErrorText } from '../request-errors.js';

const PLACEHOLDER = `<div id="hyperion-notification" data-hyperion-notification
    data-error-generic="Generic failure."
    data-error-network="Network failure."
    data-error-status="Failed with %1."
    data-error-rate-limit="Wait %1 seconds." hidden></div>`;
const xhr = (status, headers = {}, responseText = '') => ({ status, responseText, getResponseHeader: (name) => headers[name] ?? null });

describe('request errors', () => {
    beforeEach(() => {
        document.body.innerHTML = PLACEHOLDER;
        readErrorPhrases(document);
    });

    it('keeps the phrases read at start when an answer swaps the placeholder for a toast without them', () => {
        document.body.innerHTML = '<div id="hyperion-notification" data-hyperion-notification></div>';
        expect(errorPhrase('errorGeneric')).toBe('Generic failure.');
        expect(errorPhrase('errorStatus', 503)).toBe('Failed with 503.');
        expect(errorPhrase('errorMissing')).toBe('');
    });

    it('names the wait of a 429, the status of other answers and the network without an answer', () => {
        expect(requestErrorText({ xhr: xhr(429, { 'Retry-After': '30' }) })).toBe('Wait 30 seconds.');
        expect(requestErrorText({ xhr: xhr(429) })).toBe('Failed with 429.');
        expect(requestErrorText({ xhr: xhr(429, { 'Retry-After': 'soon' }) })).toBe('Failed with 429.');
        expect(requestErrorText({ xhr: xhr(500) })).toBe('Failed with 500.');
        expect(requestErrorText({ xhr: xhr(0) })).toBe('Network failure.');
        expect(requestErrorText(undefined)).toBe('Network failure.');
    });

    it('tells a 422 that carries the toast markup', () => {
        expect(isToastRefusal(xhr(422, {}, '<div data-hyperion-notification></div>'))).toBe(true);
        expect(isToastRefusal(xhr(422, {}, 'Unprocessable'))).toBe(false);
        expect(isToastRefusal(xhr(500, {}, '<div data-hyperion-notification></div>'))).toBe(false);
        expect(isToastRefusal(undefined)).toBe(false);
    });

    it('tells a whole page answer that no select narrows', () => {
        const page = '  <!DOCTYPE html><html><body></body></html>';
        const form = document.createElement('form');
        expect(isUnselectedFullPage({ xhr: xhr(200, {}, page), requestConfig: { elt: form } })).toBe(true);
        expect(isUnselectedFullPage({ xhr: xhr(200, {}, '<html lang="en"></html>') })).toBe(true);
        expect(isUnselectedFullPage({ xhr: xhr(200, {}, page), select: '#main' })).toBe(false);
        form.setAttribute('hx-select', '#hyperion-notification');
        expect(isUnselectedFullPage({ xhr: xhr(200, {}, page), requestConfig: { elt: form } })).toBe(false);
        expect(isUnselectedFullPage({ xhr: xhr(200, {}, '<div>fragment</div>') })).toBe(false);
        expect(isUnselectedFullPage({ xhr: xhr(200) })).toBe(false);
    });
});
