// @vitest-environment jsdom
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { installMegaHover, markCurrentItem } from '../mega-hover.js';

// Every root item with children prints its toggle right after its link, in
// the row; the nested items keep the drawer toggle only.
const toggle = (id, title) => `<button type="button" id="${id}" aria-label="Toggle submenu for ${title}" aria-expanded="false" data-hyperion-submenu-toggle data-hyperion-root-toggle></button>`;
const markup = `
<a id="before" href="#">Skip</a>
<ul data-hyperion-topmenu>
  <li data-hyperion-mega-item id="women"><div><a id="women-link" href="#">Women</a>${toggle('women-toggle', 'Women')}</div><div data-hyperion-submenu data-hyperion-mega-panel id="women-panel"><div><a id="tops" href="#">Tops</a><ul><li><a id="tees" href="#">Tees</a></li></ul></div></div></li>
  <li data-hyperion-mega-item id="men"><div><a id="men-link" href="#">Men</a>${toggle('men-toggle', 'Men')}</div><div data-hyperion-submenu data-hyperion-mega-panel id="men-panel"><div><a id="men-tops" href="#">Tops</a></div></div></li>
  <li id="plain"><div><a id="plain-link" href="#">Sale</a></div></li>
  <li id="gear"><div><a id="gear-link" href="#">Gear</a>${toggle('gear-toggle', 'Gear')}</div><ul data-hyperion-submenu id="gear-sub"><li id="bags"><div><a id="bags-link" href="#">Bags</a><button type="button" id="bags-toggle" aria-expanded="false" data-hyperion-submenu-toggle></button></div><ul data-hyperion-submenu id="bags-sub"><li><div><a id="totes" href="#">Totes</a></div></li></ul></li></ul></li>
</ul>
<hyperion-dropdown><ul data-hyperion-topmenu><li id="drawer-item"><div><a id="drawer-link" href="#">Women</a><button type="button" id="drawer-toggle" aria-expanded="false" data-hyperion-submenu-toggle data-hyperion-root-toggle></button></div><ul data-hyperion-submenu><li><a id="drawer-tops" href="#">Tops</a></li></ul></li></ul></hyperion-dropdown>
<main id="page"><a id="elsewhere" href="#">Elsewhere</a></main>`;

const el = (id) => document.getElementById(id);
const isOpen = (id) => el(id).classList.contains('is-open');
const isClosed = (id) => el(id).classList.contains('is-closed');
const expanded = (id) => el(id).getAttribute('aria-expanded');

const key = (name, target, options = {}) => {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...options });
    target.dispatchEvent(event);
    return event;
};
const fire = (type, target, relatedTarget = null) => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, relatedTarget });
    target.dispatchEvent(event);
    return event;
};
const pointer = (type, target, pointerType) => {
    const event = new PointerEvent(type, { bubbles: true, cancelable: true, pointerType });
    target.dispatchEvent(event);
    return event;
};
const focusOut = (target, relatedTarget = null) => target.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget }));
// What a touch screen sends for a tap: pointer events, then the emulated mouse events and the click.
const tap = (target) => {
    pointer('pointerover', target, 'touch');
    pointer('pointerdown', target, 'touch');
    fire('mouseover', target);
    return fire('click', target);
};

