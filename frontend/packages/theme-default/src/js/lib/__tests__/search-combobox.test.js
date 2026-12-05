// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';

const header = () => `
    <div id="page">
        <a id="skip" href="#main">skip</a>
        <header>
            <button id="search-toggle" type="button" data-hyperion-search-toggle aria-expanded="false" aria-controls="search-panel">s</button>
            <div id="search-panel" hidden data-hyperion-search-panel>
                <button type="button" data-hyperion-search-close aria-controls="search-panel">x</button>
                <form action="/catalogsearch/result/" method="get" role="search">
                    <input id="header-search-input" type="search" name="q" role="combobox" aria-autocomplete="list"
                           aria-expanded="false" hx-get="/hyperion/search/suggest">
                </form>
                <div id="header-search-suggestions" data-hyperion-search-suggestions></div>
                <p id="header-search-status" role="status" data-hyperion-search-status data-hyperion-search-status-label="%1 suggestions"></p>
            </div>
        </header>
        <main id="main"><a id="outside" href="/x.html">x</a>
            <a id="page-toggle" href="#noscript-search-input" data-hyperion-search-toggle aria-controls="search-panel">search</a></main>
    </div>`;

// The typed results as the fragment renders them: a box holding the listbox
// (options and groups only) and, after it, the card actions.
const typed = () => `
    <div data-hyperion-search-suggest>
        <div id="hyperion-suggest-listbox" role="listbox" aria-label="Search suggestions">
            <aside role="none" data-hyperion-suggest-aside>
                <section data-hyperion-recent-searches hidden>
                    <h3 id="g-recent" role="presentation">Recent</h3>
                    <div role="group" aria-labelledby="g-recent"><ul role="none" data-hyperion-recent-searches-list></ul>
                    <button type="button" id="hyperion-suggest-opt-1" role="option" tabindex="-1" data-hyperion-recent-searches-clear>clear</button></div>
                </section>
                <section data-hyperion-suggest-section="terms">
                    <h3 id="g-terms" role="presentation">Popular</h3>
                    <ul role="group" aria-labelledby="g-terms"><li role="none"><a id="hyperion-suggest-opt-2" role="option" tabindex="-1" href="/t1">term one</a></li>
                    <li role="none"><a id="hyperion-suggest-opt-3" role="option" tabindex="-1" href="/t2">term two</a></li></ul>
                </section>
            </aside>
            <section data-hyperion-suggest-section="products">
                <div><h3 id="g-products" role="presentation">Products <span>(9)</span></h3>
                <a id="hyperion-suggest-opt-4" role="option" tabindex="-1" href="/catalogsearch/result/?q=bag">View All</a></div>
                <ul role="group" aria-labelledby="g-products" data-hyperion-suggest-products>
                    <li role="none" data-hyperion-product-id="7">
                        <a href="/bag.html" tabindex="-1" aria-hidden="true"><img src="/bag.jpg" alt=""></a>
                        <div role="none"><a id="hyperion-suggest-opt-5" role="option" tabindex="-1" href="/bag.html">Joust <strong>Bag</strong></a>
                        <span><span>$34.00</span></span></div>
                    </li>
                    <li role="none" aria-hidden="true"></li>
                </ul>
            </section>
        </div>
        <div data-hyperion-suggest-actions>
            <div aria-hidden="true"></div>
            <div data-hyperion-product-action="7">
                <form action="/checkout/cart/add/product/7/" method="post" hx-post="/checkout/cart/add/product/7/" hx-sync="this:drop">
                    <input type="hidden" name="form_key" value="">
                    <button type="submit" id="hyperion-suggest-action-1" aria-labelledby="hyperion-suggest-action-1 hyperion-suggest-opt-5" data-hyperion-atc>
                        <span data-hyperion-atc-label>Add to Cart</span><span data-hyperion-atc-busy aria-hidden="true">Adding to cart...</span>
                    </button>
                </form>
            </div>
        </div>
    </div>`;

