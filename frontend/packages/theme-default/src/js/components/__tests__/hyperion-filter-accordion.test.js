// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { HyperionFilterAccordion } from '../filter-accordion.js';

const cards = `
<hyperion-filter-accordion>
  <details data-hyperion-filter="color" id="color"><summary id="color-summary">Color</summary><ul><li><a href="#" id="color-option">Red</a></li></ul></details>
  <details data-hyperion-filter="size" id="size"><summary>Size</summary><ul><li><a href="#">M</a></li></ul></details>
</hyperion-filter-accordion>`;

// <details> toggle events are queued by the browser; the component listens to them.
const open = (card) => {
    card.open = true;
    card.dispatchEvent(new Event('toggle'));
};

const setWide = (wide) => {
    window.matchMedia = (query) => ({ matches: query.includes('min-width: 768px') ? wide : !wide, media: query, addEventListener() {}, removeEventListener() {} });
};

describe('hyperion-filter-accordion', () => {
    const originalMatchMedia = window.matchMedia;

    beforeAll(() => {
        if (!customElements.get('hyperion-filter-accordion')) customElements.define('hyperion-filter-accordion', HyperionFilterAccordion);
    });

    beforeEach(() => setWide(true));

    afterEach(() => {
        window.matchMedia = originalMatchMedia;
        document.body.innerHTML = '';
    });

    test('opening a card closes the other cards', () => {
        document.body.innerHTML = cards;
        document.getElementById('color').open = true;
        open(document.getElementById('size'));
        expect(document.getElementById('color').open).toBe(false);
        expect(document.getElementById('size').open).toBe(true);
    });

    test('in the inline filter row Escape closes the open dropdown and focuses its summary', () => {
        document.body.innerHTML = `<div data-hyperion-inline-filters>${cards}</div>`;
        open(document.getElementById('color'));
        const option = document.getElementById('color-option');
        option.focus();
        option.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(document.getElementById('color').open).toBe(false);
        expect(document.activeElement).toBe(document.getElementById('color-summary'));
    });

    test('in the inline filter row a click outside the open dropdown closes it, a click inside does not', () => {
        document.body.innerHTML = `<p id="outside">x</p><div data-hyperion-inline-filters>${cards}</div>`;
        open(document.getElementById('color'));
        document.getElementById('color-option').click();
        expect(document.getElementById('color').open).toBe(true);
        document.getElementById('outside').click();
        expect(document.getElementById('color').open).toBe(false);
    });

    test('below the dropdown breakpoint the drawer owns Escape: the card stays open', () => {
        setWide(false);
        document.body.innerHTML = `<div data-hyperion-inline-filters>${cards}</div>`;
        open(document.getElementById('color'));
        document.getElementById('color-option').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(document.getElementById('color').open).toBe(true);
    });

    test('the sidebar cards are disclosures: an outside click or Escape leaves them open', () => {
        document.body.innerHTML = `<p id="outside">x</p>${cards}`;
        open(document.getElementById('color'));
        document.getElementById('outside').click();
        document.getElementById('color-option').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(document.getElementById('color').open).toBe(true);
    });

    test('a host moved in the document listens again after it reconnects', () => {
        document.body.innerHTML = `<div id="a"></div><div id="b"></div>`;
        const host = document.createElement('hyperion-filter-accordion');
        host.innerHTML = cards.replace(/<\/?hyperion-filter-accordion>/g, '');
        document.getElementById('a').append(host);
        document.getElementById('b').append(host);
        host.querySelector('#color').open = true;
        open(host.querySelector('#size'));
        expect(host.querySelector('#color').open).toBe(false);
    });
});
