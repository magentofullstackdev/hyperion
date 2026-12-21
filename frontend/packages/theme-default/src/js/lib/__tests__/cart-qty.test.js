// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { installCartQty, qtyRulesOf } from '../cart-qty.js';

const line = ({ id, qty = 2, min = 1, max = '', step = 1, gift = false, itemId = '' }) => `
<li data-hyperion-cart-item="${itemId}"${id === undefined ? '' : ` data-item-id="${id}"`}>
  <div role="group" data-hyperion-qty-control>
    <button type="button" data-hyperion-qty-step="-1" ${qty <= min ? 'disabled' : ''}>-</button>
    <input type="number" data-hyperion-qty name="cart[${id}][qty]" value="${qty}" min="${min}" ${max === '' ? '' : `max="${max}"`} step="${step}">
    <button type="button" data-hyperion-qty-step="1">+</button>
  </div>
  <a href="#" data-hyperion-cart-edit>Edit</a>
  <button type="button" data-hyperion-move-to-wishlist>Move to Wishlist</button>
  <button type="button" data-hyperion-cart-remove>Remove</button>
  ${gift ? `<details data-hyperion-gift-message="${id}"><summary>Gift message for this item</summary>
    <input type="hidden" name="form_key" value="k" form="hyperion-gift-form-item-${id}">
    <textarea name="gift[message]" form="hyperion-gift-form-item-${id}"></textarea>
    <button type="submit" form="hyperion-gift-form-item-${id}" data-gift-save>Save Gift Message</button>
  </details>` : ''}
</li>`;

const cart = (lines) => `
<section id="hyperion-cart-items" data-hyperion-cart-root>
  <h1 id="hyperion-cart-title">Shopping Cart</h1>
  ${lines.length ? `<form id="hyperion-cart-form"><ul id="hyperion-cart-lines">${lines.map(line).join('')}</ul></form>
  ${lines.filter((item) => item.gift).map((item) => `<form id="hyperion-gift-form-item-${item.id}" hidden></form>`).join('')}
  <form data-hyperion-cart-estimate-form><button type="submit" id="estimate-submit">Estimate</button></form>` : '<p>Your cart is empty.</p>'}
</section>
<a id="elsewhere" href="#">x</a>`;

const item = (id) => document.querySelector(`[data-item-id="${id}"]`);
const input = (id) => item(id).querySelector('[data-hyperion-qty]');
const minus = (id) => item(id).querySelector('[data-hyperion-qty-step="-1"]');
const plus = (id) => item(id).querySelector('[data-hyperion-qty-step="1"]');
const form = () => document.querySelector('#hyperion-cart-form');
const htmx = (type, elt, detail = {}) => (elt ?? document.body).dispatchEvent(new CustomEvent(type, { bubbles: true, detail: { elt, ...detail } }));
// The end of a request of the cart form with the status it was answered
// with (0: network error, timeout or abort).
const answered = (status) => htmx('htmx:afterRequest', form(), { xhr: { status } });
// What htmx does with an answer that replaces the whole section:
// beforeSwap on the section (the request's element in `requestConfig`), the
// replacement, afterSwap, then the settle of the new section.
const swap = (lines, { asker = form(), xhr } = {}) => {
    const section = document.querySelector('#hyperion-cart-items');
    htmx('htmx:beforeSwap', section, { target: section, requestConfig: { elt: asker }, xhr });
    section.outerHTML = cart(lines).split('<a id="elsewhere"')[0];
    const next = document.querySelector('#hyperion-cart-items');
    htmx('htmx:afterSwap', next, { target: next, xhr });
    htmx('htmx:afterSettle', next, { target: next, xhr });
};

