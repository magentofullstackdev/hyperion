// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-notification -- the auto-dismiss timer pauses while the shopper
// reads (pointer over the toast) or operates it (focus inside), WCAG 2.2.1;
// the top layer, the tone icons and action link, the `hyperion:notify` and
// `hyperion:cart-added` document listeners.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import '../hyperion-notification.js';
import { notify } from '../notification.js';
import { mount } from './helpers.js';

async function toast(autoClose = 3000) {
    const el = document.createElement('hyperion-notification');
    el.setAttribute('auto-close', String(autoClose));
    el.innerHTML = '<p>Added to cart</p>';
    return mount(el);
}

describe('<hyperion-notification> auto-dismiss', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        document.body.innerHTML = '';
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    test('closes after auto-close milliseconds when left alone', async () => {
        const el = await toast(3000);
        vi.advanceTimersByTime(2999);
        expect(el.hasAttribute('hidden')).toBe(false);
        vi.advanceTimersByTime(1);
        expect(el.hasAttribute('hidden')).toBe(true);
    });

    test('pauses while the pointer is over it and resumes with the remaining time', async () => {
        const el = await toast(3000);
        vi.advanceTimersByTime(1000);
        el.dispatchEvent(new Event('pointerenter'));
        vi.advanceTimersByTime(10000);
        expect(el.hasAttribute('hidden')).toBe(false);
        el.dispatchEvent(new Event('pointerleave'));
        vi.advanceTimersByTime(1999);
        expect(el.hasAttribute('hidden')).toBe(false);
        vi.advanceTimersByTime(1);
        expect(el.hasAttribute('hidden')).toBe(true);
    });

    test('pauses while the focus is inside and resumes when it leaves', async () => {
        const el = await toast(3000);
        el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        vi.advanceTimersByTime(10000);
        expect(el.hasAttribute('hidden')).toBe(false);
        el.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body }));
        vi.advanceTimersByTime(3000);
        expect(el.hasAttribute('hidden')).toBe(true);
    });

    test('a toast hovered right before its deadline stays at least one second after the pointer leaves', async () => {
        const el = await toast(3000);
        vi.advanceTimersByTime(2990);
        el.dispatchEvent(new Event('pointerenter'));
        el.dispatchEvent(new Event('pointerleave'));
        vi.advanceTimersByTime(500);
        expect(el.hasAttribute('hidden')).toBe(false);
        vi.advanceTimersByTime(500);
        expect(el.hasAttribute('hidden')).toBe(true);
    });

    test('dismiss() hides it at once and clears the timer', async () => {
        const el = await toast(3000);
        el.dismiss();
        expect(el.hasAttribute('hidden')).toBe(true);
        expect(vi.getTimerCount()).toBe(0);
    });
});

// happy-dom has no Popover API: a minimal stand in records the top layer state.
function stubPopover() {
    const open = new WeakSet();
    const proto = HTMLElement.prototype;
    const originalMatches = Element.prototype.matches;
    proto.showPopover = vi.fn(function showPopover() {
        if (!this.isConnected || open.has(this)) throw new DOMException('Invalid state', 'InvalidStateError');
        open.add(this);
    });
    proto.hidePopover = vi.fn(function hidePopover() { open.delete(this); });
    Element.prototype.matches = function matches(selector) {
        if (selector === ':popover-open') return open.has(this);
        return originalMatches.call(this, selector);
    };
    return {
        isOpen: (el) => open.has(el),
        restore() {
            delete proto.showPopover;
            delete proto.hidePopover;
            Element.prototype.matches = originalMatches;
        },
    };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The comments of the document that mark the home of the page's toast. */
function markers() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_COMMENT);
    let count = 0;
    while (walker.nextNode()) if (walker.currentNode.data.trim() === 'hyperion-notification') count += 1;
    return count;
}

