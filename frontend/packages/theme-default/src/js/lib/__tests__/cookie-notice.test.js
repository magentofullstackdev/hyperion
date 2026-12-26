// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// cookie-notice -- consent cookie shaped exactly like Magento_Cookie writes it,
// and a Decline answer kept for the browser session.

import { describe, test, expect, afterEach, beforeEach, vi } from 'vitest';
import {
    DECLINED_COOKIE_NAME,
    initCookieNotice,
    mergeConsentValue,
    readCookie,
    withdrawConsentValue,
    writeConsentCookie,
} from '../cookie-notice.js';

const NAME = 'user_allowed_save_cookie';

// An expiry in the past removes a cookie in every engine (`max-age=0` can
// survive the current millisecond in happy-dom).
const EXPIRED = '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';

function clearConsentCookie() {
    document.cookie = NAME + EXPIRED;
    document.cookie = DECLINED_COOKIE_NAME + EXPIRED;
}

// Every string written to `document.cookie` while the returned list is in use.
function recordCookieWrites() {
    let proto = Object.getPrototypeOf(document);
    let descriptor = null;
    while (proto && !descriptor) {
        descriptor = Object.getOwnPropertyDescriptor(proto, 'cookie') ?? null;
        proto = Object.getPrototypeOf(proto);
    }
    const writes = [];
    Object.defineProperty(document, 'cookie', {
        configurable: true,
        get: () => descriptor.get.call(document),
        set: (value) => {
            writes.push(value);
            descriptor.set.call(document, value);
        },
    });
    return { writes, restore: () => delete document.cookie };
}

