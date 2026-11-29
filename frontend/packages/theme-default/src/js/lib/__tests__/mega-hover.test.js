// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { installMegaHover, markCurrentItem } from '../mega-hover.js';

const markup = `
<ul data-hyperion-topmenu>
  <li data-hyperion-mega-item id="women"><div><a id="women-link" href="#">Women</a></div><ul data-hyperion-submenu data-hyperion-mega-panel id="women-panel"><li><a id="tops" href="#">Tops</a></li></ul></li>
  <li data-hyperion-mega-item id="men"><div><a id="men-link" href="#">Men</a></div><ul data-hyperion-submenu data-hyperion-mega-panel id="men-panel"></ul></li>
  <li id="plain"><div><a id="plain-link" href="#">Sale</a></div></li>
  <li id="gear"><a id="gear-link" href="#">Gear</a><ul data-hyperion-submenu id="gear-sub"><li id="bags"><a id="bags-link" href="#">Bags</a><ul data-hyperion-submenu id="bags-sub"><li><a id="totes" href="#">Totes</a></li></ul></li></ul></li>
</ul>
<hyperion-dropdown><ul data-hyperion-topmenu><li id="drawer-item"><a id="drawer-link" href="#">Women</a><ul data-hyperion-submenu><li><a id="drawer-tops" href="#">Tops</a></li></ul></li></ul></hyperion-dropdown>
<main id="page"></main>`;
const key = (name, target) => {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
};
const focusOut = (target, relatedTarget = null) => target.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget }));
const isClosed = (id) => el(id).classList.contains('is-closed');

const fire = (type, target, relatedTarget = null) => {
    const event = new MouseEvent(type, { bubbles: true, relatedTarget });
    target.dispatchEvent(event);
};
const el = (id) => document.getElementById(id);
const isOpen = (id) => el(id).classList.contains('is-open');

describe('mega-hover', () => {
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

    test('the menus outside the drawer read their pointer state from the hover intent classes', () => {
        const [desktop, drawer] = document.querySelectorAll('[data-hyperion-topmenu]');
        expect(desktop.hasAttribute('data-hyperion-hover-intent')).toBe(true);
        expect(drawer.hasAttribute('data-hyperion-hover-intent')).toBe(false);
        fire('mouseover', el('drawer-link'));
        expect(isOpen('drawer-item')).toBe(false);
    });

    test('Escape closes a panel the pointer opened and it stays closed until the pointer leaves the item', () => {
        fire('mouseover', el('women-link'));
        const event = key('Escape', document.body);
        expect(event.defaultPrevented).toBe(true);
        expect(isOpen('women')).toBe(false);
        fire('mouseover', el('tops'));
        expect(isOpen('women')).toBe(false);
        fire('mouseout', el('tops'), el('page'));
        fire('mouseover', el('women-link'));
        expect(isOpen('women')).toBe(true);
    });

    test('a second install on the same root returns the first teardown', () => {
        expect(installMegaHover(document)).toBe(uninstall);
    });

    test('items without a panel and the rest of the page are ignored', () => {
        fire('mouseover', el('plain-link'));
        fire('mouseover', el('page'));
        expect(document.querySelectorAll('.is-open').length).toBe(0);
    });

    test('Escape inside a keyboard opened mega panel closes it and focuses the root link', () => {
        el('tops').focus();
        const event = key('Escape', el('tops'));
        expect(event.defaultPrevented).toBe(true);
        expect(isClosed('women')).toBe(true);
        expect(isOpen('women')).toBe(false);
        expect(document.activeElement).toBe(el('women-link'));
    });

    test('the item reopens for the keyboard once the focus has left it', () => {
        el('tops').focus();
        key('Escape', el('tops'));
        focusOut(el('women-link'), el('men-link'));
        expect(isClosed('women')).toBe(false);
    });

    test('the pointer reopens a keyboard closed item', () => {
        el('tops').focus();
        key('Escape', el('tops'));
        fire('mouseover', el('women-link'));
        expect(isClosed('women')).toBe(false);
        expect(isOpen('women')).toBe(true);
    });

    test('Escape closes only the innermost flyout of the category tree', () => {
        el('totes').focus();
        key('Escape', el('totes'));
        expect(isClosed('bags')).toBe(true);
        expect(isClosed('gear')).toBe(false);
        expect(document.activeElement).toBe(el('bags-link'));
        key('Escape', el('bags-link'));
        expect(isClosed('gear')).toBe(true);
        expect(document.activeElement).toBe(el('gear-link'));
    });

    test('Escape on a root link or outside the menu does nothing', () => {
        el('plain-link').focus();
        expect(key('Escape', el('plain-link')).defaultPrevented).toBe(false);
        expect(key('Escape', el('page')).defaultPrevented).toBe(false);
        expect(document.querySelectorAll('.is-closed').length).toBe(0);
    });

    test('the menu inside the mobile drawer is left to the drawer', () => {
        el('drawer-tops').focus();
        expect(key('Escape', el('drawer-tops')).defaultPrevented).toBe(false);
        expect(isClosed('drawer-item')).toBe(false);
        expect(document.activeElement).toBe(el('drawer-tops'));
    });

    test('uninstall stops listening and clears the pending timers', () => {
        fire('mouseover', el('women-link'));
        fire('mouseout', el('women-link'), el('page'));
        uninstall();
        vi.advanceTimersByTime(1000);
        expect(isOpen('women')).toBe(true);
        fire('mouseover', el('men-link'));
        expect(isOpen('men')).toBe(false);
        uninstall = () => {};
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
      <ul class="hidden" data-hyperion-submenu><li><a id="gear-all" href="/gear.html" data-hyperion-shop-all>Shop all Gear</a></li><li><div><a id="bags" href="/gear.html">Bags</a></div></li></ul></li>
  </ul>
  <ul data-hyperion-topmenu data-hyperion-megamenu="m">
    <li><div><a id="women-row" href="/women.html">Women</a><button type="button" data-hyperion-submenu-toggle></button></div>
      <ul class="hidden" data-hyperion-submenu><li><a id="women-all" href="/women.html" data-hyperion-shop-all>Shop all Women</a></li></ul></li>
    <li><div><span data-hyperion-menu-label>Brands</span><button type="button" data-hyperion-submenu-toggle></button></div>
      <ul class="hidden" data-hyperion-submenu><li><div><a id="brand" href="/women/brand.html">Brand</a></div></li></ul></li>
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
