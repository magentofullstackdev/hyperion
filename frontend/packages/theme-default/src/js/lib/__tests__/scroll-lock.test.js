// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { dismissAllNotifications, lockBodyScroll, unlockBodyScroll, resetScrollLock, setPageInert } from '../scroll-lock.js';

// The root element is `width` wide while the page scrolls and `lockedWidth`
// wide once the body overflow is hidden: equal when the gutter stays
// (scrollbar-gutter: stable, overlay scrollbars), wider by the scrollbar
// when the gutter collapses.
// happy-dom reports a stale `style.overflow` once getComputedStyle() has
// been called on the body, so the inline style attribute is the witness.
const inlineStyle = () => document.body.getAttribute('style') ?? '';

const rootGrowsTo = (width, lockedWidth) => {
    vi.spyOn(document.documentElement, 'getBoundingClientRect').mockImplementation(() => ({
        width: document.body.style.overflow === 'hidden' ? lockedWidth : width,
    }));
};

describe('scroll-lock', () => {
    beforeEach(() => {
        resetScrollLock();
        document.body.style.overflow = '';
        document.body.style.paddingRight = '';
    });
    afterEach(() => vi.restoreAllMocks());

    test('pads the body by the width the root gains when the gutter collapses and restores it afterwards', () => {
        rootGrowsTo(985, 1000);
        lockBodyScroll();
        expect(inlineStyle()).toContain('overflow: hidden');
        expect(inlineStyle()).toContain('padding-right: 15px');
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(true);
        unlockBodyScroll();
        expect(inlineStyle()).not.toContain('overflow');
        expect(inlineStyle()).not.toContain('padding-right');
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(false);
    });

    test('adds no padding while the gutter stays (stable gutter or overlay scrollbars), even with a scrollbar present', () => {
        rootGrowsTo(985, 985);
        lockBodyScroll();
        expect(inlineStyle()).toContain('overflow: hidden');
        expect(inlineStyle()).not.toContain('padding-right');
        unlockBodyScroll();
    });

    test('counts nested locks and releases once', () => {
        rootGrowsTo(1000, 1000);
        lockBodyScroll();
        lockBodyScroll();
        unlockBodyScroll();
        expect(inlineStyle()).toContain('overflow: hidden');
        unlockBodyScroll();
        expect(inlineStyle()).not.toContain('overflow');
        unlockBodyScroll();
        expect(inlineStyle()).not.toContain('overflow');
    });
});

describe('dismissAllNotifications', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    test('dismisses every visible toast and leaves hidden ones alone', () => {
        document.body.innerHTML = '<hyperion-notification></hyperion-notification>'
            + '<hyperion-notification></hyperion-notification><hyperion-notification hidden></hyperion-notification>';
        const [upgraded, plain, hidden] = document.querySelectorAll('hyperion-notification');
        upgraded.dismiss = vi.fn();
        hidden.dismiss = vi.fn();
        dismissAllNotifications();
        expect(upgraded.dismiss).toHaveBeenCalledTimes(1);
        expect(plain.hasAttribute('hidden')).toBe(true);
        expect(hidden.dismiss).not.toHaveBeenCalled();
    });

    test('looks only inside the root it is given', () => {
        document.body.innerHTML = '<div id="inside"><hyperion-notification></hyperion-notification></div>'
            + '<hyperion-notification id="outside"></hyperion-notification>';
        dismissAllNotifications(document.getElementById('inside'));
        expect(document.querySelector('#inside hyperion-notification').hasAttribute('hidden')).toBe(true);
        expect(document.getElementById('outside').hasAttribute('hidden')).toBe(false);
    });
});

describe('setPageInert', () => {
    const page = `
        <div id="hyperion-announce-polite" role="status"></div>
        <div id="hyperion-announce-assertive" role="alert"></div>
        <hyperion-notification id="hyperion-notification" hidden></hyperion-notification>
        <hyperion-confirm id="confirm"></hyperion-confirm>
        <div id="wrapper">
            <div id="header">
                <a id="logo" href="/">Logo</a>
                <div id="actions"><button id="search">Search</button><div id="host"><button id="inside">Menu</button></div></div>
            </div>
            <main id="main"><dialog id="size-guide"></dialog></main>
            <div id="footer"></div>
        </div>
        <div id="already" inert></div>`;
    const inert = (id) => document.getElementById(id).hasAttribute('inert');

    beforeEach(() => {
        resetScrollLock();
        document.body.innerHTML = page;
    });
    afterEach(() => {
        resetScrollLock();
        document.body.innerHTML = '';
    });

    test('makes every branch outside the host inert and keeps the host and its ancestors reachable', () => {
        setPageInert(true, document.getElementById('host'));
        for (const id of ['logo', 'search', 'main', 'footer']) expect(inert(id)).toBe(true);
        for (const id of ['host', 'inside', 'actions', 'header', 'wrapper']) expect(inert(id)).toBe(false);
    });

    test('the announcer regions stay reachable so a toast shown over a drawer is announced', () => {
        setPageInert(true, document.getElementById('host'));
        expect(inert('hyperion-announce-polite')).toBe(false);
        expect(inert('hyperion-announce-assertive')).toBe(false);
    });

    test('the toast host and the confirm dialog host stay reachable', () => {
        setPageInert(true, document.getElementById('host'));
        expect(inert('hyperion-notification')).toBe(false);
        expect(inert('confirm')).toBe(false);
    });

    test('a dialog that opens while the page is inert gets its branch back', async () => {
        setPageInert(true, document.getElementById('host'));
        expect(inert('main')).toBe(true);
        document.getElementById('size-guide').setAttribute('open', '');
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(inert('main')).toBe(false);
    });

    test('counts the calls and restores the page on the last release only', () => {
        const host = document.getElementById('host');
        setPageInert(true, host);
        setPageInert(true, host);
        setPageInert(false, host);
        expect(inert('main')).toBe(true);
        setPageInert(false, host);
        expect(inert('main')).toBe(false);
        expect(inert('logo')).toBe(false);
    });

    test('the latest host decides what stays reachable while two are open', () => {
        const first = document.getElementById('host');
        const second = document.getElementById('footer');
        setPageInert(true, first);
        setPageInert(true, second);
        expect(inert('footer')).toBe(false);
        expect(inert('header')).toBe(true);
        setPageInert(false, second);
        expect(inert('header')).toBe(false);
        expect(inert('footer')).toBe(true);
    });

    test('never removes an inert attribute it did not set, and ignores an unknown release', () => {
        const host = document.getElementById('host');
        setPageInert(false, host);
        expect(inert('already')).toBe(true);
        setPageInert(true, host);
        setPageInert(false, host);
        expect(inert('already')).toBe(true);
    });
});
