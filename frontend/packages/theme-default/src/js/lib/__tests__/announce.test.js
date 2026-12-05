// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// lib/announce.js: two live regions that stay in the page and only change
// their text, moved into an open modal dialog while one is on top.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { announce, clearAnnouncements, syncAnnouncers } from '../announce.js';

const PAIR = '<div id="hyperion-announce-polite" role="status" aria-live="polite" aria-atomic="true" class="sr-only"></div>'
    + '<div id="hyperion-announce-assertive" role="alert" aria-live="assertive" aria-atomic="true" class="sr-only"></div>';

const $ = (id) => document.getElementById(id);

// happy-dom knows neither `:modal` nor the top layer: the dialogs opened
// with showModal() are recorded and answer `:modal`.
function stubModal() {
    const modals = new WeakSet();
    const proto = HTMLDialogElement.prototype;
    const originalShowModal = proto.showModal;
    const originalMatches = Element.prototype.matches;
    proto.showModal = function showModal() {
        modals.add(this);
        originalShowModal.call(this);
    };
    Element.prototype.matches = function matches(selector) {
        if (selector === ':modal') return this.open && modals.has(this);
        return originalMatches.call(this, selector);
    };
    return {
        restore() {
            proto.showModal = originalShowModal;
            Element.prototype.matches = originalMatches;
        },
    };
}

describe('announce()', () => {
    beforeEach(() => {
        document.body.innerHTML = `<main id="page">${PAIR}</main>`;
    });

    test('writes the text into the region the page printed, on the next frame, and keeps the node', async () => {
        const polite = $('hyperion-announce-polite');
        announce('Saved');
        expect(polite.textContent).toBe('');
        await vi.waitFor(() => expect(polite.textContent).toBe('Saved'));
        expect($('hyperion-announce-polite')).toBe(polite);
        expect($('hyperion-announce-assertive').textContent).toBe('');
    });

    test('assertive goes to the alert region', async () => {
        announce('Out of stock', { assertive: true });
        await vi.waitFor(() => expect($('hyperion-announce-assertive').textContent).toBe('Out of stock'));
        expect($('hyperion-announce-polite').textContent).toBe('');
    });

    test('the same message twice is written twice: emptied first, then the text', async () => {
        const polite = $('hyperion-announce-polite');
        const writes = [];
        new MutationObserver(() => writes.push(polite.textContent)).observe(polite, { childList: true, characterData: true, subtree: true });
        announce('Added');
        await vi.waitFor(() => expect(polite.textContent).toBe('Added'));
        announce('Added');
        expect(polite.textContent).toBe('');
        await vi.waitFor(() => expect(polite.textContent).toBe('Added'));
        await vi.waitFor(() => expect(writes).toEqual(['Added', '', 'Added']));
    });

    test('a blank text only empties the region; a newer text replaces one still waiting for its frame', async () => {
        const polite = $('hyperion-announce-polite');
        announce('First');
        announce('  ');
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
        expect(polite.textContent).toBe('');
        announce('One');
        announce('Two');
        await vi.waitFor(() => expect(polite.textContent).toBe('Two'));
    });

    test('a new message empties the other region too, also a write still waiting there', async () => {
        const polite = $('hyperion-announce-polite');
        const assertive = $('hyperion-announce-assertive');
        announce('The card was declined.', { assertive: true });
        await vi.waitFor(() => expect(assertive.textContent).toBe('The card was declined.'));
        announce('Added to your cart.');
        expect(assertive.textContent).toBe('');
        await vi.waitFor(() => expect(polite.textContent).toBe('Added to your cart.'));

        announce('Out of stock.', { assertive: true });
        announce('Saved.');
        await vi.waitFor(() => expect(polite.textContent).toBe('Saved.'));
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
        expect(assertive.textContent).toBe('');
    });

    test('clearAnnouncements() empties both regions and drops a pending write', async () => {
        announce('Saved');
        clearAnnouncements();
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
        expect($('hyperion-announce-polite').textContent).toBe('');
        expect($('hyperion-announce-assertive').textContent).toBe('');
    });

    test('a page without the pair gets one at the end of the body, visually hidden, before the text', async () => {
        document.body.innerHTML = '<main id="page"></main>';
        announce('Saved');
        const polite = $('hyperion-announce-polite');
        const assertive = $('hyperion-announce-assertive');
        expect(polite.getAttribute('role')).toBe('status');
        expect(polite.getAttribute('aria-live')).toBe('polite');
        expect(polite.getAttribute('aria-atomic')).toBe('true');
        expect(assertive.getAttribute('role')).toBe('alert');
        expect(assertive.getAttribute('aria-live')).toBe('assertive');
        expect(polite.style.position).toBe('absolute');
        expect(polite.style.overflow).toBe('hidden');
        expect(polite.parentNode).toBe(document.body);
        expect(polite.nextElementSibling).toBe(assertive);
        expect(polite.textContent).toBe('');
        await vi.waitFor(() => expect(polite.textContent).toBe('Saved'));
        announce('Again');
        expect(document.querySelectorAll('#hyperion-announce-polite')).toHaveLength(1);
    });
});

describe('announce() with a modal dialog open', () => {
    let modal;
    beforeEach(() => {
        modal = stubModal();
        document.body.innerHTML = `<div id="home">${PAIR}</div>`
            + '<dialog id="outer"><button type="button">x</button><dialog id="inner"><button type="button">y</button></dialog></dialog>';
    });
    afterEach(() => { modal.restore(); });

    test('the pair is inside the dialog before the text is written, and back in its place after it closes', async () => {
        const polite = $('hyperion-announce-polite');
        $('outer').showModal();
        const seen = [];
        new MutationObserver(() => seen.push({ inDialog: $('outer').contains(polite), text: polite.textContent }))
            .observe(polite, { childList: true, characterData: true, subtree: true });
        announce('Saved');
        expect(polite.parentNode).toBe($('outer'));
        expect($('hyperion-announce-assertive').parentNode).toBe($('outer'));
        await vi.waitFor(() => expect(polite.textContent).toBe('Saved'));
        expect(seen.filter((entry) => entry.text === 'Saved').every((entry) => entry.inDialog)).toBe(true);

        $('outer').close();
        expect(polite.parentNode).toBe($('home'));
        expect($('home').firstElementChild).toBe(polite);
        expect(polite.nextElementSibling).toBe($('hyperion-announce-assertive'));
        expect([...$('home').childNodes].some((node) => node.nodeType === Node.COMMENT_NODE)).toBe(false);
        expect(polite.textContent).toBe('');
    });

    test('a write still waiting for its frame when the dialog closes is dropped, not written at home later', async () => {
        const polite = $('hyperion-announce-polite');
        $('outer').showModal();
        announce('Address saved.');
        expect(polite.parentNode).toBe($('outer'));
        $('outer').close();
        expect(polite.parentNode).toBe($('home'));
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
        expect(polite.textContent).toBe('');
    });

    test('a nested modal gets the pair, its parent gets it back when it closes, then home', async () => {
        const polite = $('hyperion-announce-polite');
        $('outer').showModal();
        $('inner').showModal();
        announce('Inner');
        expect(polite.parentNode).toBe($('inner'));
        $('inner').close();
        expect(polite.parentNode).toBe($('outer'));
        $('outer').close();
        expect(polite.parentNode).toBe($('home'));
    });

    test('syncAnnouncers() leaves the pair at home while no modal is open', () => {
        const polite = $('hyperion-announce-polite');
        syncAnnouncers();
        expect(polite.parentNode).toBe($('home'));
    });
});