describe('<hyperion-notification> top layer', () => {
    let popover;
    beforeEach(() => { popover = stubPopover(); });
    afterEach(() => { popover.restore(); });

    test('a visible toast becomes a manual popover shown in the top layer', async () => {
        const el = await toast(0);
        expect(el.getAttribute('popover')).toBe('manual');
        expect(popover.isOpen(el)).toBe(true);
    });

    test('the hidden attribute stays the contract: hiding closes the popover, revealing opens it again', async () => {
        const el = await toast(0);
        el.dismiss();
        await flush();
        expect(popover.isOpen(el)).toBe(false);
        el.hidden = false;
        await flush();
        expect(popover.isOpen(el)).toBe(true);
    });

    test('the persistent placeholder stays closed until it is revealed', async () => {
        const el = document.createElement('hyperion-notification');
        el.setAttribute('auto-close', '0');
        el.hidden = true;
        await mount(el);
        expect(el.getAttribute('popover')).toBe('manual');
        expect(popover.isOpen(el)).toBe(false);
    });

    test('a browser that refuses the popover keeps the fixed toast', async () => {
        HTMLElement.prototype.showPopover = vi.fn(() => { throw new Error('unsupported'); });
        const el = await toast(0);
        expect(el.hasAttribute('popover')).toBe(false);
        expect(el.hasAttribute('hidden')).toBe(false);
    });

    test('drawers still dismiss every visible toast', async () => {
        const { dismissAllNotifications } = await import('../../lib/scroll-lock.js');
        const el = await toast(0);
        dismissAllNotifications();
        await flush();
        expect(el.hasAttribute('hidden')).toBe(true);
        expect(popover.isOpen(el)).toBe(false);
    });
});

// happy-dom knows neither `:modal` nor the top layer: the dialogs opened
// with showModal() are recorded and answer `:modal`.
function stubModal() {
    const modals = new WeakSet();
    const proto = HTMLDialogElement.prototype;
    const originalShowModal = proto.showModal;
    const originalMatches = Element.prototype.matches;
    proto.showModal = function showModal() {
        modals.add(this);
        originalShowModal.call(this);
    };
    Element.prototype.matches = function matches(selector) {
        if (selector === ':modal') return this.open && modals.has(this);
        return originalMatches.call(this, selector);
    };
    return {
        restore() {
            proto.showModal = originalShowModal;
            Element.prototype.matches = originalMatches;
        },
    };
}

