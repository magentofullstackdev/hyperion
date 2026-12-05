// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// @vitest-environment jsdom

// hyperion-coupon-form with REAL htmx: the answer to the form's own request
// replaces the element, so the control that had the focus leaves with it;
// the new element gives the focus to the matching control once it has
// settled (Cancel Coupon after an accepted code; after a cancel, the field of
// the form that comes back for a keyboard focus, Apply Discount otherwise; the
// disclosure toggle it was on), only while the focus is lost, and before the
// cart quantity focus of lib/cart-qty.js acts on the same settle. The busy button keeps the focus while its request runs, and
// the message line under the field is not a live region (the toast of the
// answer speaks through the page's announcer regions). jsdom, because htmx
// needs XPath; the server is a stand-in XMLHttpRequest that answers with the
// next markup.

import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import '../hyperion-coupon-form.js';
import { installCartQty } from '../../lib/cart-qty.js';

/** The host cart/coupon.phtml prints, with its skeleton. */
const shell = ({ applied = '', attempted = '', error = '', expanded = true } = {}) => `<hyperion-coupon-form id="hyperion-coupon-form" class="block"
    applied-coupon="${applied}" action-url="/checkout/cart/couponPost/" form-key="fk123"${expanded ? ' expanded' : ''}${attempted ? ` attempted-code="${attempted}" error-message="${error}"` : ''}>
<section class="border-t border-subtle pt-2" data-hyperion-coupon-skeleton>
<details class="group"${expanded || applied || attempted ? ' open' : ''}><summary id="hyperion-coupon-toggle">Apply Discount Code</summary>
<form method="post" action="/checkout/cart/couponPost/" class="mt-3 flex flex-col gap-2">
<input type="hidden" name="form_key" value="fk123">
<div class="flex items-stretch gap-2 min-w-0"><input type="text" name="coupon_code" value="${applied || attempted}"${applied ? ' readonly' : ''}>
<button type="submit"><span>${applied ? 'Cancel Coupon' : 'Apply Discount'}</span></button></div>
<p class="min-h-10 text-sm text-error sm:min-h-5" data-hyperion-coupon-message></p>
<div data-coupon-extra-slot class="empty:hidden"></div>
</form></details></section></hyperion-coupon-form>`;

/** A cart section around the coupon form, with a quantity form of its own. */
const section = (coupon) => `<section id="hyperion-cart-items" data-hyperion-cart-root>
<form id="hyperion-cart-form" hx-post="/checkout/cart/updatePost/" hx-target="#hyperion-cart-items" hx-swap="outerHTML">
<button type="submit" data-update>Update</button></form>
${coupon}
</section><button type="button" id="elsewhere">Elsewhere</button>`;

/** A cart section whose quantity form posts itself on a change of a line's quantity. */
const cartWithLine = (coupon, qty = 2) => `<section id="hyperion-cart-items" data-hyperion-cart-root>
<form id="hyperion-cart-form" hx-post="/checkout/cart/updatePost/" hx-trigger="change" hx-target="#hyperion-cart-items" hx-swap="outerHTML">
<div data-hyperion-cart-item="7"><button type="button" data-hyperion-qty-step="-1">-</button><input type="number" name="cart[7][qty]" value="${qty}" min="1" data-hyperion-qty><button type="button" data-hyperion-qty-step="1">+</button></div>
</form>
${coupon}
</section>`;

let next = '';
// The status of the next answer.
let nextStatus = 200;
// Holds the answer back until the test lets it go.
let hold = null;

class StandInXhr {
    constructor() {
        this.status = 0;
        this.upload = { addEventListener() {} };
    }
    addEventListener() {}
    open(method, url) { this.url = url; }
    setRequestHeader() {}
    overrideMimeType() {}
    getAllResponseHeaders() { return ''; }
    getResponseHeader() { return null; }
    abort() {}
    send() {
        const answer = next;
        const reply = () => {
            this.status = nextStatus;
            this.responseURL = new URL(this.url, document.baseURI).href;
            this.response = this.responseText = answer;
            this.onload();
        };
        const wait = hold ?? Promise.resolve();
        wait.then(() => setTimeout(reply, 0));
    }
}

let realFocus;
let uninstallCart = null;

beforeAll(async () => {
    // htmx asks XPath for an iterator without naming the result type, which
    // jsdom requires.
    const evaluate = XPathExpression.prototype.evaluate;
    XPathExpression.prototype.evaluate = function evaluateAny(node, type = 0, result = null) {
        return evaluate.call(this, node, type, result);
    };
    vi.stubGlobal('XMLHttpRequest', StandInXhr);
    const { default: htmx } = await import('htmx.org/dist/htmx.esm.js');
    window.htmx = htmx;
    // A browser refuses the focus to the content of a closed disclosure.
    realFocus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function focusUnlessClosed(options) {
        const details = this.closest('details');
        if (details && !details.open && this.localName !== 'summary') return;
        realFocus.call(this, options);
    };
});

