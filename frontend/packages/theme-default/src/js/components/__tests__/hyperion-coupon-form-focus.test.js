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
// answer speaks through the page's announcer regions). A cart answer that
// replaces the section around the form hands the form's state (open, typed
// code, caret, focus, a submit in flight) to the new element, and the form's
// own answer that arrives after such a swap lands in the live form, and the
// focused control stays where it was in the viewport. jsdom, because htmx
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
// How many answers htmx has handled so far.
let answered = 0;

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
            try {
                this.onload();
            } finally {
                answered += 1;
            }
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

/** No focus counts as a keyboard focus (`:focus-visible`) from now on. */
function pointerFocus() {
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function matchesNotVisible(selector) {
        return selector === ':focus-visible' ? false : matches.call(this, selector);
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

/**
 * The element of an answer replaced `previous` and finished its render: a
 * focus or scroll it does at its settle has run by then (synchronously, or on
 * `updateComplete` when the settle came before its first render).
 */
async function replacedAndRendered(previous) {
    await vi.waitFor(() => expect(host()).not.toBe(previous));
    await host().updateComplete;
}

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
        const before = host();
        await submitWith(shell({ applied: 'H20' }), {
            before: () => document.getElementById('elsewhere').focus(),
        });
        await replacedAndRendered(before);
        expect(button().textContent.trim()).toBe('Cancel Coupon');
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
    test('the button keeps the focus while its request runs: aria-busy only, never disabled or aria-disabled', async () => {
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
        expect(button().hasAttribute('aria-disabled')).toBe(false);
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

describe('hyperion-coupon-form -- a cart answer while the shopper is in the form', () => {
    const toast = '<div id="hyperion-test-toast"></div>';
    const emptyCart = '<section id="hyperion-cart-items" data-hyperion-cart-root><p>Your cart is empty.</p></section>';
    const withToast = (markup, text) => `${markup}<div id="hyperion-test-toast" hx-swap-oob="true">${text}</div>`;

    /** Opens the disclosure as the shopper does. */
    async function openForm() {
        const details = host().querySelector('details');
        details.open = true;
        details.dispatchEvent(new Event('toggle'));
        await host().updateComplete;
    }

    /** A submit of the cart form (a quantity change, an estimate...), answered with `answer`. */
    async function cartAnswer(answer) {
        next = answer;
        const done = settled('[data-hyperion-cart-root]');
        window.htmx.trigger(document.getElementById('hyperion-cart-form'), 'submit');
        await done;
    }

    /** Sends the coupon form with its answer held back; resolves to the function that lets it go. */
    async function holdCouponSubmit(answer) {
        next = answer;
        let release;
        hold = new Promise((resolve) => { release = resolve; });
        button().focus();
        button().click();
        await host().updateComplete;
        hold = null;
        return release;
    }

    test('a cart answer while the shopper types keeps the open form, the typed code, the caret and the focus', async () => {
        await render(section(shell({ expanded: false })));
        await openForm();
        field().value = 'ABC';
        field().focus();
        field().setSelectionRange(1, 2);
        const before = host();
        await cartAnswer(section(shell({ expanded: false })));
        expect(host()).not.toBe(before);
        await vi.waitFor(() => expect(document.activeElement).toBe(field()));
        expect(host().querySelector('details').open).toBe(true);
        expect(field().value).toBe('ABC');
        expect([field().selectionStart, field().selectionEnd]).toEqual([1, 2]);
    });

    test('a cart answer with the focus elsewhere keeps the typed code and does not take the focus', async () => {
        await render(section(shell({ expanded: false })));
        await openForm();
        field().value = 'ABC';
        document.querySelector('[data-update]').focus();
        const before = host();
        await cartAnswer(section(shell({ expanded: false })));
        await replacedAndRendered(before);
        expect(host().querySelector('details').open).toBe(true);
        expect(field().value).toBe('ABC');
        expect(document.activeElement).not.toBe(field());
        expect(host().contains(document.activeElement)).toBe(false);
    });

    test('an applied coupon keeps the server state and only the focus across a cart answer', async () => {
        await render(section(shell({ applied: 'H20' })));
        field().focus();
        await cartAnswer(section(shell({ applied: 'H20' })));
        await vi.waitFor(() => expect(document.activeElement).toBe(field()));
        expect(field().readOnly).toBe(true);
        expect(field().value).toBe('H20');
        expect(button().textContent.trim()).toBe('Cancel Coupon');
    });

    test('the answer of the coupon form itself never takes over: it shows what the server says', async () => {
        await render(section(shell()));
        field().value = 'ABC';
        const release = await holdCouponSubmit(shell({ attempted: 'ABC', error: 'Not valid.' }));
        field().value = 'ABCD';
        field().setSelectionRange(4, 4);
        const done = settled('hyperion-coupon-form');
        release();
        await done;
        expect(field().value).toBe('ABC');
        expect(field().getAttribute('aria-invalid')).toBe('true');
    });

    test('a pending submit stays busy across a cart answer, and its answer lands in the live form', async () => {
        await render(`${section(shell())}${toast}`);
        field().value = 'H20';
        const release = await holdCouponSubmit(withToast(shell({ applied: 'H20' }), 'You used coupon code "H20".'));
        expect(button().getAttribute('aria-busy')).toBe('true');

        await cartAnswer(section(shell({ expanded: false })));
        const live = host();
        await vi.waitFor(() => expect(document.activeElement).toBe(button()));
        expect(button().getAttribute('aria-busy')).toBe('true');
        expect(button().hasAttribute('aria-disabled')).toBe(false);
        expect(button().disabled).toBe(false);
        expect(live.querySelector('details').open).toBe(true);
        expect(field().value).toBe('H20');
        // A submit while the taken over request runs sends nothing.
        const again = new Event('submit', { bubbles: true, cancelable: true });
        live.querySelector('form').dispatchEvent(again);
        expect(again.defaultPrevented).toBe(true);

        const done = settled('hyperion-coupon-form');
        release();
        await done;
        expect(live.isConnected).toBe(false);
        expect(host().isConnected).toBe(true);
        expect(button().textContent.trim()).toBe('Cancel Coupon');
        expect(field().readOnly).toBe(true);
        expect(button().hasAttribute('aria-busy')).toBe(false);
        expect(document.getElementById('hyperion-test-toast').textContent).toBe('You used coupon code "H20".');
        await vi.waitFor(() => expect(document.activeElement).toBe(button()));
    });

    test('a refused answer to a pending submit ends the busy state of the form that took over', async () => {
        await render(section(shell()));
        field().value = 'H20';
        const release = await holdCouponSubmit('');
        await cartAnswer(section(shell({ expanded: false })));
        expect(button().getAttribute('aria-busy')).toBe('true');
        const live = host();
        nextStatus = 500;
        const seen = answered;
        release();
        await vi.waitFor(() => expect(answered).toBe(seen + 1));
        await live.updateComplete;
        expect(host()).toBe(live);
        expect(button().hasAttribute('aria-busy')).toBe(false);
        expect(field().value).toBe('H20');
    });

    test('an answer whose form left with a cart that became empty swaps nothing and says nothing', async () => {
        await render(`${section(shell())}${toast}`);
        field().value = 'H20';
        const release = await holdCouponSubmit(withToast(shell({ applied: 'H20' }), 'You used coupon code "H20".'));
        await cartAnswer(emptyCart);
        const seen = answered;
        release();
        await vi.waitFor(() => expect(answered).toBe(seen + 1));
        expect(document.querySelector('hyperion-coupon-form')).toBeNull();
        expect(document.getElementById('hyperion-test-toast').textContent).toBe('');
    });

    describe('the viewport', () => {
        // A window of 768 px scrolled to `scrollTop`; the code field's top is
        // `fieldAt` px from the top of the document, its toggle 60 px higher.
        let scrollTop = 0;
        let fieldAt = 0;
        let scrollBy = null;
        let reveal = null;
        let onSwap = null;
        const hadScrollIntoView = Object.prototype.hasOwnProperty.call(Element.prototype, 'scrollIntoView');
        const ownScrollIntoView = Element.prototype.scrollIntoView;

        /** The page as the browser lays it out: only the coupon form's controls have a box. */
        function layout({ top = 728, at = 1185 } = {}) {
            scrollTop = top;
            fieldAt = at;
            vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function box() {
                const inForm = this.closest?.('hyperion-coupon-form');
                let docTop = null;
                if (inForm && this.matches('input[name="coupon_code"], button[type="submit"]')) docTop = fieldAt;
                else if (inForm && this.matches('details > summary')) docTop = fieldAt - 60;
                const y = docTop === null ? 0 : docTop - scrollTop;
                const height = docTop === null ? 0 : 40;
                return { top: y, bottom: y + height, left: 0, right: height ? 300 : 0, width: height ? 300 : 0, height, x: 0, y };
            });
            scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation((options) => {
                scrollTop += options.top;
            });
            reveal = vi.fn();
            Element.prototype.scrollIntoView = reveal;
        }

        /**
         * During the swap the browser's scroll anchoring follows the focused
         * field of the old section, which the new section above it pushes
         * down by `jump` px; the new section has `grown` px more above the field.
         */
        function browserAnchorsOnSwap({ jump = 1635, grown = 0 } = {}) {
            onSwap = (event) => {
                if (!event.target.matches?.('[data-hyperion-cart-root]')) return;
                scrollTop += jump;
                fieldAt += grown;
            };
            document.addEventListener('htmx:afterSwap', onSwap);
        }

        /** The scroll position seen by the first listener of the answer's settle (before the form acts). */
        function scrollAtSettle() {
            const seen = { value: null };
            const onSettle = (event) => {
                if (!event.target.matches?.('[data-hyperion-cart-root]')) return;
                seen.value = scrollTop;
                document.removeEventListener('htmx:afterSettle', onSettle, true);
            };
            document.addEventListener('htmx:afterSettle', onSettle, true);
            return seen;
        }

        afterEach(() => {
            if (onSwap) document.removeEventListener('htmx:afterSwap', onSwap);
            onSwap = null;
            if (hadScrollIntoView) Element.prototype.scrollIntoView = ownScrollIntoView;
            else delete Element.prototype.scrollIntoView;
        });

        /** The form open, "ABC" typed, the focus in the field. */
        async function typing() {
            await render(section(shell({ expanded: false })));
            await openForm();
            field().value = 'ABC';
            field().focus();
            field().setSelectionRange(3, 3);
        }

        test('a cart answer while the field has the focus leaves the page where it was, already before the settle', async () => {
            await typing();
            layout();
            browserAnchorsOnSwap();
            const atSettle = scrollAtSettle();
            await cartAnswer(section(shell({ expanded: false })));
            await vi.waitFor(() => expect(document.activeElement).toBe(field()));
            // Put back at the new form's first render: the jump is never painted.
            expect(atSettle.value).toBe(728);
            expect(scrollTop).toBe(728);
            expect(field().getBoundingClientRect().top).toBe(457);
            expect(field().value).toBe('ABC');
            expect([field().selectionStart, field().selectionEnd]).toEqual([3, 3]);
        });

        test('the page moves only by what grew above the field', async () => {
            await typing();
            layout();
            browserAnchorsOnSwap({ grown: 40 });
            await cartAnswer(section(shell({ expanded: false })));
            await vi.waitFor(() => expect(document.activeElement).toBe(field()));
            expect(scrollTop).toBe(768);
            expect(field().getBoundingClientRect().top).toBe(457);
        });

        test('the focus given back after a cart answer never scrolls, also after a keyboard focus that stays on screen', async () => {
            await typing();
            keyboardFocus();
            layout();
            browserAnchorsOnSwap();
            const focus = vi.spyOn(HTMLElement.prototype, 'focus');
            await cartAnswer(section(shell({ expanded: false })));
            await vi.waitFor(() => expect(document.activeElement).toBe(field()));
            const onField = focus.mock.calls.filter((_, i) => focus.mock.contexts[i] === field());
            expect(onField.length).toBeGreaterThan(0);
            for (const call of onField) expect(call[0]).toEqual({ preventScroll: true });
            expect(scrollTop).toBe(728);
            expect(reveal).not.toHaveBeenCalled();
        });

        test('a keyboard focus that would end outside the viewport is brought into it, a pointer focus is not', async () => {
            await typing();
            keyboardFocus();
            // The shopper scrolled the field below the window while it kept the focus.
            layout({ top: 200, at: 1185 });
            await cartAnswer(section(shell({ expanded: false })));
            await vi.waitFor(() => expect(document.activeElement).toBe(field()));
            expect(reveal).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
            expect(reveal.mock.contexts.at(-1)).toBe(field());

            vi.restoreAllMocks();
            await typing();
            pointerFocus();
            layout({ top: 200, at: 1185 });
            await cartAnswer(section(shell({ expanded: false })));
            await vi.waitFor(() => expect(document.activeElement).toBe(field()));
            expect(reveal).not.toHaveBeenCalled();
            expect(scrollTop).toBe(200);
        });

        test('the disclosure toggle focused during a cart answer is held in place too', async () => {
            await render(section(shell({ expanded: false })));
            summary().focus();
            layout();
            browserAnchorsOnSwap();
            await cartAnswer(section(shell({ expanded: false })));
            await vi.waitFor(() => expect(document.activeElement).toBe(summary()));
            expect(scrollTop).toBe(728);
            expect(summary().getBoundingClientRect().top).toBe(397);
        });

        test('nothing moved: the page is not scrolled at all', async () => {
            await typing();
            layout();
            await cartAnswer(section(shell({ expanded: false })));
            await vi.waitFor(() => expect(document.activeElement).toBe(field()));
            expect(scrollBy).not.toHaveBeenCalled();
            expect(scrollTop).toBe(728);
        });

        test('a focus outside the form keeps the page as the browser left it', async () => {
            await render(section(shell({ expanded: false })));
            await openForm();
            field().value = 'ABC';
            document.querySelector('[data-update]').focus();
            layout();
            const before = host();
            await cartAnswer(section(shell({ expanded: false })));
            await replacedAndRendered(before);
            expect(field().value).toBe('ABC');
            expect(scrollBy).not.toHaveBeenCalled();
        });
    });

    test('a hand-over that no new form took is dropped', async () => {
        await render(section(shell({ expanded: false })));
        await openForm();
        field().value = 'ABC';
        field().focus();
        await cartAnswer(emptyCart);
        next = section(shell({ expanded: false }));
        const done = settled('[data-hyperion-cart-root]');
        window.htmx.ajax('POST', '/checkout/cart/updatePost/', { target: '#hyperion-cart-items', swap: 'outerHTML' });
        await done;
        expect(host().querySelector('details').open).toBe(false);
        expect(field().value).toBe('');
    });
});
