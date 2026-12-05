// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { collectFocusable, deepActiveElement, focusFirst, restoreLostFocus, trapTabKey } from '../focus-trap.js';

const tab = (shift = false) => new KeyboardEvent('keydown', { key: 'Tab', shiftKey: shift, bubbles: true, cancelable: true });

describe('focus-trap', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    test('collects focusable elements through slots and skips hidden or inert ones', () => {
        const host = document.createElement('div');
        host.attachShadow({ mode: 'open' });
        host.shadowRoot.innerHTML = '<div part="panel"><button id="close">x</button><slot></slot><a hidden href="#">nope</a></div>';
        host.innerHTML = '<nav><a id="a" href="/a">A</a><button id="b" disabled>b</button><input id="c" type="text"><span inert><a href="/d">D</a></span></nav>';
        document.body.appendChild(host);
        const ids = collectFocusable(host.shadowRoot.querySelector('[part="panel"]')).map((el) => el.id);
        expect(ids).toEqual(['close', 'a', 'c']);
    });

    test('wraps Tab from the last element to the first and Shift+Tab the other way', () => {
        document.body.innerHTML = '<div id="root"><button id="one">1</button><button id="two">2</button></div><button id="outside">o</button>';
        const root = document.getElementById('root');
        document.getElementById('two').focus();
        const forward = tab();
        expect(trapTabKey(forward, root)).toBe(true);
        expect(forward.defaultPrevented).toBe(true);
        expect(deepActiveElement().id).toBe('one');
        const back = tab(true);
        trapTabKey(back, root);
        expect(back.defaultPrevented).toBe(true);
        expect(deepActiveElement().id).toBe('two');
        // From outside the root, Tab lands on the first element.
        document.getElementById('outside').focus();
        trapTabKey(tab(), root);
        expect(deepActiveElement().id).toBe('one');
        // Inside, between elements, nothing is intercepted.
        const free = tab();
        trapTabKey(free, root);
        expect(free.defaultPrevented).toBe(false);
        expect(trapTabKey(new KeyboardEvent('keydown', { key: 'Enter' }), root)).toBe(false);
    });

    test('Tab from a focused scrolling box inside the root goes on to the controls it holds, not back to the first one', () => {
        // A browser may make a box that scrolls a Tab stop of its own
        // (Firefox does); the list has no tabindex in the markup, the
        // attribute here only lets the test focus it.
        document.body.innerHTML = '<div id="root"><button id="close">x</button>'
            + '<ul id="list" tabindex="-1"><li><a id="item" href="/a">A</a></li></ul>'
            + '<button id="checkout">go</button></div>';
        const root = document.getElementById('root');
        document.getElementById('list').focus();
        const forward = tab();
        expect(trapTabKey(forward, root)).toBe(true);
        expect(forward.defaultPrevented).toBe(false);
        expect(deepActiveElement().id).toBe('list');
        const back = tab(true);
        trapTabKey(back, root);
        expect(back.defaultPrevented).toBe(false);
        expect(deepActiveElement().id).toBe('list');
    });

    test('a focused box with no control after it wraps Tab to the first control, and one with none before it wraps Shift+Tab to the last', () => {
        document.body.innerHTML = '<div id="root"><div id="top" tabindex="-1"></div><button id="one">1</button>'
            + '<button id="two">2</button><div id="bottom" tabindex="-1"></div></div>';
        const root = document.getElementById('root');
        document.getElementById('bottom').focus();
        const forward = tab();
        trapTabKey(forward, root);
        expect(forward.defaultPrevented).toBe(true);
        expect(deepActiveElement().id).toBe('one');
        document.getElementById('top').focus();
        const back = tab(true);
        trapTabKey(back, root);
        expect(back.defaultPrevented).toBe(true);
        expect(deepActiveElement().id).toBe('two');
    });

    test('a focused slotted box that is no Tab stop keeps its place in the order of the panel', () => {
        const host = document.createElement('div');
        host.attachShadow({ mode: 'open' });
        host.shadowRoot.innerHTML = '<div part="panel"><button id="close">x</button><slot></slot><button id="checkout">go</button></div>';
        host.innerHTML = '<ul id="list" tabindex="-1"><li><a id="item" href="/a">A</a></li></ul>';
        document.body.appendChild(host);
        host.querySelector('#list').focus();
        const forward = tab();
        trapTabKey(forward, host.shadowRoot.querySelector('[part="panel"]'));
        expect(forward.defaultPrevented).toBe(false);
        expect(deepActiveElement().id).toBe('list');
    });

    test('focusFirst moves focus to the first focusable element', () => {
        document.body.innerHTML = '<div id="root"><p>text</p><a id="first" href="/">x</a></div>';
        expect(focusFirst(document.getElementById('root'))).toBe(true);
        expect(document.activeElement.id).toBe('first');
        document.body.innerHTML = '<div id="empty"><p>text</p></div>';
        expect(focusFirst(document.getElementById('empty'))).toBe(false);
    });
});

