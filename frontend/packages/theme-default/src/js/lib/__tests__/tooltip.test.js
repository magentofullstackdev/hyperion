// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// tooltip -- Escape dismisses the visible labels of icon-only controls that
// are shown at that moment, without moving the focus or consuming the key,
// and the dismissal ends once the control has neither the pointer nor the
// focus.
//
// "Shown" is the computed visibility of the label, so the stylesheet stays
// the one place that decides it. The test DOM computes styles from `<style>`
// elements but has no hover or keyboard focus heuristics (and keeps a computed
// style until the DOM changes): the sheet below stands in for `_tooltip.css`,
// showing a label while its control carries `data-test-focused` (set by
// `focus()` together with the real focus) or `data-test-hovered`, and
// `:hover` is answered per control.

import { describe, test, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { installTooltips, isTooltipShown, DISMISSED_ATTRIBUTE } from '../tooltip.js';

const SHEET = `
[data-hyperion-tooltip] { visibility: hidden; }
[data-test-focused] > [data-hyperion-tooltip]:not([${DISMISSED_ATTRIBUTE}]),
[data-test-hovered] > [data-hyperion-tooltip]:not([${DISMISSED_ATTRIBUTE}]) { visibility: visible; }
`;

const markup = `
<a id="view" href="/sales/order/view/order_id/1/" aria-label="View order 000000001"><svg id="view-icon" aria-hidden="true"></svg><span id="view-label" data-hyperion-tooltip="end" aria-hidden="true">View Order</span></a>
<button id="reorder" type="button" aria-label="Reorder 000000001"><svg aria-hidden="true"></svg><span id="reorder-label" data-hyperion-tooltip="end" aria-hidden="true">Reorder</span></button>
<button id="other" type="button">Other</button>`;

const byId = (id) => document.getElementById(id);

function focus(el) {
    document.querySelectorAll('[data-test-focused]').forEach((node) => node.removeAttribute('data-test-focused'));
    el.setAttribute('data-test-focused', '');
    el.focus();
}

function pressEscape(target = document.activeElement || document.body) {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
}

function hover(host, on) {
    if (on) host.setAttribute('data-test-hovered', '');
    else host.removeAttribute('data-test-hovered');
    const matches = Element.prototype.matches;
    host.matches = function (selector) {
        return selector === ':hover' ? on : matches.call(this, selector);
    };
}

function pointerOut(from, to) {
    from.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: to }));
}

describe('tooltip', () => {
    beforeAll(() => {
        const style = document.createElement('style');
        style.textContent = SHEET;
        document.head.append(style);
        installTooltips(document);
    });

    beforeEach(() => {
        document.body.innerHTML = markup;
    });

    afterEach(() => {
        document.body.innerHTML = '';
        vi.restoreAllMocks();
    });

    test('the stand-in sheet drives the shown state', () => {
        expect(isTooltipShown(byId('view-label'))).toBe(false);
        focus(byId('view'));
        expect(isTooltipShown(byId('view-label'))).toBe(true);
        expect(isTooltipShown(byId('reorder-label'))).toBe(false);
    });

    test('Escape marks only the label that is shown and leaves the focus where it is', () => {
        const view = byId('view');
        focus(view);
        const event = pressEscape();
        expect(byId('view-label').hasAttribute(DISMISSED_ATTRIBUTE)).toBe(true);
        expect(byId('reorder-label').hasAttribute(DISMISSED_ATTRIBUTE)).toBe(false);
        expect(isTooltipShown(byId('view-label'))).toBe(false);
        expect(document.activeElement).toBe(view);
        expect(event.defaultPrevented).toBe(false);
    });

    test('Escape reaches the listeners after the document: it is neither canceled nor stopped', () => {
        const later = vi.fn();
        window.addEventListener('keydown', later);
        try {
            hover(byId('reorder'), true);
            pressEscape(document.body);
            expect(byId('reorder-label').hasAttribute(DISMISSED_ATTRIBUTE)).toBe(true);
            expect(later).toHaveBeenCalledTimes(1);
            expect(later.mock.calls[0][0].defaultPrevented).toBe(false);
        } finally {
            window.removeEventListener('keydown', later);
        }
    });

    test('Escape with no label shown changes nothing and is not canceled', () => {
        focus(byId('other'));
        const event = pressEscape();
        expect(document.querySelectorAll(`[${DISMISSED_ATTRIBUTE}]`)).toHaveLength(0);
        expect(event.defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(byId('other'));
    });

    test('another key dismisses nothing', () => {
        focus(byId('view'));
        byId('view').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        expect(byId('view-label').hasAttribute(DISMISSED_ATTRIBUTE)).toBe(false);
    });

    test('the mark goes when the focus leaves a control the pointer is not on, and the label shows again on the next focus', () => {
        focus(byId('view'));
        pressEscape();
        focus(byId('other'));
        expect(byId('view-label').hasAttribute(DISMISSED_ATTRIBUTE)).toBe(false);
        focus(byId('view'));
        expect(isTooltipShown(byId('view-label'))).toBe(true);
    });

    test('the mark stays while the control keeps the pointer, and goes when the pointer leaves too', () => {
        const view = byId('view');
        hover(view, true);
        focus(view);
        pressEscape();
        focus(byId('other'));
        expect(byId('view-label').hasAttribute(DISMISSED_ATTRIBUTE)).toBe(true);
        hover(view, false);
        pointerOut(view, byId('other'));
        expect(byId('view-label').hasAttribute(DISMISSED_ATTRIBUTE)).toBe(false);
    });

    test('the mark stays while the pointer moves from the control onto its label, or leaves a control that keeps the focus', () => {
        const view = byId('view');
        hover(view, true);
        focus(view);
        pressEscape();
        pointerOut(byId('view-icon'), byId('view-label'));
        expect(byId('view-label').hasAttribute(DISMISSED_ATTRIBUTE)).toBe(true);
        hover(view, false);
        pointerOut(byId('view-label'), document.body);
        expect(byId('view-label').hasAttribute(DISMISSED_ATTRIBUTE)).toBe(true);
        focus(byId('other'));
        expect(byId('view-label').hasAttribute(DISMISSED_ATTRIBUTE)).toBe(false);
    });

    test('a label added after the install is dismissed too', () => {
        const late = document.createElement('button');
        late.type = 'button';
        late.setAttribute('aria-label', 'Cancel order 000000001');
        late.innerHTML = '<svg aria-hidden="true"></svg><span data-hyperion-tooltip="end" aria-hidden="true">Cancel Order</span>';
        document.body.append(late);
        focus(late);
        pressEscape();
        expect(late.lastElementChild.hasAttribute(DISMISSED_ATTRIBUTE)).toBe(true);
    });

    test('a second install adds no listener', () => {
        const add = vi.spyOn(document, 'addEventListener');
        installTooltips(document);
        expect(add).not.toHaveBeenCalled();
        focus(byId('view'));
        pressEscape();
        expect(byId('view-label').getAttribute(DISMISSED_ATTRIBUTE)).toBe('');
    });
});