describe('cart-qty', () => {
    let uninstall;
    let changes;
    const onChange = (event) => { changes.push(event.target.value); };

    beforeEach(() => {
        document.body.innerHTML = cart([{ id: 7 }, { id: 9, qty: 1 }]);
        changes = [];
        document.addEventListener('change', onChange);
        uninstall = installCartQty(document);
    });
    afterEach(() => {
        uninstall();
        document.removeEventListener('change', onChange);
        document.body.innerHTML = '';
    });

    test('a stepper button moves the field by its step and fires the change the form listens to', () => {
        plus(7).click();
        expect(input(7).value).toBe('3');
        minus(7).click();
        minus(7).click();
        expect(input(7).value).toBe('1');
        expect(changes).toEqual(['3', '2', '1']);
        expect(item(7).hasAttribute('data-hyperion-qty-editing')).toBe(true);
        expect(item(9).hasAttribute('data-hyperion-qty-editing')).toBe(false);
    });

    test('the buttons stop at the minimum and the maximum of the line', () => {
        document.body.innerHTML = cart([{ id: 7, qty: 2, min: 2, max: 3 }]);
        minus(7).disabled = false;
        minus(7).click();
        expect(input(7).value).toBe('2');
        expect(changes).toEqual([]);
        plus(7).click();
        expect(input(7).value).toBe('3');
        expect(plus(7).disabled).toBe(true);
        expect(minus(7).disabled).toBe(false);
        plus(7).click();
        expect(input(7).value).toBe('3');
        expect(changes).toEqual(['3']);
    });

    test('quantity increments and decimal quantities follow the step of the field', () => {
        document.body.innerHTML = cart([{ id: 7, qty: 5, min: 5, step: 5 }, { id: 9, qty: 0.2, min: 0.1, step: 0.1 }]);
        plus(7).click();
        expect(input(7).value).toBe('10');
        plus(9).click();
        expect(input(9).value).toBe('0.3');
        expect(qtyRulesOf(input(9)).step).toBe(0.1);
    });

    test('a decimal quantity without increments moves by one and stays above zero', () => {
        document.body.innerHTML = cart([{ id: 7, qty: 1.5, min: '', step: 'any' }]);
        minus(7).click();
        expect(input(7).value).toBe('0.5');
        minus(7).click();
        expect(input(7).value).toBe('0.5');
        expect(minus(7).disabled).toBe(true);
    });

    test('a typed change repaints the buttons of its line', () => {
        input(7).value = '1';
        input(7).dispatchEvent(new Event('change', { bubbles: true }));
        expect(minus(7).disabled).toBe(true);
        expect(item(7).hasAttribute('data-hyperion-qty-editing')).toBe(true);
    });

    test('while the cart form posts, the edited line only is busy and none of its controls is disabled', () => {
        plus(7).focus();
        plus(7).click();
        htmx('htmx:beforeRequest', form());
        expect(item(7).getAttribute('aria-busy')).toBe('true');
        expect(item(9).hasAttribute('aria-busy')).toBe(false);
        expect(plus(7).disabled).toBe(false);
        expect(minus(7).disabled).toBe(false);
        expect(input(7).disabled).toBe(false);
        // The control the shopper is on keeps the focus and its state.
        expect(document.activeElement).toBe(plus(7));
        expect(plus(7).hasAttribute('aria-disabled')).toBe(false);
    });

    test('a stepper button of a busy line does nothing: no second change while the request runs', () => {
        plus(7).click();
        htmx('htmx:beforeRequest', form());
        plus(7).click();
        minus(7).click();
        expect(input(7).value).toBe('3');
        expect(changes).toEqual(['3']);
        // Another line is not held.
        plus(9).click();
        expect(changes).toEqual(['3', '2']);
    });

    test('the end of the request without a swap ends the busy state', () => {
        plus(7).click();
        htmx('htmx:beforeRequest', form());
        answered(200);
        expect(item(7).hasAttribute('aria-busy')).toBe(false);
        plus(7).click();
        expect(input(7).value).toBe('4');
    });

    test('a quantity typed before Tab to the plus button leaves the focus on that button after the swap', () => {
        input(7).focus();
        input(7).value = '5';
        plus(7).focus();
        input(7).dispatchEvent(new Event('change', { bubbles: true }));
        htmx('htmx:beforeRequest', form());
        expect(document.activeElement).toBe(plus(7));
        const old = plus(7);
        swap([{ id: 7, qty: 5 }, { id: 9, qty: 1 }]);
        expect(document.activeElement).toBe(plus(7));
        expect(document.activeElement).not.toBe(old);
    });

    test('a request of another element disables nothing', () => {
        plus(7).click();
        htmx('htmx:beforeRequest', document.getElementById('elsewhere'));
        expect(plus(7).disabled).toBe(false);
    });

    test('a request that ends without a swap gives the buttons back by the rules', () => {
        minus(7).click();
        htmx('htmx:beforeRequest', form());
        answered(200);
        expect(plus(7).disabled).toBe(false);
        expect(minus(7).disabled).toBe(true);
    });

    test('a refused quantity change puts the field back to the quantity the server rendered', () => {
        plus(7).click();
        htmx('htmx:beforeRequest', form());
        expect(input(7).value).toBe('3');
        answered(422);
        expect(input(7).value).toBe('2');
        expect(item(7).hasAttribute('data-hyperion-qty-editing')).toBe(false);
        expect(plus(7).disabled).toBe(false);
        expect(minus(7).disabled).toBe(false);
    });

    test('after a refused change the focus returns to the stepper button the shopper pressed', () => {
        plus(7).focus();
        plus(7).click();
        // A focus lost while the request ran.
        plus(7).blur();
        htmx('htmx:beforeRequest', form());
        expect(document.activeElement).toBe(document.body);
        const focus = vi.spyOn(plus(7), 'focus');
        answered(422);
        expect(document.activeElement).toBe(plus(7));
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    });

    test('after a refused change a button the restored quantity disables hands the focus to the field', () => {
        minus(7).focus();
        minus(7).click();
        htmx('htmx:beforeRequest', form());
        // An engine that keeps the focus on the disabled button.
        expect(document.activeElement).toBe(minus(7));
        // The restored quantity is the minimum: the minus button stays disabled.
        input(7).setAttribute('value', '1');
        answered(0);
        expect(minus(7).disabled).toBe(true);
        expect(document.activeElement).toBe(input(7));
    });

    test('after a refused typed change the focus goes to the field, and a focus kept elsewhere stays', () => {
        input(9).value = '5';
        input(9).dispatchEvent(new Event('change', { bubbles: true }));
        htmx('htmx:beforeRequest', form());
        answered(422);
        expect(document.activeElement).toBe(input(9));
        plus(7).click();
        htmx('htmx:beforeRequest', form());
        document.querySelector('#elsewhere').focus();
        answered(422);
        expect(document.activeElement).toBe(document.querySelector('#elsewhere'));
    });

    test('a network error, a timeout or an abort nobody superseded reverts the field too', () => {
        minus(7).click();
        htmx('htmx:beforeRequest', form());
        htmx('htmx:afterRequest', form());
        expect(input(7).value).toBe('2');
        expect(minus(7).disabled).toBe(false);
        input(9).value = '5';
        input(9).dispatchEvent(new Event('change', { bubbles: true }));
        htmx('htmx:beforeRequest', form());
        answered(0);
        expect(input(9).value).toBe('1');
        expect(minus(9).disabled).toBe(true);
    });

    test('the buttons of a reverted line follow the restored quantity', () => {
        document.body.innerHTML = cart([{ id: 7, qty: 2, min: 1, max: 3 }]);
        plus(7).click();
        htmx('htmx:beforeRequest', form());
        expect(input(7).value).toBe('3');
        answered(422);
        expect(input(7).value).toBe('2');
        expect(plus(7).disabled).toBe(false);
        expect(minus(7).disabled).toBe(false);
    });

    test('an accepted change keeps the quantity the server answered with', () => {
        plus(7).click();
        htmx('htmx:beforeRequest', form());
        swap([{ id: 7, qty: 3 }, { id: 9, qty: 1 }]);
        answered(200);
        expect(input(7).value).toBe('3');
        expect(input(7).getAttribute('value')).toBe('3');
    });

    test('a refusal answered with a new cart keeps the cart the server rendered', () => {
        plus(7).click();
        htmx('htmx:beforeRequest', form());
        swap([{ id: 7, qty: 2 }, { id: 9, qty: 1 }]);
        answered(422);
        expect(input(7).value).toBe('2');
    });

    test('rapid steps whose last request is refused end on the last confirmed quantity', () => {
        plus(7).click();
        plus(7).click();
        htmx('htmx:beforeRequest', form());
        swap([{ id: 7, qty: 4 }, { id: 9, qty: 1 }]);
        answered(200);
        plus(7).click();
        plus(7).click();
        plus(7).click();
        htmx('htmx:beforeRequest', form());
        expect(input(7).value).toBe('7');
        answered(422);
        expect(input(7).value).toBe('4');
    });

    test('a request superseded by a newer change does not revert the newer value', () => {
        plus(7).click();
        htmx('htmx:beforeRequest', form());
        // The shopper types a new quantity while the first request runs (the
        // line is busy); hx-sync replace aborts it when the delayed
        // trigger sends the second one.
        input(7).value = '5';
        input(7).dispatchEvent(new Event('change', { bubbles: true }));
        answered(0);
        expect(input(7).value).toBe('5');
        expect(item(7).hasAttribute('data-hyperion-qty-editing')).toBe(true);
        htmx('htmx:beforeRequest', form());
        answered(422);
        expect(input(7).value).toBe('2');
    });

    test('after the swap the focus returns to the stepper button the shopper used', () => {
        plus(7).focus();
        plus(7).click();
        htmx('htmx:beforeRequest', form());
        // A focus lost while the request ran.
        document.activeElement.blur();
        const old = plus(7);
        swap([{ id: 7, qty: 3 }, { id: 9, qty: 1 }]);
        expect(document.activeElement).toBe(plus(7));
        expect(document.activeElement).not.toBe(old);
    });

    test('a button the new state disables hands the focus to the field of the line', () => {
        minus(7).focus();
        minus(7).click();
        htmx('htmx:beforeRequest', form());
        document.activeElement.blur();
        swap([{ id: 7, qty: 1 }, { id: 9, qty: 1 }]);
        expect(document.activeElement).toBe(input(7));
    });

    test('a typed quantity keeps the focus on the field of the same line', () => {
        input(9).focus();
        input(9).value = '4';
        input(9).dispatchEvent(new Event('change', { bubbles: true }));
        swap([{ id: 7 }, { id: 9, qty: 4 }]);
        expect(document.activeElement).toBe(input(9));
    });

    test('a focus moved to another control of the cart comes back to the field of the edited line', () => {
        input(7).value = '4';
        input(7).dispatchEvent(new Event('change', { bubbles: true }));
        item(9).querySelector('[data-hyperion-cart-edit]').focus();
        swap([{ id: 7, qty: 4 }, { id: 9, qty: 1 }]);
        expect(document.activeElement).toBe(input(7));
    });

    test('a focus moved outside the cart is left alone', () => {
        plus(7).click();
        document.getElementById('elsewhere').focus();
        swap([{ id: 7, qty: 3 }, { id: 9, qty: 1 }]);
        expect(document.activeElement).toBe(document.getElementById('elsewhere'));
    });

    test('a swap without an edit, or a line that is gone, moves no focus', () => {
        swap([{ id: 7 }, { id: 9, qty: 1 }]);
        expect(document.activeElement).toBe(document.body);
        plus(7).click();
        swap([{ id: 9, qty: 1 }]);
        expect(document.activeElement).toBe(document.body);
    });

    test('a swap elsewhere on the page waits for the cart to be replaced', () => {
        plus(7).click();
        htmx('htmx:afterSettle', document.getElementById('elsewhere'));
        expect(document.activeElement).toBe(document.body);
        swap([{ id: 7, qty: 3 }, { id: 9, qty: 1 }]);
        expect(document.activeElement).toBe(plus(7));
    });

    test('uninstall removes the listeners', () => {
        uninstall();
        plus(7).click();
        expect(input(7).value).toBe('2');
    });
});