describe('desktop menu', () => {
    let uninstall;
    beforeEach(() => {
        vi.useFakeTimers();
        document.body.innerHTML = markup;
        uninstall = installMegaHover(document, { delay: 250 });
    });
    afterEach(() => {
        uninstall();
        vi.useRealTimers();
        document.body.innerHTML = '';
    });

    describe('mouse', () => {
        test('hovering the link opens the item and leaving it closes only after the delay', () => {
            fire('mouseover', el('women-link'));
            expect(isOpen('women')).toBe(true);
            fire('mouseout', el('women-link'), el('page'));
            expect(isOpen('women')).toBe(true);
            vi.advanceTimersByTime(249);
            expect(isOpen('women')).toBe(true);
            vi.advanceTimersByTime(1);
            expect(isOpen('women')).toBe(false);
        });

        test('the toggle reports the state the pointer gives the panel', () => {
            fire('mouseover', el('women-link'));
            expect(expanded('women-toggle')).toBe('true');
            fire('mouseout', el('women-link'), el('page'));
            vi.advanceTimersByTime(250);
            expect(expanded('women-toggle')).toBe('false');
        });

        test('crossing the strip between the link and the panel keeps the item open', () => {
            fire('mouseover', el('women-link'));
            fire('mouseout', el('women-link'), el('page'));
            vi.advanceTimersByTime(100);
            fire('mouseover', el('tops'));
            vi.advanceTimersByTime(1000);
            expect(isOpen('women')).toBe(true);
        });

        test('moving inside the item never schedules a close', () => {
            fire('mouseover', el('women-link'));
            fire('mouseout', el('women-link'), el('tops'));
            vi.advanceTimersByTime(1000);
            expect(isOpen('women')).toBe(true);
        });

        test('the first item opens at once, another one replaces it only after the switch delay', () => {
            fire('mouseover', el('women-link'));
            expect(isOpen('women')).toBe(true);
            fire('mouseout', el('women-link'), el('men-link'));
            fire('mouseover', el('men-link'));
            vi.advanceTimersByTime(99);
            expect(isOpen('women')).toBe(true);
            expect(isOpen('men')).toBe(false);
            vi.advanceTimersByTime(1);
            expect(isOpen('women')).toBe(false);
            expect(isOpen('men')).toBe(true);
            expect(expanded('women-toggle')).toBe('false');
            expect(expanded('men-toggle')).toBe('true');
            expect(document.querySelectorAll('.is-open').length).toBe(1);
        });

        test('a diagonal move across another root item towards the open panel keeps the panel', () => {
            fire('mouseover', el('women-link'));
            fire('mouseout', el('women-link'), el('men-link'));
            fire('mouseover', el('men-link'));
            vi.advanceTimersByTime(60);
            fire('mouseout', el('men-link'), el('tops'));
            fire('mouseover', el('tops'));
            vi.advanceTimersByTime(1000);
            expect(isOpen('women')).toBe(true);
            expect(isOpen('men')).toBe(false);
        });

        test('a regular flyout of the category tree gets the same delayed switch', () => {
            fire('mouseover', el('gear-link'));
            expect(isOpen('gear')).toBe(true);
            fire('mouseout', el('gear-link'), el('women-link'));
            fire('mouseover', el('women-link'));
            expect(isOpen('gear')).toBe(true);
            vi.advanceTimersByTime(100);
            expect(isOpen('gear')).toBe(false);
            expect(isOpen('women')).toBe(true);
        });

        test('Escape closes a panel the pointer opened and it stays closed until the pointer leaves the item', () => {
            fire('mouseover', el('women-link'));
            const event = key('Escape', document.body);
            expect(event.defaultPrevented).toBe(true);
            expect(isOpen('women')).toBe(false);
            expect(expanded('women-toggle')).toBe('false');
            fire('mouseover', el('tops'));
            expect(isOpen('women')).toBe(false);
            fire('mouseout', el('tops'), el('page'));
            fire('mouseover', el('women-link'));
            expect(isOpen('women')).toBe(true);
        });

        test('items without a panel and the rest of the page are ignored', () => {
            fire('mouseover', el('plain-link'));
            fire('mouseover', el('page'));
            expect(document.querySelectorAll('.is-open').length).toBe(0);
        });
    });

    describe('keyboard', () => {
        test('the focus passing over the root links and their toggles opens no panel', () => {
            for (const id of ['women-link', 'women-toggle', 'men-link', 'men-toggle', 'plain-link', 'gear-link', 'gear-toggle']) el(id).focus();
            expect(document.querySelectorAll('.is-open').length).toBe(0);
            expect([...document.querySelectorAll('[data-hyperion-root-toggle]')].map((button) => button.getAttribute('aria-expanded'))).toEqual(['false', 'false', 'false', 'false']);
        });

        test('the toggle opens its panel and closes it again, aria-expanded follows', () => {
            el('women-toggle').focus();
            const event = fire('click', el('women-toggle'));
            expect(event.defaultPrevented).toBe(true);
            expect(isOpen('women')).toBe(true);
            expect(expanded('women-toggle')).toBe('true');
            expect(document.activeElement).toBe(el('women-toggle'));
            fire('click', el('women-toggle'));
            expect(isOpen('women')).toBe(false);
            expect(expanded('women-toggle')).toBe('false');
        });

        test('the toggle of a category tree item opens its flyout the same way', () => {
            fire('click', el('gear-toggle'));
            expect(isOpen('gear')).toBe(true);
            expect(expanded('gear-toggle')).toBe('true');
        });

        test('opening another panel closes the first one', () => {
            fire('click', el('women-toggle'));
            fire('click', el('men-toggle'));
            expect(isOpen('women')).toBe(false);
            expect(expanded('women-toggle')).toBe('false');
            expect(isOpen('men')).toBe(true);
        });

        test('the down arrow on a root link opens its panel and moves the focus to the first link', () => {
            el('women-link').focus();
            const event = key('ArrowDown', el('women-link'));
            expect(event.defaultPrevented).toBe(true);
            expect(isOpen('women')).toBe(true);
            expect(expanded('women-toggle')).toBe('true');
            expect(document.activeElement).toBe(el('tops'));
        });

        test('the down arrow on a toggle opens its panel and moves the focus to the first link', () => {
            el('gear-toggle').focus();
            key('ArrowDown', el('gear-toggle'));
            expect(isOpen('gear')).toBe(true);
            expect(document.activeElement).toBe(el('bags-link'));
        });

        test('the down arrow with a modifier, inside a panel or on a link without a panel does nothing', () => {
            el('women-link').focus();
            expect(key('ArrowDown', el('women-link'), { altKey: true }).defaultPrevented).toBe(false);
            el('plain-link').focus();
            expect(key('ArrowDown', el('plain-link')).defaultPrevented).toBe(false);
            fire('click', el('women-toggle'));
            el('tops').focus();
            expect(key('ArrowDown', el('tops')).defaultPrevented).toBe(false);
            expect(document.activeElement).toBe(el('tops'));
        });

        test('Escape inside an open panel closes it and moves the focus to its toggle', () => {
            el('women-link').focus();
            key('ArrowDown', el('women-link'));
            const event = key('Escape', el('tops'));
            expect(event.defaultPrevented).toBe(true);
            expect(isOpen('women')).toBe(false);
            expect(expanded('women-toggle')).toBe('false');
            expect(document.activeElement).toBe(el('women-toggle'));
        });

        test('Escape on the toggle of an open panel closes it and keeps the focus there', () => {
            el('women-toggle').focus();
            fire('click', el('women-toggle'));
            expect(key('Escape', el('women-toggle')).defaultPrevented).toBe(true);
            expect(isOpen('women')).toBe(false);
            expect(document.activeElement).toBe(el('women-toggle'));
        });

        test('Escape on a root link closes the panel the pointer opened and the focus stays on the link', () => {
            el('women-link').focus();
            fire('mouseover', el('women-link'));
            expect(key('Escape', el('women-link')).defaultPrevented).toBe(true);
            expect(isOpen('women')).toBe(false);
            expect(document.activeElement).toBe(el('women-link'));
            // Still under the pointer: it stays closed until the pointer leaves the item.
            fire('mouseover', el('women-toggle'));
            expect(isOpen('women')).toBe(false);
        });

        test('Escape on a root link closes the panel the down arrow opened', () => {
            el('women-link').focus();
            key('ArrowDown', el('women-link'));
            el('women-link').focus();
            expect(key('Escape', el('women-link')).defaultPrevented).toBe(true);
            expect(isOpen('women')).toBe(false);
            expect(document.activeElement).toBe(el('women-link'));
        });

        test('the panel stays open while the focus moves inside its item', () => {
            el('women-toggle').focus();
            fire('click', el('women-toggle'));
            el('tops').focus();
            el('tees').focus();
            el('women-link').focus();
            expect(isOpen('women')).toBe(true);
        });

        test('the focus leaving the item closes the panel', () => {
            el('women-toggle').focus();
            fire('click', el('women-toggle'));
            el('tops').focus();
            el('men-link').focus();
            expect(isOpen('women')).toBe(false);
            expect(expanded('women-toggle')).toBe('false');
            expect(isOpen('men')).toBe(false);
        });

        test('a panel the keyboard opened stays open when the mouse passes over it and leaves', () => {
            el('women-toggle').focus();
            fire('click', el('women-toggle'));
            fire('mouseover', el('women-link'));
            fire('mouseout', el('women-link'), el('page'));
            vi.advanceTimersByTime(1000);
            expect(isOpen('women')).toBe(true);
        });

        test('Escape closes only the innermost flyout of the category tree, then the panel', () => {
            fire('click', el('gear-toggle'));
            el('totes').focus();
            key('Escape', el('totes'));
            expect(isClosed('bags')).toBe(true);
            expect(isOpen('gear')).toBe(true);
            expect(document.activeElement).toBe(el('bags-link'));
            key('Escape', el('bags-link'));
            expect(isOpen('gear')).toBe(false);
            expect(document.activeElement).toBe(el('gear-toggle'));
        });

        test('a nested flyout reopens for the keyboard once the focus has left its item', () => {
            fire('click', el('gear-toggle'));
            el('totes').focus();
            key('Escape', el('totes'));
            focusOut(el('bags-link'), el('gear-link'));
            expect(isClosed('bags')).toBe(false);
        });

        test('the pointer reopens a nested flyout the keyboard closed', () => {
            fire('click', el('gear-toggle'));
            el('totes').focus();
            key('Escape', el('totes'));
            fire('mouseover', el('bags-link'));
            expect(isClosed('bags')).toBe(false);
        });

        test('Escape on a root link of a closed item or outside the menu does nothing', () => {
            el('plain-link').focus();
            expect(key('Escape', el('plain-link')).defaultPrevented).toBe(false);
            el('women-link').focus();
            expect(key('Escape', el('women-link')).defaultPrevented).toBe(false);
            expect(key('Escape', el('page')).defaultPrevented).toBe(false);
            expect(document.querySelectorAll('.is-closed').length).toBe(0);
        });
    });

    describe('presses and touch', () => {
        test('a press outside closes the open panel, a press inside it keeps it', () => {
            fire('click', el('women-toggle'));
            pointer('pointerdown', el('tees'), 'mouse');
            expect(isOpen('women')).toBe(true);
            pointer('pointerdown', el('page'), 'mouse');
            expect(isOpen('women')).toBe(false);
            expect(expanded('women-toggle')).toBe('false');
        });

        test('a press inside the panel on something that takes no focus keeps it open', () => {
            el('women-toggle').focus();
            fire('click', el('women-toggle'));
            pointer('pointerdown', el('women-panel'), 'touch');
            focusOut(el('women-toggle'), null);
            expect(isOpen('women')).toBe(true);
            vi.advanceTimersByTime(1);
            focusOut(el('women-toggle'), null);
            expect(isOpen('women')).toBe(false);
        });

        test('a tap on a root link follows the link and opens no panel', () => {
            const click = tap(el('women-link'));
            expect(click.defaultPrevented).toBe(false);
            expect(isOpen('women')).toBe(false);
        });

        test('a tap on the toggle opens the panel, a second tap closes it', () => {
            tap(el('women-toggle'));
            expect(isOpen('women')).toBe(true);
            expect(expanded('women-toggle')).toBe('true');
            tap(el('women-toggle'));
            expect(isOpen('women')).toBe(false);
            expect(expanded('women-toggle')).toBe('false');
        });

        test('a tap outside closes the panel the toggle opened', () => {
            tap(el('women-toggle'));
            fire('mouseout', el('women-toggle'), el('page'));
            tap(el('page'));
            expect(isOpen('women')).toBe(false);
        });

        test('the mouse after a tap is hover again', () => {
            tap(el('page'));
            pointer('pointerover', el('women-link'), 'mouse');
            fire('mouseover', el('women-link'));
            expect(isOpen('women')).toBe(true);
        });
    });

    describe('scope', () => {
        test('the menus outside the drawer read their open state from the classes the script sets', () => {
            const [desktop, drawer] = document.querySelectorAll('[data-hyperion-topmenu]');
            expect(desktop.hasAttribute('data-hyperion-hover-intent')).toBe(true);
            expect(drawer.hasAttribute('data-hyperion-hover-intent')).toBe(false);
            fire('mouseover', el('drawer-link'));
            expect(isOpen('drawer-item')).toBe(false);
        });

        test('the toggles and the keys of the drawer are left to the drawer', () => {
            expect(fire('click', el('drawer-toggle')).defaultPrevented).toBe(false);
            expect(expanded('drawer-toggle')).toBe('false');
            el('drawer-link').focus();
            expect(key('ArrowDown', el('drawer-link')).defaultPrevented).toBe(false);
            el('drawer-tops').focus();
            expect(key('Escape', el('drawer-tops')).defaultPrevented).toBe(false);
            expect(isClosed('drawer-item')).toBe(false);
            expect(document.activeElement).toBe(el('drawer-tops'));
        });

        test('a menu swapped in later is handled by the same listeners', () => {
            const menu = document.querySelector('[data-hyperion-topmenu]');
            menu.insertAdjacentHTML('beforeend', `<li id="new"><div><a id="new-link" href="#">New</a>${toggle('new-toggle', 'New')}</div><ul data-hyperion-submenu><li><a id="new-first" href="#">First</a></li></ul></li>`);
            fire('click', el('new-toggle'));
            expect(isOpen('new')).toBe(true);
            expect(expanded('new-toggle')).toBe('true');
        });

        test('a second install on the same root returns the first teardown', () => {
            expect(installMegaHover(document)).toBe(uninstall);
        });

        test('uninstall stops listening and clears the pending timers', () => {
            fire('mouseover', el('women-link'));
            fire('mouseout', el('women-link'), el('page'));
            uninstall();
            vi.advanceTimersByTime(1000);
            expect(isOpen('women')).toBe(true);
            fire('mouseover', el('men-link'));
            expect(isOpen('men')).toBe(false);
            fire('click', el('men-toggle'));
            expect(isOpen('men')).toBe(false);
            expect(document.querySelector('[data-hyperion-hover-intent]')).toBe(null);
            uninstall = () => {};
        });
    });
});

