// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-quick-add -- the options dialog of a product tile: it opens at
// once with the skeleton, loads each product once through htmx, shows an
// error with Try again, closes after a successful add and gives the focus
// back to its opener.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import '../hyperion-quick-add.js';
import { HyperionQuickAdd } from '../quick-add.js';
import { resetScrollLock } from '../../lib/scroll-lock.js';

// The host as the page prints it: no status or alert line (the component adds them).
const host = `
<button id="opener" type="button" data-hyperion-quick-add="42" data-product-url="/hoodie.html" aria-haspopup="dialog">Quick add</button>
<button id="other" type="button" data-hyperion-quick-add="43" aria-haspopup="dialog">Quick add</button>
<ol data-hyperion-tiles data-hyperion-list-mode="grid"><li data-hyperion-tile><a href="/square.html"><img data-tile-image src="/s.jpg" width="400" height="400" alt=""></a>
<a id="square-tile" href="/square.html" data-hyperion-quick-add="44" aria-haspopup="dialog">Choose options</a></li></ol>
<ol data-hyperion-tiles data-hyperion-list-mode="list"><li data-hyperion-tile><a href="/row.html"><img data-tile-image src="/r.jpg" width="240" height="300" alt=""></a>
<a id="list-tile" href="/row.html" data-hyperion-quick-add="45" aria-haspopup="dialog">Choose options</a></li></ol>
<div id="hyperion-notification" data-hyperion-notification data-error-generic="Something went wrong." data-error-network="Check your connection." data-error-status="Request failed (%1)." data-error-rate-limit="Too many requests, wait %1 seconds." hidden></div>
<hyperion-quick-add fragment-url="/hyperion/product/quickadd/" loading-label="Loading product..." error-label="We could not load this product. Try again." retry-label="Try again" details-label="View full details" close-label="Close"><dialog id="hyperion-quick-add" aria-labelledby="hyperion-quick-add-title"><div><h2 id="hyperion-quick-add-title">Quick add</h2><button id="close" data-hyperion-quick-add-close aria-label="Close">x</button></div><div id="body" data-hyperion-quick-add-body></div></dialog></hyperion-quick-add>`;

const content = (id, image = '') => `<div data-hyperion-quick-add-content="${id}">${image}
    <h3 id="hyperion-quick-add-name-${id}" data-hyperion-quick-add-name>Hoodie ${id}</h3>
    <form id="hyperion-quick-add-form-${id}" hx-post="/checkout/cart/add/" hx-select="#hyperion-notification"><button id="submit-${id}" type="submit" data-hyperion-atc>Add to Cart</button></form>
</div>`;

