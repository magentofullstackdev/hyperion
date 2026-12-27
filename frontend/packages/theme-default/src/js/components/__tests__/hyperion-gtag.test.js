// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';

// The activation helper, driven by the tests: a page is either active or
// prerendering until `activate()` runs the waiting callbacks.
const lifecycle = vi.hoisted(() => ({ prerendering: false, waiting: [] }));
vi.mock('../../lib/page-lifecycle.js', () => ({
    whenActivated: (fn) => {
        if (lifecycle.prerendering) lifecycle.waiting.push(fn);
        else fn();
    },
    hasSessionMarker: () => false,
}));
const activate = () => {
    lifecycle.prerendering = false;
    lifecycle.waiting.splice(0).forEach((fn) => fn());
};

import { initCookieNotice } from '../../lib/cookie-notice.js';
import '../hyperion-gtag.js';
import { mount } from './helpers.js';

const DENIED = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' };
const GRANTED = { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted' };

// The entries as plain values: `gtag()` pushes an arguments object, a container push a plain object.
const calls = () => (window.dataLayer || []).map((entry) => (Array.isArray(entry) || typeof entry.length === 'number' ? Array.from(entry) : entry));
const events = () => calls().filter((c) => Array.isArray(c) && c[0] === 'event');
const consentCalls = () => calls().filter((c) => Array.isArray(c) && c[0] === 'consent');
const escape = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const block = (name, payload) => `<span data-hyperion-gtag-event="${name}" data-hyperion-gtag-payload="${escape(JSON.stringify(payload))}" hidden></span>`;
const setConsentCookie = (value) => {
    document.cookie = 'user_allowed_save_cookie=' + encodeURIComponent(JSON.stringify(value)) + '; path=/';
};
const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
};

// Scripts the component appends are recorded, never inserted: no network attempt.
let appended;
const scripts = () => appended.filter((node) => node.tagName === 'SCRIPT' && node.hasAttribute('data-hyperion-gtag-script'));

function element(attrs = { 'measurement-id': 'G-TEST12345' }) {
    const el = document.createElement('hyperion-gtag');
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
}

