// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { installStickyAtc } from '../sticky-atc.js';

const PRODUCT_CSS = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'css', 'source', '_product.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');

// A stand-in IntersectionObserver: the test decides when a watched element
// enters or leaves the viewport.
class FakeObserver {
    static instances = [];

    constructor(callback) {
        this.callback = callback;
        this.targets = [];
        this.disconnected = false;
        FakeObserver.instances.push(this);
    }

    observe(target) {
        this.targets.push(target);
    }

    disconnect() {
        this.disconnected = true;
    }

    report(isIntersecting) {
        this.callback(this.targets.map((target) => ({ target, isIntersecting })));
    }
}

const observerOf = (target) => FakeObserver.instances.find((o) => !o.disconnected && o.targets.includes(target));

describe('sticky-atc', () => {
    let teardown = () => {};

    beforeEach(() => {
        FakeObserver.instances = [];
        vi.stubGlobal('IntersectionObserver', FakeObserver);
        document.body.innerHTML = `
            <form id="product_addtocart_form"><button id="product-addtocart-button" type="submit">Add</button></form>
            <div data-hyperion-sticky-atc data-hyperion-sticky-for="product-addtocart-button"></div>`;
    });

    afterEach(() => {
        teardown();
        vi.unstubAllGlobals();
    });

    test('the bar is visible exactly while the watched button is out of the viewport', () => {
        teardown = installStickyAtc(document);
        const bar = document.querySelector('[data-hyperion-sticky-atc]');
        const observer = observerOf(document.getElementById('product-addtocart-button'));
        observer.report(true);
        expect(bar.hasAttribute('data-visible')).toBe(false);
        observer.report(false);
        expect(bar.hasAttribute('data-visible')).toBe(true);
        observer.report(true);
        expect(bar.hasAttribute('data-visible')).toBe(false);
    });

    test('a product page bar without a target id watches the main Add to Cart button', () => {
        document.querySelector('[data-hyperion-sticky-atc]').removeAttribute('data-hyperion-sticky-for');
        teardown = installStickyAtc(document);
        expect(observerOf(document.getElementById('product-addtocart-button'))).toBeDefined();
    });

    test('a second install watches nothing twice', () => {
        teardown = installStickyAtc(document);
        expect(installStickyAtc(document)).toBe(teardown);
        expect(FakeObserver.instances.filter((o) => !o.disconnected)).toHaveLength(1);
    });

    test('after a swap a new button and a new bar are watched and the old bar is released', () => {
        document.body.innerHTML = `
            <section id="totals"><a id="checkout-button" href="#">Checkout</a></section>
            <div id="bar-host"><div data-hyperion-sticky-for="checkout-button"></div></div>`;
        teardown = installStickyAtc(document);
        const first = observerOf(document.getElementById('checkout-button'));
        document.getElementById('totals').innerHTML = '<a id="checkout-button" href="#">Checkout</a>';
        document.getElementById('bar-host').innerHTML = '<div data-hyperion-sticky-for="checkout-button"></div>';
        document.dispatchEvent(new Event('htmx:afterSettle'));
        expect(first.disconnected).toBe(true);
        const second = observerOf(document.getElementById('checkout-button'));
        expect(second).toBeDefined();
        second.report(false);
        expect(document.querySelector('[data-hyperion-sticky-for]').hasAttribute('data-visible')).toBe(true);
    });

    test('a bar that hides with the focus inside gives the focus to its button without scrolling', () => {
        document.querySelector('[data-hyperion-sticky-atc]').innerHTML = '<button type="submit" form="product_addtocart_form">Add</button>';
        teardown = installStickyAtc(document);
        const main = document.getElementById('product-addtocart-button');
        const barButton = document.querySelector('[data-hyperion-sticky-atc] button');
        const observer = observerOf(main);
        observer.report(false);
        barButton.focus();
        const focus = vi.spyOn(main, 'focus');
        observer.report(true);
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(document.activeElement).toBe(main);
    });

    test('a bar that hides without the focus inside leaves the focus where it is', () => {
        teardown = installStickyAtc(document);
        const main = document.getElementById('product-addtocart-button');
        const observer = observerOf(main);
        observer.report(false);
        const focus = vi.spyOn(main, 'focus');
        observer.report(true);
        expect(focus).not.toHaveBeenCalled();
    });

    test('the focus that enters a bar while it hides goes to its button', () => {
        document.querySelector('[data-hyperion-sticky-atc]').innerHTML = '<button type="submit" form="product_addtocart_form">Add</button>';
        teardown = installStickyAtc(document);
        const main = document.getElementById('product-addtocart-button');
        observerOf(main).report(true);
        document.querySelector('[data-hyperion-sticky-atc] button').focus();
        expect(document.activeElement).toBe(main);
    });

    test('a bar that replaces a visible one for the same button starts visible', () => {
        document.body.innerHTML = `
            <a id="checkout-button" href="#">Checkout</a>
            <div id="bar-host"><div data-hyperion-sticky-for="checkout-button"></div></div>`;
        teardown = installStickyAtc(document);
        observerOf(document.getElementById('checkout-button')).report(false);
        document.getElementById('bar-host').innerHTML = '<div data-hyperion-sticky-for="checkout-button"></div>';
        document.dispatchEvent(new Event('htmx:oobAfterSwap'));
        expect(document.querySelector('[data-hyperion-sticky-for]').hasAttribute('data-visible')).toBe(true);
    });

    test('a bar that replaces a hidden one starts hidden', () => {
        document.body.innerHTML = `
            <a id="checkout-button" href="#">Checkout</a>
            <div id="bar-host"><div data-hyperion-sticky-for="checkout-button"></div></div>`;
        teardown = installStickyAtc(document);
        observerOf(document.getElementById('checkout-button')).report(true);
        document.getElementById('bar-host').innerHTML = '<div data-hyperion-sticky-for="checkout-button"></div>';
        document.dispatchEvent(new Event('htmx:afterSwap'));
        expect(document.querySelector('[data-hyperion-sticky-for]').hasAttribute('data-visible')).toBe(false);
    });

    test('a bar whose button is missing stays hidden', () => {
        document.getElementById('product-addtocart-button').remove();
        teardown = installStickyAtc(document);
        expect(document.querySelector('[data-hyperion-sticky-atc]').hasAttribute('data-visible')).toBe(false);
        expect(FakeObserver.instances).toHaveLength(0);
    });
});

// Safari 26 on iOS paints a stale frame of a finished compositor animation of
// a fixed box while the page scrolls: the bar flickers. No unit test sees it.
describe('sticky-atc: the reveal in the stylesheet', () => {
    const rules = [...PRODUCT_CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(([, selector]) => /^\s*:is\(\[data-hyperion-sticky-atc\], \[data-hyperion-checkout-bar\]\)(\[data-visible\])?\s*$/.test(selector));

    test('the bar animates nothing the browser hands to its compositor', () => {
        const transitions = rules.map(([, , body]) => body.match(/\btransition:([^;]+);/)?.[1]).filter(Boolean);
        expect(transitions).toHaveLength(2);
        for (const value of transitions) {
            expect(value).toMatch(/visibility/);
            expect(value).not.toMatch(/\b(translate|transform|scale|rotate|opacity|filter|all)\b/);
        }
    });
});
