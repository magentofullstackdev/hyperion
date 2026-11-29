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
