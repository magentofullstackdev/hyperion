// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeAll, beforeEach } from 'vitest';
import { installQtyStepper, stepQuantity } from '../qty-stepper.js';

const field = (attributes) => {
    const input = document.createElement('input');
    input.type = 'number';
    Object.entries(attributes).forEach(([name, value]) => input.setAttribute(name, value));
    return input;
};

describe('qty-stepper', () => {
    beforeAll(() => installQtyStepper(document));

    beforeEach(() => {
        document.body.innerHTML = `
            <form id="product_addtocart_form">
                <button type="button" data-hyperion-qty-step="-1" aria-controls="qty">-</button>
                <input type="number" id="qty" name="qty" value="2" min="1" max="4">
                <button type="button" data-hyperion-qty-step="1" aria-controls="qty">+</button>
            </form>
            <form id="hyperion-cart-form">
                <button type="button" data-hyperion-qty-step="1" aria-controls="cart-qty">+</button>
                <input type="number" id="cart-qty" value="1">
            </form>`;
    });

    test('a plus or minus click moves the field by one and fires input and change', () => {
        const input = document.getElementById('qty');
        const events = [];
        input.addEventListener('input', () => events.push('input'));
        input.addEventListener('change', () => events.push('change'));
        document.querySelector('[data-hyperion-qty-step="1"]').click();
        expect(input.value).toBe('3');
        document.querySelector('[data-hyperion-qty-step="-1"]').click();
        document.querySelector('[data-hyperion-qty-step="-1"]').click();
        expect(input.value).toBe('1');
        expect(events).toEqual(['input', 'change', 'input', 'change', 'input', 'change']);
    });

    test('a step says the new quantity in the status line next to the buttons, and nothing at the ends', () => {
        const form = document.getElementById('product_addtocart_form');
        form.insertAdjacentHTML('beforeend', '<span role="status" data-hyperion-qty-status="Quantity: %1"></span>');
        const status = form.querySelector('[data-hyperion-qty-status]');
        expect(status.textContent).toBe('');
        document.querySelector('[data-hyperion-qty-step="1"]').click();
        expect(status.textContent).toBe('Quantity: 3');
        document.querySelector('[data-hyperion-qty-step="1"]').click();
        expect(status.textContent).toBe('Quantity: 4');
        // The maximum: the field does not move and nothing new is said.
        const writes = [];
        const observer = new MutationObserver((records) => writes.push(...records));
        observer.observe(status, { childList: true, characterData: true, subtree: true });
        document.querySelector('[data-hyperion-qty-step="1"]').click();
        expect(writes.length + observer.takeRecords().length).toBe(0);
        observer.disconnect();
        document.querySelector('[data-hyperion-qty-step="-1"]').click();
        expect(status.textContent).toBe('Quantity: 3');
    });

    test('the same quantity reached a second time is said again: the line is emptied, then written', async () => {
        const form = document.getElementById('product_addtocart_form');
        form.insertAdjacentHTML('beforeend', '<span role="status" data-hyperion-qty-status="Quantity: %1"></span>');
        const status = form.querySelector('[data-hyperion-qty-status]');
        const input = document.getElementById('qty');
        document.querySelector('[data-hyperion-qty-step="1"]').click();
        expect(status.textContent).toBe('Quantity: 3');
        // Typed back, then the button again: the sentence is the one already there.
        input.value = '2';
        document.querySelector('[data-hyperion-qty-step="1"]').click();
        expect(input.value).toBe('3');
        expect(status.textContent).toBe('');
        await new Promise((resolve) => requestAnimationFrame(() => resolve()));
        expect(status.textContent).toBe('Quantity: 3');
    });

    test('a typed quantity is not announced, and a stepper without a status line works as before', () => {
        const form = document.getElementById('product_addtocart_form');
        document.querySelector('[data-hyperion-qty-step="1"]').click();
        expect(document.getElementById('qty').value).toBe('3');
        form.insertAdjacentHTML('beforeend', '<span role="status" data-hyperion-qty-status="Quantity: %1"></span>');
        const input = document.getElementById('qty');
        input.value = '4';
        input.dispatchEvent(new Event('change', { bubbles: true }));
        expect(form.querySelector('[data-hyperion-qty-status]').textContent).toBe('');
    });

    test('the value stays inside min and max and nothing fires at the ends', () => {
        const input = document.getElementById('qty');
        let changes = 0;
        input.addEventListener('change', () => { changes += 1; });
        input.value = '4';
        document.querySelector('[data-hyperion-qty-step="1"]').click();
        expect(input.value).toBe('4');
        input.value = '1';
        document.querySelector('[data-hyperion-qty-step="-1"]').click();
        expect(input.value).toBe('1');
        expect(changes).toBe(0);
    });

    test('the buttons of the cart form are left to the cart script', () => {
        document.querySelector('#hyperion-cart-form [data-hyperion-qty-step]').click();
        expect(document.getElementById('cart-qty').value).toBe('1');
    });

    test('a second install adds no second handler', () => {
        installQtyStepper(document);
        document.querySelector('[data-hyperion-qty-step="1"]').click();
        expect(document.getElementById('qty').value).toBe('3');
    });

    test('a field steps by its increment, also a decimal one', () => {
        const whole = field({ step: '5', min: '5', value: '5' });
        expect(stepQuantity(whole, 1)).toBe(true);
        expect(whole.value).toBe('10');
        const decimal = field({ step: '0.1', min: '0.1', value: '0.2' });
        stepQuantity(decimal, 1);
        expect(decimal.value).toBe('0.3');
    });

    test('an empty or disabled field starts from its minimum or does not move', () => {
        const empty = field({ min: '3', value: '' });
        stepQuantity(empty, 1);
        expect(empty.value).toBe('4');
        const disabled = field({ value: '2' });
        disabled.disabled = true;
        expect(stepQuantity(disabled, 1)).toBe(false);
        expect(disabled.value).toBe('2');
    });
});

