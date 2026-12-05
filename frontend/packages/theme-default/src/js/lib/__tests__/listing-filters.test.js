// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { installListingFilters, installListingFocus } from '../listing-filters.js';

// The chips wrapper carries the classes of layer/state.phtml: `hidden` while
// no filter is applied.
const CHIPS_FILLED = ['flex', 'flex-wrap', 'items-center', 'gap-2', 'mb-4'].join(' ');
const nav = ({ chips = [], cards = [] } = {}) => `
<div id="hyperion-layered-nav" data-hyperion-layered-nav>
  <section>
    <div id="hyperion-active-filters" class="${chips.length ? CHIPS_FILLED : 'hidden'}">
      ${chips.map((c) => `<a href="#" data-hyperion-filter="${c}" id="chip-${c}">Remove ${c}</a>`).join('')}
    </div>
    <hyperion-filter-accordion>
      ${cards.map(([key, open]) => `<details data-hyperion-filter="${key}" id="card-${key}" ${open ? 'open' : ''}><summary id="summary-${key}">${key}</summary><ul><li><a href="#" id="option-${key}">${key} option</a></li></ul></details>`).join('')}
    </hyperion-filter-accordion>
  </section>
</div>`;

const parse = (html) => {
    const template = document.createElement('template');
    template.innerHTML = html.trim();
    return template.content.firstElementChild;
};

// What htmx does for an out of band outerHTML swap: oobBeforeSwap on the
// target with the incoming element as `fragment`, the replacement,
// oobAfterSwap on the new element, then its settle. (The settle's class
// carry-over is in listing-filters-htmx.test.js, with real htmx.)
const oobSwap = (html) => {
    const target = document.getElementById('hyperion-layered-nav');
    const fragment = parse(html);
    target.dispatchEvent(new CustomEvent('htmx:oobBeforeSwap', { bubbles: true, detail: { shouldSwap: true, target, fragment } }));
    target.replaceWith(fragment);
    fragment.dispatchEvent(new CustomEvent('htmx:oobAfterSwap', { bubbles: true, detail: { shouldSwap: true, target, fragment } }));
    fragment.dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: { target: fragment } }));
    return fragment;
};

