// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { recordSearch } from '../search-history.js';
import { recordViewed } from '../product-history.js';

// The sign-out page removes the recent searches and the recently viewed
// products before the entry requests the chunks that show them: the
// recently viewed widget of the page and the recent searches of the header
// search open empty there, and nothing of the signed-out customer appears.

const PAGE = `
    <button type="button" data-hyperion-search-toggle aria-expanded="false">Search</button>
    <div data-hyperion-search-panel hidden>
        <form action="/catalogsearch/result/" method="get" role="search"><input type="search" name="q"></form>
        <div data-hyperion-search-suggest>
            <section data-hyperion-recent-searches>
                <h3>Recent Searches</h3>
                <ul data-hyperion-recent-searches-list></ul>
            </section>
        </div>
    </div>
    <main>
        <div data-hyperion-signed-out><h1>You are signed out</h1></div>
        <hyperion-recently-viewed scope="default-USD" heading="Recently Viewed Products"></hyperion-recently-viewed>
    </main>`;

beforeAll(() => {
    localStorage.clear();
    recordSearch('joust duffle', '/');
    recordViewed({ id: 7, name: 'Joust Duffle Bag', url: '/joust-duffle-bag.html', scope: 'default-USD' });
    document.body.innerHTML = PAGE;
});

afterAll(() => {
    localStorage.clear();
    document.body.innerHTML = '';
});

describe('entry: the sign-out page', () => {
    it('shows no recently viewed product and no recent search of the signed-out customer', async () => {
        await import('../../entry.js');

        const widget = document.querySelector('hyperion-recently-viewed');
        await vi.waitFor(() => expect(customElements.get('hyperion-recently-viewed')).toBeDefined(), { timeout: 5000 });
        await widget.updateComplete;
        expect(widget.hidden).toBe(true);
        expect(widget.querySelector('article')).toBeNull();

        // The header search hydrates its recent searches when its chunk arrives.
        const recent = document.querySelector('[data-hyperion-recent-searches]');
        document.querySelector('[data-hyperion-search-toggle]').dispatchEvent(new Event('pointerenter'));
        await vi.waitFor(() => expect(recent.hidden || recent.querySelector('li') !== null).toBe(true), { timeout: 5000 });
        expect(recent.hidden).toBe(true);
        expect(recent.querySelector('[data-hyperion-recent-term]')).toBeNull();
    });
});
