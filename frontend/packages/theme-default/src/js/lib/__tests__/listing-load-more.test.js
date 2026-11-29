// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installLoadMoreCap, installLoadMoreFocus } from '../listing-load-more.js';

const foot = (more) => `
<div id="hyperion-load-more" data-hyperion-load-more>
  <p data-hyperion-load-more-status tabindex="-1">${more ? 'Showing 24 of 48 products' : 'You have seen all 48 products'}</p>
  ${more ? '<a href="?p=2" data-hyperion-load-more-button>Load more</a>' : ''}
</div>`;
const markup = `<ul data-hyperion-tiles><li>1</li></ul>${foot(true)}<a id="elsewhere" href="#">x</a>`;

const htmx = (type, elt) => document.dispatchEvent(new CustomEvent(type, { bubbles: true, detail: { elt } }));
const button = () => document.querySelector('[data-hyperion-load-more-button]');
const swapFoot = (more) => { document.querySelector('[data-hyperion-load-more]').outerHTML = foot(more); };

describe('listing-load-more', () => {
    let uninstall;
    beforeEach(() => {
        document.body.innerHTML = markup;
        uninstall = installLoadMoreFocus(document);
    });
    afterEach(() => {
        uninstall();
        document.body.innerHTML = '';
    });

    test('a request started by the focused link moves the focus to the new link', () => {
        const old = button();
        old.focus();
        htmx('htmx:beforeRequest', old);
        swapFoot(true);
        htmx('htmx:afterSettle', document.querySelector('[data-hyperion-tiles]'));
        expect(document.activeElement).toBe(button());
        expect(document.activeElement).not.toBe(old);
    });

    test('on the last page the focus lands on the status line', () => {
        const old = button();
        old.focus();
        htmx('htmx:beforeRequest', old);
        swapFoot(false);
        htmx('htmx:afterSettle', document.querySelector('[data-hyperion-tiles]'));
        expect(document.activeElement).toBe(document.querySelector('[data-hyperion-load-more-status]'));
    });

    test('a request the viewport started (link not focused) leaves the focus alone', () => {
        document.getElementById('elsewhere').focus();
        htmx('htmx:beforeRequest', button());
        swapFoot(true);
        htmx('htmx:afterSettle', document.querySelector('[data-hyperion-tiles]'));
        expect(document.activeElement).toBe(document.getElementById('elsewhere'));
    });

    test('requests of other elements are ignored', () => {
        const other = document.getElementById('elsewhere');
        other.focus();
        htmx('htmx:beforeRequest', other);
        swapFoot(true);
        htmx('htmx:afterSettle', other);
        expect(document.activeElement).toBe(other);
    });

    test('uninstall stops listening', () => {
        uninstall();
        const old = button();
        old.focus();
        htmx('htmx:beforeRequest', old);
        swapFoot(true);
        htmx('htmx:afterSettle', document.querySelector('[data-hyperion-tiles]'));
        expect(document.activeElement).not.toBe(button());
        uninstall = () => {};
    });
});

