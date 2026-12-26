// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DeliveryNoteKitOptions, ShippingExtensionValue } from '../../../../extension-api.js';
import {
    createMockShippingContext,
    mountShippingElement,
    runShippingExtensionContract,
} from '../../../../testing/index.js';
import { DELIVERY_NOTE_TAG, DeliveryNoteKit, NOTE_DEBOUNCE_MS, noteMaxLength } from '../delivery-note.js';

function options(overrides: Partial<DeliveryNoteKitOptions> = {}): Record<string, unknown> {
    return { maxLength: 20, label: null, leaveSafe: true, ...overrides };
}

function mountNote(init: { options?: Record<string, unknown>; value?: ShippingExtensionValue | null } = {}) {
    return mountShippingElement<DeliveryNoteKit>(DELIVERY_NOTE_TAG, {
        context: createMockShippingContext(),
        options: init.options ?? options(),
        value: init.value ?? null,
    });
}

function area(el: HTMLElement): HTMLTextAreaElement {
    return el.querySelector('textarea')!;
}

function checkbox(el: HTMLElement): HTMLInputElement | null {
    return el.querySelector('input[type="checkbox"]');
}

function type(el: HTMLElement, text: string): void {
    const field = area(el);
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
}

afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
});

describe('<hc-delivery-note>', () => {
    it('renders a labeled text area with its maximum and the characters left tied to it, and reports valid at mount', async () => {
        const mounted = mountNote();
        await mounted.element.updateComplete;
        const field = area(mounted.element);
        expect(mounted.element.querySelector(`label[for="${field.id}"]`)?.textContent?.trim()).toBe('Note for the courier');
        expect(field.maxLength).toBe(20);
        const count = mounted.element.querySelector(`#${field.getAttribute('aria-describedby')}`);
        expect(count?.textContent?.trim()).toBe('20 characters left');
        expect(count?.getAttribute('aria-live')).toBeNull();
        expect(count?.getAttribute('role')).toBeNull();
        expect(checkbox(mounted.element)?.closest('label')?.textContent?.trim()).toBe('Leave in a safe place if nobody is home');
        expect(mounted.events.all.map((entry) => entry.type)).toEqual(['hyperion-shipping:valid']);
    });

    it('takes the label from the options and leaves the checkbox out when it is off', async () => {
        const mounted = mountNote({ options: options({ label: 'Instructions for the driver', leaveSafe: false }) });
        await mounted.element.updateComplete;
        expect(mounted.element.querySelector('label')?.textContent?.trim()).toBe('Instructions for the driver');
        expect(checkbox(mounted.element)).toBeNull();
    });

    it('reports the note 500 ms after the last keystroke, once, and updates the characters left at once', async () => {
        vi.useFakeTimers();
        const mounted = mountNote();
        await mounted.element.updateComplete;
        type(mounted.element, 'Gate');
        await mounted.element.updateComplete;
        expect(mounted.element.querySelector('[data-delivery-note-count]')?.textContent?.trim()).toBe('16 characters left');
        vi.advanceTimersByTime(NOTE_DEBOUNCE_MS - 1);
        type(mounted.element, 'Gate 4');
        vi.advanceTimersByTime(NOTE_DEBOUNCE_MS - 1);
        expect(mounted.events.of('hyperion-shipping:data')).toHaveLength(0);
        vi.advanceTimersByTime(1);
        expect(mounted.events.all.map((entry) => [entry.type, entry.detail])).toEqual([
            ['hyperion-shipping:valid', {}],
            ['hyperion-shipping:data', { information: { hyperion_courier_note: 'Gate 4', hyperion_leave_safe: false } }],
            ['hyperion-shipping:valid', {}],
        ]);
    });

    it('reports on blur without waiting, and not again for the same note', async () => {
        vi.useFakeTimers();
        const mounted = mountNote();
        await mounted.element.updateComplete;
        type(mounted.element, 'Ring twice ');
        area(mounted.element).dispatchEvent(new Event('blur'));
        expect(mounted.events.last('hyperion-shipping:data')?.detail).toEqual({
            information: { hyperion_courier_note: 'Ring twice', hyperion_leave_safe: false },
        });
        vi.advanceTimersByTime(NOTE_DEBOUNCE_MS);
        area(mounted.element).dispatchEvent(new Event('blur'));
        expect(mounted.events.of('hyperion-shipping:data')).toHaveLength(1);
    });

    /** A note as it is typed or restored, and as the delivery options validator of the server keeps it. */
    const CLEANED: ReadonlyArray<readonly [string, string, string]> = [
        ['drops the control characters', 'Gate\u0007 12\u0000\u001F\u007F34', 'Gate 1234'],
        ['makes one space of a tab', 'Gate\tcode', 'Gate code'],
        ['keeps the line breaks, one character each', 'Gate 4\r\nBell 2\rTop', 'Gate 4\nBell 2\nTop'],
        ['drops a vertical tab and a form feed without a space', 'Ga\u000Bte\u000C 4', 'Gate 4'],
    ];

    for (const [title, raw, kept] of CLEANED) {
        it(`${title} before it counts and before it sends, as the server does`, async () => {
            const mounted = mountNote();
            await mounted.element.updateComplete;
            type(mounted.element, raw);
            area(mounted.element).dispatchEvent(new Event('blur'));
            await mounted.element.updateComplete;
            expect(mounted.events.last('hyperion-shipping:data')?.detail).toEqual({
                information: { hyperion_courier_note: kept, hyperion_leave_safe: false },
            });
            expect(area(mounted.element).value).toBe(kept);
            expect(mounted.element.querySelector('[data-delivery-note-count]')?.textContent?.trim()).toBe(`${20 - kept.length} characters left`);

            const restored = mountNote({ value: { information: { hyperion_courier_note: raw } } });
            await restored.element.updateComplete;
            expect(area(restored.element).value).toBe(kept);
        });
    }

    it('leaves the caret behind the pasted text when it drops a control character of it', async () => {
        const mounted = mountNote();
        await mounted.element.updateComplete;
        const field = area(mounted.element);
        field.value = 'Gate\u0007 12 bell';
        field.setSelectionRange(8, 8);
        field.dispatchEvent(new Event('input', { bubbles: true }));
        await mounted.element.updateComplete;
        expect([field.value, field.selectionStart, field.selectionEnd]).toEqual(['Gate 12 bell', 7, 7]);
    });

    it('reports the checkbox at once', async () => {
        const mounted = mountNote();
        await mounted.element.updateComplete;
        const box = checkbox(mounted.element)!;
        box.checked = true;
        box.dispatchEvent(new Event('change', { bubbles: true }));
        expect(mounted.events.last('hyperion-shipping:data')?.detail).toEqual({
            information: { hyperion_courier_note: '', hyperion_leave_safe: true },
        });
    });

    it('restores from value without reporting it again', async () => {
        const mounted = mountNote({ value: { information: { hyperion_courier_note: 'Back door', hyperion_leave_safe: true } } });
        await mounted.element.updateComplete;
        expect(area(mounted.element).value).toBe('Back door');
        expect(checkbox(mounted.element)?.checked).toBe(true);
        expect(mounted.element.querySelector('[data-delivery-note-count]')?.textContent?.trim()).toBe('11 characters left');
        area(mounted.element).dispatchEvent(new Event('blur'));
        expect(mounted.events.all.map((entry) => entry.type)).toEqual(['hyperion-shipping:valid']);
    });

    it('starts again from a value the host resets', async () => {
        const mounted = mountNote({ value: { information: { hyperion_courier_note: 'Back door', hyperion_leave_safe: false } } });
        await mounted.element.updateComplete;
        mounted.element.value = null;
        await mounted.element.updateComplete;
        expect(area(mounted.element).value).toBe('');
        expect(mounted.events.of('hyperion-shipping:data')).toHaveLength(0);
    });

    it('cuts a longer restored note at the maximum and falls back to 500 without one', async () => {
        expect(noteMaxLength({})).toBe(500);
        expect(noteMaxLength({ maxLength: '0' })).toBe(500);
        const mounted = mountNote({ value: { information: { hyperion_courier_note: 'x'.repeat(30) } } });
        await mounted.element.updateComplete;
        expect(area(mounted.element).value).toHaveLength(20);
    });

    it('disables its controls while the order is placed', async () => {
        const mounted = mountNote();
        await mounted.element.updateComplete;
        mounted.context.setSnapshot({ isPlacingOrder: true });
        await mounted.element.updateComplete;
        expect(area(mounted.element).disabled).toBe(true);
        expect(checkbox(mounted.element)?.disabled).toBe(true);
        mounted.context.setSnapshot({ isPlacingOrder: false, isSettling: true });
        await mounted.element.updateComplete;
        expect(area(mounted.element).disabled).toBe(false);
    });

    it('reports again when it is connected what the host did not take while it was away, and nothing once the host has it', async () => {
        const mounted = mountNote();
        await mounted.element.updateComplete;
        type(mounted.element, 'Gate 4');
        area(mounted.element).dispatchEvent(new Event('blur'));
        mounted.element.value = { information: { hyperion_courier_note: 'Gate 4', hyperion_leave_safe: false } };
        await mounted.element.updateComplete;
        type(mounted.element, 'Gate 4, ring twice');
        const parent = mounted.element.parentNode!;
        // Reported on the way out, while the host listens to another rate: its value stays.
        mounted.element.remove();
        expect(mounted.events.of('hyperion-shipping:data')).toHaveLength(2);

        parent.appendChild(mounted.element);
        expect(mounted.events.of('hyperion-shipping:data')).toHaveLength(3);
        expect(mounted.events.last('hyperion-shipping:data')?.detail).toEqual({
            information: { hyperion_courier_note: 'Gate 4, ring twice', hyperion_leave_safe: false },
        });
        expect(mounted.events.last('hyperion-shipping:valid')).toBeDefined();

        mounted.element.value = { information: { hyperion_courier_note: 'Gate 4, ring twice', hyperion_leave_safe: false } };
        await mounted.element.updateComplete;
        mounted.element.remove();
        parent.appendChild(mounted.element);
        expect(mounted.events.of('hyperion-shipping:data')).toHaveLength(3);
        expect(area(mounted.element).value).toBe('Gate 4, ring twice');
    });

    it('reports what was typed when it is removed before the pause ends, and never calls rest() or storefront()', async () => {
        vi.useFakeTimers();
        const mounted = mountNote();
        await mounted.element.updateComplete;
        type(mounted.element, 'Leave with neighbor');
        mounted.element.remove();
        expect(mounted.events.last('hyperion-shipping:data')?.detail).toMatchObject({
            information: { hyperion_courier_note: 'Leave with neighbor' },
        });
        expect(mounted.context.calls.rest).toEqual([]);
        expect(mounted.context.calls.storefront).toEqual([]);
        expect(mounted.context.subscriberCount()).toBe(0);
    });
});

describe('<hc-delivery-note> contract', () => {
    runShippingExtensionContract({
        tag: DELIVERY_NOTE_TAG,
        it,
        expect,
        options: {
            options: options(),
            value: { information: { hyperion_courier_note: 'Back door', hyperion_leave_safe: true } },
            interact: (element) => {
                const field = element.querySelector('textarea');
                if (!field) return;
                field.value = 'Gate code 1234';
                field.dispatchEvent(new Event('input', { bubbles: true }));
                field.dispatchEvent(new Event('blur'));
            },
        },
    });
});
