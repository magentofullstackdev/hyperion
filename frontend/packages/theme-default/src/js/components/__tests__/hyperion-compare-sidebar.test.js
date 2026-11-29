// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach } from 'vitest';
import '../hyperion-compare-sidebar.js';
import { mount } from './helpers.js';

function anchor(items) {
    const a = document.createElement('a');
    a.id = 'hyperion-compare-count';
    a.setAttribute('data-hyperion-compare-ids', items.map((i) => i.id).join(','));
    a.setAttribute('data-hyperion-compare-items', JSON.stringify(items));
    document.body.appendChild(a);
    a.dispatchEvent(new CustomEvent('htmx:oobAfterSwap', { bubbles: true }));
    return a;
}

function sidebar() {
    const el = document.createElement('hyperion-compare-sidebar');
    el.setAttribute('compare-url', '/catalog/product_compare/');
    el.setAttribute('remove-url', '/catalog/product_compare/remove/');
    el.setAttribute('clear-url', '/catalog/product_compare/clear/');
    el.setAttribute('heading', 'Compare Products');
    el.setAttribute('count-labels', JSON.stringify({ one: '%1 item', other: '%1 items' }));
    return el;
}

const countLine = (el) => el.querySelector('[data-hyperion-compare-sidebar] p').textContent.trim();

describe('<hyperion-compare-sidebar>', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        document.documentElement.lang = 'en';
    });

    test('stays hidden while nothing is compared', async () => {
        anchor([]);
        const el = await mount(sidebar());
        expect(el.hidden).toBe(true);
    });

    test('lists the compared products with remove, compare and clear actions', async () => {
        anchor([{ id: 1, name: 'Joust Duffle Bag', url: '/joust.html' }, { id: 2, name: 'Strive Shoulder Pack', url: '/strive.html' }]);
        const el = await mount(sidebar());
        expect(el.hidden).toBe(false);
        const rows = el.querySelectorAll('li[data-hyperion-product-id]');
        expect(rows).toHaveLength(2);
        expect(rows[0].querySelector('a').getAttribute('href')).toBe('/joust.html');
        const remove = rows[1].querySelector('form[hx-post="/catalog/product_compare/remove/"]');
        expect(remove.querySelector('input[name="product"]').value).toBe('2');
        expect(el.querySelector('[data-hyperion-compare-sidebar-link]').getAttribute('href')).toBe('/catalog/product_compare/');
        const clear = el.querySelector('form[action="/catalog/product_compare/clear/"]');
        expect(clear.getAttribute('method')).toBe('post');
        expect(clear.querySelector('input[name="form_key"]')).not.toBeNull();
    });

    test('words the count with the labels of the store language', async () => {
        anchor([{ id: 1, name: 'Joust Duffle Bag', url: '/joust.html' }]);
        const el = await mount(sidebar());
        expect(countLine(el)).toBe('1 item');
    });

    test('picks the few form of a language that has one', async () => {
        document.documentElement.lang = 'ro';
        anchor([{ id: 1, name: 'A', url: '/a.html' }, { id: 2, name: 'B', url: '/b.html' }, { id: 3, name: 'C', url: '/c.html' }]);
        const el = sidebar();
        el.setAttribute('count-labels', JSON.stringify({ one: '%1 produs', few: '%1 produse', other: '%1 de produse' }));
        await mount(el);
        expect(countLine(el)).toBe('3 produse');
    });
});