describe('current menu item', () => {
    const menu = `
<ul data-hyperion-topmenu id="menu">
  <li><div><a id="home" href="/">Home</a></div></li>
  <li data-hyperion-mega-item><div><a id="women" href="/women.html">Women</a></div><div data-hyperion-mega-panel data-hyperion-submenu><a id="tops" href="/women/tops-women.html">Tops</a></div></li>
  <li><div><a id="women-tops" href="/women/tops-women.html">Women tops</a></div></li>
  <li><div><a id="gear" href="/gear.html">Gear</a></div></li>
  <li><div><a id="external" href="https://elsewhere.example/women.html">Partner</a></div></li>
</ul>`;
    const at = (path) => new URL(path, 'https://shop.example');
    const current = () => [...document.querySelectorAll('[aria-current="page"]')].map((a) => a.id);
    const branch = () => [...document.querySelectorAll('[data-hyperion-current-branch]')].map((a) => a.id);

    beforeEach(() => {
        document.body.innerHTML = menu;
    });
    afterEach(() => {
        document.body.innerHTML = '';
    });

    test('an exact path marks one root link as the current page', () => {
        markCurrentItem(document, at('/gear.html'));
        expect(current()).toEqual(['gear']);
        expect(branch()).toEqual([]);
    });

    test('a deeper page marks the root link of its longest segment prefix as the current branch', () => {
        markCurrentItem(document, at('/women/tops-women/jackets-women.html'));
        expect(current()).toEqual([]);
        expect(branch()).toEqual(['women-tops']);
    });

    test('only root links count, links of another origin never match, and a new page moves the mark', () => {
        markCurrentItem(document, at('/women/bottoms-women.html'));
        expect(branch()).toEqual(['women']);
        expect(document.getElementById('tops').hasAttribute('data-hyperion-current-branch')).toBe(false);
        markCurrentItem(document, at('/'));
        expect(current()).toEqual(['home']);
        expect(branch()).toEqual([]);
    });

    test('a page outside the menu marks nothing', () => {
        markCurrentItem(document, at('/customer/account/login'));
        expect(current()).toEqual([]);
        expect(branch()).toEqual([]);
    });

    test('in a category drawer branch the "Shop all" link is the root link; in a mega menu drawer branch the row link is', () => {
        document.body.innerHTML = `
<hyperion-dropdown>
  <ul data-hyperion-topmenu>
    <li><div><button type="button" data-hyperion-submenu-toggle data-hyperion-branch-toggle><span>Gear</span></button></div>
      <ul data-hyperion-submenu><li><a id="gear-all" href="/gear.html" data-hyperion-shop-all>Shop all Gear</a></li><li><div><a id="bags" href="/gear.html">Bags</a></div></li></ul></li>
  </ul>
  <ul data-hyperion-topmenu data-hyperion-megamenu="m">
    <li><div><a id="women-row" href="/women.html">Women</a><button type="button" data-hyperion-submenu-toggle></button></div>
      <ul data-hyperion-submenu><li><a id="women-all" href="/women.html" data-hyperion-shop-all>Shop all Women</a></li></ul></li>
    <li><div><span data-hyperion-menu-label>Brands</span><button type="button" data-hyperion-submenu-toggle></button></div>
      <ul data-hyperion-submenu><li><div><a id="brand" href="/women/brand.html">Brand</a></div></li></ul></li>
  </ul>
</hyperion-dropdown>`;
        markCurrentItem(document, at('/gear.html'));
        expect(current()).toEqual(['gear-all']);
        markCurrentItem(document, at('/women.html'));
        expect(current()).toEqual(['women-row']);
        markCurrentItem(document, at('/women/brand.html'));
        expect(current()).toEqual([]);
        expect(branch()).toEqual(['women-row']);
    });
});