describe('listing-filters', () => {
    let uninstall;
    beforeEach(() => {
        document.body.innerHTML = `<a id="elsewhere" href="#">x</a>${nav({ cards: [['price', false], ['color', true], ['size', false]] })}`;
        uninstall = installListingFilters(document);
    });
    afterEach(() => {
        uninstall();
        document.body.innerHTML = '';
    });

    test('the open cards of the page survive the swap, the server default does not win', () => {
        const next = oobSwap(nav({ chips: ['color'], cards: [['price', true], ['color', false], ['size', false]] }));
        expect(next.querySelector('#card-price').open).toBe(false);
        expect(next.querySelector('#card-color').open).toBe(true);
        expect(next.querySelector('#card-size').open).toBe(false);
    });

    test('a card new to the page stays closed, a card gone from the page is dropped, an open card survives', () => {
        // Color (open on the page) survives in the fragment: nothing else opens.
        const next = oobSwap(nav({ cards: [['price', true], ['material', true], ['color', false]] }));
        expect(next.querySelector('#card-price').open).toBe(false);
        expect(next.querySelector('#card-material').open).toBe(false);
        expect(next.querySelector('#card-color').open).toBe(true);
    });

    test('the only open card was the applied filter and leaves the list: the server defaults stand', () => {
        // Color was open and a color was applied by mouse (the link is focused by the click): the
        // fragment has no Color card any more and the server opens its first card (Price).
        document.getElementById('option-color').focus();
        const next = oobSwap(nav({ chips: ['color'], cards: [['price', true], ['size', false]] }));
        expect(next.querySelector('#card-price').open).toBe(true);
        expect(next.querySelector('#card-size').open).toBe(false);
    });

    test('with no open card to carry over and no applied filter card, the server defaults stand', () => {
        document.getElementById('hyperion-layered-nav').outerHTML = nav({ cards: [['price', false], ['size', false]] });
        const next = oobSwap(nav({ cards: [['price', true], ['size', false], ['material', false]] }));
        expect(next.querySelector('#card-price').open).toBe(true);
        expect(next.querySelector('#card-material').open).toBe(false);
    });

    test('a chip removed brings its card back open when no other card was open', () => {
        document.getElementById('hyperion-layered-nav').outerHTML = nav({ chips: ['color'], cards: [['price', false], ['size', false]] });
        document.getElementById('chip-color').focus();
        const next = oobSwap(nav({ cards: [['price', true], ['color', false], ['size', false]] }));
        expect(next.querySelector('#card-color').open).toBe(true);
        expect(next.querySelector('#card-price').open).toBe(false);
    });

    test('an empty navigation on the page leaves the server defaults alone', () => {
        document.getElementById('hyperion-layered-nav').outerHTML = nav();
        const next = oobSwap(nav({ cards: [['price', true]] }));
        expect(next.querySelector('#card-price').open).toBe(true);
    });

    test('a filter option activated by keyboard hands the focus to the chip of that filter', () => {
        document.getElementById('option-color').focus();
        const next = oobSwap(nav({ chips: ['color'], cards: [['price', false], ['size', false]] }));
        expect(document.activeElement).toBe(next.querySelector('#chip-color'));
    });

    test('a chip removed by keyboard hands the focus to the card of that filter', () => {
        document.getElementById('hyperion-layered-nav').outerHTML = nav({ chips: ['color'], cards: [['price', false], ['size', false]] });
        document.getElementById('chip-color').focus();
        const next = oobSwap(nav({ cards: [['price', false], ['color', false], ['size', false]] }));
        expect(document.activeElement).toBe(next.querySelector('#summary-color'));
    });

    test('a focus outside the navigation is left alone', () => {
        document.getElementById('elsewhere').focus();
        oobSwap(nav({ chips: ['price'], cards: [['color', false]] }));
        expect(document.activeElement).toBe(document.getElementById('elsewhere'));
    });

    test('the robots directive of the fragment response updates the page meta', () => {
        document.head.innerHTML = '<meta name="robots" content="INDEX,FOLLOW">';
        const trigger = (robots) => document.getElementById('option-color').dispatchEvent(new CustomEvent('hyperion:listing-robots', { bubbles: true, detail: { robots } }));
        trigger('NOINDEX,NOFOLLOW');
        expect(document.querySelector('meta[name="robots"]').getAttribute('content')).toBe('NOINDEX,NOFOLLOW');
        trigger('INDEX,FOLLOW');
        expect(document.querySelector('meta[name="robots"]').getAttribute('content')).toBe('INDEX,FOLLOW');
        // Anything that is not a directive list is ignored.
        trigger('<script>x</script>');
        trigger(42);
        expect(document.querySelector('meta[name="robots"]').getAttribute('content')).toBe('INDEX,FOLLOW');
        expect(document.querySelectorAll('meta[name="robots"]').length).toBe(1);
        document.head.innerHTML = '';
    });

    test('a page without a robots meta gets one from the directive', () => {
        document.head.innerHTML = '';
        document.getElementById('option-color').dispatchEvent(new CustomEvent('hyperion:listing-robots', { bubbles: true, detail: { robots: 'NOINDEX,NOFOLLOW' } }));
        expect(document.querySelector('head > meta[name="robots"]').getAttribute('content')).toBe('NOINDEX,NOFOLLOW');
        document.head.innerHTML = '';
    });

    test('other out of band swaps are ignored', () => {
        document.body.insertAdjacentHTML('beforeend', '<div id="hyperion-load-more"><a id="more" href="#">more</a></div>');
        const target = document.getElementById('hyperion-load-more');
        const fragment = parse('<div id="hyperion-load-more"><a href="#">more</a></div>');
        document.getElementById('option-color').focus();
        target.dispatchEvent(new CustomEvent('htmx:oobBeforeSwap', { bubbles: true, detail: { shouldSwap: true, target, fragment } }));
        target.replaceWith(fragment);
        fragment.dispatchEvent(new CustomEvent('htmx:oobAfterSwap', { bubbles: true, detail: { shouldSwap: true, target, fragment } }));
        fragment.dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: { target: fragment } }));
        expect(document.activeElement).toBe(document.getElementById('option-color'));
    });

    test('the settle of another swap does not spend the focus move of the navigation', () => {
        document.getElementById('option-color').focus();
        const target = document.getElementById('hyperion-layered-nav');
        const fragment = parse(nav({ chips: ['color'], cards: [['price', false]] }));
        target.dispatchEvent(new CustomEvent('htmx:oobBeforeSwap', { bubbles: true, detail: { shouldSwap: true, target, fragment } }));
        target.replaceWith(fragment);
        document.getElementById('elsewhere').dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: {} }));
        expect(document.activeElement).toBe(document.body);
        fragment.dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: { target: fragment } }));
        expect(document.activeElement).toBe(fragment.querySelector('#chip-color'));
    });

    test('a focus moved on before the settle is left where it is', () => {
        document.getElementById('option-color').focus();
        const target = document.getElementById('hyperion-layered-nav');
        const fragment = parse(nav({ chips: ['color'], cards: [['price', false]] }));
        target.dispatchEvent(new CustomEvent('htmx:oobBeforeSwap', { bubbles: true, detail: { shouldSwap: true, target, fragment } }));
        target.replaceWith(fragment);
        document.getElementById('elsewhere').focus();
        fragment.dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: { target: fragment } }));
        expect(document.activeElement).toBe(document.getElementById('elsewhere'));
    });

    test('a pointer choice keeps the page still, a keyboard choice scrolls the chip into view', () => {
        const chooseColor = (keyboard) => {
            document.body.innerHTML = `<a id="elsewhere" href="#">x</a>${nav({ cards: [['price', false], ['color', true]] })}`;
            const option = document.getElementById('option-color');
            const matches = option.matches.bind(option);
            option.matches = (selector) => (selector === ':focus-visible' ? keyboard : matches(selector));
            option.focus();
            const target = document.getElementById('hyperion-layered-nav');
            const fragment = parse(nav({ chips: ['color'], cards: [['price', false]] }));
            const focus = vi.spyOn(fragment.querySelector('#chip-color'), 'focus');
            target.dispatchEvent(new CustomEvent('htmx:oobBeforeSwap', { bubbles: true, detail: { shouldSwap: true, target, fragment } }));
            target.replaceWith(fragment);
            fragment.dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: { target: fragment } }));
            expect(document.activeElement).toBe(fragment.querySelector('#chip-color'));
            return focus.mock.calls[0][0];
        };
        expect(chooseColor(false)).toEqual({ preventScroll: true });
        expect(chooseColor(true)).toEqual({ preventScroll: false });
    });

    test('a navigation without chips or cards hands the focus to its first control, else to the grid', () => {
        document.body.innerHTML = `<div id="hyperion-product-grid" data-hyperion-product-grid>grid</div>${nav({ cards: [['color', true]] })}`;
        document.getElementById('option-color').focus();
        const bare = (inner) => `<div id="hyperion-layered-nav"><section>${inner}</section></div>`;
        const next = oobSwap(bare('<a href="#" id="clear">Clear all</a>'));
        expect(document.activeElement).toBe(next.querySelector('#clear'));
        next.querySelector('#clear').focus();
        oobSwap(bare('<p>No filters</p>'));
        const grid = document.getElementById('hyperion-product-grid');
        expect(grid.getAttribute('tabindex')).toBe('-1');
        expect(document.activeElement).toBe(grid);
    });
});

