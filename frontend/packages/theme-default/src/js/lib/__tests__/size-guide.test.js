// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// size-guide -- the size guide button opens its native dialog, the content
// is fetched once from the fragment URL and moved in without scripts, and
// the close button, Escape and the backdrop close it with the focus back on
// the button.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { installSizeGuide } from '../size-guide.js';
import { resetScrollLock } from '../scroll-lock.js';

const markup = `
<button id="open" type="button" data-hyperion-size-guide="/hyperion/block/sizeguide/" aria-haspopup="dialog" aria-controls="hyperion-size-guide">Size guide</button>
<dialog id="hyperion-size-guide" aria-labelledby="title" data-hyperion-size-guide-dialog
        data-loading-label="Loading..." data-error-label="Something went wrong. Please try again.">
    <h2 id="title">Size guide</h2>
    <button id="close" type="button" data-hyperion-size-guide-close aria-label="Close">x</button>
    <div id="body" data-hyperion-size-guide-body role="region" aria-labelledby="title" tabindex="0"></div>
    <p id="status" role="status" data-hyperion-size-guide-status></p>
</dialog>`;

const respond = (body, status = 200) => vi.spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(body, { status, headers: { 'Content-Type': 'text/html' } }));
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const $ = (id) => document.getElementById(id);

