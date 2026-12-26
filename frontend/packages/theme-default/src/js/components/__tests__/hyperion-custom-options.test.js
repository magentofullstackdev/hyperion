// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-custom-options -- adds the prices of the chosen options to the
// base price and mirrors the total into the PDP price element.

import { describe, test, expect } from 'vitest';
import '../hyperion-custom-options.js';
import { mount } from './helpers.js';

function fixture() {
    const price = document.createElement('div');
    price.id = 'price';
    price.innerHTML = '<span data-price-type="finalPrice"><span class="price">25.00</span></span>';
    document.body.appendChild(price);

    const el = document.createElement('hyperion-custom-options');
    el.setAttribute('data-base-price', '25');
    el.setAttribute('data-currency', 'EUR');
    el.setAttribute('data-locale', 'en-US');
    el.setAttribute('data-price-target', '#price');
    el.innerHTML = `
        <input type="text" name="options[1]" data-price="5">
        <select name="options[2]">
            <option value="">none</option>
            <option value="7" data-price="2.5">gold</option>
        </select>
        <input type="checkbox" name="options[3][]" value="9" data-price="4">
    `;
    return { el, amount: () => price.querySelector('.price').textContent };
}

describe('hyperion-custom-options', () => {
    test('registers the custom element tag', () => {
        expect(customElements.get('hyperion-custom-options')).toBeTypeOf('function');
    });

    test('leaves the server-rendered price alone until an option is chosen', async () => {
        const { el, amount } = fixture();
        await mount(el);
        expect(amount()).toBe('25.00');
    });

    test('adds text, select and checkbox option prices to the base price', async () => {
        const { el, amount } = fixture();
        await mount(el);

        const text = el.querySelector('input[type="text"]');
        text.value = 'HYPERION';
        text.dispatchEvent(new Event('input', { bubbles: true }));
        expect(amount()).toBe('€30.00');

        el.querySelector('select').value = '7';
        el.querySelector('select').dispatchEvent(new Event('change', { bubbles: true }));
        expect(amount()).toBe('€32.50');

        const box = el.querySelector('input[type="checkbox"]');
        box.checked = true;
        box.dispatchEvent(new Event('change', { bubbles: true }));
        expect(amount()).toBe('€36.50');

        text.value = '   ';
        text.dispatchEvent(new Event('input', { bubbles: true }));
        expect(amount()).toBe('€31.50');
    });

    test('takes the variant price announced by the swatches as the new base', async () => {
        const { el, amount } = fixture();
        await mount(el);
        const box = el.querySelector('input[type="checkbox"]');
        box.checked = true;
        box.dispatchEvent(new Event('change', { bubbles: true }));

        document.dispatchEvent(new CustomEvent('hyperion-swatch-change', { detail: { price: 40 } }));
        expect(amount()).toBe('€44.00');
    });
});