describe('<hyperion-notification> over a modal dialog', () => {
    let popover;
    let modal;
    beforeEach(() => {
        popover = stubPopover();
        modal = stubModal();
        document.body.innerHTML = '<div id="home"><hyperion-notification id="hyperion-notification" data-hyperion-notification auto-close="0" hidden></hyperion-notification></div>'
            + '<dialog id="sheet"><button id="inside" type="button">Inside</button></dialog><dialog id="plain"></dialog>';
    });
    afterEach(() => {
        modal.restore();
        popover.restore();
        document.body.innerHTML = '';
    });
    const $ = (id) => document.getElementById(id);

    test('a toast shown while a modal dialog is open moves into it and goes back when the dialog closes', async () => {
        await $('hyperion-notification').updateComplete;
        $('sheet').showModal();
        notify({ tone: 'error', text: 'The requested qty is not available' });
        await flush();
        const toast = $('hyperion-notification');
        expect($('sheet').contains(toast)).toBe(true);
        expect(toast.hidden).toBe(false);
        expect(toast.textContent).toContain('The requested qty is not available');

        $('sheet').close();
        expect($('home').contains(toast)).toBe(true);
        expect($('home').childNodes).toHaveLength(1);
        expect([...$('sheet').childNodes].some((node) => node.nodeType === Node.COMMENT_NODE)).toBe(false);
    });

    test('a toast swapped in by an answer while a modal dialog is open moves into it, its id kept', async () => {
        $('sheet').showModal();
        const swapped = document.createElement('hyperion-notification');
        swapped.id = 'hyperion-notification';
        swapped.setAttribute('data-hyperion-notification', '');
        swapped.setAttribute('auto-close', '0');
        swapped.innerHTML = '<p>Out of stock</p><a data-hyperion-notification-action href="/checkout/cart/">View cart</a>';
        $('hyperion-notification').replaceWith(swapped);
        await flush();
        expect($('sheet').contains(swapped)).toBe(true);
        expect(document.getElementById('hyperion-notification')).toBe(swapped);
        expect(popover.isOpen(swapped)).toBe(true);
        $('sheet').close();
        expect($('home').contains(swapped)).toBe(true);
    });

    test('the hidden placeholder stays in place while a modal dialog is open', async () => {
        await $('hyperion-notification').updateComplete;
        $('sheet').showModal();
        await flush();
        expect($('home').contains($('hyperion-notification'))).toBe(true);
    });

    test('a dialog that is not modal leaves the toast in place', async () => {
        await $('hyperion-notification').updateComplete;
        $('plain').show();
        notify({ tone: 'error', text: 'Something went wrong.' });
        await flush();
        expect($('home').contains($('hyperion-notification'))).toBe(true);
    });

    test('without the Popover API the toast stays in place', async () => {
        popover.restore();
        document.body.innerHTML = '<div id="home"><hyperion-notification id="hyperion-notification" data-hyperion-notification auto-close="0" hidden></hyperion-notification></div><dialog id="sheet"></dialog>';
        await $('hyperion-notification').updateComplete;
        $('sheet').showModal();
        notify({ tone: 'error', text: 'Something went wrong.' });
        await flush();
        expect($('home').contains($('hyperion-notification'))).toBe(true);
        popover = stubPopover();
    });

    test('a toast removed with the dialog that holds it comes back home and keeps working', async () => {
        await $('hyperion-notification').updateComplete;
        $('sheet').showModal();
        notify({ tone: 'error', text: 'The requested qty is not available' });
        await flush();
        const toast = $('hyperion-notification');
        expect($('sheet').contains(toast)).toBe(true);

        // A swap of the region that holds the open dialog: no close event.
        $('sheet').remove();
        await flush();
        expect($('home').contains(toast)).toBe(true);
        expect(markers()).toBe(0);
        expect(document.getElementById('hyperion-notification')).toBe(toast);

        notify({ tone: 'success', text: 'Added to cart' });
        await flush();
        expect(toast.textContent).toContain('Added to cart');
        expect(popover.isOpen(toast)).toBe(true);
    });

    test('a toast removed with its dialog after its home was swapped away comes back at the end of the body', async () => {
        await $('hyperion-notification').updateComplete;
        $('sheet').showModal();
        notify({ tone: 'error', text: 'The requested qty is not available' });
        await flush();
        const toast = $('hyperion-notification');
        expect($('sheet').contains(toast)).toBe(true);

        // A swap replaces the region that holds the home marker, then the
        // dialog goes away without a close event.
        const region = document.createElement('div');
        region.id = 'home';
        $('home').replaceWith(region);
        expect(markers()).toBe(0);
        $('sheet').remove();
        await flush();
        expect(toast.parentNode).toBe(document.body);
        expect(document.body.lastChild).toBe(toast);
        expect(document.getElementById('hyperion-notification')).toBe(toast);

        notify({ tone: 'success', text: 'Added to cart' });
        await flush();
        expect(toast.textContent).toContain('Added to cart');
        expect(popover.isOpen(toast)).toBe(true);
    });

    test('a toast swapped by an answer inside the dialog stays there and the old one does not come back', async () => {
        await $('hyperion-notification').updateComplete;
        $('sheet').showModal();
        notify({ tone: 'error', text: 'First' });
        await flush();
        const swapped = document.createElement('hyperion-notification');
        swapped.id = 'hyperion-notification';
        swapped.setAttribute('auto-close', '0');
        swapped.innerHTML = '<p>Second</p>';
        $('hyperion-notification').replaceWith(swapped);
        await flush();
        expect($('sheet').contains(swapped)).toBe(true);
        expect(document.querySelectorAll('hyperion-notification')).toHaveLength(1);
        expect(markers()).toBe(1);
    });
});