describe('grouped product quantities', () => {
    beforeAll(() => installQtyStepper(document));

    beforeEach(() => {
        document.body.innerHTML = `
            <form id="product_addtocart_form" method="post" action="/checkout/cart/add" hx-post="/checkout/cart/add" novalidate>
                <fieldset data-hyperion-grouped-required="Specifica la quantità dei prodotti.">
                    <ul>
                        <li><label for="g1">One</label><input type="number" id="g1" name="super_group[1]" value="0" min="0" aria-describedby="g1-price"></li>
                        <li><label for="g2">Two</label><input type="number" id="g2" name="super_group[2]" value="0" min="0"></li>
                    </ul>
                </fieldset>
                <div class="hidden"><button type="button" data-hyperion-qty-step="1" aria-controls="qty">+</button>
                <input type="number" id="qty" name="qty" value="1"></div>
                <button type="submit">Add to Cart</button>
            </form>`;
    });

    const form = () => document.getElementById('product_addtocart_form');
    const configRequest = () => {
        const event = new CustomEvent('htmx:configRequest', { bubbles: true, cancelable: true, detail: { elt: form() } });
        form().dispatchEvent(event);
        return event;
    };

    test('every quantity at zero stops the request, ties the message to the first field and focuses it', () => {
        const event = configRequest();
        expect(event.defaultPrevented).toBe(true);
        const first = document.getElementById('g1');
        expect(first.getAttribute('aria-invalid')).toBe('true');
        const ids = first.getAttribute('aria-describedby').split(' ');
        expect(ids).toContain('g1-price');
        const message = document.getElementById(ids.find((id) => id !== 'g1-price'));
        expect(message.textContent).toBe('Specifica la quantità dei prodotti.');
        expect(message.closest('[data-hyperion-grouped-required]')).not.toBeNull();
        expect(document.activeElement).toBe(first);
    });

    test('a quantity above zero clears the message at once and lets the request go', () => {
        configRequest();
        expect(document.getElementById('g1').getAttribute('aria-invalid')).toBe('true');
        const second = document.getElementById('g2');
        second.value = '2';
        second.dispatchEvent(new Event('input', { bubbles: true }));
        const first = document.getElementById('g1');
        expect(first.hasAttribute('aria-invalid')).toBe(false);
        expect(first.getAttribute('aria-describedby')).toBe('g1-price');
        expect(document.querySelector('[data-hyperion-grouped-error]')).toBeNull();
        expect(configRequest().defaultPrevented).toBe(false);
    });

    test('a form htmx does not drive is checked on submit', () => {
        form().removeAttribute('hx-post');
        const submit = new Event('submit', { bubbles: true, cancelable: true });
        form().dispatchEvent(submit);
        expect(submit.defaultPrevented).toBe(true);
        expect(document.getElementById('g1').getAttribute('aria-invalid')).toBe('true');
    });
});
