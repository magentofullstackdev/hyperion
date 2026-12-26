// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach } from 'vitest';
import '../hyperion-bundle-options.js';
import '../hyperion-custom-options.js';
import { mount } from './helpers.js';

function fixture() {
    const el = document.createElement('hyperion-bundle-options');
    el.setAttribute('data-base-price', '0');
    el.setAttribute('data-currency', 'USD');
    el.setAttribute('data-locale', 'en-US');
    el.innerHTML = `
        <fieldset data-hyperion-bundle-option="1" data-hyperion-bundle-can-change-qty="1">
            <label><input type="radio" name="bundle_option[1]" value="10" data-price="34" data-qty="1" checked><span>Joust Duffle Bag</span></label>
            <label><input type="radio" name="bundle_option[1]" value="11" data-price="59" data-qty="1"><span>Fusion Backpack</span></label>
            <input type="number" name="bundle_option_qty[1]" value="1" data-hyperion-bundle-qty="1">
        </fieldset>
        <fieldset data-hyperion-bundle-option="2" data-hyperion-bundle-can-change-qty="0">
            <label><input type="checkbox" name="bundle_option[2][]" value="20" data-price="7" data-qty="1" checked><span>Water Bottle</span></label>
            <label><input type="checkbox" name="bundle_option[2][]" value="21" data-price="5" data-qty="1"><span>Yoga Strap</span></label>
            <input type="number" name="bundle_option_qty[2]" value="3" data-hyperion-bundle-qty="2">
        </fieldset>
        <ul data-hyperion-bundle-summary-list></ul>
        <strong data-hyperion-bundle-total></strong>`;
    return el;
}
const total = (el) => el.querySelector('[data-hyperion-bundle-total]').textContent;
const lines = (el) => Array.from(el.querySelectorAll('[data-hyperion-bundle-summary-list] li')).map((li) => li.textContent.replace(/\s+/g, ' ').trim());

describe('<hyperion-bundle-options>', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    test('renders the configured total and the summary lines on connect', async () => {
        const el = await mount(fixture());
        expect(total(el)).toBe('$41.00');
        expect(lines(el)).toEqual(['1 x Joust Duffle Bag$34.00', '1 x Water Bottle$7.00']);
    });

    test('server rendered summary lines are rewritten with the same content (no layout change on upgrade)', async () => {
        const el = fixture();
        const list = el.querySelector('[data-hyperion-bundle-summary-list]');
        list.innerHTML = '<li class="flex items-center justify-between gap-3"><span>1 x Joust Duffle Bag</span><span class="text-muted">$34.00</span></li>'
            + '<li class="flex items-center justify-between gap-3"><span>1 x Water Bottle</span><span class="text-muted">$7.00</span></li>';
        const before = Array.from(list.children).map((li) => [li.className, li.textContent]);
        await mount(el);
        expect(Array.from(list.children).map((li) => [li.className, li.textContent])).toEqual(before);
        expect(list.querySelectorAll('li > span.text-muted').length).toBe(2);
    });

    test('a selection is named by data-name, not by its label text that carries the price', async () => {
        const el = fixture();
        el.insertAdjacentHTML('afterbegin', `
            <fieldset data-hyperion-bundle-option="3" data-hyperion-bundle-can-change-qty="0">
                <label><input type="radio" name="bundle_option[3]" value="30" data-price="12" data-qty="2" data-name="Yoga Mat" checked><span>Yoga Mat</span><span class="text-muted">+ $12.00</span></label>
            </fieldset>`);
        await mount(el);
        expect(lines(el)[0]).toBe('2 x Yoga Mat$12.00');
    });

    test('follows selections and quantities, ignoring the qty of a fixed-quantity option', async () => {
        const el = await mount(fixture());
        el.querySelector('input[value="11"]').click();
        el.querySelector('input[value="21"]').click();
        el.querySelector('[data-hyperion-bundle-qty="1"]').value = '2';
        el.querySelector('[data-hyperion-bundle-qty="1"]').dispatchEvent(new Event('input', { bubbles: true }));
        expect(total(el)).toBe('$130.00');
        expect(lines(el)).toEqual(['2 x Fusion Backpack$118.00', '1 x Water Bottle$7.00', '1 x Yoga Strap$5.00']);
    });
});