describe('size guide', () => {
    beforeEach(() => {
        resetScrollLock();
        document.body.innerHTML = markup;
        installSizeGuide(document);
    });
    afterEach(() => {
        vi.restoreAllMocks();
        if ($('hyperion-size-guide')?.open) $('hyperion-size-guide').close();
        resetScrollLock();
        document.body.innerHTML = '';
    });

    test('a click opens the dialog, moves the focus into it and fetches the guide once', async () => {
        const fetchSpy = respond('<table><tr><th>S</th><td>36</td></tr></table>');
        $('open').click();
        expect($('hyperion-size-guide').open).toBe(true);
        expect(document.activeElement).toBe($('close'));
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(true);
        await flush();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(fetchSpy.mock.calls[0][0]).toBe('/hyperion/block/sizeguide/');
        expect($('body').querySelector('td').textContent).toBe('36');
        expect($('body').hasAttribute('aria-busy')).toBe(false);

        $('close').click();
        expect($('hyperion-size-guide').open).toBe(false);
        $('open').click();
        await flush();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    test('closing returns the focus to the button and releases the scroll lock', async () => {
        respond('<p>Guide</p>');
        $('open').click();
        await flush();
        $('close').click();
        await flush();
        expect(document.activeElement).toBe($('open'));
        expect(document.body.hasAttribute('data-hyperion-scroll-locked')).toBe(false);
    });

    test('a click on the backdrop closes the dialog', async () => {
        respond('<p>Guide</p>');
        $('open').click();
        await flush();
        $('hyperion-size-guide').click();
        expect($('hyperion-size-guide').open).toBe(false);
    });

    test('the fragment is inserted without its scripts and inline handlers', async () => {
        const marker = vi.fn();
        window.__sizeGuideMarker = marker;
        respond('<style>.x{color:red}</style><p id="p" onclick="window.__sizeGuideMarker()">Guide</p>'
            + '<a id="a" href="javascript:window.__sizeGuideMarker()">x</a>'
            + '<script>window.__sizeGuideMarker()</script>');
        $('open').click();
        await flush();
        await flush();
        const body = $('body');
        expect(body.querySelector('script')).toBeNull();
        expect(body.querySelector('style')).not.toBeNull();
        expect($('p').hasAttribute('onclick')).toBe(false);
        expect($('a').hasAttribute('href')).toBe(false);
        $('p').click();
        expect(marker).not.toHaveBeenCalled();
        delete window.__sizeGuideMarker;
    });

    test('a failed request shows the error text and is tried again on the next open', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const fetchSpy = respond('', 500);
        $('open').click();
        await flush();
        expect($('body').textContent).toBe('Something went wrong. Please try again.');
        expect($('body').querySelector('[role="alert"]')?.textContent).toBe('Something went wrong. Please try again.');
        expect($('body').hasAttribute('aria-busy')).toBe(false);
        expect($('status').textContent).toBe('');
        $('close').click();

        $('open').click();
        await flush();
        expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    test('the loading is announced once by the status line, outside the scrolling body', async () => {
        let answer;
        vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise((resolve) => { answer = resolve; }));
        $('open').click();
        expect($('status').textContent).toBe('Loading...');
        expect($('body').getAttribute('aria-busy')).toBe('true');
        expect($('body').hasAttribute('aria-live')).toBe(false);
        expect($('body').closest('[aria-live], [role="status"], [role="alert"]')).toBeNull();
        answer(new Response('<p>Guide</p>', { status: 200, headers: { 'Content-Type': 'text/html' } }));
        await flush();
        await flush();
        expect($('status').textContent).toBe('');
        expect($('body').textContent).toBe('Guide');
    });

    test('the scrolling body is a named tab stop, so the keyboard can scroll a long guide', async () => {
        respond('<table><tr><th>S</th><td>36</td></tr></table>');
        $('open').click();
        await flush();
        const body = $('body');
        expect(body.tabIndex).toBe(0);
        expect(body.getAttribute('role')).toBe('region');
        expect(body.getAttribute('aria-labelledby')).toBe('title');
        body.focus();
        expect(document.activeElement).toBe(body);
    });

    test('installing twice wires one listener', async () => {
        const fetchSpy = respond('<p>Guide</p>');
        installSizeGuide(document);
        $('open').click();
        await flush();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect($('hyperion-size-guide').open).toBe(true);
    });
});

describe('size guide installed by the click that requested it', () => {
    // A document of its own: the module remembers the documents it wired.
    function freshDocument() {
        const doc = document.implementation.createHTMLDocument('');
        doc.body.innerHTML = markup;
        return doc;
    }
    const clickOn = (el) => {
        const event = new MouseEvent('click', { bubbles: true, cancelable: true });
        el.dispatchEvent(event);
        return event;
    };

    afterEach(() => {
        vi.restoreAllMocks();
        resetScrollLock();
    });

    test('a click that arrived before the module opens the dialog once', async () => {
        const doc = freshDocument();
        const fetchSpy = respond('<p>Guide</p>');
        const early = clickOn(doc.getElementById('open'));
        installSizeGuide(doc, early);
        const dialog = doc.getElementById('hyperion-size-guide');
        expect(dialog.open).toBe(true);
        await flush();
        expect(fetchSpy).toHaveBeenCalledTimes(1);

        dialog.close();
        installSizeGuide(doc, early);
        expect(dialog.open).toBe(false);
    });

    test('an intent event other than a click opens nothing', () => {
        const doc = freshDocument();
        const focus = new FocusEvent('focusin', { bubbles: true });
        doc.getElementById('open').dispatchEvent(focus);
        installSizeGuide(doc, focus);
        expect(doc.getElementById('hyperion-size-guide').open).toBe(false);
    });

    test('a click outside a size guide button opens nothing', () => {
        const doc = freshDocument();
        const other = doc.createElement('button');
        doc.body.appendChild(other);
        installSizeGuide(doc, clickOn(other));
        expect(doc.getElementById('hyperion-size-guide').open).toBe(false);
    });

    test('a click that came while the module was loading, passed on a later call, opens the dialog once', async () => {
        const doc = freshDocument();
        respond('<p>Guide</p>');
        const button = doc.getElementById('open');
        const pointer = new Event('pointerenter');
        button.dispatchEvent(pointer);
        const during = clickOn(button);
        installSizeGuide(doc, pointer);
        const dialog = doc.getElementById('hyperion-size-guide');
        expect(dialog.open).toBe(false);
        const showModal = vi.spyOn(dialog, 'showModal');
        installSizeGuide(doc, during);
        expect(showModal).toHaveBeenCalledTimes(1);
        expect(dialog.open).toBe(true);
        dialog.close();
        installSizeGuide(doc, during);
        expect(showModal).toHaveBeenCalledTimes(1);
        expect(dialog.open).toBe(false);
    });

    test('a click after the install opens the dialog through the listener, not twice', async () => {
        const doc = freshDocument();
        respond('<p>Guide</p>');
        installSizeGuide(doc);
        const dialog = doc.getElementById('hyperion-size-guide');
        const showModal = vi.spyOn(dialog, 'showModal');
        const late = clickOn(doc.getElementById('open'));
        installSizeGuide(doc, late);
        expect(showModal).toHaveBeenCalledTimes(1);
        expect(dialog.open).toBe(true);
        dialog.close();
    });
});

