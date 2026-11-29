// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach } from 'vitest';
import '../hyperion-list-toggle.js';
import { mount } from './helpers.js';

// The tile's icon button: a fixed accessible name, a tooltip, no visible label.
function iconToggle(kind = 'wishlist') {
    const el = document.createElement('hyperion-list-toggle');
    el.setAttribute('kind', kind);
    el.setAttribute('product-id', '7');
    el.setAttribute('remove-url', '/remove/');
    el.setAttribute('remove-param', 'item');
    el.setAttribute('remove-label', 'In Wish List');
    el.innerHTML = '<form action="/add/" method="post"><button type="submit" aria-label="Add Bag to Wish List" title="Add to Wish List"></button></form>';
    return el;
}

function header(items) {
    let a = document.getElementById('hyperion-wishlist-count');
    if (!a) {
        a = document.createElement('a');
        a.id = 'hyperion-wishlist-count';
        document.body.appendChild(a);
    }
    a.setAttribute('data-hyperion-wishlist-items', JSON.stringify(items));
    a.dispatchEvent(new CustomEvent('htmx:oobAfterSwap', { bubbles: true }));
}

describe('<hyperion-list-toggle>', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        header({});
    });

    test('the button states membership with aria-pressed from the first paint', async () => {
        const el = await mount(iconToggle());
        expect(el.querySelector('button').getAttribute('aria-pressed')).toBe('false');
    });

    test('a product in the list presses the button and keeps its accessible name', async () => {
        const el = await mount(iconToggle());
        header({ 7: 70 });
        await el.updateComplete;
        const button = el.querySelector('button');
        expect(el.hasAttribute('active')).toBe(true);
        expect(button.getAttribute('aria-pressed')).toBe('true');
        expect(button.getAttribute('aria-label')).toBe('Add Bag to Wish List');
        expect(button.getAttribute('title')).toBe('In Wish List');
    });

    test('without an add-label the server title comes back when the product leaves the list', async () => {
        const el = await mount(iconToggle());
        header({ 7: 70 });
        await el.updateComplete;
        header({});
        await el.updateComplete;
        const button = el.querySelector('button');
        expect(button.getAttribute('aria-pressed')).toBe('false');
        expect(button.getAttribute('title')).toBe('Add to Wish List');
    });

    test('a pressed toggle turns the request into a remove of the wish list item', async () => {
        const el = await mount(iconToggle());
        header({ 7: 70 });
        await el.updateComplete;
        const detail = { path: '/add/', parameters: { product: '7' } };
        el.querySelector('form').dispatchEvent(new CustomEvent('htmx:configRequest', { bubbles: true, detail }));
        expect(detail.path).toBe('/remove/');
        expect(detail.parameters.item).toBe('70');
    });
});