describe('hyperion-custom-options required options', () => {
    function form({ message = 'Campo obbligatorio.' } = {}) {
        document.body.innerHTML = `
            <form id="product_addtocart_form" method="post" action="/checkout/cart/add" hx-post="/checkout/cart/add" novalidate>
                <hyperion-custom-options data-base-price="10" ${message ? `required-message="${message}"` : ''}>
                    <div><label for="opt-text">Engraving</label>
                        <input type="text" id="opt-text" name="options[1]" required aria-describedby="opt-text-hint">
                        <p id="opt-text-hint">Maximum 10 characters</p></div>
                    <fieldset><legend>Size</legend>
                        <label><input type="radio" name="options[2]" value="4" required> S</label>
                        <label><input type="radio" name="options[2]" value="5" required> M</label></fieldset>
                    <fieldset><legend>Color</legend>
                        <select id="opt-color" name="options[3]" required><option value="">-- Please Select --</option><option value="6">Red</option></select></fieldset>
                    <div><label for="opt-note">Note</label><input type="text" id="opt-note" name="options[4]"></div>
                </hyperion-custom-options>
                <button type="submit">Add to Cart</button>
            </form>`;
        const el = document.querySelector('hyperion-custom-options');
        return { form: document.querySelector('form'), el };
    }

    const configRequest = (target) => {
        const event = new CustomEvent('htmx:configRequest', { bubbles: true, cancelable: true, detail: { elt: target } });
        target.dispatchEvent(event);
        return event;
    };
    const messageOf = (control) => {
        const ids = (control.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
        return ids.map((id) => document.getElementById(id)).find((node) => node?.hasAttribute('data-hyperion-option-error')) ?? null;
    };

    test('an empty required option stops the request, is marked invalid with an inline message and takes the focus', async () => {
        const { form: f, el } = form();
        await el.updateComplete;
        const event = configRequest(f);
        expect(event.defaultPrevented).toBe(true);

        const text = f.querySelector('#opt-text');
        expect(text.getAttribute('aria-invalid')).toBe('true');
        expect(messageOf(text)?.textContent).toBe('Campo obbligatorio.');
        // The hint stays described.
        expect(text.getAttribute('aria-describedby').split(' ')).toContain('opt-text-hint');
        const radios = [...f.querySelectorAll('input[type="radio"]')];
        expect(radios.every((radio) => radio.getAttribute('aria-invalid') === 'true')).toBe(true);
        expect(messageOf(radios[0])).toBe(messageOf(radios[1]));
        expect(messageOf(radios[0]).parentElement.tagName).toBe('FIELDSET');
        const select = f.querySelector('#opt-color');
        expect(select.getAttribute('aria-invalid')).toBe('true');
        // The optional field is left alone, the first invalid control has the focus.
        expect(f.querySelector('#opt-note').hasAttribute('aria-invalid')).toBe(false);
        expect(document.activeElement).toBe(text);
    });

    test('a corrected control loses the invalid state at once and a complete form is sent', async () => {
        const { form: f, el } = form();
        await el.updateComplete;
        configRequest(f);
        const text = f.querySelector('#opt-text');
        text.value = 'HYP';
        text.dispatchEvent(new Event('input', { bubbles: true }));
        expect(text.hasAttribute('aria-invalid')).toBe(false);
        expect(messageOf(text)).toBeNull();
        expect(text.getAttribute('aria-describedby')).toBe('opt-text-hint');
        expect(f.querySelector('[data-hyperion-option-error]')).not.toBeNull();

        const radio = f.querySelector('input[type="radio"]');
        radio.checked = true;
        radio.dispatchEvent(new Event('change', { bubbles: true }));
        const select = f.querySelector('#opt-color');
        select.value = '6';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        expect(f.querySelectorAll('[aria-invalid]')).toHaveLength(0);
        expect(f.querySelector('[data-hyperion-option-error]')).toBeNull();
        expect(configRequest(f).defaultPrevented).toBe(false);
    });

    test('a form htmx does not drive is checked on submit', async () => {
        const { form: f, el } = form();
        f.removeAttribute('hx-post');
        await el.updateComplete;
        const submit = new Event('submit', { bubbles: true, cancelable: true });
        f.dispatchEvent(submit);
        expect(submit.defaultPrevented).toBe(true);
        expect(f.querySelector('#opt-text').getAttribute('aria-invalid')).toBe('true');
    });

    test('a request another check already stopped keeps its focus', async () => {
        const { form: f, el } = form();
        await el.updateComplete;
        const button = f.querySelector('button');
        button.focus();
        const event = new CustomEvent('htmx:configRequest', { bubbles: true, cancelable: true, detail: { elt: f } });
        event.preventDefault();
        f.dispatchEvent(event);
        expect(f.querySelector('#opt-text').getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement).toBe(button);
    });
});

describe('hyperion-custom-options required checkbox group', () => {
    async function form({ boxAttributes = '' } = {}) {
        document.body.innerHTML = `
            <form method="post" action="/checkout/cart/add" hx-post="/checkout/cart/add" novalidate>
                <hyperion-custom-options data-base-price="10" required-message="Campo obbligatorio.">
                    <fieldset data-hyperion-required-group><legend>Extras</legend>
                        <div><label><input type="checkbox" name="options[5][]" value="1" ${boxAttributes}> Gift box</label>
                        <label><input type="checkbox" name="options[5][]" value="2" ${boxAttributes}> Card</label></div>
                        <p class="hint">Hint after the boxes</p></fieldset>
                    <fieldset><legend>Optional</legend>
                        <label><input type="checkbox" name="options[6][]" value="3"> Ribbon</label></fieldset>
                    <label for="opt-text">Engraving</label><input type="text" id="opt-text" name="options[1]" required>
                </hyperion-custom-options>
                <button type="submit">Add to Cart</button>
            </form>`;
        await document.querySelector('hyperion-custom-options').updateComplete;
        return { form: document.querySelector('form'), boxes: [...document.querySelectorAll('[data-hyperion-required-group] input')] };
    }
    const ask = (target, type = 'htmx:configRequest') => {
        const event = new CustomEvent(type, { bubbles: true, cancelable: true, detail: { elt: target } });
        target.dispatchEvent(event);
        return event.defaultPrevented;
    };

    test('an empty group stops the request, shows its message after the boxes and gives the focus to the first box', async () => {
        const { form: f, boxes } = await form({ boxAttributes: 'aria-describedby="group-title"' });
        f.querySelector('#opt-text').value = 'HYP';
        expect(ask(f)).toBe(true);
        expect(boxes.map((box) => box.getAttribute('aria-invalid'))).toEqual(['true', 'true']);
        const lines = f.querySelectorAll('[data-hyperion-option-error]');
        expect(lines).toHaveLength(1);
        expect(lines[0].textContent).toBe('Campo obbligatorio.');
        expect(lines[0].parentElement).toBe(f.querySelector('[data-hyperion-required-group]'));
        expect(lines[0].previousElementSibling.contains(boxes[1])).toBe(true);
        expect(boxes.map((box) => box.getAttribute('aria-describedby'))).toEqual(Array(2).fill(`group-title ${lines[0].id}`));
        expect(document.activeElement).toBe(boxes[0]);
        expect(f.querySelector('[name="options[6][]"]').hasAttribute('aria-invalid')).toBe(false);
    });

    test('one ticked box answers the group: the state clears at once and the request leaves', async () => {
        const { form: f, boxes } = await form({ boxAttributes: 'aria-describedby="group-title"' });
        f.querySelector('#opt-text').value = 'HYP';
        expect(ask(f)).toBe(true);
        boxes[1].checked = true;
        boxes[1].dispatchEvent(new Event('change', { bubbles: true }));
        expect(f.querySelectorAll('[aria-invalid], [data-hyperion-option-error]')).toHaveLength(0);
        expect(boxes.map((box) => box.getAttribute('aria-describedby'))).toEqual(['group-title', 'group-title']);
        expect(ask(f)).toBe(false);
    });

    test('the check of an express button is refused while the group is empty', async () => {
        const { form: f, boxes } = await form();
        f.querySelector('#opt-text').value = 'HYP';
        expect(ask(f, 'hyperion:product-form-check')).toBe(true);
        boxes[0].checked = true;
        expect(ask(f, 'hyperion:product-form-check')).toBe(false);
    });

    test('a group whose boxes are all disabled is not asked for', async () => {
        const { form: f, boxes } = await form({ boxAttributes: 'disabled' });
        f.querySelector('#opt-text').value = 'HYP';
        expect(ask(f)).toBe(false);
        expect(boxes[0].hasAttribute('aria-invalid')).toBe(false);
    });
});