afterAll(() => {
    HTMLElement.prototype.focus = realFocus;
    vi.unstubAllGlobals();
    delete window.htmx;
});

afterEach(() => {
    vi.restoreAllMocks();
    hold = null;
    nextStatus = 200;
    uninstallCart?.();
    uninstallCart = null;
    document.body.innerHTML = '';
});

const host = () => document.querySelector('hyperion-coupon-form');
const field = () => host().querySelector('form[data-hyperion-coupon-form] input[name="coupon_code"]');
const button = () => host().querySelector('form[data-hyperion-coupon-form] button[type="submit"]');
const summary = () => host().querySelector('details > summary');

async function render(markup) {
    document.body.innerHTML = markup;
    window.htmx.process(document.body);
    await host().updateComplete;
}

/** Every focus counts as a keyboard focus (`:focus-visible`) from now on. */
function keyboardFocus() {
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function matchesVisible(selector) {
        return selector === ':focus-visible' ? this === document.activeElement : matches.call(this, selector);
    });
}

/** Resolves once the element of the answer has settled (the element acts at that settle). */
const settled = (selector) => new Promise((resolve) => {
    const onSettle = (event) => {
        if (!event.target.matches?.(selector)) return;
        document.removeEventListener('htmx:afterSettle', onSettle);
        setTimeout(resolve, 0);
    };
    document.addEventListener('htmx:afterSettle', onSettle);
});

/** Enter on the submit button of the coupon form, answered with `answer`. */
async function submitWith(answer, { before = null } = {}) {
    next = answer;
    const done = settled('hyperion-coupon-form');
    button().focus();
    if (before) {
        let release;
        hold = new Promise((resolve) => { release = resolve; });
        button().click();
        await before();
        release();
    } else {
        button().click();
    }
    await done;
}

describe('hyperion-coupon-form -- the focus after its own answer', () => {
    test('an accepted code hands the focus to Cancel Coupon once the new form has settled', async () => {
        await render(shell());
        field().value = 'H20';
        await submitWith(shell({ applied: 'H20' }));
        await vi.waitFor(() => expect(document.activeElement).toBe(button()));
        expect(button().textContent.trim()).toBe('Cancel Coupon');
    });

    test('a coupon canceled with a pointer hands the focus to Apply Discount, never to the field', async () => {
        await render(shell({ applied: 'H20' }));
        await submitWith(shell());
        await vi.waitFor(() => expect(document.activeElement).toBe(button()));
        expect(button().textContent.trim()).toBe('Apply Discount');
        expect(field().readOnly).toBe(false);
    });

    test('a coupon canceled with the keyboard hands the focus to the field of the form that comes back open', async () => {
        await render(shell({ applied: 'H20' }));
        keyboardFocus();
        await submitWith(shell());
        await vi.waitFor(() => expect(document.activeElement).toBe(field()));
        expect(field().readOnly).toBe(false);
    });

    test('a refused code still gives the focus to the field that holds it', async () => {
        await render(shell());
        field().value = 'NOPE';
        await submitWith(shell({ attempted: 'NOPE', error: 'Not valid.' }));
        await vi.waitFor(() => expect(document.activeElement).toBe(field()));
        expect(field().getAttribute('aria-invalid')).toBe('true');
    });

    test('a shopper who moved on while the request ran keeps the focus', async () => {
        await render(`${shell()}<button type="button" id="elsewhere">Elsewhere</button>`);
        field().value = 'H20';
        await submitWith(shell({ applied: 'H20' }), {
            before: () => document.getElementById('elsewhere').focus(),
        });
        await new Promise((resolve) => setTimeout(resolve, 30));
        expect(document.activeElement).toBe(document.getElementById('elsewhere'));
    });

    test('the focus moves without scrolling for a pointer focus, and scrolls for a keyboard focus', async () => {
        const focus = vi.spyOn(HTMLElement.prototype, 'focus');
        await render(shell());
        field().value = 'H20';
        await submitWith(shell({ applied: 'H20' }));
        await vi.waitFor(() => expect(document.activeElement).toBe(button()));
        expect(focus.mock.calls.at(-1)[0]).toEqual({ preventScroll: true });

        keyboardFocus();
        await submitWith(shell());
        await vi.waitFor(() => expect(document.activeElement).toBe(field()));
        expect(focus.mock.calls.at(-1)[0]).toEqual({ preventScroll: false });
    });
});