const instant = (scope = 'default_USD') => `
    <div id="hyperion-suggest-listbox" data-hyperion-suggest-instant role="listbox">
        <aside role="none">
            <section data-hyperion-recent-searches hidden>
                <div role="group"><ul role="none" data-hyperion-recent-searches-list></ul>
                <button type="button" id="hyperion-suggest-opt-1" role="option" tabindex="-1" data-hyperion-recent-searches-clear>clear</button></div>
            </section>
            <ul role="group"><li role="none"><a id="hyperion-suggest-opt-2" role="option" tabindex="-1" href="/strap">strap</a></li></ul>
        </aside>
        <section data-hyperion-suggest-viewed data-hyperion-history-scope="${scope}" hidden>
            <div role="group" data-hyperion-suggest-viewed-list></div>
        </section>
    </div>`;

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const $ = (selector) => document.querySelector(selector);
const input = () => $('#header-search-input');
const list = () => $('#header-search-suggestions');
const panel = () => $('#search-panel');
const key = (name, target = input()) => {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
};
// What htmx.ajax does with a source: the request is configured in the same
// task, with the field's value unless the call passes values of its own.
const ajax = () => vi.fn((verb, path, context) => {
    const q = context?.values?.q ?? context?.source?.value ?? '';
    const event = new CustomEvent('htmx:configRequest', { bubbles: true, cancelable: true, detail: { parameters: { q } } });
    context?.source?.dispatchEvent(event);
    ajax.sent.push(event.defaultPrevented ? null : event.detail.parameters.q);
});
ajax.sent = [];
const configRequest = (q) => {
    const event = new CustomEvent('htmx:configRequest', { bubbles: true, cancelable: true, detail: { parameters: { q } } });
    input().dispatchEvent(event);
    return event;
};
// What htmx does with an answer: the nodes go in, then the settle event.
const answer = (html, q) => {
    list().innerHTML = html;
    list().dispatchEvent(new CustomEvent('htmx:afterSettle', {
        bubbles: true,
        detail: { target: list(), requestConfig: { elt: input(), parameters: { q } } },
    }));
};


// What the accessibility tree of a listbox may hold: options (each with an
// id, a name, out of the Tab sequence and without a control inside), groups,
// presentational elements and elements without a role of their own. A
// subtree under aria-hidden is not in the tree.
const ALLOWED_ROLES = ['option', 'group', 'presentation', 'none'];
const GENERIC_TAGS = ['DIV', 'SPAN', 'STRONG', 'B', 'EM', 'SECTION'];
const INTERACTIVE = 'a[href], button, input, select, textarea, [tabindex]';
const visible = (el) => {
    const copy = el.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
    return copy.textContent.replace(/\s+/g, ' ').trim();
};
const nameOf = (el) => {
    const ids = el.getAttribute('aria-labelledby');
    return ids ? ids.split(' ').map((id) => visible(document.getElementById(id))).join(' ') : visible(el);
};
function listboxProblems(listbox) {
    const problems = [];
    const walk = (parent) => {
        for (const el of parent.children) {
            if (el.getAttribute('aria-hidden') === 'true') continue;
            const role = el.getAttribute('role');
            const label = el.id || el.tagName;
            if (role === 'option') {
                if (!el.id) problems.push('an option without id');
                if (!nameOf(el)) problems.push(label + ' has no name');
                if (el.tabIndex !== -1) problems.push(label + ' is in the Tab sequence');
                const inner = [...el.querySelectorAll(INTERACTIVE + ', [role]')].filter((c) => !c.closest('[aria-hidden="true"]'));
                if (inner.length) problems.push(label + ' holds ' + inner.length + ' controls');
                continue;
            }
            if (role !== null && !ALLOWED_ROLES.includes(role)) problems.push(label + ' has role ' + role);
            if (role === null && !GENERIC_TAGS.includes(el.tagName.toUpperCase())) problems.push(label + ' has an implicit role');
            if (el.matches(INTERACTIVE)) problems.push(label + ' is a control');
            walk(el);
        }
    };
    walk(listbox);
    return problems;
}

let media;
let install;

async function setup({ phone = false } = {}) {
    vi.resetModules();
    document.body.innerHTML = header();
    media = { matches: phone, addEventListener: vi.fn() };
    window.matchMedia = vi.fn(() => media);
    ajax.sent = [];
    window.htmx = { ajax: ajax(), process: vi.fn(), trigger: vi.fn() };
    ({ installSearchCombobox: install } = await import('../search-combobox.js'));
    install(document);
}

async function open() {
    panel().hidden = false;
    await tick();
}