describe('<hyperion-notification> over two modal dialogs', () => {
    let popover;
    let modal;
    beforeEach(() => {
        popover = stubPopover();
        modal = stubModal();
        document.body.innerHTML = '<div id="home"><hyperion-notification id="hyperion-notification" data-hyperion-notification auto-close="0" hidden></hyperion-notification></div>'
            + '<dialog id="outer"><button id="in-outer" type="button">Outer</button><dialog id="inner"><button id="in-inner" type="button">Inner</button></dialog></dialog>'
            + '<dialog id="first"><button id="in-first" type="button">First</button></dialog>'
            + '<dialog id="second"><button id="in-second" type="button">Second</button></dialog>';
    });
    afterEach(() => {
        modal.restore();
        popover.restore();
        document.body.innerHTML = '';
    });
    const $ = (id) => document.getElementById(id);
    // showModal() moves the focus into the dialog it opens.
    const open = (id, focus) => {
        $(id).showModal();
        $(focus).focus();
    };
    const raise = async (text) => {
        notify({ tone: 'error', text });
        await flush();
        return $('hyperion-notification');
    };

    test('a nested modal gets the toast, its parent gets it back when it closes, then home', async () => {
        await $('hyperion-notification').updateComplete;
        open('outer', 'in-outer');
        open('inner', 'in-inner');
        const toast = await raise('Out of stock');
        expect(toast.parentElement).toBe($('inner'));

        $('inner').close();
        await flush();
        expect(toast.parentElement).toBe($('outer'));
        expect(markers()).toBe(1);

        $('outer').close();
        await flush();
        expect($('home').contains(toast)).toBe(true);
        expect(markers()).toBe(0);
    });

    test('of two sibling modals the one opened last, which holds the focus, gets the toast', async () => {
        await $('hyperion-notification').updateComplete;
        open('second', 'in-second');
        open('first', 'in-first');
        const toast = await raise('Out of stock');
        expect(toast.parentElement).toBe($('first'));
    });

    test('the lower modal closing first leaves the toast in the top one, then it goes home', async () => {
        await $('hyperion-notification').updateComplete;
        open('first', 'in-first');
        open('second', 'in-second');
        const toast = await raise('Out of stock');
        expect(toast.parentElement).toBe($('second'));

        $('first').close();
        await flush();
        expect(toast.parentElement).toBe($('second'));

        $('second').close();
        await flush();
        expect($('home').contains(toast)).toBe(true);
        expect(markers()).toBe(0);
    });

    test('the top modal closing hands the toast to the modal still open, one home marker throughout', async () => {
        await $('hyperion-notification').updateComplete;
        open('first', 'in-first');
        open('second', 'in-second');
        const toast = await raise('Out of stock');
        expect(markers()).toBe(1);

        $('second').close();
        $('in-first').focus();
        await flush();
        expect(toast.parentElement).toBe($('first'));
        expect(markers()).toBe(1);
        expect($('home').firstChild.nodeType).toBe(Node.COMMENT_NODE);

        $('first').close();
        await flush();
        expect($('home').contains(toast)).toBe(true);
        expect($('home').childNodes).toHaveLength(1);
        expect(markers()).toBe(0);
    });
});

describe('<hyperion-notification> content', () => {
    test('draws the icon of its tone and none without a tone', async () => {
        const el = await toast(0);
        expect(el.shadowRoot.querySelector('svg.icon')).toBeNull();
        el.setAttribute('data-tone', 'warning');
        await el.updateComplete;
        const icon = el.shadowRoot.querySelector('svg.icon');
        expect(icon).not.toBeNull();
        expect(icon.getAttribute('aria-hidden')).toBe('true');
    });

    test('the action link of the server stays a real link in the light DOM', async () => {
        const el = document.createElement('hyperion-notification');
        el.setAttribute('data-tone', 'success');
        el.innerHTML = '<p class="font-medium">Added to your cart.</p><a data-hyperion-notification-action href="/checkout/cart/">View cart</a>';
        await mount(el);
        const link = el.querySelector('a[data-hyperion-notification-action]');
        expect(link.getAttribute('href')).toBe('/checkout/cart/');
        expect(link.parentElement).toBe(el);
        expect(el.shadowRoot.querySelector('.body > slot')).not.toBeNull();
    });

    test('Escape inside the toast dismisses it', async () => {
        const el = await toast(0);
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(el.hasAttribute('hidden')).toBe(true);
    });

    test('the close button names itself from close-label', async () => {
        const el = document.createElement('hyperion-notification');
        el.setAttribute('close-label', 'Chiudi notifica');
        await mount(el);
        expect(el.shadowRoot.querySelector('button.close').getAttribute('aria-label')).toBe('Chiudi notifica');
    });
});