describe('hyperion-coupon-form -- the focus after a cart request', () => {
    test('the disclosure toggle focused while a cart request ran keeps the focus after the cart section is replaced', async () => {
        await render(section(shell({ expanded: false })));
        next = section(shell({ expanded: false }));
        const done = settled('[data-hyperion-cart-root]');
        let release;
        hold = new Promise((resolve) => { release = resolve; });
        document.querySelector('[data-update]').click();
        summary().focus();
        release();
        await done;
        await vi.waitFor(() => expect(document.activeElement).toBe(summary()));
    });

    /** A stepper click on the cart line; `moveTo()` runs while the cart answer is held back. */
    async function stepWhileFocusMoves(coupon, moveTo) {
        await render(cartWithLine(coupon));
        uninstallCart = installCartQty(document);
        next = cartWithLine(coupon, 3);
        const done = settled('[data-hyperion-cart-root]');
        let release;
        hold = new Promise((resolve) => { release = resolve; });
        const plus = document.querySelector('[data-hyperion-qty-step="1"]');
        plus.focus();
        plus.click();
        moveTo();
        release();
        await done;
    }

    test('the disclosure toggle focused while a quantity change ran keeps the focus, the quantity field does not take it', async () => {
        await stepWhileFocusMoves(shell({ expanded: false }), () => summary().focus());
        await vi.waitFor(() => expect(document.activeElement).toBe(summary()));
        expect(document.querySelector('[data-hyperion-qty]').value).toBe('3');
    });

    test('Cancel Coupon focused while a quantity change ran keeps the focus, the quantity field does not take it', async () => {
        await stepWhileFocusMoves(shell({ applied: 'H20' }), () => button().focus());
        await vi.waitFor(() => expect(document.activeElement).toBe(button()));
        expect(button().textContent.trim()).toBe('Cancel Coupon');
    });
});

describe('hyperion-coupon-form -- the busy button', () => {
    test('the button keeps the focus while its request runs: aria-disabled and aria-busy, never disabled', async () => {
        await render(shell());
        field().value = 'H20';
        let release;
        hold = new Promise((resolve) => { release = resolve; });
        next = shell({ applied: 'H20' });
        const done = settled('hyperion-coupon-form');
        button().focus();
        button().click();
        await host().updateComplete;
        expect(button().getAttribute('aria-busy')).toBe('true');
        expect(button().getAttribute('aria-disabled')).toBe('true');
        expect(button().disabled).toBe(false);
        expect(document.activeElement).toBe(button());
        release();
        await done;
    });

    test('a second submit while the request runs sends nothing, even when the answer leaves the form in place', async () => {
        await render(shell());
        field().value = 'H20';
        let release;
        hold = new Promise((resolve) => { release = resolve; });
        // An error answer swaps nothing: the form that sent the request stays.
        next = '';
        nextStatus = 500;
        const sent = vi.spyOn(StandInXhr.prototype, 'send');
        const form = host().querySelector('form');
        const ended = new Promise((resolve) => {
            form.addEventListener('htmx:afterRequest', () => setTimeout(resolve, 0), { once: true });
        });
        button().click();
        await host().updateComplete;
        const again = new Event('submit', { bubbles: true, cancelable: true });
        form.dispatchEvent(again);
        expect(again.defaultPrevented).toBe(true);
        release();
        await ended;
        expect(host().querySelector('form')).toBe(form);
        expect(sent).toHaveBeenCalledTimes(1);
        expect(button().hasAttribute('aria-busy')).toBe(false);
    });
});

describe('hyperion-coupon-form -- the message line', () => {
    test('the message line is not a live region: a refused code is tied to the field only', async () => {
        await render(shell({ attempted: 'NOPE', error: 'Not valid.' }));
        const line = host().querySelector('[data-hyperion-coupon-message]');
        expect(line.textContent).toBe('Not valid.');
        expect(line.hasAttribute('aria-live')).toBe(false);
        expect(line.hasAttribute('role')).toBe(false);
        expect(field().getAttribute('aria-describedby')).toBe(line.id);
        expect(field().getAttribute('aria-invalid')).toBe('true');
    });

    test('an empty submit says why through the page\'s assertive region, the line only shows it', async () => {
        document.body.innerHTML = '<div id="hyperion-announce-polite" role="status" aria-live="polite" aria-atomic="true"></div>'
            + '<div id="hyperion-announce-assertive" role="alert" aria-live="assertive" aria-atomic="true"></div>';
        const wrapper = document.createElement('div');
        wrapper.innerHTML = shell();
        document.body.appendChild(wrapper.firstElementChild);
        window.htmx.process(document.body);
        await host().updateComplete;
        field().value = '';
        const event = new Event('submit', { bubbles: true, cancelable: true });
        host().querySelector('form').dispatchEvent(event);
        await host().updateComplete;
        expect(event.defaultPrevented).toBe(true);
        await vi.waitFor(() => expect(document.getElementById('hyperion-announce-assertive').textContent).toBe('This is a required field.'));
        const line = host().querySelector('[data-hyperion-coupon-message]');
        expect(line.textContent).toBe('This is a required field.');
        expect(line.hasAttribute('aria-live')).toBe(false);
        expect(document.activeElement).toBe(field());
    });
});