describe('restoreLostFocus', () => {
    beforeEach(() => {
        document.body.innerHTML = '<a id="kept" href="#">kept</a><h1 id="title">Title</h1>'
            + '<div id="closed" class="hidden"><a id="inside" href="#">inside</a></div><a id="next" href="#">next</a>';
    });
    afterEach(() => {
        vi.restoreAllMocks();
        document.body.innerHTML = '';
    });

    const $ = (id) => document.getElementById(id);
    // The rule of a browser the DOM library lacks: an element under a hidden
    // ancestor refuses the focus.
    const refuseHidden = () => {
        const focus = HTMLElement.prototype.focus;
        vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function focusUnlessHidden(options) {
            if (this.closest('.hidden')) return;
            focus.call(this, options);
        });
    };

    test('a focus that is not lost is left where it is', () => {
        $('kept').focus();
        expect(restoreLostFocus([$('next')])).toBeNull();
        expect(document.activeElement).toBe($('kept'));
    });

    test('a focus on an element the swap removed counts as lost', () => {
        $('kept').focus();
        $('kept').remove();
        expect(restoreLostFocus([$('next')])).toBe($('next'));
        expect(document.activeElement).toBe($('next'));
    });

    test('the first candidate refuses the focus, the second takes it', () => {
        refuseHidden();
        const taken = restoreLostFocus([() => $('inside'), $('next')]);
        expect(taken).toBe($('next'));
        expect(document.activeElement).toBe($('next'));
    });

    test('missing, disconnected and disabled candidates are skipped', () => {
        const gone = document.createElement('a');
        gone.href = '#';
        document.body.insertAdjacentHTML('beforeend', '<button id="off" disabled>off</button>');
        expect(restoreLostFocus([null, () => null, gone, $('off'), $('next')])).toBe($('next'));
        expect($('off').hasAttribute('tabindex')).toBe(false);
    });

    test('a heading gets tabindex -1 and the focus, without scrolling by default', () => {
        const focus = vi.spyOn($('title'), 'focus');
        expect(restoreLostFocus([$('title')])).toBe($('title'));
        expect($('title').getAttribute('tabindex')).toBe('-1');
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(document.activeElement).toBe($('title'));
    });

    test('a refused candidate does not keep the tabindex it was given; with scroll the focus scrolls', () => {
        refuseHidden();
        $('closed').insertAdjacentHTML('beforeend', '<h2 id="sub">Sub</h2>');
        const focus = vi.spyOn($('next'), 'focus');
        expect(restoreLostFocus([$('sub'), $('next')], { scroll: true })).toBe($('next'));
        expect($('sub').hasAttribute('tabindex')).toBe(false);
        expect(focus).toHaveBeenCalledWith({ preventScroll: false });
    });

    test('no candidate takes the focus: null', () => {
        refuseHidden();
        expect(restoreLostFocus([$('inside')])).toBeNull();
        expect(document.activeElement).toBe(document.body);
    });
});
