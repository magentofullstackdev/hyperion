// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// page-lifecycle: the session marker cookies, the one header state request
// they gate, and what a page does when it becomes visible again or comes
// back from the back / forward cache.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

// A document of its own per test, with a cookie string the test controls:
// the listeners of an earlier test's install stay on their own document.
function page(cookies = '') {
    const doc = document.implementation.createHTMLDocument('page');
    doc.body.innerHTML = '<span hidden hx-get="/hyperion/header/state" hx-trigger="hyperion:header-state" hx-swap="none"></span>';
    const jar = { value: cookies };
    Object.defineProperty(doc, 'cookie', { configurable: true, get: () => jar.value, set: () => {} });
    let visibility = 'visible';
    Object.defineProperty(doc, 'visibilityState', { configurable: true, get: () => visibility });
    const span = doc.querySelector('[hx-trigger]');
    return {
        doc,
        span,
        setCookies: (value) => { jar.value = value; },
        show: () => { visibility = 'visible'; doc.dispatchEvent(new Event('visibilitychange')); },
        hide: () => { visibility = 'hidden'; doc.dispatchEvent(new Event('visibilitychange')); },
    };
}

let trigger;
const requestsFor = (span) => trigger.mock.calls.filter(([el, name]) => el === span && name === 'hyperion:header-state').length;
const load = async () => {
    vi.resetModules();
    return import('../page-lifecycle.js');
};
const pageshow = (persisted) => window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));

beforeEach(() => {
    trigger = vi.fn();
    window.htmx = { trigger };
});

afterEach(() => {
    delete window.htmx;
    delete document.prerendering;
    vi.useRealTimers();
});

describe('hasSessionMarker', () => {
    it.each([
        ['private_content_version=a1b2c3'],
        ['persistent_shopping_cart=xyz'],
        ['mage-messages=%5B%7B%22type%22%3A%22success%22%7D%5D'],
        ['hyperion_state=1'],
    ])('answers yes for %s', async (cookie) => {
        const { hasSessionMarker } = await load();
        expect(hasSessionMarker(page('form_key=abc; ' + cookie + '; other=1').doc)).toBe(true);
    });

    it('answers no for the form key, other cookies and an empty message list', async () => {
        const { hasSessionMarker } = await load();
        expect(hasSessionMarker(page('form_key=abc; X-Magento-Vary=123; mage-messages=; private_content_versionX=1').doc)).toBe(false);
        expect(hasSessionMarker(page('mage-messages=%5B%5D').doc)).toBe(false);
        expect(hasSessionMarker(page('').doc)).toBe(false);
    });
});

describe('whenActivated', () => {
    it('runs at once on a page that is shown', async () => {
        const { whenActivated } = await load();
        const fn = vi.fn();
        whenActivated(fn);
        expect(fn).toHaveBeenCalledTimes(1);
    });

    it('waits for the activation of a prerendered page', async () => {
        const { whenActivated } = await load();
        Object.defineProperty(document, 'prerendering', { configurable: true, value: true });
        const fn = vi.fn();
        whenActivated(fn);
        expect(fn).not.toHaveBeenCalled();
        document.dispatchEvent(new Event('prerenderingchange'));
        document.dispatchEvent(new Event('prerenderingchange'));
        expect(fn).toHaveBeenCalledTimes(1);
    });
});

describe('header state gate', () => {
    it('asks nothing of the server for a visitor without a marker', async () => {
        const { installPageLifecycle } = await load();
        const p = page('form_key=abc');
        installPageLifecycle(p.doc);
        await flush();
        expect(requestsFor(p.span)).toBe(0);
    });

    it('issues exactly one request when a marker exists, also when installed twice', async () => {
        const { installPageLifecycle } = await load();
        const p = page('form_key=abc; hyperion_state=1');
        installPageLifecycle(p.doc);
        installPageLifecycle(p.doc);
        await flush();
        expect(requestsFor(p.span)).toBe(1);
    });

    it('asks a prerendered page only at its activation, with the cookies of that moment', async () => {
        const { installPageLifecycle } = await load();
        Object.defineProperty(document, 'prerendering', { configurable: true, value: true });
        const p = page('');
        installPageLifecycle(p.doc);
        await flush();
        expect(requestsFor(p.span)).toBe(0);
        // Signed in in another tab before this page was shown.
        p.setCookies('hyperion_state=1');
        document.dispatchEvent(new Event('prerenderingchange'));
        await flush();
        expect(requestsFor(p.span)).toBe(1);
    });

    it('sends no second request when an action on this page creates the marker (its answer carries the fragments)', async () => {
        const { installPageLifecycle } = await load();
        const p = page('');
        installPageLifecycle(p.doc);
        await flush();
        p.setCookies('private_content_version=after-add; hyperion_state=1');
        await flush();
        expect(requestsFor(p.span)).toBe(0);
    });

    it('asks again when the tab becomes visible after a sign in in another tab', async () => {
        const { installPageLifecycle } = await load();
        const p = page('form_key=abc');
        installPageLifecycle(p.doc);
        await flush();
        p.hide();
        p.setCookies('form_key=abc; hyperion_state=1; private_content_version=v2');
        p.show();
        expect(requestsFor(p.span)).toBe(1);
        // Visible again with the same cookies: nothing new to ask.
        p.hide();
        p.show();
        expect(requestsFor(p.span)).toBe(1);
    });

    it('asks again when the tab becomes visible after a sign out elsewhere removed every marker', async () => {
        const { installPageLifecycle } = await load();
        const p = page('hyperion_state=1');
        installPageLifecycle(p.doc);
        await flush();
        expect(requestsFor(p.span)).toBe(1);
        p.hide();
        p.setCookies('');
        p.show();
        expect(requestsFor(p.span)).toBe(2);
    });

    it('asks again on the refresh event of another tab when a marker exists, and not without one', async () => {
        const { installPageLifecycle } = await load();
        const guest = page('');
        installPageLifecycle(guest.doc);
        await flush();
        guest.doc.dispatchEvent(new CustomEvent('hyperion:header-state-refresh'));
        expect(requestsFor(guest.span)).toBe(0);
        guest.setCookies('private_content_version=v3');
        guest.doc.dispatchEvent(new CustomEvent('hyperion:header-state-refresh'));
        expect(requestsFor(guest.span)).toBe(1);
    });

    it('asks nothing when htmx is missing or the header has no state element', async () => {
        const { requestHeaderState } = await load();
        const p = page('hyperion_state=1');
        delete window.htmx;
        expect(requestHeaderState(p.doc)).toBe(false);
        window.htmx = { trigger };
        p.span.remove();
        expect(requestHeaderState(p.doc)).toBe(false);
        expect(trigger).not.toHaveBeenCalled();
    });
});

