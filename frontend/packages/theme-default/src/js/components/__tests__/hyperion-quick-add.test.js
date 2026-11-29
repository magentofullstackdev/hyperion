// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-quick-add -- the options dialog of a product tile: it opens at
// once with the skeleton, loads each product once through htmx, shows an
// error with Try again, closes after a successful add and gives the focus
// back to its opener.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import '../hyperion-quick-add.js';
import { HyperionQuickAdd } from '../quick-add.js';
import { resetScrollLock } from '../../lib/scroll-lock.js';

const host = `
<button id="opener" type="button" data-hyperion-quick-add="42" data-product-url="/hoodie.html" aria-haspopup="dialog">Quick add</button>
<button id="other" type="button" data-hyperion-quick-add="43" aria-haspopup="dialog">Quick add</button>
<div id="hyperion-notification" data-hyperion-notification data-error-generic="Something went wrong." hidden></div>
<hyperion-quick-add fragment-url="/hyperion/product/quickadd/" loading-label="Loading product..."
    error-label="We could not load this product. Try again." retry-label="Try again"
    details-label="View full details" close-label="Close">
    <dialog id="hyperion-quick-add" aria-labelledby="hyperion-quick-add-title" data-hyperion-quick-add-dialog>
        <div><h2 id="hyperion-quick-add-title">Quick add</h2>
        <button id="close" type="button" data-hyperion-quick-add-close aria-label="Close">x</button></div>
        <div id="body" data-hyperion-quick-add-body></div>
        <p id="status" class="sr-only" role="status" data-hyperion-quick-add-status></p>
        <p id="alert" role="alert" data-hyperion-quick-add-alert></p>
    </dialog>
</hyperion-quick-add>`;

const content = (id) => `<div data-hyperion-quick-add-content="${id}">
    <h3 id="hyperion-quick-add-name-${id}" data-hyperion-quick-add-name>Hoodie ${id}</h3>
    <form id="hyperion-quick-add-form-${id}" hx-post="/checkout/cart/add/"><button id="submit-${id}" type="submit">Add to Cart</button></form>
</div>`;

const $ = (id) => (id === 'skeleton'
    ? document.querySelector('[data-hyperion-quick-add-skeleton]')
    : document.getElementById(id));
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

// htmx.ajax stand in: the test answers each request with `answer()`.
let requests;
function answer(index, { status = 200, html = '' } = {}) {
    const { url, context } = requests[index];
    const ok = status >= 200 && status < 300;
    if (ok) context.target.innerHTML = html || content(new URL(url, 'https://shop.test').searchParams.get('id'));
    else context.source.dispatchEvent(new CustomEvent('htmx:responseError', { bubbles: true, detail: { xhr: { status } } }));
    context.source.dispatchEvent(new CustomEvent('htmx:afterRequest', {
        bubbles: true,
        detail: { successful: ok, xhr: { status } },
    }));
}