describe('hyperion:notify', () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });

    async function placeholder() {
        const el = document.createElement('hyperion-notification');
        el.id = 'hyperion-notification';
        el.setAttribute('data-hyperion-notification', '');
        el.setAttribute('role', 'status');
        el.setAttribute('auto-close', '0');
        el.hidden = true;
        return mount(el);
    }

    test('an error shows as plain text with the error tone, announced assertively, and closes after 8 seconds', async () => {
        const el = await placeholder();
        document.dispatchEvent(new CustomEvent('hyperion:notify', {
            detail: { tone: 'error', text: '<b>Network error.</b>' },
        }));
        await vi.advanceTimersByTimeAsync(0);
        expect(el.hidden).toBe(false);
        expect(el.hasAttribute('role')).toBe(false);
        expect(el.getAttribute('data-tone')).toBe('error');
        await vi.advanceTimersByTimeAsync(20);
        expect(document.getElementById('hyperion-announce-assertive').textContent).toBe('<b>Network error.</b>');
        expect(el.querySelector('p').textContent).toBe('<b>Network error.</b>');
        expect(el.querySelector('b')).toBeNull();
        await vi.advanceTimersByTimeAsync(7979);
        expect(el.hidden).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect(el.hidden).toBe(true);
    });

    test('a success is announced politely, closes after 3.5 seconds, and autoClose 0 keeps a toast', async () => {
        const el = await placeholder();
        document.dispatchEvent(new CustomEvent('hyperion:notify', { detail: { tone: 'success', text: 'Saved' } }));
        await vi.advanceTimersByTimeAsync(20);
        expect(el.hasAttribute('role')).toBe(false);
        expect(document.getElementById('hyperion-announce-polite').textContent).toBe('Saved');
        await vi.advanceTimersByTimeAsync(3480);
        expect(el.hidden).toBe(true);

        document.dispatchEvent(new CustomEvent('hyperion:notify', { detail: { tone: 'warning', text: 'Stays', autoClose: 0 } }));
        await vi.advanceTimersByTimeAsync(60000);
        expect(el.hidden).toBe(false);
        expect(el.getAttribute('data-tone')).toBe('warning');
    });

    test('a second message restarts the timer of a toast already shown', async () => {
        const el = await placeholder();
        document.dispatchEvent(new CustomEvent('hyperion:notify', { detail: { text: 'First', autoClose: 3000 } }));
        await vi.advanceTimersByTimeAsync(2000);
        document.dispatchEvent(new CustomEvent('hyperion:notify', { detail: { text: 'Second', autoClose: 3000 } }));
        await vi.advanceTimersByTimeAsync(2000);
        expect(el.hidden).toBe(false);
        expect(el.textContent).toBe('Second');
        await vi.advanceTimersByTimeAsync(1000);
        expect(el.hidden).toBe(true);
    });

    test('an empty text shows nothing, an unknown tone is an error', async () => {
        const el = await placeholder();
        document.dispatchEvent(new CustomEvent('hyperion:notify', { detail: { text: '  ' } }));
        await vi.advanceTimersByTimeAsync(0);
        expect(el.hidden).toBe(true);
        notify({ tone: 'shout', text: 'Hello' });
        await vi.advanceTimersByTimeAsync(0);
        expect(el.getAttribute('data-tone')).toBe('error');
    });

    test('the toast an answer swaps in keeps the error strings of the placeholder', async () => {
        const first = document.createElement('hyperion-notification');
        first.id = 'hyperion-notification';
        first.setAttribute('data-error-generic', 'Qualcosa non va.');
        first.setAttribute('data-error-status', 'Richiesta non riuscita (%1).');
        first.hidden = true;
        await mount(first);
        first.remove();
        const swapped = document.createElement('hyperion-notification');
        swapped.id = 'hyperion-notification';
        swapped.innerHTML = '<p>Added</p>';
        await mount(swapped);
        expect(swapped.getAttribute('data-error-generic')).toBe('Qualcosa non va.');
        expect(swapped.getAttribute('data-error-status')).toBe('Richiesta non riuscita (%1).');
    });
});

describe('hyperion:cart-added', () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });

    test('marks the submit buttons of the form and the buttons that name it for 1200 ms', async () => {
        await toast(0);
        document.body.insertAdjacentHTML('beforeend', [
            '<form id="product_addtocart_form"><button type="submit" data-k="main">Add</button><button type="button" data-k="other">Other</button></form>',
            '<div><button data-hyperion-atc form="product_addtocart_form" data-k="sticky">Add</button></div>',
            '<form id="other_form"><button type="submit" data-k="foreign">Add</button></form>',
        ].join(''));
        const form = document.getElementById('product_addtocart_form');
        form.dispatchEvent(new CustomEvent('hyperion:cart-added', { bubbles: true, detail: { productId: 7 } }));
        const marked = () => [...document.querySelectorAll('[data-hyperion-added]')].map((b) => b.dataset.k);
        expect(marked()).toEqual(['main', 'sticky']);
        vi.advanceTimersByTime(1199);
        expect(marked()).toEqual(['main', 'sticky']);
        vi.advanceTimersByTime(1);
        expect(marked()).toEqual([]);
    });
});
