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

    test('an error shows as plain text in an alert and closes after 8 seconds', async () => {
        const el = await placeholder();
        document.dispatchEvent(new CustomEvent('hyperion:notify', {
            detail: { tone: 'error', text: '<b>Network error.</b>' },
        }));
        await vi.advanceTimersByTimeAsync(0);
        expect(el.hidden).toBe(false);
        expect(el.getAttribute('role')).toBe('alert');
        expect(el.getAttribute('data-tone')).toBe('error');
        expect(el.querySelector('p').textContent).toBe('<b>Network error.</b>');
        expect(el.querySelector('b')).toBeNull();
        await vi.advanceTimersByTimeAsync(7999);
        expect(el.hidden).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect(el.hidden).toBe(true);
    });

    test('a success is a status, closes after 3.5 seconds, and autoClose 0 keeps a toast', async () => {
        const el = await placeholder();
        document.dispatchEvent(new CustomEvent('hyperion:notify', { detail: { tone: 'success', text: 'Saved' } }));
        await vi.advanceTimersByTimeAsync(0);
        expect(el.getAttribute('role')).toBe('status');
        await vi.advanceTimersByTimeAsync(3500);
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