describe('<hyperion-gtag>', () => {
    let readyState;
    let idleCallbacks;

    beforeEach(() => {
        vi.useFakeTimers();
        delete window.dataLayer;
        delete window.gtag;
        document.cookie = 'user_allowed_save_cookie=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
        lifecycle.prerendering = false;
        lifecycle.waiting.length = 0;
        appended = [];
        vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
            appended.push(node);
            return node;
        });
        readyState = vi.spyOn(document, 'readyState', 'get').mockReturnValue('complete');
        idleCallbacks = [];
        window.requestIdleCallback = (callback) => { idleCallbacks.push(callback); };
    });
    afterEach(() => {
        document.body.innerHTML = '';
        vi.clearAllTimers();
        vi.useRealTimers();
        vi.restoreAllMocks();
        delete window.requestIdleCallback;
    });

    // The idle path of a loaded page: the delay, then the idle slot the test grants.
    const runIdlePath = () => {
        vi.advanceTimersByTime(4000);
        idleCallbacks.splice(0).forEach((callback) => callback());
        return flush();
    };

    describe('direct mode', () => {
        test('configures the measurement id with no second argument and loads nothing at start', async () => {
            await mount(element());
            expect(calls()[0][0]).toBe('js');
            expect(calls()[1]).toEqual(['config', 'G-TEST12345']);
            expect(JSON.stringify(calls())).not.toContain('anonymize_ip');
            expect(scripts()).toHaveLength(0);
        });

        test('pushes every event record of the page once', async () => {
            document.body.innerHTML = block('view_item', { currency: 'USD', value: 5, items: [{ item_id: 'A' }] });
            const el = await mount(element());
            expect(events()).toEqual([['event', 'view_item', { currency: 'USD', value: 5, items: [{ item_id: 'A' }] }]]);
            expect(el.processEvents()).toBe(0);
            expect(events()).toHaveLength(1);
        });

        test('a record with an empty payload attribute becomes no entry', async () => {
            document.body.innerHTML = '<span data-hyperion-gtag-event="add_to_cart" data-hyperion-gtag-payload="" hidden></span>';
            await mount(element());
            expect(events()).toEqual([]);
        });

        test('loads gtag.js from Google on the first engagement, once', async () => {
            await mount(element());
            document.dispatchEvent(new Event('pointerdown'));
            await flush();
            expect(scripts()).toHaveLength(1);
            expect(scripts()[0].src).toBe('https://www.googletagmanager.com/gtag/js?id=G-TEST12345');
            expect(scripts()[0].async).toBe(true);
            document.dispatchEvent(new Event('keydown'));
            await runIdlePath();
            expect(scripts()).toHaveLength(1);
        });

        test('a purchase also sends the Google Ads conversion', async () => {
            document.body.innerHTML = block('purchase', { transaction_id: '100000001', value: 46.81, currency: 'USD', items: [] });
            await mount(element({ 'measurement-id': 'G-TEST12345', 'ads-id': 'AW-123', 'ads-label': 'abcDEF' }));
            expect(calls()).toContainEqual(['config', 'AW-123']);
            expect(events()[0][1]).toBe('purchase');
            expect(events()[1]).toEqual(['event', 'conversion', { send_to: 'AW-123/abcDEF', value: 46.81, currency: 'USD', transaction_id: '100000001' }]);
        });

        test('picks up records swapped in by HTMX', async () => {
            await mount(element());
            const target = document.createElement('div');
            target.id = 'hyperion-gtag-events';
            target.innerHTML = block('add_to_cart', { currency: 'USD', value: 34, items: [{ item_id: '24-MB01', quantity: 1 }] });
            document.body.appendChild(target);
            target.dispatchEvent(new CustomEvent('htmx:oobAfterSwap', { bubbles: true }));
            expect(events().map((e) => e[1])).toEqual(['add_to_cart']);
        });
    });

    describe('container mode', () => {
        const container = (extra = {}) => element({ 'container-id': 'GTM-ABCD12', 'load-policy': 'immediate', ...extra });

        test('loads gtm.js from Google by default', async () => {
            await mount(container());
            expect(scripts()).toHaveLength(1);
            expect(scripts()[0].src).toBe('https://www.googletagmanager.com/gtm.js?id=GTM-ABCD12');
        });

        test('loads gtm.js from the origin of a custom https script origin', async () => {
            await mount(container({ 'script-origin': 'https://tags.example.com/some/path' }));
            expect(scripts()[0].src).toBe('https://tags.example.com/gtm.js?id=GTM-ABCD12');
        });

        test.each(['http://tags.example.com', 'tags.example.com', 'javascript:alert(1)'])('an invalid script origin %s falls back to Google', async (origin) => {
            await mount(container({ 'script-origin': origin }));
            expect(scripts()[0].src).toBe('https://www.googletagmanager.com/gtm.js?id=GTM-ABCD12');
        });

        test('pushes no js and no config entry, even with a measurement id attribute', async () => {
            await mount(container({ 'measurement-id': 'G-TEST12345', 'ads-id': 'AW-123' }));
            expect(calls().some((c) => Array.isArray(c) && (c[0] === 'js' || c[0] === 'config'))).toBe(false);
        });

        test('pushes the gtm.start entry before the script is inserted', async () => {
            vi.setSystemTime(new Date('2030-01-01T00:00:00Z'));
            let entriesAtInsert = null;
            document.head.appendChild.mockImplementation((node) => {
                entriesAtInsert = calls();
                appended.push(node);
                return node;
            });
            await mount(container());
            expect(entriesAtInsert.at(-1)).toEqual({ 'gtm.start': Date.parse('2030-01-01T00:00:00Z'), event: 'gtm.js' });
            expect(scripts()).toHaveLength(1);
        });

        test('the container script carries the nonce of the page, which Tag Manager hands on to the scripts it adds', async () => {
            const stamped = document.createElement('script');
            stamped.setAttribute('nonce', 'bm9uY2Ux');
            stamped.type = 'application/json';
            document.body.appendChild(stamped);
            await mount(container());
            expect(scripts()).toHaveLength(1);
            expect(scripts()[0].nonce || scripts()[0].getAttribute('nonce')).toBe('bm9uY2Ux');
        });

        test('on a page without a nonce the container script has no nonce attribute', async () => {
            await mount(container());
            expect(scripts()[0].hasAttribute('nonce')).toBe(false);
        });

        test('an invalid container id leaves the element in direct mode', async () => {
            await mount(element({ 'container-id': 'GTM-ab', 'measurement-id': 'G-TEST12345', 'load-policy': 'immediate' }));
            expect(calls()).toContainEqual(['config', 'G-TEST12345']);
            expect(scripts()[0].src).toBe('https://www.googletagmanager.com/gtag/js?id=G-TEST12345');
        });

        test('an ecommerce event clears the ecommerce object, then pushes the event with it', async () => {
            const payload = { currency: 'USD', value: 5, items: [{ item_id: 'A' }] };
            document.body.innerHTML = block('view_item', payload);
            await mount(container());
            const pushes = calls().filter((c) => !Array.isArray(c) && !('gtm.start' in c));
            expect(pushes).toEqual([{ ecommerce: null }, { event: 'view_item', ecommerce: payload }]);
        });

        test('login and search are pushed flat, without the ecommerce object', async () => {
            document.body.innerHTML = block('login', { method: 'Magento' }) + block('search', { search_term: 'bag' });
            await mount(container());
            const pushes = calls().filter((c) => !Array.isArray(c) && !('gtm.start' in c));
            expect(pushes).toEqual([{ event: 'login', method: 'Magento' }, { event: 'search', search_term: 'bag' }]);
        });

        test('a purchase sends no Google Ads conversion entry', async () => {
            document.body.innerHTML = block('purchase', { transaction_id: '1', value: 1, currency: 'USD', items: [] });
            await mount(container({ 'ads-id': 'AW-123', 'ads-label': 'abc' }));
            expect(JSON.stringify(calls())).not.toContain('conversion');
        });
    });

    describe('consent', () => {
        const restricted = (mode, extra = {}) => element({
            'measurement-id': 'G-TEST12345', 'website-id': '1', 'consent-required': '', ...(mode ? { 'consent-mode': mode } : {}), ...extra,
        });

        test.each([['basic'], ['advanced'], [null]])('the denied default is the first entry in mode %s', async (mode) => {
            await mount(restricted(mode));
            expect(calls()[0]).toEqual(['consent', 'default', { ...DENIED, wait_for_update: 500 }]);
            expect(calls()[1][0]).toBe('js');
        });

        test('mode off pushes no consent entry', async () => {
            setConsentCookie({ 1: 1 });
            await mount(restricted('off'));
            expect(consentCalls()).toEqual([]);
            expect(calls()[0][0]).toBe('js');
        });

        test('without the cookie restriction no consent entry is pushed and the script follows the load policy', async () => {
            await mount(element({ 'measurement-id': 'G-TEST12345', 'website-id': '1', 'consent-mode': 'advanced', 'load-policy': 'immediate' }));
            expect(consentCalls()).toEqual([]);
            expect(scripts()).toHaveLength(1);
        });

        test('the update follows the default when the cookie already names the website', async () => {
            setConsentCookie({ 1: 1 });
            await mount(restricted('basic'));
            expect(calls()[0]).toEqual(['consent', 'default', { ...DENIED, wait_for_update: 500 }]);
            expect(calls()[1]).toEqual(['consent', 'update', GRANTED]);
            expect(calls()[2][0]).toBe('js');
        });

        test('a cookie naming another website grants nothing', async () => {
            setConsentCookie({ 2: 1 });
            const el = await mount(restricted('basic'));
            expect(consentCalls()).toHaveLength(1);
            expect(el.load()).toBe(false);
        });

        test('basic withholds the script until Accept, then updates once and loads at once', async () => {
            await mount(restricted('basic'));
            document.dispatchEvent(new Event('pointerdown'));
            await runIdlePath();
            expect(scripts()).toHaveLength(0);
            setConsentCookie({ 1: 1 });
            document.dispatchEvent(new CustomEvent('hyperion:cookie-consent', { detail: { 1: 1 } }));
            expect(scripts()).toHaveLength(1);
            document.dispatchEvent(new CustomEvent('hyperion:cookie-consent', { detail: { 1: 1 } }));
            expect(consentCalls()).toEqual([
                ['consent', 'default', { ...DENIED, wait_for_update: 500 }],
                ['consent', 'update', GRANTED],
            ]);
            expect(scripts()).toHaveLength(1);
        });

        test('a page restored from the back / forward cache after an Allow in another page updates once and loads', async () => {
            const notice = document.createElement('div');
            notice.setAttribute('data-hyperion-cookie-notice', '');
            notice.setAttribute('data-cookie-value', '{"1":1}');
            document.body.appendChild(notice);
            initCookieNotice();
            await mount(restricted('basic'));
            setConsentCookie({ 1: 1 });
            expect(consentCalls()).toHaveLength(1);
            for (let restore = 0; restore < 2; restore += 1) {
                window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
            }
            expect(consentCalls().slice(1)).toEqual([['consent', 'update', GRANTED]]);
            expect(scripts()).toHaveLength(1);
            notice.remove();
        });

        test('off withholds the script until Accept and pushes no update', async () => {
            await mount(restricted('off', { 'load-policy': 'immediate' }));
            expect(scripts()).toHaveLength(0);
            setConsentCookie({ 1: 1 });
            document.dispatchEvent(new CustomEvent('hyperion:cookie-consent', { detail: { 1: 1 } }));
            expect(scripts()).toHaveLength(1);
            expect(consentCalls()).toEqual([]);
        });

        test('advanced loads per the load policy with the denied defaults', async () => {
            await mount(restricted('advanced'));
            expect(scripts()).toHaveLength(0);
            document.dispatchEvent(new Event('pointerdown'));
            await flush();
            expect(scripts()).toHaveLength(1);
            expect(consentCalls()).toEqual([['consent', 'default', { ...DENIED, wait_for_update: 500 }]]);
            setConsentCookie({ 1: 1 });
            document.dispatchEvent(new CustomEvent('hyperion:cookie-consent', { detail: { 1: 1 } }));
            expect(consentCalls().at(-1)).toEqual(['consent', 'update', GRANTED]);
            expect(scripts()).toHaveLength(1);
        });

        test.each([['basic'], ['advanced']])('a declined notice in mode %s pushes no update and loads nothing', async (mode) => {
            await mount(restricted(mode));
            document.dispatchEvent(new CustomEvent('hyperion:cookie-consent', { detail: { granted: false } }));
            expect(scripts()).toHaveLength(0);
            expect(consentCalls()).toHaveLength(1);
        });

        describe('a consent withdrawn in the same page view', () => {
            const clearConsentCookie = () => {
                document.cookie = 'user_allowed_save_cookie=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
            };
            const answer = (detail) => document.dispatchEvent(new CustomEvent('hyperion:cookie-consent', { detail }));
            const allow = () => {
                setConsentCookie({ 1: 1 });
                answer({ 1: 1 });
            };
            const decline = () => {
                clearConsentCookie();
                answer({ granted: false });
            };

            test.each([['basic'], ['advanced']])('a grant then a withdrawal in mode %s pushes one denied update', async (mode) => {
                await mount(restricted(mode));
                allow();
                decline();
                expect(consentCalls()).toEqual([
                    ['consent', 'default', { ...DENIED, wait_for_update: 500 }],
                    ['consent', 'update', GRANTED],
                    ['consent', 'update', DENIED],
                ]);
            });

            test('a grant made at start is withdrawn by a Decline', async () => {
                setConsentCookie({ 1: 1 });
                await mount(restricted('basic'));
                decline();
                expect(consentCalls().at(-1)).toEqual(['consent', 'update', DENIED]);
                expect(consentCalls()).toHaveLength(3);
            });

            test('a cookie left naming only another website withdraws the grant', async () => {
                setConsentCookie({ 1: 1 });
                await mount(restricted('basic'));
                setConsentCookie({ 2: 1 });
                answer({ granted: false });
                expect(consentCalls().at(-1)).toEqual(['consent', 'update', DENIED]);
            });

            test('a second withdrawal pushes nothing', async () => {
                await mount(restricted('basic'));
                allow();
                decline();
                decline();
                expect(consentCalls().filter((c) => c[1] === 'update')).toEqual([
                    ['consent', 'update', GRANTED],
                    ['consent', 'update', DENIED],
                ]);
            });

            test('a grant, a withdrawal and a grant push the granted update again, once', async () => {
                await mount(restricted('basic'));
                allow();
                decline();
                allow();
                allow();
                expect(consentCalls().filter((c) => c[1] === 'update')).toEqual([
                    ['consent', 'update', GRANTED],
                    ['consent', 'update', DENIED],
                    ['consent', 'update', GRANTED],
                ]);
            });

            test('the script already on the page stays after a withdrawal', async () => {
                await mount(restricted('basic'));
                allow();
                expect(scripts()).toHaveLength(1);
                const script = scripts()[0];
                vi.spyOn(script, 'remove');
                decline();
                expect(script.remove).not.toHaveBeenCalled();
                allow();
                expect(scripts()).toHaveLength(1);
            });

            test('mode off pushes no consent entry on a grant or a withdrawal', async () => {
                await mount(restricted('off'));
                allow();
                decline();
                allow();
                expect(consentCalls()).toEqual([]);
            });

            test('a Decline without an earlier grant pushes nothing', async () => {
                await mount(restricted('basic'));
                decline();
                decline();
                expect(consentCalls()).toEqual([['consent', 'default', { ...DENIED, wait_for_update: 500 }]]);
            });

            test('an event while consent is not required pushes nothing', async () => {
                await mount(element({ 'measurement-id': 'G-TEST12345', 'website-id': '1', 'consent-mode': 'basic' }));
                allow();
                decline();
                expect(consentCalls()).toEqual([]);
            });

            test('container mode pushes the same consent entries', async () => {
                await mount(restricted('basic', { 'container-id': 'GTM-ABCD12' }));
                allow();
                decline();
                allow();
                expect(consentCalls()).toEqual([
                    ['consent', 'default', { ...DENIED, wait_for_update: 500 }],
                    ['consent', 'update', GRANTED],
                    ['consent', 'update', DENIED],
                    ['consent', 'update', GRANTED],
                ]);
                expect(scripts()).toHaveLength(1);
                expect(scripts()[0].src).toBe('https://www.googletagmanager.com/gtm.js?id=GTM-ABCD12');
            });
        });
    });

    describe('load policies', () => {
        test('immediate loads at start', async () => {
            await mount(element({ 'measurement-id': 'G-TEST12345', 'load-policy': 'immediate' }));
            expect(scripts()).toHaveLength(1);
        });

        test('idle loads nothing before the load event plus the delay, even with an eager idle slot or an engagement', async () => {
            readyState.mockReturnValue('interactive');
            window.requestIdleCallback = (callback) => callback();
            await mount(element({ 'measurement-id': 'G-TEST12345', 'load-policy': 'idle' }));
            vi.advanceTimersByTime(10000);
            document.dispatchEvent(new Event('pointerdown'));
            await flush();
            expect(scripts()).toHaveLength(0);
            window.dispatchEvent(new Event('load'));
            vi.advanceTimersByTime(3999);
            await flush();
            expect(scripts()).toHaveLength(0);
            vi.advanceTimersByTime(1);
            await flush();
            expect(scripts()).toHaveLength(1);
        });

        test('idle on a page that has already loaded waits the delay from the start', async () => {
            await mount(element({ 'measurement-id': 'G-TEST12345', 'load-policy': 'idle' }));
            vi.advanceTimersByTime(3999);
            expect(idleCallbacks).toHaveLength(0);
            await runIdlePath();
            expect(scripts()).toHaveLength(1);
        });

        test('interaction loads at the first engagement', async () => {
            await mount(element({ 'measurement-id': 'G-TEST12345', 'load-policy': 'interaction' }));
            document.dispatchEvent(new Event('scroll'));
            await flush();
            expect(scripts()).toHaveLength(1);
        });

        test('interaction without an engagement loads on the idle path', async () => {
            readyState.mockReturnValue('interactive');
            await mount(element({ 'measurement-id': 'G-TEST12345' }));
            vi.advanceTimersByTime(10000);
            expect(scripts()).toHaveLength(0);
            window.dispatchEvent(new Event('load'));
            await runIdlePath();
            expect(scripts()).toHaveLength(1);
        });

        test('an unknown policy behaves as interaction', async () => {
            await mount(element({ 'measurement-id': 'G-TEST12345', 'load-policy': 'eager' }));
            expect(scripts()).toHaveLength(0);
            document.dispatchEvent(new Event('keydown'));
            await flush();
            expect(scripts()).toHaveLength(1);
        });

        test('a removed element loads nothing and listens no more', async () => {
            document.body.innerHTML = '<div id="tile" data-hyperion-product-meta="{&quot;sku&quot;:&quot;A&quot;}"><a href="/a.html">A</a></div>';
            const el = await mount(element());
            el.remove();
            document.dispatchEvent(new Event('pointerdown'));
            await runIdlePath();
            document.querySelector('#tile a').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            document.dispatchEvent(new CustomEvent('hyperion:gtag', { detail: { name: 'login', payload: {} } }));
            expect(scripts()).toHaveLength(0);
            expect(events()).toEqual([]);
        });
    });

    describe('select_item', () => {
        const meta = (summary) => escape(JSON.stringify(summary));
        const tile = (summary) => `<article data-hyperion-tile data-hyperion-product-meta="${meta(summary)}">`
            + `<a href="/${summary.sku}.html" data-link><img alt=""></a>`
            + `<button type="button" data-button>Add to Cart</button></article>`;
        const listRecord = { item_list_id: 'category_12', item_list_name: 'Bags', items: [
            { item_id: 'A', item_name: 'Alpha', price: 10, index: 0 },
            { item_id: 'B', item_name: 'Beta', price: 20, index: 1 },
        ] };
        const click = (el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        const noNavigation = (event) => event.preventDefault();

        beforeEach(() => document.addEventListener('click', noNavigation));
        afterEach(() => document.removeEventListener('click', noNavigation));

        test('a tile link inside a list record sends the record entry with the list id and name', async () => {
            document.body.innerHTML = `<div id="hyperion-product-grid" data-hyperion-product-grid>${block('view_item_list', listRecord)}`
                + `<ul><li>${tile({ id: 2, sku: 'B', name: 'Beta', price: 20 })}</li></ul></div>`;
            await mount(element());
            click(document.querySelector('[data-link] img'));
            expect(events().filter((e) => e[1] === 'select_item')).toEqual([['event', 'select_item', {
                item_list_id: 'category_12', item_list_name: 'Bags', items: [{ item_id: 'B', item_name: 'Beta', price: 20, index: 1, quantity: 1 }],
            }]]);
        });

        test('a tile of the grid missing from its record keeps the list id and name, with the item of the tile', async () => {
            document.body.innerHTML = `<div data-hyperion-product-grid>${block('view_item_list', listRecord)}`
                + `<ul><li>${tile({ id: 9, sku: 'Z', name: 'Zeta', price: 7 })}</li></ul></div>`;
            await mount(element());
            click(document.querySelector('[data-link]'));
            expect(events().at(-1)).toEqual(['event', 'select_item', {
                item_list_id: 'category_12', item_list_name: 'Bags', items: [{ item_id: 'Z', item_name: 'Zeta', price: 7, quantity: 1 }],
            }]);
        });

        test('a tile outside any list record sends the item of the tile without list keys', async () => {
            document.body.innerHTML = `<section>${tile({ id: 3, sku: 'C', name: 'Gamma', price: 30, url: '/c.html' })}</section>`
                + `<section>${tile({ id: 4, sku: 'D', name: 'Delta' })}</section>`;
            await mount(element());
            const links = document.querySelectorAll('[data-link]');
            click(links[0]);
            click(links[1]);
            expect(events()).toEqual([
                ['event', 'select_item', { items: [{ item_id: 'C', item_name: 'Gamma', price: 30, quantity: 1 }] }],
                ['event', 'select_item', { items: [{ item_id: 'D', item_name: 'Delta', quantity: 1 }] }],
            ]);
        });

        test('a button of the tile sends nothing', async () => {
            document.body.innerHTML = `<div data-hyperion-product-grid>${block('view_item_list', listRecord)}${tile({ id: 1, sku: 'A', name: 'Alpha', price: 10 })}</div>`;
            await mount(element());
            click(document.querySelector('[data-button]'));
            expect(events().filter((e) => e[1] === 'select_item')).toEqual([]);
        });

        test('a link of the product page root is not a selection', async () => {
            document.body.innerHTML = `<section data-hyperion-product-view data-hyperion-product-meta="${meta({ id: 1, sku: 'A', name: 'Alpha', price: 10 })}">`
                + '<a href="#reviews" data-link>Reviews</a></section>';
            await mount(element());
            click(document.querySelector('[data-link]'));
            expect(events()).toEqual([]);
        });

        test('in container mode the selection is an ecommerce push', async () => {
            document.body.innerHTML = tile({ id: 3, sku: 'C', name: 'Gamma', price: 30 });
            await mount(element({ 'container-id': 'GTM-ABCD12' }));
            click(document.querySelector('[data-link]'));
            expect(calls().slice(-2)).toEqual([
                { ecommerce: null },
                { event: 'select_item', ecommerce: { items: [{ item_id: 'C', item_name: 'Gamma', price: 30, quantity: 1 }] } },
            ]);
        });
    });

    describe('the hyperion:gtag bridge', () => {
        const dispatch = (detail) => document.dispatchEvent(new CustomEvent('hyperion:gtag', { detail }));

        test('a valid event is sent', async () => {
            await mount(element());
            dispatch({ name: 'add_shipping_info', payload: { currency: 'USD', shipping_tier: 'Flat Rate - Fixed', items: [] } });
            expect(events()).toEqual([['event', 'add_shipping_info', { currency: 'USD', shipping_tier: 'Flat Rate - Fixed', items: [] }]]);
        });

        test('a malformed event is ignored', async () => {
            await mount(element());
            dispatch(null);
            dispatch({ name: '', payload: {} });
            dispatch({ name: 42, payload: {} });
            dispatch({ name: 'add_payment_info' });
            dispatch({ name: 'add_payment_info', payload: null });
            dispatch({ name: 'add_payment_info', payload: [] });
            dispatch({ name: 'add_payment_info', payload: 'cash' });
            dispatch({ name: 'add_payment_info', payload: new Date() });
            expect(events()).toEqual([]);
        });
    });

    describe('prerendering', () => {
        test('a prerendered page queues, pushes and loads nothing until it is activated', async () => {
            lifecycle.prerendering = true;
            document.body.innerHTML = block('view_item', { currency: 'USD', value: 5, items: [] });
            await mount(element());
            document.dispatchEvent(new Event('pointerdown'));
            await flush();
            expect(window.dataLayer).toBeUndefined();
            expect(scripts()).toHaveLength(0);
            activate();
            expect(calls()[1]).toEqual(['config', 'G-TEST12345']);
            expect(events().map((e) => e[1])).toEqual(['view_item']);
            document.dispatchEvent(new Event('pointerdown'));
            await flush();
            expect(scripts()).toHaveLength(1);
        });

        test('an element removed before the activation never starts', async () => {
            lifecycle.prerendering = true;
            const el = await mount(element());
            el.remove();
            activate();
            expect(window.dataLayer).toBeUndefined();
        });
    });
});
