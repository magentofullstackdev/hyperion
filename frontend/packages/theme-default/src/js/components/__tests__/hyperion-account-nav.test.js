// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-account-nav -- the account menu is printed twice (the card of the
// wide layout and the disclosure of a phone), and the look of the current
// entry follows `aria-current`: after a navigation in place both copies of
// the entry must carry it.

import { describe, test, expect, afterEach, beforeAll } from 'vitest';
import { HyperionAccountNav } from '../account-nav.js';

beforeAll(() => {
    if (!customElements.get('hyperion-account-nav')) customElements.define('hyperion-account-nav', HyperionAccountNav);
});

afterEach(() => {
    document.body.innerHTML = '';
});

const LINKS = [
    ['account', '/customer/account/'],
    ['orders', '/sales/order/history/'],
    ['signout', '/customer/account/logout/'],
];

function mount() {
    const list = (prefix) => LINKS.map(([name, href]) => `<li><a id="${prefix}-${name}" href="${href}"${name === 'signout' ? ' data-hyperion-nav-skip' : ''}>${name}</a></li>`).join('');
    // The element upgrades over markup the server already printed: the links
    // are there when it connects.
    const nav = document.createElement('hyperion-account-nav');
    nav.innerHTML = `<ul>${list('wide')}</ul><details><summary>Menu</summary><ul>${list('phone')}</ul></details>`;
    nav.querySelector('#wide-account').setAttribute('aria-current', 'page');
    nav.querySelector('#phone-account').setAttribute('aria-current', 'page');
    document.body.appendChild(nav);
    return nav;
}

const current = () => [...document.querySelectorAll('a[aria-current="page"]')].map((a) => a.id);

describe('hyperion-account-nav', () => {
    test('a click marks both copies of the entry as the current page and clears the others', () => {
        mount();
        const link = document.getElementById('wide-orders');
        link.addEventListener('click', (event) => event.preventDefault());
        link.click();

        expect(current()).toEqual(['wide-orders', 'phone-orders']);
    });

    test('a click on a link the menu does not drive leaves the current entry alone', () => {
        mount();
        const link = document.getElementById('wide-signout');
        link.addEventListener('click', (event) => event.preventDefault());
        link.click();

        expect(current()).toEqual(['wide-account', 'phone-account']);
    });

    test('account routes of this origin are loaded in place', () => {
        const nav = document.createElement('hyperion-account-nav');
        nav.innerHTML = `<a id="path" href="/sales/order/history/">Orders</a><a id="absolute" href="${window.location.origin}/customer/address/">Addresses</a>`;
        document.body.appendChild(nav);

        expect(nav.querySelector('#path').getAttribute('hx-get')).toBe('/sales/order/history/');
        expect(nav.querySelector('#absolute').getAttribute('hx-get')).toBe(`${window.location.origin}/customer/address/`);
    });

    test.each([
        ['another origin', 'https://elsewhere.test/customer/account/'],
        ['a mail address', 'mailto:customer@example.com'],
        ['a telephone number', 'tel:+15550100'],
        ['a script address', 'javascript:void(0)//customer'],
        ['a script address in another case', ' JavaScript:void(0)//customer'],
        ['a data address', 'data:text/html,customer'],
        ['an object address of this origin', `blob:${window.location.origin}/customer`],
        ['an anchor', '#customer'],
        ['a page outside the account', '/checkout/cart/'],
    ])('%s keeps its normal navigation', (_title, href) => {
        const nav = document.createElement('hyperion-account-nav');
        const link = document.createElement('a');
        link.setAttribute('href', href);
        nav.appendChild(link);
        document.body.appendChild(nav);

        expect(link.hasAttribute('hx-get')).toBe(false);
        expect(link.dataset.hyperionNavEnhanced).toBeUndefined();
    });
});
