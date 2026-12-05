// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ENDPOINT = 'https://shop.test/hyperion/search/log/';
const marker = (attributes = '') => `<span hidden data-hyperion-search-beacon data-url="${ENDPOINT}" data-q="joust bag"${attributes}></span>`;

let idle;
let beacon;
let fetchSpy;
let install;

// The lib keeps one request per document in module state: every test
// imports a fresh copy.
async function load(html = marker(), { webdriver = false } = {}) {
    vi.resetModules();
    document.body.innerHTML = html;
    vi.spyOn(navigator, 'webdriver', 'get').mockReturnValue(webdriver);
    ({ installSearchBeacon: install } = await import('../search-beacon.js'));
}

const runIdle = () => {
    const callbacks = idle.mock.calls.map(([callback]) => callback);
    idle.mockClear();
    callbacks.forEach((callback) => callback());
};

// What the browser dispatches around the back / forward cache.
const transition = (type, persisted) => Object.assign(new Event(type), { persisted });

const sentFields = (call) => Object.fromEntries(call[1].entries());

describe('search popularity beacon', () => {
    beforeEach(() => {
        idle = vi.fn();
        window.requestIdleCallback = idle;
        beacon = vi.fn(() => true);
        Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true, writable: true });
        fetchSpy = vi.spyOn(window, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
        document.cookie = 'form_key=abcdefghijklmnop; path=/';
    });

    afterEach(() => {
        vi.restoreAllMocks();
        delete window.requestIdleCallback;
        delete document.prerendering;
        document.documentElement.removeAttribute('data-hyperion-beacon-test');
    });

    it('posts the query and the form key once, in an idle slot', async () => {
        await load();
        install(document);
        expect(beacon).not.toHaveBeenCalled();
        expect(idle).toHaveBeenCalledWith(expect.any(Function), { timeout: 2000 });
        runIdle();
        expect(beacon).toHaveBeenCalledTimes(1);
        expect(beacon.mock.calls[0][0]).toBe(ENDPOINT);
        expect(beacon.mock.calls[0][1]).toBeInstanceOf(FormData);
        expect(sentFields(beacon.mock.calls[0])).toEqual({ q: 'joust bag', form_key: 'abcdefghijklmnop' });
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('sends nothing on a page without the marker', async () => {
        await load('<main></main>');
        install(document);
        expect(idle).not.toHaveBeenCalled();
        expect(beacon).not.toHaveBeenCalled();
    });

    it('sends nothing again after a grid swap, even one that brings the marker back', async () => {
        await load();
        install(document);
        runIdle();
        const grid = document.createElement('div');
        grid.innerHTML = marker();
        document.body.appendChild(grid);
        document.body.dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: { elt: grid } }));
        install(document);
        runIdle();
        expect(idle).not.toHaveBeenCalled();
        expect(beacon).toHaveBeenCalledTimes(1);
    });

    it('drops a waiting request when the page comes back from the back / forward cache', async () => {
        await load();
        install(document);
        window.dispatchEvent(transition('pageshow', true));
        runIdle();
        expect(beacon).not.toHaveBeenCalled();
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('drops a waiting request when the page enters the back / forward cache', async () => {
        await load();
        install(document);
        window.dispatchEvent(transition('pagehide', true));
        runIdle();
        expect(beacon).not.toHaveBeenCalled();
    });

    it('sends after a plain page show, and never again after a restore', async () => {
        await load();
        install(document);
        window.dispatchEvent(transition('pageshow', false));
        runIdle();
        expect(beacon).toHaveBeenCalledTimes(1);
        window.dispatchEvent(transition('pageshow', true));
        install(document);
        runIdle();
        expect(beacon).toHaveBeenCalledTimes(1);
    });

    it('waits until a prerendered page is shown', async () => {
        await load();
        Object.defineProperty(document, 'prerendering', { value: true, configurable: true });
        install(document);
        expect(idle).not.toHaveBeenCalled();
        Object.defineProperty(document, 'prerendering', { value: false, configurable: true });
        document.dispatchEvent(new Event('prerenderingchange'));
        runIdle();
        expect(beacon).toHaveBeenCalledTimes(1);
    });

    it('sends nothing from an automated browser', async () => {
        await load(marker(), { webdriver: true });
        install(document);
        runIdle();
        expect(idle).not.toHaveBeenCalled();
        expect(beacon).not.toHaveBeenCalled();
    });

    it('sends from an automated browser when the document element asks for it', async () => {
        await load(marker(), { webdriver: true });
        document.documentElement.setAttribute('data-hyperion-beacon-test', '');
        install(document);
        runIdle();
        expect(beacon).toHaveBeenCalledTimes(1);
    });

    it('sends from an automated browser when the marker asks for it', async () => {
        await load(marker(' data-hyperion-beacon-test'), { webdriver: true });
        install(document);
        runIdle();
        expect(beacon).toHaveBeenCalledTimes(1);
    });

    it('falls back to a keepalive fetch when the beacon is not queued or not available', async () => {
        await load();
        beacon.mockReturnValue(false);
        install(document);
        runIdle();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        const [url, init] = fetchSpy.mock.calls[0];
        expect(url).toBe(ENDPOINT);
        expect(init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'same-origin' });
        expect(Object.fromEntries(init.body.entries())).toEqual({ q: 'joust bag', form_key: 'abcdefghijklmnop' });

        await load();
        Object.defineProperty(navigator, 'sendBeacon', { value: undefined, configurable: true, writable: true });
        install(document);
        runIdle();
        expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    it('falls back to a timer where the browser has no idle callback', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        try {
            delete window.requestIdleCallback;
            await load();
            install(document);
            expect(beacon).not.toHaveBeenCalled();
            vi.runAllTimers();
            expect(beacon).toHaveBeenCalledTimes(1);
        } finally {
            vi.useRealTimers();
        }
    });

    it('sends nothing for a marker without an address or a query', async () => {
        await load('<span hidden data-hyperion-search-beacon data-url="" data-q="bag"></span>');
        install(document);
        await load(`<span hidden data-hyperion-search-beacon data-url="${ENDPOINT}" data-q=" "></span>`);
        install(document);
        runIdle();
        expect(beacon).not.toHaveBeenCalled();
    });
});

describe('entry loader of the search popularity beacon', () => {
    const installed = vi.fn();

    afterEach(() => {
        vi.doUnmock('../search-beacon.js');
    });

    it('requests the lib only when the marker is in the document, once', async () => {
        vi.resetModules();
        vi.doMock('../search-beacon.js', () => ({ installSearchBeacon: installed }));
        document.body.innerHTML = '<main></main>';
        await import('../../entry.js');
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(installed).not.toHaveBeenCalled();

        const host = document.createElement('div');
        host.innerHTML = marker();
        document.body.appendChild(host);
        document.body.dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: { elt: host } }));
        await vi.waitFor(() => expect(installed).toHaveBeenCalledTimes(1));
        expect(installed).toHaveBeenCalledWith(document);

        document.body.dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: { elt: host } }));
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(installed).toHaveBeenCalledTimes(1);
    });
});
