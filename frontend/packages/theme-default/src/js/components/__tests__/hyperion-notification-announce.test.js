// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-notification is not a live region itself: every toast that
// becomes visible is announced through the persistent regions of
// lib/announce.js, whose nodes survive a swap of the toast.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import '../hyperion-notification.js';
import { notify } from '../notification.js';

const PAIR = '<div id="hyperion-announce-polite" role="status" aria-live="polite" aria-atomic="true" class="sr-only"></div>'
    + '<div id="hyperion-announce-assertive" role="alert" aria-live="assertive" aria-atomic="true" class="sr-only"></div>';
const PLACEHOLDER = '<hyperion-notification id="hyperion-notification" data-hyperion-notification auto-close="0" hidden></hyperion-notification>';

const $ = (id) => document.getElementById(id);
const polite = () => $('hyperion-announce-polite');
const assertive = () => $('hyperion-announce-assertive');
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

/** A toast as an answer prints it, swapped over the page's toast like htmx does. */
function swapIn(markup) {
    const template = document.createElement('template');
    template.innerHTML = markup;
    const fresh = template.content.firstElementChild;
    $('hyperion-notification').replaceWith(fresh);
    return fresh;
}

async function page(body = `<div id="home">${PAIR}${PLACEHOLDER}</div>`) {
    document.body.innerHTML = body;
    await $('hyperion-notification')?.updateComplete;
}

describe('<hyperion-notification> announcements', () => {
    beforeEach(() => page());

    test('a toast shown by show() writes its text into the region that existed before the call, same node afterwards', async () => {
        const region = polite();
        $('hyperion-notification').show({ tone: 'success', text: 'Saved' });
        await vi.waitFor(() => expect(region.textContent).toBe('Saved'));
        expect(polite()).toBe(region);
        expect($('hyperion-notification').hasAttribute('role')).toBe(false);
        expect($('hyperion-notification').hasAttribute('aria-live')).toBe(false);
    });

    test('a toast swapped in over the old one is announced through the same region and loses role and aria-live', async () => {
        const region = polite();
        const fresh = swapIn('<hyperion-notification id="hyperion-notification" data-hyperion-notification role="status" aria-live="polite"'
            + ' data-tone="success" auto-close="6000"><p class="font-medium">You added Radiant Tee to your shopping cart.</p>'
            + '<a data-hyperion-notification-action href="/checkout/cart/">View cart</a></hyperion-notification>');
        await fresh.updateComplete;
        expect(fresh.hasAttribute('role')).toBe(false);
        expect(fresh.hasAttribute('aria-live')).toBe(false);
        await vi.waitFor(() => expect(region.textContent).toBe('You added Radiant Tee to your shopping cart. View cart'));
        expect(polite()).toBe(region);
        expect(assertive().textContent).toBe('');
    });

    test('the placeholder at load loses role and aria-live and announces nothing', async () => {
        await page(`${PAIR}<hyperion-notification id="hyperion-notification" data-hyperion-notification role="status" aria-live="polite" auto-close="0" hidden></hyperion-notification>`);
        expect($('hyperion-notification').hasAttribute('role')).toBe(false);
        expect($('hyperion-notification').hasAttribute('aria-live')).toBe(false);
        await nextFrame();
        expect(polite().textContent).toBe('');
        expect(assertive().textContent).toBe('');
    });

    test('an error tone goes to the assertive region, every other tone to the polite one; the action label follows the message', async () => {
        const fresh = swapIn('<hyperion-notification id="hyperion-notification" data-hyperion-notification role="alert" aria-live="assertive"'
            + ' data-tone="error" auto-close="8000" close-label="Dismiss notification"><p class="font-medium">The requested qty is not available</p>'
            + '<a data-hyperion-notification-action href="/checkout/cart/">View cart</a></hyperion-notification>');
        await fresh.updateComplete;
        await vi.waitFor(() => expect(assertive().textContent).toBe('The requested qty is not available View cart'));
        expect(polite().textContent).toBe('');
        expect(assertive().textContent).not.toContain('Dismiss notification');

        for (const tone of ['success', 'warning', 'info']) {
            notify({ tone, text: `A ${tone}` });
            await vi.waitFor(() => expect(polite().textContent).toBe(`A ${tone}`));
        }
        notify({ tone: 'error', text: 'Network error.' });
        await vi.waitFor(() => expect(assertive().textContent).toBe('Network error.'));
    });

    test('the same message twice is written twice, emptied first', async () => {
        const region = polite();
        const toast = $('hyperion-notification');
        toast.show({ tone: 'success', text: 'Saved' });
        await vi.waitFor(() => expect(region.textContent).toBe('Saved'));
        toast.show({ tone: 'success', text: 'Saved' });
        expect(region.textContent).toBe('');
        await vi.waitFor(() => expect(region.textContent).toBe('Saved'));
    });

    test('closing the toast empties the regions: the close button, a drawer dismissing it', async () => {
        const toast = $('hyperion-notification');
        toast.show({ tone: 'error', text: 'Network error.' });
        await vi.waitFor(() => expect(assertive().textContent).toBe('Network error.'));
        toast.shadowRoot.querySelector('button.close').click();
        await vi.waitFor(() => expect(assertive().textContent).toBe(''));

        toast.show({ tone: 'success', text: 'Saved' });
        await vi.waitFor(() => expect(polite().textContent).toBe('Saved'));
        const { dismissAllNotifications } = await import('../../lib/scroll-lock.js');
        dismissAllNotifications();
        await vi.waitFor(() => expect(polite().textContent).toBe(''));
    });

    test('a toast that closes on its own empties the regions', async () => {
        vi.useFakeTimers();
        try {
            $('hyperion-notification').show({ tone: 'success', text: 'Saved', autoClose: 1000 });
            await vi.advanceTimersByTimeAsync(50);
            expect(polite().textContent).toBe('Saved');
            await vi.advanceTimersByTimeAsync(1000);
            expect($('hyperion-notification').hidden).toBe(true);
            expect(polite().textContent).toBe('');
        } finally {
            vi.useRealTimers();
        }
    });

    test('a page without the regions gets them, and the toast is announced there', async () => {
        await page(PLACEHOLDER);
        expect(polite()).toBeNull();
        $('hyperion-notification').show({ tone: 'success', text: 'Saved' });
        expect(polite()).not.toBeNull();
        await vi.waitFor(() => expect(polite().textContent).toBe('Saved'));
    });
});