describe('the cap of the automatic mode', () => {
    // A foot as the server prints it: the page or the grid swap carries the
    // first page of the grid, a Load more answer does not.
    const capFoot = ({ page, first = null, cap = 2, trigger = 'intersect once, click', oob = false }) => `
<div id="hyperion-load-more" data-hyperion-load-more data-hyperion-load-more-mode="scroll"
     data-hyperion-load-more-auto-pages="${cap}" data-hyperion-load-more-page="${page}"${first === null ? '' : ` data-hyperion-load-more-first="${first}"`}${oob ? ' hx-swap-oob="true"' : ''}>
  <p data-hyperion-load-more-status>Showing</p>
  <a href="?p=${page + 1}" data-hyperion-load-more-button hx-get="/fragment?p=${page + 1}&amp;append=1" hx-trigger="${trigger}">Load more</a>
</div>`;

    let uninstall;
    /** Dispatches the out of band event htmx sends for the foot of a Load more answer; returns the new foot. */
    const answer = (options) => {
        const target = document.getElementById('hyperion-load-more');
        const holder = document.createElement('div');
        holder.innerHTML = capFoot({ ...options, oob: true });
        const fragment = document.createDocumentFragment();
        fragment.append(...holder.childNodes);
        target.dispatchEvent(new CustomEvent('htmx:oobBeforeSwap', { bubbles: true, detail: { target, fragment, shouldSwap: true } }));
        const foot = fragment.querySelector('#hyperion-load-more');
        target.replaceWith(foot);
        return foot;
    };
    const trigger = (foot) => foot.querySelector('[data-hyperion-load-more-button]').getAttribute('hx-trigger');

    beforeEach(() => {
        uninstall = installLoadMoreCap(document);
    });
    afterEach(() => {
        uninstall();
        document.body.innerHTML = '';
    });

    test('from page 1 with a cap of 2, pages 2 and 3 load by themselves and the foot of page 3 keeps the click only', () => {
        document.body.innerHTML = capFoot({ page: 1, first: 1 });
        const two = answer({ page: 2 });
        expect(trigger(two)).toBe('intersect once, click');
        expect(two.getAttribute('data-hyperion-load-more-mode')).toBe('scroll');
        const three = answer({ page: 3 });
        expect(trigger(three)).toBe('click');
        expect(three.getAttribute('data-hyperion-load-more-mode')).toBe('button');
    });

    test('a grid opened at page 3 counts from page 3, not from page 1', () => {
        document.body.innerHTML = capFoot({ page: 3, first: 3 });
        const four = answer({ page: 4 });
        expect(trigger(four)).toBe('intersect once, click');
        expect(four.getAttribute('data-hyperion-load-more-first')).toBe('3');
        const five = answer({ page: 5 });
        expect(trigger(five)).toBe('click');
        expect(five.getAttribute('data-hyperion-load-more-first')).toBe('3');
    });

    test('a cap of 1 leaves the click only on the first appended page', () => {
        document.body.innerHTML = capFoot({ page: 1, first: 1, cap: 1 });
        expect(trigger(answer({ page: 2, cap: 1 }))).toBe('click');
    });

    test('without a cap every page keeps loading by itself', () => {
        document.body.innerHTML = capFoot({ page: 1, first: 1, cap: 0 });
        answer({ page: 2, cap: 0 });
        answer({ page: 3, cap: 0 });
        expect(trigger(answer({ page: 4, cap: 0 }))).toBe('intersect once, click');
    });

    test('the button mode is left as the server printed it', () => {
        document.body.innerHTML = capFoot({ page: 1, first: 1, trigger: 'click' });
        answer({ page: 2, trigger: 'click' });
        expect(trigger(answer({ page: 3, trigger: 'click' }))).toBe('click');
    });

    test('a foot on the page without the first page of the grid changes nothing', () => {
        document.body.innerHTML = capFoot({ page: 1 });
        expect(trigger(answer({ page: 5 }))).toBe('intersect once, click');
    });

    test('other out of band swaps are ignored', () => {
        document.body.innerHTML = `${capFoot({ page: 1, first: 1, cap: 1 })}<div id="hyperion-load-previous"></div>`;
        const target = document.getElementById('hyperion-load-previous');
        const holder = document.createElement('div');
        holder.innerHTML = capFoot({ page: 2, cap: 1 });
        const fragment = document.createDocumentFragment();
        fragment.append(...holder.childNodes);
        target.dispatchEvent(new CustomEvent('htmx:oobBeforeSwap', { bubbles: true, detail: { target, fragment } }));
        expect(trigger(fragment.querySelector('#hyperion-load-more'))).toBe('intersect once, click');
    });

    test('the template prints the cap, the page and, outside a Load more answer, the first page of the grid', () => {
        const here = dirname(fileURLToPath(import.meta.url));
        const template = readFileSync(resolve(here, '../../../../../../../app/design/frontend/Magentofullstackdev/hyperion/Magento_Catalog/templates/product/list/load-more.phtml'), 'utf8');
        expect(template).toContain('data-hyperion-load-more-auto-pages="<?= (int) $autoPages ?>"');
        expect(template).toContain('$listing->getAutoPages($list)');
        expect(template).toContain('data-hyperion-load-more-page="<?= (int) $current ?>"');
        expect(template).toMatch(/<\?php if \(!\$append\): \?>\n\s+data-hyperion-load-more-first="<\?= \(int\) \$current \?>"\n<\?php endif; \?>/);
        // An appended page prints the viewport trigger whenever the mode is automatic: the script applies the cap.
        expect(template).toContain('$automatic = $hasMore && $listing->isAutomaticLoad($list, 1);');
    });
});