describe('header state failures', () => {
    it('recognizes the header state request by its element or its path', async () => {
        const { isHeaderStateRequest } = await load();
        const p = page();
        expect(isHeaderStateRequest({ elt: p.span })).toBe(true);
        expect(isHeaderStateRequest({ pathInfo: { requestPath: '/default/hyperion/header/state/' } })).toBe(true);
        expect(isHeaderStateRequest({ elt: p.doc.body, pathInfo: { requestPath: '/checkout/cart/add/' } })).toBe(false);
        expect(isHeaderStateRequest(undefined)).toBe(false);
    });

    it('retries once after two seconds, never a second time', async () => {
        const { installPageLifecycle, retryHeaderState } = await load();
        const p = page('hyperion_state=1');
        installPageLifecycle(p.doc);
        await flush();
        vi.useFakeTimers();
        retryHeaderState(p.doc);
        retryHeaderState(p.doc);
        vi.advanceTimersByTime(1999);
        expect(requestsFor(p.span)).toBe(1);
        vi.advanceTimersByTime(1);
        expect(requestsFor(p.span)).toBe(2);
        retryHeaderState(p.doc);
        vi.advanceTimersByTime(5000);
        expect(requestsFor(p.span)).toBe(2);
    });
});

describe('back / forward cache restore', () => {
    it('does nothing on a normal page show', async () => {
        const { installPageLifecycle } = await load();
        const p = page('hyperion_state=1');
        installPageLifecycle(p.doc);
        await flush();
        pageshow(false);
        await flush();
        expect(requestsFor(p.span)).toBe(1);
    });

    it('asks again, marks the cart stale, resets the added buttons, closes dialogs and drawers and dismisses toasts', async () => {
        const { installPageLifecycle } = await load();
        const p = page('hyperion_state=1');
        p.doc.body.insertAdjacentHTML('beforeend', `
            <button data-hyperion-atc data-hyperion-added>Add</button>
            <dialog open>Size guide</dialog>
            <hyperion-notification></hyperion-notification>`);
        const drawer = p.doc.createElement('hyperion-dropdown');
        drawer._open = true;
        drawer.close = vi.fn();
        const closedDrawer = p.doc.createElement('hyperion-mini-cart');
        closedDrawer._open = false;
        closedDrawer.close = vi.fn();
        p.doc.body.append(drawer, closedDrawer);
        const dialog = p.doc.querySelector('dialog');
        dialog.close = vi.fn(() => dialog.removeAttribute('open'));
        const cartChanged = vi.fn();
        p.doc.addEventListener('hyperion:cart-changed', cartChanged);
        installPageLifecycle(p.doc);
        await flush();

        pageshow(true);
        await vi.waitFor(() => expect(p.doc.querySelector('hyperion-notification').hasAttribute('hidden')).toBe(true));
        expect(requestsFor(p.span)).toBe(2);
        expect(cartChanged).toHaveBeenCalledTimes(1);
        expect(p.doc.querySelector('[data-hyperion-added]')).toBeNull();
        expect(dialog.close).toHaveBeenCalledTimes(1);
        expect(drawer.close).toHaveBeenCalledTimes(1);
        expect(closedDrawer.close).not.toHaveBeenCalled();
    });

    it('replaces the state this page asked for even when the markers went meanwhile', async () => {
        const { installPageLifecycle } = await load();
        const p = page('hyperion_state=1');
        installPageLifecycle(p.doc);
        await flush();
        p.setCookies('');
        pageshow(true);
        await flush();
        expect(requestsFor(p.span)).toBe(2);
    });

    it('stays silent for a restored guest page without a marker', async () => {
        const { installPageLifecycle } = await load();
        const p = page('');
        installPageLifecycle(p.doc);
        await flush();
        pageshow(true);
        await flush();
        expect(requestsFor(p.span)).toBe(0);
    });
});
