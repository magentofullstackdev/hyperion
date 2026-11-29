// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach } from 'vitest';
import '../hyperion-wishlist-sidebar.js';
import { mount } from './helpers.js';

const items = [
    { id: 5, item: 50, qty: 2, name: 'Fusion Backpack', url: '/fusion-backpack.html', image: '/fb.jpg', price_formatted: '$59.00', saleable: true, buy_from_list: true },
    { id: 6, item: 60, qty: 1, name: 'Hero Hoodie', url: '/hero-hoodie.html', image: '', price_formatted: '$54.00', saleable: true, buy_from_list: false },
];

function anchor(summary, map) {
    const a = document.createElement('a');
    a.id = 'hyperion-wishlist-count';
    a.setAttribute('data-hyperion-wishlist-items', JSON.stringify(map));
    a.setAttribute('data-hyperion-wishlist-summary', JSON.stringify(summary));
    document.body.appendChild(a);
    a.dispatchEvent(new CustomEvent('htmx:oobAfterSwap', { bubbles: true }));
    return a;
}

function sidebar() {
    const el = document.createElement('hyperion-wishlist-sidebar');
    el.setAttribute('wishlist-url', '/wishlist/');
    el.setAttribute('remove-url', '/wishlist/index/remove/');
    el.setAttribute('cart-url', '/wishlist/index/cart/');
    el.setAttribute('heading', 'My Wish List');
    el.setAttribute('confirm-label', 'Remove?');
    el.setAttribute('count-labels', JSON.stringify({ one: '%1 item', other: '%1 items' }));
    return el;
}

const countLine = (el) => el.querySelector('[data-hyperion-wishlist-sidebar] p').textContent.trim();

describe('<hyperion-wishlist-sidebar>', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        document.documentElement.lang = 'en';
    });

    test('stays hidden without wishlist items (guests, empty lists)', async () => {
        anchor([], {});
        const el = await mount(sidebar());
        expect(el.hidden).toBe(true);
        expect(el.querySelector('[data-hyperion-wishlist-sidebar]')).toBeNull();
    });

    test('renders the header-state items with remove and add-to-cart actions', async () => {
        anchor(items, { 5: 50, 6: 60, 7: 70 });
        const el = await mount(sidebar());
        expect(el.hidden).toBe(false);
        expect(el.textContent).toContain('My Wish List');
        expect(el.textContent).toContain('3 items');
        const rows = el.querySelectorAll('li[data-hyperion-product-id]');
        expect(rows).toHaveLength(2);
        const remove = rows[0].querySelector('form[hx-post="/wishlist/index/remove/"]');
        expect(remove.querySelector('input[name="item"]').value).toBe('50');
        expect(remove.getAttribute('hx-target')).toBe('#hyperion-notification');
        expect(remove.getAttribute('hx-confirm')).toBe('Remove?');
        const cart = rows[0].querySelector('form[action="/wishlist/index/cart/"]');
        expect(cart.querySelector('input[name="item"]').value).toBe('50');
        expect(cart.querySelector('input[name="qty"]').value).toBe('2');
        expect(cart.querySelector('input[name="form_key"]')).not.toBeNull();
        // A product that needs options links to its page instead of posting.
        expect(rows[1].querySelector('form[action="/wishlist/index/cart/"]')).toBeNull();
        expect(rows[1].querySelector('a[href="/hero-hoodie.html"]')).not.toBeNull();
        expect(el.querySelector('[data-hyperion-wishlist-sidebar-link]').getAttribute('href')).toBe('/wishlist/');
    });

    test('re-renders when the fragment is swapped out of band', async () => {
        const a = anchor(items, { 5: 50, 6: 60 });
        const el = await mount(sidebar());
        expect(el.querySelectorAll('li[data-hyperion-product-id]')).toHaveLength(2);
        a.setAttribute('data-hyperion-wishlist-summary', JSON.stringify([items[1]]));
        a.setAttribute('data-hyperion-wishlist-items', JSON.stringify({ 6: 60 }));
        a.dispatchEvent(new CustomEvent('htmx:oobAfterSwap', { bubbles: true }));
        await el.updateComplete;
        expect(el.querySelectorAll('li[data-hyperion-product-id]')).toHaveLength(1);
        expect(el.textContent).toContain('1 item');
    });

    test('words the count with the plural category of the document language', async () => {
        document.documentElement.lang = 'pl';
        const labels = { one: '%1 produkt', few: '%1 produkty', many: '%1 produktów', other: '%1 produktu' };
        const a = anchor(items, { 5: 50, 6: 60 });
        const el = sidebar();
        el.setAttribute('count-labels', JSON.stringify(labels));
        await mount(el);
        expect(countLine(el)).toBe('2 produkty');
        a.setAttribute('data-hyperion-wishlist-items', JSON.stringify({ 1: 1, 2: 2, 3: 3, 4: 4, 5: 50 }));
        a.dispatchEvent(new CustomEvent('htmx:oobAfterSwap', { bubbles: true }));
        await el.updateComplete;
        expect(countLine(el)).toBe('5 produktów');
    });

    test('falls back to the other label for a category the catalog did not give, and to the number without labels', async () => {
        document.documentElement.lang = 'pl';
        anchor(items, { 5: 50, 6: 60 });
        const el = sidebar();
        el.setAttribute('count-labels', JSON.stringify({ one: '%1 item', other: '%1 items' }));
        await mount(el);
        expect(countLine(el)).toBe('2 items');
        el.setAttribute('count-labels', 'not json');
        await el.updateComplete;
        expect(countLine(el)).toBe('2');
    });
});
