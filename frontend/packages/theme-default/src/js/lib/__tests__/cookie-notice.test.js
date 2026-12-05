// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// cookie-notice -- consent cookie shaped exactly like Magento_Cookie writes it.

import { describe, test, expect, afterEach, beforeEach, vi } from 'vitest';
import {
    initCookieNotice,
    mergeConsentValue,
    readCookie,
    writeConsentCookie,
} from '../cookie-notice.js';

const NAME = 'user_allowed_save_cookie';

function clearConsentCookie() {
    document.cookie = NAME + '=; max-age=0; path=/';
}

function renderNotice() {
    document.body.innerHTML = `
        <div data-hyperion-cookie-notice hidden
             data-cookie-name="${NAME}"
             data-cookie-value='{"1":1}'
             data-cookie-lifetime="31536000"
             data-no-cookies-url="https://shop.test/cookie/index/noCookies/">
            <button type="button" data-hyperion-cookie-allow>Allow Cookies</button>
        </div>
    `;
    return document.querySelector('[data-hyperion-cookie-notice]');
}

describe('cookie-notice', () => {
    beforeEach(clearConsentCookie);
    afterEach(() => {
        clearConsentCookie();
        document.body.innerHTML = '';
        vi.restoreAllMocks();
    });

    test('writeConsentCookie stores the URL encoded JSON and readCookie decodes it', () => {
        writeConsentCookie(NAME, { 1: 1 }, 3600);
        expect(document.cookie).toContain(NAME + '=%7B%221%22%3A1%7D');
        expect(readCookie(NAME)).toBe('{"1":1}');
        expect(readCookie('missing')).toBeNull();
    });

    test('mergeConsentValue keeps previously accepted website ids', () => {
        expect(mergeConsentValue(null, '{"1":1}')).toEqual({ 1: 1 });
        expect(mergeConsentValue('{"2":1}', '{"1":1}')).toEqual({ 2: 1, 1: 1 });
        expect(mergeConsentValue('garbage', { 3: 1 })).toEqual({ 3: 1 });
        expect(mergeConsentValue('[1]', 'garbage')).toEqual({});
    });

    test('the notice shows when there is no consent cookie', () => {
        const notice = renderNotice();
        expect(initCookieNotice()).toBe(true);
        expect(notice.hidden).toBe(false);
    });

    test('the notice stays hidden when the cookie exists', () => {
        writeConsentCookie(NAME, { 1: 1 }, 3600);
        const notice = renderNotice();
        expect(initCookieNotice()).toBe(false);
        expect(notice.hidden).toBe(true);
    });

    test('accepting writes the cookie, hides the notice and announces it', () => {
        const notice = renderNotice();
        initCookieNotice();
        const consent = vi.fn();
        document.addEventListener('hyperion:cookie-consent', consent);
        notice.querySelector('[data-hyperion-cookie-allow]').click();
        expect(readCookie(NAME)).toBe('{"1":1}');
        expect(notice.hidden).toBe(true);
        expect(consent).toHaveBeenCalledTimes(1);
        expect(consent.mock.calls[0][0].detail).toEqual({ 1: 1 });
    });

    test('initCookieNotice is a no-op without the markup', () => {
        expect(initCookieNotice()).toBe(false);
    });
});

describe('cookie-notice: focus and the room it takes', () => {
    beforeEach(clearConsentCookie);
    afterEach(() => {
        clearConsentCookie();
        document.body.innerHTML = '';
        document.documentElement.style.scrollPaddingBottom = '';
        document.documentElement.style.paddingBottom = '';
        vi.restoreAllMocks();
    });

    function renderPage() {
        document.body.innerHTML = `
            <a href="#contentarea" id="skip">Skip to Content</a>
            <header><a href="/" id="logo">Home</a></header>
            <main><a id="contentarea" tabindex="-1"></a><button type="button" id="buy">Buy</button></main>
            <div data-hyperion-cookie-notice hidden data-cookie-name="${NAME}" data-cookie-value='{"1":1}' data-cookie-lifetime="3600">
                <a href="/privacy" id="learn">Learn more</a>
                <button type="button" data-hyperion-cookie-allow>Allow Cookies</button>
            </div>`;
        const notice = document.querySelector('[data-hyperion-cookie-notice]');
        notice.getBoundingClientRect = () => ({ top: 640, bottom: 800, left: 0, right: 360, width: 360, height: 160 });
        return notice;
    }

    test('while the notice shows, the page keeps a bottom scroll padding of its height, removed when it goes', () => {
        const notice = renderPage();
        initCookieNotice();
        const root = document.documentElement;
        expect(root.style.scrollPaddingBottom).toBe('160px');
        expect(root.style.paddingBottom).toBe('160px');
        // A taller notice (narrower window) is measured again.
        notice.getBoundingClientRect = () => ({ top: 600, bottom: 800, left: 0, right: 320, width: 320, height: 200 });
        window.dispatchEvent(new Event('resize'));
        expect(root.style.scrollPaddingBottom).toBe('200px');
        notice.querySelector('[data-hyperion-cookie-allow]').click();
        expect(root.style.scrollPaddingBottom).toBe('');
        expect(root.style.paddingBottom).toBe('');
    });

    test('after Allow Cookies the focus returns to the element that had it before the notice', () => {
        const notice = renderPage();
        initCookieNotice();
        const buy = document.getElementById('buy');
        const allow = notice.querySelector('[data-hyperion-cookie-allow]');
        buy.focus();
        allow.focus();
        allow.click();
        expect(document.activeElement).toBe(buy);
    });

    test('after Allow Cookies with nothing focused before, the focus goes to the skip link target', () => {
        const notice = renderPage();
        initCookieNotice();
        const allow = notice.querySelector('[data-hyperion-cookie-allow]');
        allow.focus();
        allow.click();
        expect(document.activeElement).toBe(document.getElementById('contentarea'));
    });
});