// happy-dom has no Popover API and knows neither `:modal` nor the top layer.
function stubTopLayer() {
    const open = new WeakSet();
    const modals = new WeakSet();
    const proto = HTMLElement.prototype;
    const dialogProto = HTMLDialogElement.prototype;
    const originalShowModal = dialogProto.showModal;
    const originalMatches = Element.prototype.matches;
    proto.showPopover = function showPopover() { open.add(this); };
    proto.hidePopover = function hidePopover() { open.delete(this); };
    dialogProto.showModal = function showModal() {
        modals.add(this);
        originalShowModal.call(this);
    };
    Element.prototype.matches = function matches(selector) {
        if (selector === ':popover-open') return open.has(this);
        if (selector === ':modal') return this.open && modals.has(this);
        return originalMatches.call(this, selector);
    };
    return {
        restore() {
            delete proto.showPopover;
            delete proto.hidePopover;
            dialogProto.showModal = originalShowModal;
            Element.prototype.matches = originalMatches;
        },
    };
}

describe('<hyperion-notification> announcements over a modal dialog', () => {
    let stubs;
    beforeEach(async () => {
        stubs = stubTopLayer();
        await page(`<div id="home">${PAIR}${PLACEHOLDER}</div><dialog id="sheet"><button type="button">Inside</button></dialog>`);
    });
    afterEach(() => { stubs.restore(); });

    test('the regions are inside the dialog before the text is written, with the toast, and back home when it closes', async () => {
        const region = polite();
        $('sheet').showModal();
        const writes = [];
        new MutationObserver(() => {
            if (region.textContent) writes.push($('sheet').contains(region));
        }).observe(region, { childList: true, characterData: true, subtree: true });
        notify({ tone: 'success', text: 'Added to the list' });
        expect($('sheet').contains(region)).toBe(true);
        await vi.waitFor(() => expect(region.textContent).toBe('Added to the list'));
        expect(writes).toEqual([true]);
        await vi.waitFor(() => expect($('sheet').contains($('hyperion-notification'))).toBe(true));

        $('sheet').close();
        expect($('home').contains(region)).toBe(true);
        expect($('home').contains($('hyperion-notification'))).toBe(true);
        expect(polite()).toBe(region);
    });

    test('a toast swapped in while a modal is open is announced once, inside the dialog', async () => {
        const region = polite();
        $('sheet').showModal();
        const texts = [];
        new MutationObserver(() => { if (region.textContent) texts.push(region.textContent); })
            .observe(region, { childList: true, characterData: true, subtree: true });
        const fresh = swapIn('<hyperion-notification id="hyperion-notification" data-hyperion-notification data-tone="success" auto-close="0">'
            + '<p>You added Juno Jacket to your shopping cart.</p></hyperion-notification>');
        await fresh.updateComplete;
        await vi.waitFor(() => expect($('sheet').contains(fresh)).toBe(true));
        await vi.waitFor(() => expect(region.textContent).toBe('You added Juno Jacket to your shopping cart.'));
        await nextFrame();
        expect(texts).toEqual(['You added Juno Jacket to your shopping cart.']);
        expect($('sheet').contains(region)).toBe(true);
    });
});