function renderNotice() {
    document.body.innerHTML = `
        <div data-hyperion-cookie-notice hidden
             data-cookie-name="${NAME}"
             data-cookie-value='{"1":1}'
             data-cookie-lifetime="31536000"
             data-no-cookies-url="https://shop.test/cookie/index/noCookies/">
            <button type="button" data-hyperion-cookie-decline>Decline</button>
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

    test('declining writes a session cookie and not the consent cookie, hides the notice and announces it', () => {
        const notice = renderNotice();
        initCookieNotice();
        const consent = vi.fn();
        document.addEventListener('hyperion:cookie-consent', consent);
        const recorder = recordCookieWrites();
        try {
            notice.querySelector('[data-hyperion-cookie-decline]').click();
        } finally {
            recorder.restore();
            document.removeEventListener('hyperion:cookie-consent', consent);
        }
        expect(readCookie(DECLINED_COOKIE_NAME)).toBe('1');
        expect(readCookie(NAME)).toBeNull();
        expect(recorder.writes).toHaveLength(1);
        const written = recorder.writes[0];
        expect(written.startsWith(DECLINED_COOKIE_NAME + '=1;')).toBe(true);
        expect(written).toContain('; path=/');
        expect(written).toContain('; samesite=lax');
        expect(written).not.toMatch(/expires=|max-age=/i);
        expect(notice.hidden).toBe(true);
        expect(consent).toHaveBeenCalledTimes(1);
        expect(consent.mock.calls[0][0].detail).toEqual({ granted: false });
    });

    test('declining never sends the shopper to the cookies required page', () => {
        const notice = renderNotice();
        initCookieNotice();
        const before = window.location.href;
        notice.querySelector('[data-hyperion-cookie-decline]').click();
        expect(window.location.href).toBe(before);
    });

    describe('in a browser that refuses cookies', () => {
        let navigate;

        beforeEach(() => {
            Object.defineProperty(document, 'cookie', { configurable: true, get: () => '', set: () => {} });
            navigate = vi.spyOn(window.location, 'href', 'set').mockImplementation(() => {});
        });
        afterEach(() => delete document.cookie);

        const allowWith = (url) => {
            const notice = renderNotice();
            notice.setAttribute('data-no-cookies-url', url);
            initCookieNotice();
            notice.querySelector('[data-hyperion-cookie-allow]').click();
        };

        test('Allow sends the shopper to the cookies required page of this origin', () => {
            allowWith(`${window.location.origin}/cookie/index/noCookies/`);
            expect(navigate).toHaveBeenCalledWith(`${window.location.origin}/cookie/index/noCookies/`);
        });

        test('a path is resolved against the page', () => {
            allowWith('/cookie/index/noCookies/');
            expect(navigate).toHaveBeenCalledWith(`${window.location.origin}/cookie/index/noCookies/`);
        });

        test.each([
            ['another origin', 'https://elsewhere.test/cookie/index/noCookies/'],
            ['a protocol relative address', '//elsewhere.test/cookie/index/noCookies/'],
            ['a script address', 'javascript:void(0)'],
            ['a script address in another case', ' JavaScript:void(0)'],
            ['a data address', 'data:text/html,cookies'],
            ['an address that does not parse', 'https://'],
        ])('%s in the attribute is never followed', (_title, url) => {
            allowWith(url);
            expect(navigate).not.toHaveBeenCalled();
        });
    });

    test('the declined cookie keeps the notice closed on the next start, and without it the notice shows again', () => {
        let notice = renderNotice();
        initCookieNotice();
        notice.querySelector('[data-hyperion-cookie-decline]').click();

        notice = renderNotice();
        expect(initCookieNotice()).toBe(false);
        expect(notice.hidden).toBe(true);

        document.cookie = DECLINED_COOKIE_NAME + EXPIRED;
        notice = renderNotice();
        expect(initCookieNotice()).toBe(true);
        expect(notice.hidden).toBe(false);
    });

    test('a declined cookie with another value does not keep the notice closed', () => {
        document.cookie = DECLINED_COOKIE_NAME + '=0; path=/';
        const notice = renderNotice();
        expect(initCookieNotice()).toBe(true);
        expect(notice.hidden).toBe(false);
    });

    test('accepting after an earlier decline (another tab of the session) removes the declined cookie', () => {
        const notice = renderNotice();
        initCookieNotice();
        document.cookie = DECLINED_COOKIE_NAME + '=1; path=/';
        notice.querySelector('[data-hyperion-cookie-allow]').click();
        expect(readCookie(NAME)).toBe('{"1":1}');
        expect(readCookie(DECLINED_COOKIE_NAME)).toBeNull();
    });

    test('Decline after an earlier accept in another tab withdraws the consent of this website before it is announced', () => {
        const notice = renderNotice();
        initCookieNotice();
        // Another tab of the same browser answered Allow Cookies after this page loaded.
        writeConsentCookie(NAME, { 1: 1 }, 3600);
        const seen = [];
        const consent = (event) => seen.push({ detail: event.detail, stored: readCookie(NAME) });
        document.addEventListener('hyperion:cookie-consent', consent);
        try {
            notice.querySelector('[data-hyperion-cookie-decline]').click();
        } finally {
            document.removeEventListener('hyperion:cookie-consent', consent);
        }
        expect(seen).toEqual([{ detail: { granted: false }, stored: null }]);
        expect(readCookie(NAME)).toBeNull();
        expect(document.cookie).not.toContain(NAME + '=');
        expect(readCookie(DECLINED_COOKIE_NAME)).toBe('1');
        expect(notice.hidden).toBe(true);
    });

    test('Decline keeps the consent other websites of the domain hold, written back like Allow Cookies writes it', () => {
        const notice = renderNotice();
        initCookieNotice();
        writeConsentCookie(NAME, { 1: 1, 2: 1 }, 3600);
        const recorder = recordCookieWrites();
        try {
            notice.querySelector('[data-hyperion-cookie-decline]').click();
        } finally {
            recorder.restore();
        }
        expect(readCookie(NAME)).toBe('{"2":1}');
        const rewrite = recorder.writes.find((value) => value.startsWith(NAME + '='));
        expect(rewrite).toBeDefined();
        expect(rewrite).toMatch(/; expires=[^;]+; path=\/; samesite=lax$/);
        expect(new Date(/expires=([^;]+)/.exec(rewrite)[1]).getTime()).toBeGreaterThan(Date.now() + 31535000 * 1000);
        expect(readCookie(DECLINED_COOKIE_NAME)).toBe('1');
    });

    test('Decline expires a consent cookie that does not parse', () => {
        const notice = renderNotice();
        initCookieNotice();
        document.cookie = NAME + '=not-json; path=/';
        notice.querySelector('[data-hyperion-cookie-decline]').click();
        expect(readCookie(NAME)).toBeNull();
        expect(readCookie(DECLINED_COOKIE_NAME)).toBe('1');
    });

    test('withdrawConsentValue removes the ids the page carries and gives null when nothing is left to keep', () => {
        expect(withdrawConsentValue('{"1":1,"2":1}', '{"1":1}')).toEqual({ 2: 1 });
        expect(withdrawConsentValue('{"1":1}', '{"1":1}')).toBeNull();
        expect(withdrawConsentValue('garbage', '{"1":1}')).toBeNull();
        expect(withdrawConsentValue('[1]', '{"1":1}')).toBeNull();
        // Without the ids of this website the refusal covers the whole cookie.
        expect(withdrawConsentValue('{"2":1}', 'garbage')).toBeNull();
        expect(withdrawConsentValue('{"2":1}', '{}')).toBeNull();
    });

    test('each button is bound once when the notice is started twice', () => {
        const notice = renderNotice();
        initCookieNotice();
        initCookieNotice();
        const consent = vi.fn();
        document.addEventListener('hyperion:cookie-consent', consent);
        const recorder = recordCookieWrites();
        try {
            notice.querySelector('[data-hyperion-cookie-decline]').click();
        } finally {
            recorder.restore();
        }
        expect(recorder.writes).toHaveLength(1);
        expect(consent).toHaveBeenCalledTimes(1);

        document.cookie = DECLINED_COOKIE_NAME + EXPIRED;
        const again = renderNotice();
        initCookieNotice();
        initCookieNotice();
        consent.mockClear();
        again.querySelector('[data-hyperion-cookie-allow]').click();
        document.removeEventListener('hyperion:cookie-consent', consent);
        expect(consent).toHaveBeenCalledTimes(1);
        expect(again.querySelector('[data-hyperion-cookie-allow]').hasAttribute('data-hyperion-cookie-bound')).toBe(true);
        expect(again.querySelector('[data-hyperion-cookie-decline]').hasAttribute('data-hyperion-cookie-bound')).toBe(true);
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
            <main><a id="contentarea" tabindex="-1"></a><h1 id="title">Gear</h1><button type="button" id="buy">Buy</button></main>
            <div data-hyperion-cookie-notice hidden data-cookie-name="${NAME}" data-cookie-value='{"1":1}' data-cookie-lifetime="3600">
                <a href="/privacy" id="learn">Learn more</a>
                <button type="button" data-hyperion-cookie-decline>Decline</button>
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

    test('after Allow Cookies with nothing focused before, the focus goes to the page heading', () => {
        const notice = renderPage();
        initCookieNotice();
        const allow = notice.querySelector('[data-hyperion-cookie-allow]');
        allow.focus();
        allow.click();
        expect(document.activeElement).toBe(document.getElementById('title'));
    });

    test('showing the notice moves no focus', () => {
        renderPage();
        const buy = document.getElementById('buy');
        buy.focus();
        initCookieNotice();
        expect(document.activeElement).toBe(buy);
    });

    test('after Decline the focus returns to the element that had it before the notice', () => {
        const notice = renderPage();
        initCookieNotice();
        const buy = document.getElementById('buy');
        const decline = notice.querySelector('[data-hyperion-cookie-decline]');
        buy.focus();
        decline.focus();
        decline.click();
        expect(notice.hidden).toBe(true);
        expect(document.activeElement).toBe(buy);
    });

    test('after Decline with nothing focused before, the focus goes to the page heading', () => {
        const notice = renderPage();
        initCookieNotice();
        const decline = notice.querySelector('[data-hyperion-cookie-decline]');
        decline.focus();
        decline.click();
        expect(document.activeElement).toBe(document.getElementById('title'));
        expect(document.activeElement).not.toBe(document.body);
    });

    test('Decline gives back the room the notice took', () => {
        const notice = renderPage();
        initCookieNotice();
        const root = document.documentElement;
        expect(root.style.paddingBottom).toBe('160px');
        notice.querySelector('[data-hyperion-cookie-decline]').click();
        expect(root.style.scrollPaddingBottom).toBe('');
        expect(root.style.paddingBottom).toBe('');
    });

    /** A page whose first controls come before the skip link, then the notice. */
    function renderPageWith(before) {
        document.body.innerHTML = `${before}
            <div data-hyperion-cookie-notice hidden data-cookie-name="${NAME}" data-cookie-value='{"1":1}' data-cookie-lifetime="3600">
                <button type="button" data-hyperion-cookie-decline>Decline</button>
                <button type="button" data-hyperion-cookie-allow>Allow Cookies</button>
            </div>`;
        return document.querySelector('[data-hyperion-cookie-notice]');
    }

    /** Answers the notice with the focus on the button, as Enter or Space does. */
    function answerWithKeyboard(notice, which) {
        const button = notice.querySelector(`[data-hyperion-cookie-${which}]`);
        button.focus();
        button.click();
    }

    test('after a keyboard answer the focus passes over a control of a closed dialog and goes to the next visible link', () => {
        const notice = renderPageWith(`
            <dialog id="quick"><button type="button" id="quick-close">Close</button></dialog>
            <a href="/sale" id="sale">Sale</a>`);
        initCookieNotice();
        answerWithKeyboard(notice, 'decline');
        expect(notice.hidden).toBe(true);
        expect(document.activeElement).toBe(document.getElementById('sale'));
    });

    test('after a keyboard answer the focus passes over the content of a closed disclosure, a hidden control and a control that is not rendered', () => {
        const notice = renderPageWith(`
            <details><summary id="more">More</summary><a href="/inside" id="inside">Inside</a></details>
            <div hidden><a href="/hidden" id="hidden-link">Hidden</a></div>
            <a href="/unrendered" id="unrendered">Not rendered</a>
            <a href="/account" id="account">Account</a>`);
        // No layout here: the engine's answer for an element that has no box.
        document.getElementById('unrendered').checkVisibility = () => false;
        initCookieNotice();
        answerWithKeyboard(notice, 'allow');
        expect(document.activeElement).toBe(document.getElementById('account'));
    });

    test('a control that does not take the focus is passed over and the walk goes on', () => {
        const notice = renderPageWith(`
            <button type="button" id="refuses">Refuses</button>
            <a href="/sale" id="sale">Sale</a>`);
        // A browser leaves the focus where it is for an element it cannot focus.
        document.getElementById('refuses').focus = () => {};
        initCookieNotice();
        answerWithKeyboard(notice, 'allow');
        expect(document.activeElement).toBe(document.getElementById('sale'));
    });

    test('without a page heading, the skip link after a closed dialog still hands the focus to a target with text', () => {
        const notice = renderPageWith(`
            <dialog><button type="button">Close</button></dialog>
            <a href="#contentarea" id="skip">Skip to Content</a>
            <main><div id="contentarea"><p>Welcome</p></div><button type="button" id="buy">Buy</button></main>`);
        initCookieNotice();
        answerWithKeyboard(notice, 'decline');
        const target = document.getElementById('contentarea');
        expect(document.activeElement).toBe(target);
        expect(target.getAttribute('tabindex')).toBe('-1');
    });

    test('closing the notice never scrolls: every focus call carries preventScroll', () => {
        const notice = renderPageWith(`
            <dialog><button type="button">Close</button></dialog>
            <button type="button" id="refuses">Refuses</button>
            <a href="#contentarea" id="skip">Skip to Content</a>
            <main><section id="contentarea" aria-label="Main content" tabindex="-1"></section></main>`);
        document.getElementById('refuses').focus = () => {};
        initCookieNotice();
        const decline = notice.querySelector('[data-hyperion-cookie-decline]');
        decline.focus();
        const focus = vi.spyOn(HTMLElement.prototype, 'focus');
        decline.click();
        expect(document.activeElement).toBe(document.getElementById('contentarea'));
        expect(focus.mock.calls.length).toBeGreaterThan(0);
        for (const call of focus.mock.calls) expect(call[0]).toEqual({ preventScroll: true });
    });

    test('the element focused before the notice gets the focus back without scrolling', () => {
        const notice = renderPageWith('<button type="button" id="buy">Buy</button>');
        initCookieNotice();
        const buy = document.getElementById('buy');
        buy.focus();
        const focus = vi.spyOn(HTMLElement.prototype, 'focus');
        answerWithKeyboard(notice, 'allow');
        expect(document.activeElement).toBe(buy);
        expect(focus.mock.calls.at(-1)[0]).toEqual({ preventScroll: true });
    });

    test('with nothing on the page that takes the focus, the answer still closes the notice without an error', () => {
        const notice = renderPageWith(`
            <dialog><button type="button">Close</button></dialog>
            <div inert><a href="/inert">Inert</a></div>`);
        initCookieNotice();
        expect(() => answerWithKeyboard(notice, 'decline')).not.toThrow();
        expect(notice.hidden).toBe(true);
        expect(readCookie(DECLINED_COOKIE_NAME)).toBe('1');
    });

    test('after a keyboard answer the page heading gets the focus, with tabindex -1 and without scrolling', () => {
        const notice = renderPageWith(`
            <dialog><button type="button">Close</button></dialog>
            <a href="#contentarea" id="skip">Skip to Content</a>
            <header><a href="/" id="logo">Home</a></header>
            <main><a id="contentarea" tabindex="-1"></a><h1 id="title">Gear</h1><a href="/sale" id="sale">Sale</a></main>`);
        initCookieNotice();
        const decline = notice.querySelector('[data-hyperion-cookie-decline]');
        decline.focus();
        const focus = vi.spyOn(HTMLElement.prototype, 'focus');
        decline.click();
        const heading = document.getElementById('title');
        expect(document.activeElement).toBe(heading);
        expect(heading.getAttribute('tabindex')).toBe('-1');
        expect(focus.mock.calls.length).toBeGreaterThan(0);
        for (const call of focus.mock.calls) expect(call[0]).toEqual({ preventScroll: true });
    });

    test('a visually hidden page heading still gets the focus', () => {
        const notice = renderPageWith(`
            <a href="#contentarea" id="skip">Skip to Content</a>
            <main><a id="contentarea" tabindex="-1"></a><h1 id="title" class="sr-only">Home Page</h1><a href="/sale" id="sale">Sale</a></main>`);
        const heading = document.getElementById('title');
        // Rendered as a 1 px box: hidden from sight, not from the page.
        heading.checkVisibility = () => true;
        heading.getBoundingClientRect = () => ({ top: 0, bottom: 1, left: 0, right: 1, width: 1, height: 1 });
        initCookieNotice();
        answerWithKeyboard(notice, 'allow');
        expect(document.activeElement).toBe(heading);
    });

    test('the heading of the main content wins over a heading outside it, and a heading that is not rendered is passed over', () => {
        const notice = renderPageWith(`
            <header><h1 id="brand">Store</h1></header>
            <main><h1 id="gone">Old title</h1><h1 id="title">Gear</h1></main>`);
        document.getElementById('gone').checkVisibility = () => false;
        initCookieNotice();
        answerWithKeyboard(notice, 'decline');
        expect(document.activeElement).toBe(document.getElementById('title'));
    });

    test('a heading that already has a tabindex keeps it', () => {
        const notice = renderPageWith('<main><h1 id="title" tabindex="0">Gear</h1></main>');
        initCookieNotice();
        answerWithKeyboard(notice, 'allow');
        const heading = document.getElementById('title');
        expect(document.activeElement).toBe(heading);
        expect(heading.getAttribute('tabindex')).toBe('0');
    });

    test('without a page heading the walk passes over an in-page link whose target is an empty anchor', () => {
        const notice = renderPageWith(`
            <dialog><button type="button">Close</button></dialog>
            <a href="#contentarea" id="skip">Skip to Content</a>
            <main><a id="contentarea" tabindex="-1"></a><a href="/sale" id="sale">Sale</a></main>`);
        initCookieNotice();
        answerWithKeyboard(notice, 'decline');
        expect(document.activeElement).toBe(document.getElementById('sale'));
    });

    test('the element focused before the notice wins over the page heading', () => {
        const notice = renderPageWith(`
            <main><h1 id="title">Gear</h1><button type="button" id="buy">Buy</button></main>`);
        initCookieNotice();
        const buy = document.getElementById('buy');
        buy.focus();
        answerWithKeyboard(notice, 'decline');
        expect(document.activeElement).toBe(buy);
        expect(document.getElementById('title').hasAttribute('tabindex')).toBe(false);
    });

    test('a pointer answer, with the focus outside the notice, moves no focus', () => {
        const notice = renderPageWith(`
            <main><h1 id="title">Gear</h1></main>
            <a href="/sale" id="sale">Sale</a>
            <button type="button" id="buy">Buy</button>`);
        initCookieNotice();
        const buy = document.getElementById('buy');
        buy.focus();
        notice.querySelector('[data-hyperion-cookie-allow]').click();
        expect(document.activeElement).toBe(buy);
    });

    test('when the notice itself changes height, the observer measures it again', () => {
        const observers = [];
        vi.stubGlobal('ResizeObserver', class {
            constructor(callback) {
                this.callback = callback;
                this.targets = [];
                observers.push(this);
            }

            observe(target) {
                this.targets.push(target);
            }

            disconnect() {
                this.targets = [];
            }
        });
        try {
            const notice = renderPage();
            initCookieNotice();
            const root = document.documentElement;
            expect(observers).toHaveLength(1);
            expect(observers[0].targets).toEqual([notice]);
            // The two buttons wrap onto two rows: the notice grows with no window resize.
            notice.getBoundingClientRect = () => ({ top: 572, bottom: 800, left: 0, right: 360, width: 360, height: 228 });
            observers[0].callback([]);
            expect(root.style.scrollPaddingBottom).toBe('228px');
            expect(root.style.paddingBottom).toBe('228px');
            notice.querySelector('[data-hyperion-cookie-allow]').click();
            expect(observers[0].targets).toEqual([]);
            expect(root.style.paddingBottom).toBe('');
        } finally {
            vi.unstubAllGlobals();
        }
    });
});

describe('cookie-notice: a page restored from the back / forward cache or activated after a prerender', () => {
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
            <main><h1 id="title">Gear</h1><button type="button" id="buy">Buy</button></main>
            <div data-hyperion-cookie-notice hidden data-cookie-name="${NAME}" data-cookie-value='{"1":1}' data-cookie-lifetime="3600">
                <a href="/privacy" id="learn">Learn more</a>
                <button type="button" data-hyperion-cookie-decline>Decline</button>
                <button type="button" data-hyperion-cookie-allow>Allow Cookies</button>
            </div>`;
        const notice = document.querySelector('[data-hyperion-cookie-notice]');
        notice.getBoundingClientRect = () => ({ top: 640, bottom: 800, left: 0, right: 360, width: 360, height: 160 });
        return notice;
    }

    function pageshow(persisted) {
        const event = new Event('pageshow');
        Object.defineProperty(event, 'persisted', { value: persisted });
        window.dispatchEvent(event);
    }

    function activate() {
        document.dispatchEvent(new Event('prerenderingchange'));
    }

    /** The two ways a page is shown again with the notice it decided earlier. */
    const RETURNS = {
        'a restore from the back / forward cache': () => pageshow(true),
        'the activation of a prerendered page': activate,
    };

    /** Runs `fn` and gives the `hyperion:cookie-consent` events it dispatched. */
    function consentEventsOf(fn) {
        const consent = vi.fn();
        document.addEventListener('hyperion:cookie-consent', consent);
        try {
            fn();
        } finally {
            document.removeEventListener('hyperion:cookie-consent', consent);
        }
        return consent.mock.calls;
    }

    /** The answer another page gave while this one sat in the cache. */
    const ANSWERS = {
        'Allow Cookies': () => writeConsentCookie(NAME, { 1: 1 }, 3600),
        Decline: () => {
            document.cookie = DECLINED_COOKIE_NAME + '=1; path=/';
        },
    };

    for (const [answer, give] of Object.entries(ANSWERS)) {
        test(`a notice answered with ${answer} in another page is hidden on restore, with no focus moved`, () => {
            const notice = renderPage();
            expect(initCookieNotice()).toBe(true);
            const buy = document.getElementById('buy');
            buy.focus();
            give();
            const focus = vi.spyOn(HTMLElement.prototype, 'focus');
            pageshow(true);
            expect(notice.hidden).toBe(true);
            expect(document.documentElement.style.paddingBottom).toBe('');
            expect(document.documentElement.style.scrollPaddingBottom).toBe('');
            expect(document.activeElement).toBe(buy);
            expect(focus).not.toHaveBeenCalled();
        });
    }

    for (const [answer, give] of Object.entries(ANSWERS)) {
        test(`a notice answered with ${answer} in another page during a prerender is hidden at activation, with no focus moved`, () => {
            const notice = renderPage();
            expect(initCookieNotice()).toBe(true);
            const buy = document.getElementById('buy');
            buy.focus();
            give();
            const focus = vi.spyOn(HTMLElement.prototype, 'focus');
            activate();
            expect(notice.hidden).toBe(true);
            expect(document.documentElement.style.paddingBottom).toBe('');
            expect(document.documentElement.style.scrollPaddingBottom).toBe('');
            expect(document.activeElement).toBe(buy);
            expect(focus).not.toHaveBeenCalled();
        });
    }

    for (const [moment, showAgain] of Object.entries(RETURNS)) {
        test(`an Allow given in another page is announced once at ${moment}, with the stored value`, () => {
            const notice = renderPage();
            initCookieNotice();
            writeConsentCookie(NAME, { 1: 1, 2: 1 }, 3600);
            let hiddenAtEvent = null;
            document.addEventListener('hyperion:cookie-consent', () => { hiddenAtEvent = notice.hidden; }, { once: true });
            const calls = consentEventsOf(() => {
                showAgain();
                showAgain();
            });
            expect(calls.map(([event]) => event.detail)).toEqual([{ 1: 1, 2: 1 }]);
            expect(hiddenAtEvent).toBe(true);
        });

        test(`a consent of another website, or one that does not parse, is not announced at ${moment}`, () => {
            for (const value of [encodeURIComponent('{"2":1}'), 'broken']) {
                const notice = renderPage();
                clearConsentCookie();
                initCookieNotice();
                document.cookie = `${NAME}=${value}; path=/`;
                expect(consentEventsOf(showAgain)).toHaveLength(0);
                expect(notice.hidden).toBe(true);
            }
        });

        test(`a consent given on this page is not announced again at ${moment}`, () => {
            const notice = renderPage();
            initCookieNotice();
            expect(consentEventsOf(() => notice.querySelector('[data-hyperion-cookie-allow]').click())).toHaveLength(1);
            expect(consentEventsOf(showAgain)).toHaveLength(0);
        });

        test(`a consent the page started with is not announced at ${moment}`, () => {
            ANSWERS['Allow Cookies']();
            renderPage();
            expect(initCookieNotice()).toBe(false);
            expect(consentEventsOf(showAgain)).toHaveLength(0);
        });

        test(`the focus inside a notice answered elsewhere goes to the page heading at ${moment}, without scrolling and with no event`, () => {
            const notice = renderPage();
            initCookieNotice();
            const learn = document.getElementById('learn');
            learn.focus();
            ANSWERS.Decline();
            const focus = vi.spyOn(HTMLElement.prototype, 'focus');
            expect(consentEventsOf(showAgain)).toHaveLength(0);
            expect(notice.hidden).toBe(true);
            const heading = document.getElementById('title');
            expect(document.activeElement).toBe(heading);
            expect(heading.getAttribute('tabindex')).toBe('-1');
            expect(focus.mock.calls.length).toBeGreaterThan(0);
            for (const call of focus.mock.calls) expect(call[0]).toEqual({ preventScroll: true });
        });

        test(`at ${moment} the focus inside a notice answered elsewhere goes back to the element that had it before the notice`, () => {
            const notice = renderPage();
            initCookieNotice();
            const buy = document.getElementById('buy');
            buy.focus();
            notice.querySelector('[data-hyperion-cookie-allow]').focus();
            ANSWERS['Allow Cookies']();
            showAgain();
            expect(notice.hidden).toBe(true);
            expect(document.activeElement).toBe(buy);
            expect(document.getElementById('title').hasAttribute('tabindex')).toBe(false);
        });

        test(`a notice still unanswered stays at ${moment}, with its room and the focus inside it`, () => {
            const notice = renderPage();
            initCookieNotice();
            const learn = document.getElementById('learn');
            learn.focus();
            expect(consentEventsOf(showAgain)).toHaveLength(0);
            expect(notice.hidden).toBe(false);
            expect(document.documentElement.style.paddingBottom).toBe('160px');
            expect(document.activeElement).toBe(learn);
        });
    }

    test('a page shown again without the cache is left alone', () => {
        const notice = renderPage();
        initCookieNotice();
        ANSWERS.Decline();
        pageshow(false);
        expect(notice.hidden).toBe(false);
        expect(document.documentElement.style.paddingBottom).toBe('160px');
    });

    test('the restore and activation listeners are installed once per document', async () => {
        vi.resetModules();
        // Recorded, not added: the listeners of this second module instance must not outlive the test.
        const onWindow = vi.spyOn(window, 'addEventListener').mockImplementation(() => {});
        const onDocument = vi.spyOn(document, 'addEventListener').mockImplementation(() => {});
        const fresh = await import('../cookie-notice.js');
        renderPage();
        fresh.initCookieNotice();
        renderPage();
        fresh.initCookieNotice();
        expect(onWindow.mock.calls.filter(([type]) => type === 'pageshow')).toHaveLength(1);
        expect(onDocument.mock.calls.filter(([type]) => type === 'prerenderingchange')).toHaveLength(1);
    });

    test('no listener is installed when the notice is already answered at start', async () => {
        vi.resetModules();
        const onWindow = vi.spyOn(window, 'addEventListener').mockImplementation(() => {});
        const onDocument = vi.spyOn(document, 'addEventListener').mockImplementation(() => {});
        const fresh = await import('../cookie-notice.js');
        ANSWERS.Decline();
        renderPage();
        expect(fresh.initCookieNotice()).toBe(false);
        expect(onWindow.mock.calls.filter(([type]) => type === 'pageshow')).toHaveLength(0);
        expect(onDocument.mock.calls.filter(([type]) => type === 'prerenderingchange')).toHaveLength(0);
    });
});
