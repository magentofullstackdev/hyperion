// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// lib/product-card.js: the request synchronization and the Add to Cart busy
// state markup of the client-rendered cards.

import { describe, test, expect, beforeEach } from 'vitest';
import { render } from 'lit';
import { renderProductCard } from '../product-card.js';

const ITEM = { id: 7, url: '/bag.html', name: 'Bag', saleable: true, buy_from_list: true };
const OPTIONS = {
    canCart: true,
    cartUrl: '/checkout/cart/add/',
    wishlistEnabled: true,
    wishlistUrl: '/wishlist/index/add/',
    compareEnabled: true,
    compareUrl: '/catalog/product_compare/add/',
    formKey: 'KEY',
};

describe('renderProductCard', () => {
    let root;
    beforeEach(() => {
        document.body.innerHTML = '';
        root = document.createElement('div');
        document.body.appendChild(root);
    });

    test('every card form drops a second submit while its request is in flight', () => {
        render(renderProductCard(ITEM, OPTIONS), root);
        const forms = [...root.querySelectorAll('form')];
        expect(forms).toHaveLength(3);
        for (const form of forms) {
            expect(form.getAttribute('hx-sync')).toBe('this:drop');
            expect(form.hasAttribute('hx-disabled-elt')).toBe(false);
        }
    });

    test('the Add to Cart button holds its label and the busy text as sibling spans', () => {
        render(renderProductCard(ITEM, { ...OPTIONS, labels: { cart: 'Aggiungi', adding: 'Aggiunta...' } }), root);
        const button = root.querySelector('button[data-hyperion-atc]');
        expect(button.closest('form').getAttribute('action')).toBe('/checkout/cart/add/');
        const label = button.querySelector(':scope > [data-hyperion-atc-label]');
        const busy = button.querySelector(':scope > [data-hyperion-atc-busy]');
        expect(label.textContent).toBe('Aggiungi');
        expect(busy.textContent).toBe('Aggiunta...');
        expect(busy.getAttribute('aria-hidden')).toBe('true');
        expect(busy.hasAttribute('hidden')).toBe(false);
        expect(label.nextElementSibling).toBe(busy);
    });

    test('the busy text falls back to English without a translated label', () => {
        render(renderProductCard(ITEM, OPTIONS), root);
        expect(root.querySelector('[data-hyperion-atc-busy]').textContent).toBe('Adding to cart...');
    });

    test('a product with required options links to its page without the busy markup', () => {
        render(renderProductCard({ ...ITEM, buy_from_list: false }, OPTIONS), root);
        expect(root.querySelector('[data-hyperion-atc]')).toBeNull();
    });

    test('the name is the one tab stop to the product: the image link is out of the tab order', () => {
        render(renderProductCard({ ...ITEM, image: '/bag.jpg' }, OPTIONS), root);
        const links = [...root.querySelectorAll('a[href="/bag.html"]')];
        expect(links).toHaveLength(2);
        const imageLink = links.find((a) => a.querySelector('img'));
        expect(imageLink.getAttribute('tabindex')).toBe('-1');
        expect(imageLink.getAttribute('aria-hidden')).toBe('true');
        expect(imageLink.querySelector('img').getAttribute('alt')).toBe('');
    });

    test('wish list and compare are icon buttons named by their labels, compare from md only', () => {
        render(renderProductCard(ITEM, { ...OPTIONS, labels: { wishlist: 'Lista', compare: 'Confronta' } }), root);
        const wish = root.querySelector('form[action="/wishlist/index/add/"] button');
        const compare = root.querySelector('form[action="/catalog/product_compare/add/"] button');
        expect(wish.getAttribute('aria-label')).toBe('Lista');
        expect(wish.textContent.trim()).toBe('');
        expect(wish.querySelector('use').getAttribute('href')).toBe('#hi-heart');
        expect(compare.getAttribute('aria-label')).toBe('Confronta');
        expect(compare.closest('form').className).toContain('md:flex');
    });

    // The controls a Tab reaches, in document order.
    const tabStops = () => [...root.querySelectorAll('a[href], button')].filter((el) => el.getAttribute('tabindex') !== '-1');

    test('in a grid card the wish list and compare buttons come right after the image, before the name', () => {
        render(renderProductCard({ ...ITEM, image: '/bag.jpg' }, OPTIONS), root);
        const article = root.querySelector('article');
        const corner = root.querySelector('form[action="/wishlist/index/add/"]').closest('div');
        expect(corner.parentElement).toBe(article);
        expect(corner.className).toContain('absolute');
        expect(corner.previousElementSibling.querySelector('img')).not.toBeNull();
        const stops = tabStops();
        expect(stops[0].closest('form').getAttribute('action')).toBe('/wishlist/index/add/');
        expect(stops[1].closest('form').getAttribute('action')).toBe('/catalog/product_compare/add/');
        expect(stops[2].textContent.trim()).toBe('Bag');
    });

    test('in a list or sidebar card the buttons stay in the text column, after the name', () => {
        for (const mode of ['list', 'sidebar']) {
            render(renderProductCard({ ...ITEM, image: '/bag.jpg' }, { ...OPTIONS, mode }), root);
            const row = root.querySelector('form[action="/wishlist/index/add/"]').closest('div');
            expect(row.parentElement.parentElement).toBe(root.querySelector('article'));
            expect(row.className).toBe('flex gap-2');
            expect(tabStops()[0].textContent.trim()).toBe('Bag');
        }
    });

    test('the cart control sits in the tile action container', () => {
        render(renderProductCard(ITEM, OPTIONS), root);
        expect(root.querySelector('[data-hyperion-tile-actions] [data-hyperion-atc]')).not.toBeNull();
        render(renderProductCard({ ...ITEM, buy_from_list: false }, { ...OPTIONS, labels: { options: 'Scegli' } }), root);
        const link = root.querySelector('[data-hyperion-tile-actions] a[data-hyperion-tile-cart]');
        expect(link.textContent.trim()).toBe('Scegli');
    });
});