describe('cart-qty: the focus after the other requests of the cart', () => {
    let uninstall;
    const remove = (id) => item(id).querySelector('[data-hyperion-cart-remove]');
    const move = (id) => item(id).querySelector('[data-hyperion-move-to-wishlist]');
    const heading = () => document.getElementById('hyperion-cart-title');

    beforeEach(() => {
        document.body.innerHTML = cart([{ id: 5 }, { id: 7 }, { id: 9 }]);
        uninstall = installCartQty(document);
    });
    afterEach(() => {
        uninstall();
        document.body.innerHTML = '';
    });

    test('a removed line hands the focus to the Remove button of the line now in its place', () => {
        remove(7).focus();
        swap([{ id: 5 }, { id: 9 }], { asker: remove(7) });
        expect(document.activeElement).toBe(remove(9));
    });

    test('the last line removed hands the focus to the Remove button of the line before it', () => {
        remove(9).focus();
        swap([{ id: 5 }, { id: 7 }], { asker: remove(9) });
        expect(document.activeElement).toBe(remove(7));
    });

    test('the cart emptied hands the focus to the cart heading', () => {
        document.body.innerHTML = cart([{ id: 7 }]);
        remove(7).focus();
        swap([], { asker: remove(7) });
        expect(heading().getAttribute('tabindex')).toBe('-1');
        expect(document.activeElement).toBe(heading());
    });

    test('Move to Wishlist with the focus nowhere is found again by the control that sent it', () => {
        const asker = move(5);
        swap([{ id: 7 }, { id: 9 }], { asker });
        expect(document.activeElement).toBe(move(7));
    });

    test('a request refused with a new cart keeps the focus on the same control of the same line', () => {
        remove(7).focus();
        swap([{ id: 5 }, { id: 7 }, { id: 9 }], { asker: remove(7) });
        expect(document.activeElement).toBe(remove(7));
    });

    test('lines without an item id are found again by their place', () => {
        document.body.innerHTML = cart([{}, {}, {}]);
        const second = () => document.querySelectorAll('[data-hyperion-cart-remove]')[1];
        second().focus();
        swap([{}, {}], { asker: second() });
        expect(document.activeElement).toBe(second());
    });

    test('the item id of data-hyperion-cart-item wins over the place of the line', () => {
        document.body.innerHTML = cart([{ itemId: '11' }, { itemId: '12' }]);
        const removeOf = (itemId) => document.querySelector(`[data-hyperion-cart-item="${itemId}"] [data-hyperion-cart-remove]`);
        removeOf('12').focus();
        // A line added before it: the same item is now the third one.
        swap([{ itemId: '10' }, { itemId: '11' }, { itemId: '12' }], { asker: removeOf('12') });
        expect(document.activeElement).toBe(removeOf('12'));
    });

    test('a saved gift message hands the focus to the summary of its editor', () => {
        document.body.innerHTML = cart([{ id: 5 }, { id: 7, gift: true }]);
        item(7).querySelector('[data-gift-save]').focus();
        swap([{ id: 5 }, { id: 7, gift: true }], { asker: document.getElementById('hyperion-gift-form-item-7') });
        expect(document.activeElement).toBe(document.querySelector('[data-hyperion-gift-message="7"] > summary'));
    });

    test('a gift message saved with the focus nowhere is found by its form', () => {
        document.body.innerHTML = cart([{ id: 7, gift: true }]);
        swap([{ id: 7, gift: true }], { asker: document.getElementById('hyperion-gift-form-item-7') });
        expect(document.activeElement).toBe(document.querySelector('[data-hyperion-gift-message="7"] > summary'));
    });

    test('an estimate is left to the estimator, a focus outside the cart is left alone', () => {
        document.getElementById('estimate-submit').focus();
        swap([{ id: 5 }, { id: 7 }, { id: 9 }], { asker: document.querySelector('[data-hyperion-cart-estimate-form]') });
        expect(document.activeElement).toBe(document.body);
        document.getElementById('elsewhere').focus();
        swap([{ id: 5 }, { id: 9 }], { asker: remove(7) });
        expect(document.activeElement).toBe(document.getElementById('elsewhere'));
    });

    test('the settle of another answer does not spend the focus move', () => {
        const xhr = {};
        const section = document.querySelector('#hyperion-cart-items');
        remove(7).focus();
        htmx('htmx:beforeSwap', section, { target: section, requestConfig: { elt: remove(7) }, xhr });
        section.outerHTML = cart([{ id: 5 }, { id: 9 }]).split('<a id="elsewhere"')[0];
        const next = document.querySelector('#hyperion-cart-items');
        htmx('htmx:afterSettle', next, { target: next, xhr: {} });
        expect(document.activeElement).toBe(document.body);
        htmx('htmx:afterSettle', next, { target: next, xhr });
        expect(document.activeElement).toBe(remove(9));
    });

    test('a swap of another target captures nothing for the cart section', () => {
        remove(7).focus();
        const other = document.getElementById('elsewhere');
        htmx('htmx:beforeSwap', other, { target: other, requestConfig: { elt: remove(7) } });
        // The section replaced by an answer whose main target was elsewhere.
        document.querySelector('#hyperion-cart-items').outerHTML = cart([{ id: 5 }, { id: 9 }]).split('<a id="elsewhere"')[0];
        const next = document.querySelector('#hyperion-cart-items');
        htmx('htmx:afterSettle', next, { target: next });
        expect(document.activeElement).toBe(document.body);
    });
});