describe('hyperion-quick-add', () => {
    let el;

    beforeEach(async () => {
        resetScrollLock();
        requests = [];
        window.htmx = {
            ajax: vi.fn((verb, url, context) => {
                requests.push({ verb, url, context });
                return Promise.resolve();
            }),
        };
        document.body.innerHTML = host;
        el = document.querySelector('hyperion-quick-add');
        await el.updateComplete;
    });

    afterEach(() => {
        if ($('hyperion-quick-add')?.open) $('hyperion-quick-add').close();
        resetScrollLock();
        delete window.htmx;
        vi.restoreAllMocks();
        document.body.innerHTML = '';
    });

    test('opens at once with the skeleton and the focus on the close button, then shows the product', () => {
        el.open(42, '', $('opener'));
        expect($('hyperion-quick-add').open).toBe(true);
        expect(document.activeElement).toBe($('close'));
        expect($('skeleton').hidden).toBe(false);
        expect($('skeleton').getAttribute('aria-hidden')).toBe('true');
        expect($('status').textContent).toBe('Loading product...');
        expect($('body').getAttribute('aria-busy')).toBe('true');
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(true);
        expect(window.htmx.ajax).toHaveBeenCalledTimes(1);
        expect(requests[0].verb).toBe('GET');
        expect(requests[0].url).toBe('/hyperion/product/quickadd/?id=42');
        expect(requests[0].context.swap).toBe('innerHTML');
        expect(requests[0].context.source).toBe(requests[0].context.target);
        expect($('body').contains(requests[0].context.target)).toBe(true);

        answer(0);
        expect($('skeleton').hidden).toBe(true);
        expect($('status').textContent).toBe('');
        expect($('body').hasAttribute('aria-busy')).toBe(false);
        const container = requests[0].context.target;
        expect(container.hidden).toBe(false);
        expect(container.querySelector('form')).not.toBeNull();
        expect($('hyperion-quick-add').getAttribute('aria-labelledby')).toBe('hyperion-quick-add-title hyperion-quick-add-name-42');
    });

    test('each product is requested once in the life of the page', () => {
        el.open(42, '', $('opener'));
        answer(0);
        el.close();
        el.open(42, '', $('opener'));
        expect(window.htmx.ajax).toHaveBeenCalledTimes(1);
        expect(requests[0].context.target.hidden).toBe(false);

        el.open(43, '/custom/url?id=43', $('other'));
        expect(window.htmx.ajax).toHaveBeenCalledTimes(2);
        expect(requests[1].url).toBe('/custom/url?id=43');
        expect(requests[0].context.target.hidden).toBe(true);
        expect($('skeleton').hidden).toBe(false);
        answer(1);
        expect(requests[1].context.target.hidden).toBe(false);

        el.open(42, '', $('opener'));
        expect(window.htmx.ajax).toHaveBeenCalledTimes(2);
        expect(requests[0].context.target.hidden).toBe(false);
        expect(requests[1].context.target.hidden).toBe(true);
    });

    test('a late answer for a product the shopper left is kept hidden for later', () => {
        el.open(42, '', $('opener'));
        el.open(43, '', $('other'));
        answer(0);
        expect(requests[0].context.target.hidden).toBe(true);
        expect($('skeleton').hidden).toBe(false);
        el.open(42, '', $('opener'));
        expect(window.htmx.ajax).toHaveBeenCalledTimes(2);
        expect(requests[0].context.target.hidden).toBe(false);
    });

    test('a failed load shows the error, Try again and the product link, and keeps the page toast quiet', () => {
        const pageToast = vi.fn();
        document.body.addEventListener('htmx:responseError', pageToast);
        el.open(42, '', $('opener'));
        answer(0, { status: 404 });
        expect(pageToast).not.toHaveBeenCalled();
        const box = $('body').querySelector('[data-hyperion-quick-add-error]');
        expect(box).not.toBeNull();
        expect(box.querySelector('[role="alert"]').textContent).toBe('We could not load this product. Try again.');
        expect(box.querySelector('a').getAttribute('href')).toBe('/hoodie.html');
        expect(box.querySelector('a').textContent).toBe('View full details');
        expect($('skeleton').hidden).toBe(true);
        expect($('body').querySelector('[data-hyperion-quick-add-product]')).toBeNull();

        box.querySelector('[data-hyperion-quick-add-retry]').click();
        expect(window.htmx.ajax).toHaveBeenCalledTimes(2);
        expect($('body').querySelector('[data-hyperion-quick-add-error]')).toBeNull();
        expect($('skeleton').hidden).toBe(false);
        expect(document.activeElement).toBe($('close'));
        answer(1);
        expect(requests[1].context.target.hidden).toBe(false);
    });

    test('without htmx the dialog shows the error state', () => {
        delete window.htmx;
        el.open(42, '', $('opener'));
        expect($('body').querySelector('[data-hyperion-quick-add-error]')).not.toBeNull();
    });

    test('closing returns the focus to the opener without scrolling and releases the scroll lock', () => {
        const focus = vi.spyOn($('opener'), 'focus');
        el.open(42, '', $('opener'));
        $('close').click();
        expect($('hyperion-quick-add').open).toBe(false);
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(false);
    });

    test('a click on the backdrop closes the dialog, a click inside does not', () => {
        el.open(42, '', $('opener'));
        answer(0);
        $('hyperion-quick-add-name-42').click();
        expect($('hyperion-quick-add').open).toBe(true);
        $('hyperion-quick-add').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect($('hyperion-quick-add').open).toBe(false);
    });

    test('a successful add closes the dialog', () => {
        el.open(42, '', $('opener'));
        answer(0);
        $('hyperion-quick-add-form-42').dispatchEvent(new CustomEvent('hyperion:cart-added', { bubbles: true, detail: { productId: 42 } }));
        expect($('hyperion-quick-add').open).toBe(false);
    });

    test('a refused add keeps the dialog open and writes the toast text into its alert line', async () => {
        el.open(42, '', $('opener'));
        answer(0);
        const form = $('hyperion-quick-add-form-42');
        const toast = $('hyperion-notification');
        toast.hidden = false;
        toast.setAttribute('data-tone', 'error');
        toast.innerHTML = '<p class="font-medium">The requested qty is not available</p>';
        form.dispatchEvent(new CustomEvent('htmx:afterRequest', { bubbles: true, detail: { successful: true, xhr: { status: 422 } } }));
        await flush();
        expect($('hyperion-quick-add').open).toBe(true);
        expect($('alert').textContent).toBe('The requested qty is not available');

        form.dispatchEvent(new CustomEvent('htmx:beforeRequest', { bubbles: true, detail: {} }));
        expect($('alert').textContent).toBe('');

        toast.hidden = true;
        form.dispatchEvent(new CustomEvent('htmx:afterRequest', { bubbles: true, detail: { successful: false, xhr: { status: 0 } } }));
        await flush();
        expect($('alert').textContent).toBe('Something went wrong.');
    });

    test('an id that is not a product id opens nothing', () => {
        el.open('abc', '', $('opener'));
        expect($('hyperion-quick-add').open).toBe(false);
        expect(window.htmx.ajax).not.toHaveBeenCalled();
    });

    describe('triggers', () => {
        test('the click that loaded the chunk opens the dialog once', () => {
            const click = new MouseEvent('click', { bubbles: true, cancelable: true });
            $('opener').dispatchEvent(click);
            HyperionQuickAdd.install(document, click);
            expect($('hyperion-quick-add').open).toBe(true);
            expect(window.htmx.ajax).toHaveBeenCalledTimes(1);
            expect(requests[0].url).toBe('/hyperion/product/quickadd/?id=42');
            HyperionQuickAdd.install(document, click);
            expect(window.htmx.ajax).toHaveBeenCalledTimes(1);
        });

        test('an intent event other than a click opens nothing', () => {
            const enter = new Event('pointerenter');
            $('opener').dispatchEvent(enter);
            HyperionQuickAdd.install(document, enter);
            expect($('hyperion-quick-add').open).toBe(false);
        });

        test('a click after the install opens through the listener, not twice', () => {
            HyperionQuickAdd.install(document);
            const click = new MouseEvent('click', { bubbles: true, cancelable: true });
            $('other').dispatchEvent(click);
            expect($('hyperion-quick-add').open).toBe(true);
            HyperionQuickAdd.install(document, click);
            expect(window.htmx.ajax).toHaveBeenCalledTimes(1);
            expect(requests[0].url).toBe('/hyperion/product/quickadd/?id=43');
        });
    });
});