describe('search-combobox', () => {
    beforeEach(() => {
        localStorage.clear();
    });
    afterEach(() => {
        vi.useRealTimers();
        delete window.htmx;
    });

    test('the arrow keys move the active option, Home and End jump while one is active', async () => {
        await setup();
        await open();
        input().value = 'term';
        answer(typed(), 'term');
        await tick();
        expect(input().getAttribute('aria-expanded')).toBe('true');
        expect(key('Home').defaultPrevented).toBe(false);
        expect(key('ArrowDown').defaultPrevented).toBe(true);
        // The hidden recent searches section is skipped.
        expect(input().getAttribute('aria-activedescendant')).toBe('hyperion-suggest-opt-2');
        expect($('#hyperion-suggest-opt-2').hasAttribute('data-active')).toBe(true);
        expect($('#hyperion-suggest-opt-2').getAttribute('aria-selected')).toBe('true');
        key('ArrowDown');
        expect(input().getAttribute('aria-activedescendant')).toBe('hyperion-suggest-opt-3');
        expect($('#hyperion-suggest-opt-2').hasAttribute('data-active')).toBe(false);
        key('End');
        expect(input().getAttribute('aria-activedescendant')).toBe('hyperion-suggest-opt-5');
        key('ArrowDown');
        expect(input().getAttribute('aria-activedescendant')).toBe('hyperion-suggest-opt-2');
        key('ArrowUp');
        expect(input().getAttribute('aria-activedescendant')).toBe('hyperion-suggest-opt-5');
        key('Home');
        expect(input().getAttribute('aria-activedescendant')).toBe('hyperion-suggest-opt-2');
        expect($('#header-search-status').textContent).toBe('4 suggestions');
    });

    test('Enter follows the active option and leaves the form submit alone without one', async () => {
        await setup();
        await open();
        input().value = 'term';
        answer(typed(), 'term');
        await tick();
        expect(key('Enter').defaultPrevented).toBe(false);
        const followed = vi.fn((event) => event.preventDefault());
        $('#hyperion-suggest-opt-2').addEventListener('click', followed);
        key('ArrowDown');
        expect(key('Enter').defaultPrevented).toBe(true);
        expect(followed).toHaveBeenCalledTimes(1);
    });

    test('Escape closes the panel and gives the focus back to the toggle', async () => {
        await setup();
        await open();
        expect($('#search-toggle').getAttribute('aria-expanded')).toBe('true');
        input().focus();
        key('Escape');
        expect(panel().hidden).toBe(true);
        expect(document.activeElement).toBe($('#search-toggle'));
        expect($('#search-toggle').getAttribute('aria-expanded')).toBe('false');
        expect(input().getAttribute('aria-expanded')).toBe('false');
    });

    test('a click outside closes the panel, a click on the toggle of an open panel closes it', async () => {
        await setup();
        await open();
        $('#outside').addEventListener('click', (event) => event.preventDefault());
        $('#outside').click();
        expect(panel().hidden).toBe(true);
        await open();
        $('#search-toggle').click();
        expect(panel().hidden).toBe(true);
    });

    test('a query of fewer than two characters is never sent and shows the instant panel', async () => {
        await setup();
        expect(configRequest('b').defaultPrevented).toBe(true);
        expect(configRequest(' ').defaultPrevented).toBe(true);
        expect(configRequest('ba').defaultPrevented).toBe(false);
    });

    test('an answer received on the page is shown again without a request', async () => {
        await setup();
        await open();
        input().value = 'term';
        answer(typed(), 'term');
        answer('<div data-hyperion-search-suggest role="listbox"><a id="hyperion-suggest-opt-1" role="option" href="/o">other</a></div>', 'other');
        expect(configRequest(' TERM ').defaultPrevented).toBe(true);
        await tick();
        expect(list().querySelectorAll('[role="option"]')).toHaveLength(5);
        expect(window.htmx.process).toHaveBeenCalledWith(list());
    });

    test('the requests of a page stay under the budget, the last query is asked when there is room', async () => {
        vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
        await setup();
        const { REQUEST_BUDGET } = await import('../search-combobox.js');
        for (let i = 0; i < REQUEST_BUDGET; i++) expect(configRequest('query ' + i).defaultPrevented).toBe(false);
        expect(configRequest('query over').defaultPrevented).toBe(true);
        expect(window.htmx.trigger).not.toHaveBeenCalled();
        vi.advanceTimersByTime(10050);
        expect(window.htmx.trigger).toHaveBeenCalledWith(input(), 'search');
        expect(configRequest('query over').defaultPrevented).toBe(false);
    });

    test('the instant panel: one request per page, a skeleton meanwhile, recent searches without a swap', async () => {
        localStorage.setItem('hyperion_recent_searches', JSON.stringify({ '/': ['bag'] }));
        await setup();
        await open();
        expect(window.htmx.ajax).toHaveBeenCalledTimes(1);
        expect(window.htmx.ajax).toHaveBeenCalledWith('GET', '/hyperion/search/suggest', { source: input(), target: list(), swap: 'innerHTML', values: { q: '' } });
        expect(ajax.sent).toEqual(['']);
        expect(list().querySelector('[data-hyperion-search-skeleton]')).not.toBeNull();
        answer(instant(), '');
        await tick();
        expect([...list().querySelectorAll('[data-hyperion-recent-term]')].map((a) => a.textContent)).toEqual(['bag']);
        expect($('[data-hyperion-recent-term]').getAttribute('role')).toBe('option');
        expect($('#header-search-status').textContent).toBe('3 suggestions');
        // Typed results, then back to an empty query: the instant panel comes back from memory.
        answer(typed(), 'term');
        expect(configRequest('').defaultPrevented).toBe(true);
        await tick();
        await tick();
        expect(list().querySelector('[data-hyperion-suggest-instant]')).not.toBeNull();
        expect(list().querySelectorAll('[data-hyperion-recent-term]')).toHaveLength(1);
        panel().hidden = true;
        await tick();
        await open();
        expect(window.htmx.ajax).toHaveBeenCalledTimes(1);
    });

    test('an instant request that did not answer leaves no skeleton and is asked again', async () => {
        await setup();
        await open();
        input().dispatchEvent(new CustomEvent('htmx:afterRequest', { bubbles: true, detail: { successful: false, requestConfig: { parameters: { q: '' } } } }));
        expect(list().querySelector('[data-hyperion-search-skeleton]')).toBeNull();
        panel().hidden = true;
        await tick();
        await open();
        expect(window.htmx.ajax).toHaveBeenCalledTimes(2);
    });

    test('the instant panel is asked with one character typed, and its answer is kept', async () => {
        await setup();
        input().value = 'b';
        await open();
        expect(ajax.sent).toEqual(['']);
        expect(list().querySelector('[data-hyperion-search-skeleton]')).not.toBeNull();
        answer(instant(), '');
        await tick();
        expect(list().querySelector('[data-hyperion-suggest-instant]')).not.toBeNull();
        // A query cut back to one character shows the instant panel again, from memory.
        answer(typed(), 'term');
        expect(configRequest('t').defaultPrevented).toBe(true);
        await tick();
        expect(list().querySelector('[data-hyperion-suggest-instant]')).not.toBeNull();
        expect(window.htmx.ajax).toHaveBeenCalledTimes(1);
    });

    test('an instant request htmx did not start leaves no skeleton and is asked again', async () => {
        await setup();
        window.htmx.ajax = vi.fn();
        await open();
        expect(list().querySelector('[data-hyperion-search-skeleton]')).toBeNull();
        // The next request of the field is a typed one, not taken for the
        // instant panel, and the instant panel is asked again.
        expect(configRequest('b').defaultPrevented).toBe(true);
        await tick();
        expect(window.htmx.ajax).toHaveBeenCalledTimes(2);
    });

    test('the field controls the listbox only while the answer holds one', async () => {
        await setup();
        expect(input().hasAttribute('aria-controls')).toBe(false);
        await open();
        input().value = 'bag';
        answer(typed(), 'bag');
        expect(input().getAttribute('aria-controls')).toBe('hyperion-suggest-listbox');
        expect(document.getElementById(input().getAttribute('aria-controls')).getAttribute('role')).toBe('listbox');
        // An answer without suggestions: nothing to control.
        list().innerHTML = '<p data-hyperion-suggest-empty>No results</p>';
        await tick();
        expect(input().hasAttribute('aria-controls')).toBe(false);
    });

    test('Escape gives the focus back to the toggle of the page that opened the panel', async () => {
        await setup();
        const pageToggle = $('#page-toggle');
        pageToggle.addEventListener('click', (event) => {
            event.preventDefault();
            panel().hidden = false;
        });
        pageToggle.click();
        await tick();
        expect(pageToggle.getAttribute('aria-expanded')).toBe('true');
        input().focus();
        const focus = vi.spyOn(pageToggle, 'focus');
        key('Escape');
        expect(panel().hidden).toBe(true);
        expect(document.activeElement).toBe(pageToggle);
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(pageToggle.getAttribute('aria-expanded')).toBe('false');
        // Opened another way (the keyboard shortcut), the panel returns to the header toggle.
        panel().hidden = false;
        await tick();
        input().focus();
        key('Escape');
        expect(document.activeElement).toBe($('#search-toggle'));
    });

    test('a page toggle clicked while the module loaded is the opener of the panel', async () => {
        vi.resetModules();
        document.body.innerHTML = header();
        window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn() }));
        window.htmx = { ajax: ajax(), process: vi.fn(), trigger: vi.fn() };
        const { installSearchCombobox } = await import('../search-combobox.js');
        const enter = new Event('pointerenter');
        $('#page-toggle').dispatchEvent(enter);
        const during = new MouseEvent('click', { bubbles: true, cancelable: true });
        $('#page-toggle').dispatchEvent(during);
        panel().hidden = false;
        installSearchCombobox(document, enter);
        installSearchCombobox(document, during);
        input().focus();
        key('Escape');
        expect(document.activeElement).toBe($('#page-toggle'));
    });

    test('a header printed without the container attribute finds its container by its id', async () => {
        vi.resetModules();
        document.body.innerHTML = header()
            .replace(' data-hyperion-search-suggestions', '')
            .replace('aria-expanded="false" hx-get=', 'aria-expanded="false" aria-controls="header-search-suggestions" hx-get=');
        window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn() }));
        window.htmx = { ajax: ajax(), process: vi.fn(), trigger: vi.fn() };
        const { installSearchCombobox } = await import('../search-combobox.js');
        installSearchCombobox(document);
        await open();
        expect($('#search-toggle').getAttribute('aria-expanded')).toBe('true');
        input().value = 'term';
        answer(typed(), 'term');
        expect(input().getAttribute('aria-controls')).toBe('hyperion-suggest-listbox');
        key('ArrowDown');
        expect(input().getAttribute('aria-activedescendant')).toBe('hyperion-suggest-opt-2');
    });

    test('the clear option empties the recent searches of the store', async () => {
        localStorage.setItem('hyperion_recent_searches', JSON.stringify({ '/': ['bag', 'strap'], '/it/': ['borsa'] }));
        await setup();
        await open();
        answer(instant(), '');
        await tick();
        const section = $('[data-hyperion-recent-searches]');
        expect(section.hidden).toBe(false);
        key('ArrowDown');
        key('ArrowDown');
        key('ArrowDown');
        expect(input().getAttribute('aria-activedescendant')).toBe('hyperion-suggest-opt-1');
        key('Enter');
        expect(section.hidden).toBe(true);
        expect(JSON.parse(localStorage.getItem('hyperion_recent_searches'))).toEqual({ '/it/': ['borsa'] });
    });

    test('the instant panel lists up to four recently viewed products as options', async () => {
        const products = [1, 2, 3, 4, 5].map((id) => ({ id, name: 'Product ' + id, url: '/p' + id + '.html', image: '', price_formatted: '$' + id, scope: 'default_USD', at: Date.now() }));
        localStorage.setItem('hyperion_recently_viewed', JSON.stringify({ default_USD: products }));
        await setup();
        await open();
        answer(instant(), '');
        await vi.waitFor(() => expect(list().querySelectorAll('[id^="hyperion-suggest-viewed-"]')).toHaveLength(4));
        const viewed = $('[data-hyperion-suggest-viewed]');
        expect(viewed.hidden).toBe(false);
        expect($('#hyperion-suggest-viewed-1').getAttribute('role')).toBe('option');
        expect($('#hyperion-suggest-viewed-1').textContent).toBe('Product 1');
        await vi.waitFor(() => expect($('#header-search-status').textContent).toBe('5 suggestions'));
    });

    test('below lg the open panel locks the scroll, makes the page inert and closes from its button', async () => {
        await setup({ phone: true });
        await open();
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(true);
        expect($('main').hasAttribute('inert')).toBe(true);
        expect($('#search-toggle').hasAttribute('inert')).toBe(true);
        expect(panel().hasAttribute('inert')).toBe(false);
        $('[data-hyperion-search-close]').click();
        expect(panel().hidden).toBe(true);
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(false);
        expect($('main').hasAttribute('inert')).toBe(false);
        expect(document.activeElement).toBe($('#search-toggle'));
    });

    test('a field focused in the same task that opened the panel keeps the focus, on the sheet too', async () => {
        for (const phone of [false, true]) {
            await setup({ phone });
            panel().hidden = false;
            input().focus({ preventScroll: true });
            await tick();
            expect(document.activeElement).toBe(input());
            expect($('#search-toggle').getAttribute('aria-expanded')).toBe('true');
            expect(window.htmx.ajax).toHaveBeenCalledTimes(1);
            expect(panel().hasAttribute('inert')).toBe(false);
            expect($('main').hasAttribute('inert')).toBe(phone);
            $('[data-hyperion-search-close]').click();
        }
    });

    test('a panel open before the module arrived is picked up, and a second install changes nothing', async () => {
        vi.resetModules();
        document.body.innerHTML = header();
        window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn() }));
        window.htmx = { ajax: ajax(), process: vi.fn(), trigger: vi.fn() };
        panel().hidden = false;
        const { installSearchCombobox } = await import('../search-combobox.js');
        installSearchCombobox(document);
        installSearchCombobox(document);
        expect($('#search-toggle').getAttribute('aria-expanded')).toBe('true');
        expect(window.htmx.ajax).toHaveBeenCalledTimes(1);
        input().value = 'term';
        answer(typed(), 'term');
        await tick();
        key('ArrowDown');
        key('ArrowDown');
        expect(input().getAttribute('aria-activedescendant')).toBe('hyperion-suggest-opt-3');
    });

    test('a click on the toggle that requested the module opens the panel once and focuses the field', async () => {
        vi.resetModules();
        document.body.innerHTML = header();
        window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn() }));
        window.htmx = { ajax: ajax(), process: vi.fn(), trigger: vi.fn() };
        const { installSearchCombobox } = await import('../search-combobox.js');
        const click = new MouseEvent('click', { bubbles: true });
        $('#search-toggle').dispatchEvent(click);
        installSearchCombobox(document, click);
        expect(panel().hidden).toBe(false);
        expect(document.activeElement).toBe(input());
        expect($('#search-toggle').getAttribute('aria-expanded')).toBe('true');
    });

    test('the entry opener already opened the panel for that click: it stays open', async () => {
        vi.resetModules();
        document.body.innerHTML = header();
        window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn() }));
        window.htmx = { ajax: ajax(), process: vi.fn(), trigger: vi.fn() };
        const { installSearchCombobox } = await import('../search-combobox.js');
        const click = new MouseEvent('click', { bubbles: true });
        $('#search-toggle').dispatchEvent(click);
        panel().hidden = false;
        installSearchCombobox(document, click);
        await tick();
        expect(panel().hidden).toBe(false);
        expect(document.activeElement).toBe(input());
    });

    test('a pointer or focus intent performs nothing', async () => {
        vi.resetModules();
        document.body.innerHTML = header();
        window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn() }));
        window.htmx = { ajax: ajax(), process: vi.fn(), trigger: vi.fn() };
        const { installSearchCombobox } = await import('../search-combobox.js');
        const enter = new Event('pointerenter');
        $('#search-toggle').dispatchEvent(enter);
        installSearchCombobox(document, enter);
        expect(panel().hidden).toBe(true);
        expect(window.htmx.ajax).not.toHaveBeenCalled();
    });

    test('a click on the close button that requested the module closes the sheet', async () => {
        vi.resetModules();
        document.body.innerHTML = header();
        window.matchMedia = vi.fn(() => ({ matches: true, addEventListener: vi.fn() }));
        window.htmx = { ajax: ajax(), process: vi.fn(), trigger: vi.fn() };
        panel().hidden = false;
        const { installSearchCombobox } = await import('../search-combobox.js');
        const click = new MouseEvent('click', { bubbles: true });
        $('[data-hyperion-search-close]').dispatchEvent(click);
        installSearchCombobox(document, click);
        expect(panel().hidden).toBe(true);
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(false);
        expect(document.activeElement).toBe($('#search-toggle'));
    });
    test('a click on the close button that came while the module was loading, passed on a later call, closes the sheet once', async () => {
        vi.resetModules();
        document.body.innerHTML = header();
        window.matchMedia = vi.fn(() => ({ matches: true, addEventListener: vi.fn() }));
        window.htmx = { ajax: ajax(), process: vi.fn(), trigger: vi.fn() };
        panel().hidden = false;
        const { installSearchCombobox } = await import('../search-combobox.js');
        const enter = new Event('pointerenter');
        $('#search-toggle').dispatchEvent(enter);
        const during = new MouseEvent('click', { bubbles: true });
        $('[data-hyperion-search-close]').dispatchEvent(during);
        installSearchCombobox(document, enter);
        expect(panel().hidden).toBe(false);
        installSearchCombobox(document, during);
        expect(panel().hidden).toBe(true);
        expect(document.activeElement).toBe($('#search-toggle'));
        panel().hidden = false;
        await tick();
        installSearchCombobox(document, during);
        expect(panel().hidden).toBe(false);
    });

    test('a click the listeners already handled, passed on a later call, is not performed again', async () => {
        vi.resetModules();
        document.body.innerHTML = header();
        window.matchMedia = vi.fn(() => ({ matches: true, addEventListener: vi.fn() }));
        window.htmx = { ajax: ajax(), process: vi.fn(), trigger: vi.fn() };
        panel().hidden = false;
        const { installSearchCombobox } = await import('../search-combobox.js');
        installSearchCombobox(document);
        const late = new MouseEvent('click', { bubbles: true });
        $('[data-hyperion-search-close]').dispatchEvent(late);
        expect(panel().hidden).toBe(true);
        panel().hidden = false;
        await tick();
        installSearchCombobox(document, late);
        expect(panel().hidden).toBe(false);
    });

    test('a toggle click passed on a later call leaves the panel as the entry opener set it', async () => {
        vi.resetModules();
        document.body.innerHTML = header();
        window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn() }));
        window.htmx = { ajax: ajax(), process: vi.fn(), trigger: vi.fn() };
        const { installSearchCombobox } = await import('../search-combobox.js');
        const enter = new Event('pointerenter');
        $('#search-toggle').dispatchEvent(enter);
        const during = new MouseEvent('click', { bubbles: true });
        $('#search-toggle').dispatchEvent(during);
        installSearchCombobox(document, enter);
        installSearchCombobox(document, during);
        expect(panel().hidden).toBe(true);
    });
    test('the listbox of the typed results holds options only, the card actions follow it, named after their product', async () => {
        await setup();
        await open();
        input().value = 'bag';
        answer(typed(), 'bag');
        await tick();
        const listbox = list().querySelector('[role="listbox"]');
        expect(listboxProblems(listbox)).toEqual([]);
        const actions = [...list().querySelectorAll('[data-hyperion-suggest-actions] :is(button, a[href])')];
        expect(actions).toHaveLength(1);
        for (const action of actions) {
            expect(listbox.contains(action)).toBe(false);
            expect(action.tabIndex).toBeGreaterThanOrEqual(0);
            expect(nameOf(action)).toBe('Add to Cart Joust Bag');
            // The action follows its option in the source: Tab order is the visual order.
            const option = document.getElementById(action.getAttribute('aria-labelledby').split(' ')[1]);
            expect(option.getAttribute('role')).toBe('option');
            expect(option.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        }
        // The arrow keys walk the options and never land on an action.
        const visited = [];
        for (let i = 0; i < 6; i++) {
            key('ArrowDown');
            visited.push(input().getAttribute('aria-activedescendant'));
        }
        expect(visited).toEqual(['hyperion-suggest-opt-2', 'hyperion-suggest-opt-3', 'hyperion-suggest-opt-4', 'hyperion-suggest-opt-5', 'hyperion-suggest-opt-2', 'hyperion-suggest-opt-3']);
        // Enter on the product option follows the product link.
        key('ArrowDown');
        key('ArrowDown');
        const followed = vi.fn((event) => event.preventDefault());
        $('#hyperion-suggest-opt-5').addEventListener('click', followed);
        key('Enter');
        expect(followed).toHaveBeenCalledTimes(1);
    });

    // A Tab: the key goes to the focused element, then the focus moves.
    const tabTo = (next) => {
        key('Tab', document.activeElement);
        next.focus();
    };
    const press = (target) => {
        target.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    };

    test('the panel closes when the keyboard focus leaves the search for the page, and the focus stays there', async () => {
        await setup();
        await open();
        input().focus();
        tabTo($('#outside'));
        expect(panel().hidden).toBe(true);
        expect(document.activeElement).toBe($('#outside'));
        expect($('#search-toggle').getAttribute('aria-expanded')).toBe('false');
        expect(input().getAttribute('aria-expanded')).toBe('false');
        // Back before the field, onto the toggle, closes it as well.
        await open();
        input().focus();
        tabTo($('#search-toggle'));
        expect(panel().hidden).toBe(true);
        expect(document.activeElement).toBe($('#search-toggle'));
    });

    test('the panel stays open while the focus moves between the field and the panel', async () => {
        await setup();
        await open();
        input().value = 'bag';
        answer(typed(), 'bag');
        await tick();
        input().focus();
        const action = $('#hyperion-suggest-action-1');
        tabTo(action);
        expect(panel().hidden).toBe(false);
        tabTo(input());
        tabTo($('[data-hyperion-search-close]'));
        await tick();
        expect(panel().hidden).toBe(false);
        expect(document.activeElement).toBe($('[data-hyperion-search-close]'));
    });

    test('a pointer press inside the panel keeps it open', async () => {
        await setup();
        await open();
        input().value = 'bag';
        answer(typed(), 'bag');
        await tick();
        input().focus();
        const option = $('#hyperion-suggest-opt-5');
        option.addEventListener('click', (event) => event.preventDefault());
        // A press on the text of the panel: the browser takes the focus away to the body.
        press($('#header-search-status'));
        input().blur();
        await tick();
        expect(panel().hidden).toBe(false);
        input().focus();
        press(option);
        option.focus();
        option.click();
        await tick();
        expect(panel().hidden).toBe(false);
    });

    test('a pointer press on the toggle of an open panel closes it once, the focus move of the press included', async () => {
        await setup();
        // The entry's opener: a click on the toggle shows the panel and focuses the field.
        const toggle = $('#search-toggle');
        document.body.addEventListener('click', (event) => {
            if (!event.target.closest('[data-hyperion-search-toggle]')) return;
            panel().hidden = false;
            input().focus();
        });
        await open();
        input().focus();
        press(toggle);
        toggle.focus();
        toggle.click();
        await tick();
        expect(panel().hidden).toBe(true);
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
    });

    test('the panel stays open when the window loses the focus', async () => {
        await setup();
        await open();
        input().focus();
        const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
        try {
            input().dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
            await tick();
            expect(panel().hidden).toBe(false);
            expect(document.activeElement).toBe(input());
        } finally {
            hasFocus.mockRestore();
        }
    });

    test('the panel stays open when its focused control goes away with a new answer', async () => {
        await setup();
        await open();
        input().value = 'bag';
        answer(typed(), 'bag');
        await tick();
        const action = $('#hyperion-suggest-action-1');
        action.focus();
        key('Tab', action);
        action.remove();
        action.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
        // The removed node no longer reaches the document: the event goes out from the list.
        list().dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
        await tick();
        expect(document.activeElement).toBe(document.body);
        expect(panel().hidden).toBe(false);
    });

    test('a focus move into a frame of the page closes the panel', async () => {
        await setup();
        const frame = document.createElement('iframe');
        $('main').appendChild(frame);
        await open();
        input().focus();
        key('Tab');
        // The parent document sees the focus leave with no element named and the frame focused.
        const active = vi.spyOn(document, 'activeElement', 'get').mockReturnValue(frame);
        try {
            input().dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
            await tick();
            expect(panel().hidden).toBe(true);
        } finally {
            active.mockRestore();
        }
    });

    test('the phone sheet closes from its own button only, and gives the focus back to the toggle', async () => {
        await setup({ phone: true });
        await open();
        input().focus();
        // The page behind the sheet is inert: a focus move out of it is not the keyboard leaving.
        $('main').removeAttribute('inert');
        tabTo($('#outside'));
        expect(panel().hidden).toBe(false);
        $('main').setAttribute('inert', '');
        $('[data-hyperion-search-close]').focus();
        press($('[data-hyperion-search-close]'));
        $('[data-hyperion-search-close]').click();
        await tick();
        expect(panel().hidden).toBe(true);
        expect(document.activeElement).toBe($('#search-toggle'));
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(false);
        expect($('main').hasAttribute('inert')).toBe(false);
        expect($('#search-toggle').getAttribute('aria-expanded')).toBe('false');
    });

    test('the instant panel with recent searches and viewed products holds options only', async () => {
        localStorage.setItem('hyperion_recent_searches', JSON.stringify({ '/': ['bag', 'strap'] }));
        const products = [1, 2].map((id) => ({ id, name: 'Product ' + id, url: '/p' + id + '.html', image: '/p' + id + '.jpg', price_formatted: '$' + id, scope: 'default_USD', at: Date.now() }));
        localStorage.setItem('hyperion_recently_viewed', JSON.stringify({ default_USD: products }));
        await setup();
        await open();
        answer(instant(), '');
        await vi.waitFor(() => expect(list().querySelectorAll('[id^="hyperion-suggest-viewed-"]')).toHaveLength(2));
        const listbox = list().querySelector('[role="listbox"]');
        expect(listbox.querySelectorAll('[data-hyperion-recent-term]')).toHaveLength(2);
        expect(listboxProblems(listbox)).toEqual([]);
    });
});
