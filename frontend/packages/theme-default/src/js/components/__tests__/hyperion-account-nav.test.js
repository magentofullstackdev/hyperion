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
});