const HOOKS = {
    skeleton: '[data-hyperion-quick-add-skeleton]',
    plate: '[data-hyperion-quick-add-plate]',
    status: '[data-hyperion-quick-add-status]',
    alert: '[data-hyperion-quick-add-alert]',
};
const $ = (id) => (HOOKS[id] ? document.querySelector(HOOKS[id]) : document.getElementById(id));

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

    describe('a failed add', () => {
        // htmx dispatches htmx:beforeSwap on the swap target (the page toast)
        // with the requesting form in `requestConfig.elt`.
        const swap = (form, { status, body = '', headers = {}, isError = status >= 400 } = {}) => {
            const detail = {
                xhr: { status, responseText: body, getResponseHeader: (name) => headers[name] ?? null },
                requestConfig: { elt: form },
                shouldSwap: !isError,
                isError,
            };
            const event = new CustomEvent('htmx:beforeSwap', { bubbles: true, cancelable: true, detail });
            $('hyperion-notification').dispatchEvent(event);
            return event;
        };
        const REFUSAL = '<div id="hyperion-notification" data-hyperion-notification data-tone="error" role="alert">'
            + '<p class="font-medium">The requested qty\n  is not available</p></div>';
        let pageListener;
        let pageErrors;

        // Stand-ins of the page's body listeners: what reaches them would
        // become a page toast.
        beforeEach(() => {
            pageErrors = [];
            pageListener = (event) => pageErrors.push(event.type);
            for (const type of ['htmx:responseError', 'htmx:sendError', 'htmx:timeout']) document.body.addEventListener(type, pageListener);
            el.open(42, '', $('opener'));
            answer(0);
        });

        afterEach(() => {
            for (const type of ['htmx:responseError', 'htmx:sendError', 'htmx:timeout']) document.body.removeEventListener(type, pageListener);
        });

        test('a 422 that carries the count still updates the badge and writes the line, and no toast is swapped in', () => {
            const counted = '<span id="hyperion-mini-cart-count" hx-swap-oob="true">2</span>';
            const event = swap($('hyperion-quick-add-form-42'), { status: 422, body: REFUSAL + counted, isError: true });
            // Not canceled: htmx swaps the out of band parts of the rewritten
            // answer, and the main swap does nothing.
            expect(event.defaultPrevented).toBe(false);
            expect(event.detail.shouldSwap).toBe(true);
            expect(event.detail.isError).toBe(false);
            expect(event.detail.swapOverride).toBe('none');
            expect(event.detail.serverResponse).toBe(counted);
            expect($('alert').textContent).toBe('The requested qty is not available');
            expect($('hyperion-quick-add').open).toBe(true);
            expect($('hyperion-notification').hidden).toBe(true);
            expect(document.activeElement).toBe($('close'));

            $('hyperion-quick-add-form-42').dispatchEvent(new CustomEvent('htmx:beforeRequest', { bubbles: true, detail: {} }));
            expect($('alert').textContent).toBe('');
        });

        test('a toast marked out of band leaves the answer too', () => {
            const oob = '<div id="hyperion-notification" data-hyperion-notification hx-swap-oob="true" data-tone="error"><p>Invalid form key.</p></div>';
            const event = swap($('hyperion-quick-add-form-42'), { status: 422, body: `<span id="x">kept</span>${oob}` });
            expect(event.detail.serverResponse).toBe('<span id="x">kept</span>');
            expect($('alert').textContent).toBe('Invalid form key.');
        });

        test('a 422 whose toast has no text says the generic phrase', () => {
            swap($('hyperion-quick-add-form-42'), { status: 422, body: '<div id="hyperion-notification" data-hyperion-notification></div>' });
            expect($('alert').textContent).toBe('Something went wrong.');
        });

        test('a 500, a 429 with Retry-After and a 429 without it say the shared phrase in the line, never on the page', () => {
            const form = $('hyperion-quick-add-form-42');
            expect(swap(form, { status: 500, body: 'Server error' }).defaultPrevented).toBe(true);
            expect($('alert').textContent).toBe('Request failed (500).');
            expect(swap(form, { status: 429, headers: { 'Retry-After': '30' } }).defaultPrevented).toBe(true);
            expect($('alert').textContent).toBe('Too many requests, wait 30 seconds.');
            swap(form, { status: 429 });
            expect($('alert').textContent).toBe('Request failed (429).');
            expect(pageErrors).toEqual([]);
            expect($('hyperion-notification').hidden).toBe(true);
            expect($('hyperion-quick-add').open).toBe(true);
        });

        test('a network error and a timeout say the network phrase and stop at the dialog', () => {
            const form = $('hyperion-quick-add-form-42');
            const notify = vi.fn();
            document.addEventListener('hyperion:notify', notify);
            try {
                form.dispatchEvent(new CustomEvent('htmx:sendError', { bubbles: true, detail: { xhr: { status: 0 }, elt: form } }));
                expect($('alert').textContent).toBe('Check your connection.');
                form.dispatchEvent(new CustomEvent('htmx:beforeRequest', { bubbles: true, detail: {} }));
                form.dispatchEvent(new CustomEvent('htmx:timeout', { bubbles: true, detail: { xhr: { status: 0 }, elt: form } }));
                expect($('alert').textContent).toBe('Check your connection.');
            } finally {
                document.removeEventListener('hyperion:notify', notify);
            }
            expect(pageErrors).toEqual([]);
            expect(notify).not.toHaveBeenCalled();
        });

        test('a whole page answer the page would refuse to swap says the generic phrase', () => {
            const form = $('hyperion-quick-add-form-42');
            form.removeAttribute('hx-select');
            const event = swap(form, { status: 200, body: '<!doctype html><html><body>Product</body></html>' });
            expect(event.defaultPrevented).toBe(true);
            expect($('alert').textContent).toBe('Something went wrong.');
        });

        test('a successful answer is swapped as usual', () => {
            const event = swap($('hyperion-quick-add-form-42'), { status: 200, body: '<div id="hyperion-notification" data-hyperion-notification data-tone="success"><p>Added</p></div>' });
            expect(event.defaultPrevented).toBe(false);
            expect(event.detail.shouldSwap).toBe(true);
            expect($('alert').textContent).toBe('');
        });

        test('a request of a form outside the dialog is left to the page', () => {
            document.body.insertAdjacentHTML('beforeend', '<form id="tile-form" hx-post="/checkout/cart/add/"><button type="submit" data-hyperion-atc>Add to Cart</button></form>');
            const form = $('tile-form');
            const event = swap(form, { status: 422, body: REFUSAL, isError: true });
            expect(event.defaultPrevented).toBe(false);
            expect(swap(form, { status: 500 }).defaultPrevented).toBe(false);
            form.dispatchEvent(new CustomEvent('htmx:sendError', { bubbles: true, detail: { xhr: { status: 0 }, elt: form } }));
            expect(pageErrors).toEqual(['htmx:sendError']);
            expect($('alert').textContent).toBe('');
        });

        test('the answer of a product the dialog no longer shows is left to the page', () => {
            const form = $('hyperion-quick-add-form-42');
            el.close();
            el.open(43, '', $('other'));
            answer(1);
            const event = swap(form, { status: 422, body: REFUSAL, isError: true });
            expect(event.defaultPrevented).toBe(false);
            expect(event.detail.swapOverride).toBeUndefined();
            expect(event.detail.serverResponse).toBeUndefined();
            expect(swap(form, { status: 500 }).defaultPrevented).toBe(false);
            form.dispatchEvent(new CustomEvent('htmx:sendError', { bubbles: true, detail: { xhr: { status: 0 }, elt: form } }));
            expect(pageErrors).toEqual(['htmx:sendError']);
            expect($('alert').textContent).toBe('');
        });

        test('a failure that arrives after the dialog closed is left to the page', () => {
            const form = $('hyperion-quick-add-form-42');
            el.close();
            expect(swap(form, { status: 500 }).defaultPrevented).toBe(false);
            form.dispatchEvent(new CustomEvent('htmx:timeout', { bubbles: true, detail: { xhr: { status: 0 }, elt: form } }));
            expect(pageErrors).toEqual(['htmx:timeout']);
        });
    });

    test('an id that is not a product id opens nothing', () => {
        el.open('abc', '', $('opener'));
        expect($('hyperion-quick-add').open).toBe(false);
        expect(window.htmx.ajax).not.toHaveBeenCalled();
    });

    test('adds its status and alert lines after the body, once', () => {
        const dialog = $('hyperion-quick-add');
        expect(dialog.querySelectorAll('[role="status"]')).toHaveLength(1);
        expect(dialog.querySelectorAll('[role="alert"]')).toHaveLength(1);
        expect($('status').classList.contains('sr-only')).toBe(true);
        expect($('body').compareDocumentPosition($('alert')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        el.open(42, '', $('opener'));
        el.close();
        el.open(42, '', $('opener'));
        expect(dialog.querySelectorAll('[role="status"]')).toHaveLength(1);
        expect(dialog.querySelectorAll('[role="alert"]')).toHaveLength(1);
    });

    describe('skeleton image plate', () => {
        test('takes the ratio of the grid tile image that opened the dialog', () => {
            el.open(44, '', $('square-tile'));
            expect($('plate').style.aspectRatio).toBe('400 / 400');
        });

        test('takes the ratio of an image loaded before when the opener shows another image id', () => {
            el.open(42, '', $('opener'));
            answer(0, { html: content(42, '<img src="/h.jpg" width="400" height="600" alt="">') });
            el.open(45, '', $('list-tile'));
            expect($('skeleton').hidden).toBe(false);
            expect($('plate').style.aspectRatio).toBe('400 / 600');
        });

        test('keeps its 4:5 box without a known ratio', () => {
            el.open(42, '', $('opener'));
            expect($('plate').style.aspectRatio).toBe('');
            expect($('plate').className).toContain('aspect-[4/5]');
        });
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

    // The loader holds back a plain click on a link trigger while the chunk
    // loads and follows the link unless install() answers true.
    describe('the passed click', () => {
        // A click the browser dispatched before the listener existed: held
        // back by the loader, never seen by this component.
        const held = (trigger, init = {}) => {
            const click = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
            Object.defineProperty(click, 'target', { value: trigger });
            click.preventDefault();
            return click;
        };

        test('answers true when it opened the dialog for the trigger', () => {
            expect(HyperionQuickAdd.install(document, held($('square-tile')))).toBe(true);
            expect($('hyperion-quick-add').open).toBe(true);
            expect(requests[0].url).toBe('/hyperion/product/quickadd/?id=44');
        });

        test('answers false without a host in the page', () => {
            el.remove();
            expect(HyperionQuickAdd.install(document, held($('square-tile')))).toBe(false);
        });

        test('answers false for a host without a dialog', () => {
            $('hyperion-quick-add').remove();
            expect(HyperionQuickAdd.install(document, held($('square-tile')))).toBe(false);
            expect(el.open(44, '', $('square-tile'))).toBe(false);
        });

        test('a host without the options body answers false and opens nothing', () => {
            $('body').remove();
            expect(HyperionQuickAdd.install(document, held($('square-tile')))).toBe(false);
            expect(el.open(44, '', $('square-tile'))).toBe(false);
            expect($('hyperion-quick-add').open).toBe(false);
            expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(false);
            expect(window.htmx.ajax).not.toHaveBeenCalled();
        });

        test('answers false for an id that is not a product id', () => {
            $('square-tile').setAttribute('data-hyperion-quick-add', 'abc');
            expect(HyperionQuickAdd.install(document, held($('square-tile')))).toBe(false);
            expect($('hyperion-quick-add').open).toBe(false);
        });

        test('answers false without a fragment URL', () => {
            el.fragmentUrl = '';
            expect(HyperionQuickAdd.install(document, held($('square-tile')))).toBe(false);
            expect($('hyperion-quick-add').open).toBe(false);
            expect(window.htmx.ajax).not.toHaveBeenCalled();
        });

        test('answers false for a modified click on a link', () => {
            expect(HyperionQuickAdd.install(document, held($('square-tile'), { ctrlKey: true }))).toBe(false);
            expect($('hyperion-quick-add').open).toBe(false);
        });

        test('answers false for an intent event, no event or a click outside a trigger', () => {
            const enter = new Event('pointerenter');
            Object.defineProperty(enter, 'target', { value: $('square-tile') });
            expect(HyperionQuickAdd.install(document, enter)).toBe(false);
            expect(HyperionQuickAdd.install(document)).toBe(false);
            expect(HyperionQuickAdd.install(document, held($('body')))).toBe(false);
        });

        test('answers true once for the same event passed twice', () => {
            const click = held($('square-tile'));
            expect(HyperionQuickAdd.install(document, click)).toBe(true);
            expect(HyperionQuickAdd.install(document, click)).toBe(false);
            expect(window.htmx.ajax).toHaveBeenCalledTimes(1);
        });

        test('a later click keeps its default when the dialog cannot open, and loses it when it opens', () => {
            HyperionQuickAdd.install(document);
            const kept = [];
            // After the document listener: record, then stop the navigation of the test page.
            const record = (event) => {
                kept.push(!event.defaultPrevented);
                event.preventDefault();
            };
            window.addEventListener('click', record);
            try {
                $('square-tile').setAttribute('data-hyperion-quick-add', 'abc');
                $('square-tile').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
                $('square-tile').setAttribute('data-hyperion-quick-add', '44');
                $('square-tile').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            } finally {
                window.removeEventListener('click', record);
            }
            expect(kept).toEqual([true, false]);
            expect($('hyperion-quick-add').open).toBe(true);
        });
    });
});

describe('quick add markup', () => {
    const HERE = dirname(fileURLToPath(import.meta.url));
    const THEME = resolve(HERE, '../../../../../../../app/design/frontend/Magentofullstackdev/hyperion');
    const SRC = resolve(HERE, '../../..');
    const fragment = readFileSync(`${THEME}/Magento_Catalog/templates/product/list/quick-add.phtml`, 'utf8');
    const notifications = readFileSync(`${THEME}/Magento_Theme/templates/html/notifications.phtml`, 'utf8');

    // The ratio map of the fragment: reduced "w/h" key to its literal box class.
    const ratioMap = () => {
        const start = fragment.indexOf('$ratioClasses = [');
        const body = fragment.slice(start, fragment.indexOf('];', start));
        return Object.fromEntries([...body.matchAll(/'(\d+\/\d+)' => '([^']+)'/g)].map((m) => [m[1], m[2]]));
    };
    const reduce = (width, height) => {
        let [divisor, rest] = [width, height];
        while (rest > 0) [divisor, rest] = [rest, divisor % rest];
        return `${width / divisor}/${height / divisor}`;
    };

    test.each([
        [400, 500, 'aspect-[4/5]'],
        [400, 400, 'aspect-square'],
    ])('a %ix%i image gets the box %s and is never cropped', (width, height, box) => {
        expect(ratioMap()[reduce(width, height)]).toBe(box);
        expect(fragment).toContain("<?= /* @noEscape -- a literal class */ $ratioClass ?> w-24 shrink-0 self-start");
    });

    test('a ratio outside the map gets no box and the image keeps its own ratio', () => {
        expect(ratioMap()[reduce(500, 700)]).toBeUndefined();
        expect(fragment).toContain("$ratioClass = $ratioClasses[$ratioKey] ?? '';");
        expect(fragment).toContain("<?= $ratioClass !== '' ? 'h-full' : 'h-auto' ?> w-full object-cover");
        expect(fragment).toMatch(/width="<\?= \(int\) \$imageWidth \?>" height="<\?= \(int\) \$imageHeight \?>"/);
    });

    test('the dialog offers every option of the product', () => {
        expect(fragment).toContain('getEncodedConfigAttribute($product, true, true)');
        expect(fragment).toContain('getSkeletonRows($product, true, true)');
    });

    test('the Add to Cart bar sticks inside the form that holds the options', () => {
        const form = fragment.slice(fragment.indexOf('<form id='), fragment.indexOf('</form>'));
        expect(form).toContain('<hyperion-swatches');
        expect(form).toMatch(/class="sticky -bottom-3[^"]*-mb-3[^"]*" data-hyperion-quick-add-bar>\s*<button type="submit" data-hyperion-atc/);
    });

    test('the host every page prints stays within 600 bytes', () => {
        const line = notifications.split('\n').find((l) => l.startsWith('<hyperion-quick-add '));
        // Each echo replaced by what it prints in English: the fragment URL of a
        // store without a store code, the phrase, or the sprite icon.
        const html = line.replace(/<\?=([\s\S]*?)\?>/g, (_m, code) => {
            if (code.includes('quickadd')) return 'https://shop.example.com/hyperion/product/quickadd/';
            if (code.includes('closeLabel')) return 'Close';
            if (code.includes("render('close'")) return '<svg aria-hidden="true" focusable="false"><use href="#hi-close"/></svg>';
            return /__\('([^']*)'\)/.exec(code)[1];
        });
        expect(html).toMatch(/<\/hyperion-quick-add>$/);
        expect(new TextEncoder().encode(html).length).toBeLessThanOrEqual(600);
    });

    test('the quick add styles stay out of the critical sheets', () => {
        const dir = `${SRC}/css/critical`;
        for (const name of ['category.css', 'cms.css', 'product.css']) {
            expect(readFileSync(`${dir}/${name}`, 'utf8')).not.toContain('_quick-add.css');
        }
        expect(readFileSync(`${SRC}/css/source/critical.css`, 'utf8')).not.toContain('_quick-add.css');
    });
});