describe('listing focus across a grid swap', () => {
    const grid = ({ chips = [], filters = true, count = '' } = {}) => `
<div id="hyperion-product-grid" data-hyperion-product-grid${count ? ` data-hyperion-listing-count-text="${count}"` : ''}>
  <div data-hyperion-toolbar>
    <div data-hyperion-listing-bar>
      ${filters ? '<button type="button" data-hyperion-filter-open data-hyperion-toolbar-control="filters">Filters</button>' : ''}
      <select name="product_list_order"><option>a</option></select>
      <a href="#" data-hyperion-toolbar-control="direction">dir</a>
    </div>
    <div data-hyperion-filter-chips>
      ${chips.map((c) => `<a href="#" data-hyperion-filter="${c}">${c}</a>`).join('')}
    </div>
    <a href="#" data-hyperion-toolbar-control="mode-list">list</a>
  </div>
  <ul data-hyperion-tiles><li><a href="#" id="tile">tile</a></li></ul>
  <nav data-hyperion-pager><a href="#" id="page-2">2</a></nav>
</div>`;

    let uninstall;
    const scrolls = [];
    beforeEach(() => {
        document.body.innerHTML = `<a id="elsewhere" href="#">x</a>${grid({ chips: ['color', 'size'] })}`;
        scrolls.length = 0;
        uninstall = installListingFocus(document, { scrollBehavior: () => 'smooth' });
    });
    afterEach(() => {
        uninstall();
        document.body.innerHTML = '';
    });

    const request = (elt) => elt.dispatchEvent(new CustomEvent('htmx:beforeRequest', { bubbles: true, detail: { elt } }));
    const swapGrid = (options) => {
        document.getElementById('hyperion-product-grid').outerHTML = grid(options);
        const next = document.getElementById('hyperion-product-grid');
        next.scrollIntoView = (arg) => scrolls.push(arg);
        next.dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: { elt: next } }));
        return next;
    };

    test('the sort select keeps the focus across the swap, found again by its name', () => {
        const select = document.querySelector('select[name="product_list_order"]');
        select.focus();
        request(select);
        const next = swapGrid({ chips: ['color', 'size'] });
        expect(document.activeElement).toBe(next.querySelector('select[name="product_list_order"]'));
    });

    test('a toolbar link keeps the focus across the swap, found again by its control key', () => {
        const mode = document.querySelector('[data-hyperion-toolbar-control="mode-list"]');
        mode.focus();
        request(mode);
        const next = swapGrid({});
        expect(document.activeElement).toBe(next.querySelector('[data-hyperion-toolbar-control="mode-list"]'));
    });

    test('a request the focused control did not start leaves the focus alone', () => {
        document.getElementById('elsewhere').focus();
        request(document.querySelector('select[name="product_list_order"]'));
        swapGrid({});
        expect(document.activeElement).toBe(document.getElementById('elsewhere'));
    });

    test('the settle of another swap does not consume the pending focus move', () => {
        const select = document.querySelector('select[name="product_list_order"]');
        select.focus();
        request(select);
        document.body.dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: {} }));
        const next = swapGrid({});
        expect(document.activeElement).toBe(next.querySelector('select[name="product_list_order"]'));
    });

    test('a chip of the chips row hands the focus to the chip of the same filter in the new row', () => {
        const chip = document.querySelector('[data-hyperion-filter-chips] [data-hyperion-filter="size"]');
        chip.focus();
        request(chip);
        const next = swapGrid({ chips: ['size'] });
        expect(document.activeElement).toBe(next.querySelector('[data-hyperion-filter-chips] [data-hyperion-filter="size"]'));
    });

    test('a chip whose filter is gone hands the focus to the Filters button', () => {
        const chip = document.querySelector('[data-hyperion-filter-chips] [data-hyperion-filter="color"]');
        chip.focus();
        request(chip);
        const next = swapGrid({ chips: ['size'] });
        expect(document.activeElement).toBe(next.querySelector('[data-hyperion-filter-open]'));
    });

    test('a pager link focuses the new grid root and scrolls it into view', () => {
        request(document.getElementById('page-2'));
        const next = swapGrid({});
        expect(next.getAttribute('tabindex')).toBe('-1');
        expect(document.activeElement).toBe(next);
        expect(scrolls).toEqual([{ block: 'start', behavior: 'smooth' }]);
    });

    const settleOf = (next, elt) => next.dispatchEvent(new CustomEvent('htmx:afterSettle', { bubbles: true, detail: { elt: next, requestConfig: { elt } } }));
    const replaceGrid = (options) => {
        document.getElementById('hyperion-product-grid').outerHTML = grid(options);
        const next = document.getElementById('hyperion-product-grid');
        next.scrollIntoView = (arg) => scrolls.push(arg);
        return next;
    };

    test('a pager request that fails leaves no focus move for the next grid', () => {
        const link = document.getElementById('page-2');
        request(link);
        link.dispatchEvent(new CustomEvent('htmx:afterRequest', { bubbles: true, detail: { elt: link, requestConfig: { elt: link }, successful: false } }));
        document.getElementById('elsewhere').focus();
        swapGrid({});
        expect(document.activeElement).toBe(document.getElementById('elsewhere'));
        expect(scrolls).toEqual([]);
    });

    test('an aborted sort request leaves no focus move for the next grid', () => {
        const select = document.querySelector('select[name="product_list_order"]');
        select.focus();
        request(select);
        // An abort carries no `successful` flag.
        select.dispatchEvent(new CustomEvent('htmx:afterRequest', { bubbles: true, detail: { elt: select, requestConfig: { elt: select } } }));
        document.getElementById('elsewhere').focus();
        swapGrid({});
        expect(document.activeElement).toBe(document.getElementById('elsewhere'));
    });

    test('a successful request keeps its focus move until its grid settles', () => {
        const select = document.querySelector('select[name="product_list_order"]');
        select.focus();
        request(select);
        select.dispatchEvent(new CustomEvent('htmx:afterRequest', { bubbles: true, detail: { elt: select, requestConfig: { elt: select }, successful: true } }));
        const next = replaceGrid({});
        settleOf(next, select);
        expect(document.activeElement).toBe(next.querySelector('select[name="product_list_order"]'));
    });

    test('the failure of another request leaves the pending focus move alone', () => {
        const link = document.getElementById('page-2');
        request(link);
        const other = document.getElementById('elsewhere');
        other.dispatchEvent(new CustomEvent('htmx:afterRequest', { bubbles: true, detail: { elt: other, requestConfig: { elt: other }, successful: false } }));
        const next = swapGrid({});
        expect(document.activeElement).toBe(next);
    });

    test('a filter of the layered navigation drops the focus move of a pager request', () => {
        document.body.insertAdjacentHTML('beforeend', '<div id="hyperion-layered-nav"><a href="#" id="filter">Red</a></div>');
        request(document.getElementById('page-2'));
        const filter = document.getElementById('filter');
        filter.focus();
        request(filter);
        swapGrid({});
        expect(document.activeElement).toBe(filter);
        expect(scrolls).toEqual([]);
    });

    test('a grid brought by another request does not take the focus move', () => {
        const select = document.querySelector('select[name="product_list_order"]');
        select.focus();
        request(select);
        const other = document.getElementById('elsewhere');
        other.focus();
        settleOf(replaceGrid({}), other);
        expect(document.activeElement).toBe(other);
        // Nor does the grid after it.
        swapGrid({});
        expect(document.activeElement).toBe(other);
    });

    test('a request from a tile is not a listing control', () => {
        const tile = document.getElementById('tile');
        tile.focus();
        request(tile);
        swapGrid({});
        expect(document.activeElement).toBe(document.body);
    });
});