describe('<hyperion-bundle-options> required options', () => {
    const BUNDLE = `
        <hyperion-bundle-options required-message="Campo obbligatorio.">
            <fieldset data-hyperion-bundle-option="1"><legend>Bag</legend>
                <select id="bag" name="bundle_option[1]" required><option value="">Choose a selection...</option><option value="10">Duffle</option></select>
                <label>Qty <input type="number" name="bundle_option_qty[1]" value="1" data-hyperion-bundle-qty="1"></label></fieldset>
            <fieldset data-hyperion-bundle-option="2"><legend>Strap</legend>
                <label><input type="radio" name="bundle_option[2]" value="20" required> 6 foot</label>
                <label><input type="radio" name="bundle_option[2]" value="21" required> 8 foot</label></fieldset>
            <fieldset data-hyperion-bundle-option="3"><legend>Balls</legend>
                <select id="balls" name="bundle_option[3][]" multiple required><option value="30">55 cm</option><option value="31">65 cm</option></select></fieldset>
            <fieldset data-hyperion-bundle-option="4" data-hyperion-required-group><legend>Extras</legend>
                <label><input type="checkbox" name="bundle_option[4][]" value="40"> Bottle</label>
                <label><input type="checkbox" name="bundle_option[4][]" value="41"> Roller</label></fieldset>
            <fieldset data-hyperion-bundle-option="5"><legend>Optional</legend>
                <label><input type="checkbox" name="bundle_option[5][]" value="50"> Towel</label></fieldset>
        </hyperion-bundle-options>`;
    const CUSTOM = `
        <hyperion-custom-options required-message="Campo obbligatorio.">
            <input type="text" id="engraving" name="options[1]" required>
        </hyperion-custom-options>`;

    async function form(content = BUNDLE) {
        document.body.innerHTML = `<form method="post" action="/checkout/cart/add" hx-post="/checkout/cart/add" novalidate>${content}</form>`;
        await document.querySelector('hyperion-bundle-options').updateComplete;
        return document.querySelector('form');
    }
    const ask = (target, type = 'htmx:configRequest') => {
        const event = new CustomEvent(type, { bubbles: true, cancelable: true, detail: { elt: target } });
        target.dispatchEvent(event);
        return event.defaultPrevented;
    };
    const change = (control, state) => {
        Object.assign(control, state);
        control.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const invalidNames = (f) => [...new Set([...f.querySelectorAll('[aria-invalid="true"]')].map((control) => control.name))];

    test('every empty required option stops the request with its own message and the first one takes the focus', async () => {
        const f = await form();
        expect(ask(f)).toBe(true);
        expect(invalidNames(f)).toEqual(['bundle_option[1]', 'bundle_option[2]', 'bundle_option[3][]', 'bundle_option[4][]']);
        const lines = [...f.querySelectorAll('[data-hyperion-option-error]')];
        expect(lines.map((line) => line.textContent)).toEqual(Array(4).fill('Campo obbligatorio.'));
        expect(lines.map((line) => line.parentElement.getAttribute('data-hyperion-bundle-option'))).toEqual(['1', '2', '3', '4']);
        expect(document.activeElement).toBe(f.querySelector('#bag'));
    });

    test('the message of an option stands before its quantity, not under it', async () => {
        const f = await form();
        ask(f);
        const line = f.querySelector('[data-hyperion-bundle-option="1"] [data-hyperion-option-error]');
        expect(line?.previousElementSibling).toBe(f.querySelector('#bag'));
    });

    test('an answered option clears at once and the complete form is sent', async () => {
        const f = await form();
        ask(f);
        change(f.querySelector('#bag'), { value: '10' });
        expect(invalidNames(f)).toEqual(['bundle_option[2]', 'bundle_option[3][]', 'bundle_option[4][]']);
        change(f.querySelector('[value="21"]'), { checked: true });
        change(f.querySelector('[value="40"]'), { checked: true });
        expect(invalidNames(f)).toEqual(['bundle_option[3][]']);
        f.querySelector('[value="31"]').selected = true;
        change(f.querySelector('#balls'), {});
        expect(f.querySelectorAll('[aria-invalid], [data-hyperion-option-error]')).toHaveLength(0);
        expect(ask(f)).toBe(false);
    });

    test('the check of an express button is refused while an option is empty', async () => {
        expect(ask(await form(), 'hyperion:product-form-check')).toBe(true);
    });

    test('a form htmx does not drive is checked on submit', async () => {
        const f = await form();
        f.removeAttribute('hx-post');
        const submit = new Event('submit', { bubbles: true, cancelable: true });
        f.dispatchEvent(submit);
        expect(submit.defaultPrevented).toBe(true);
    });

    test.each([
        ['the bundle options first', BUNDLE + CUSTOM, '#bag'],
        ['the custom options first', CUSTOM + BUNDLE, '#engraving'],
    ])('with custom options on the same form one field takes the focus, the first in the page (%s)', async (_order, content, first) => {
        const f = await form(content);
        // The element that comes first in the page can be the last one to connect.
        const host = f.firstElementChild;
        const next = host.nextSibling;
        host.remove();
        f.insertBefore(host, next);
        const focused = [];
        f.addEventListener('focusin', (event) => focused.push(event.target));
        expect(ask(f)).toBe(true);
        expect(focused).toEqual([f.querySelector(first)]);
        expect(f.querySelector('#engraving').getAttribute('aria-invalid')).toBe('true');
        expect(invalidNames(f)).toContain('bundle_option[4][]');
    });

    test('an element that left the form no longer answers for it', async () => {
        const f = await form(CUSTOM + BUNDLE);
        f.querySelector('hyperion-bundle-options').remove();
        f.querySelector('#engraving').value = 'HYP';
        expect(ask(f)).toBe(false);
        f.querySelector('#engraving').value = '';
        expect(ask(f)).toBe(true);
    });
});
