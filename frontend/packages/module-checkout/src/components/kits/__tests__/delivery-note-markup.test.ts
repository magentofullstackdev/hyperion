// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ShippingExtensionValue } from '../../../../extension-api.js';
import {
    createMockShippingContext,
    mountShippingElement,
    runShippingExtensionContract,
} from '../../../../testing/index.js';
import {
    DELIVERY_NOTE_TAG,
    DeliveryNoteKit,
    NOTE_DEBOUNCE_MS,
    NOTE_MARKUP_MESSAGE,
    NOTE_MARKUP_PATTERN,
    noteHasMarkup,
} from '../delivery-note.js';

/** Notes and whether the delivery options validator of the server refuses them for their markup. */
const NOTE_MARKUP_SAMPLES: ReadonlyArray<readonly [string, boolean]> = [
    ['Ring twice, the bell is broken', false],
    ['a < b', false],
    ['2 > 1', false],
    ['a < b and c > d', true],
    ['<b>x</b>', true],
    ['<br>', true],
    ['< script', true],
    ['</style', true],
    ['<SCRIPT src=x', true],
    ['<scripts are not tags', false],
    ['\u{1F4E6} Leave it at the door \u{1F6AA}', false],
    ['Gate 4\nSecond floor\nRing twice', false],
    ['Gate 4\n<b\n>Second floor', true],
    ['   ', false],
    // The server strips the control characters before it looks for markup.
    ['<scr\u0001ipt', true],
    ['<b\u0000>x', true],
    ['Hello <\tscript', true],
    ['Hello <scr\tipt', false],
];

const SENTENCE = 'Il campo non accetta tag HTML.';

function mountNote(init: { value?: ShippingExtensionValue | null; phrases?: Record<string, string> } = {}) {
    return mountShippingElement<DeliveryNoteKit>(DELIVERY_NOTE_TAG, {
        context: createMockShippingContext({ phrases: init.phrases ?? {} }),
        options: { maxLength: 200, label: null, leaveSafe: true },
        value: init.value ?? null,
    });
}

function area(el: HTMLElement): HTMLTextAreaElement {
    return el.querySelector('textarea')!;
}

function errorLine(el: HTMLElement): HTMLElement | null {
    return el.querySelector('[data-delivery-note-error]');
}

function type(el: HTMLElement, text: string): void {
    const field = area(el);
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
}

function blur(el: HTMLElement): void {
    area(el).dispatchEvent(new Event('blur'));
}

function notesReported(events: { of(type: string): Array<{ detail: unknown }> }): string[] {
    return events.of('hyperion-shipping:data').map(
        (entry) => (entry.detail as { information: { hyperion_courier_note: string } }).information.hyperion_courier_note,
    );
}

afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
});

describe('the markup rule of the courier note', () => {
    it('is the pattern of the server validator', () => {
        expect(NOTE_MARKUP_PATTERN.source).toBe('<[^>]*>|<\\s*\\/?\\s*(script|style)\\b');
        expect(NOTE_MARKUP_PATTERN.flags).toBe('iu');
    });

    for (const [note, refused] of NOTE_MARKUP_SAMPLES) {
        it(`${refused ? 'refuses' : 'accepts'} ${JSON.stringify(note)}`, () => {
            expect(noteHasMarkup(note)).toBe(refused);
            // The pattern keeps no state between calls.
            expect(noteHasMarkup(note)).toBe(refused);
        });
    }
});

describe('<hc-delivery-note> with markup in the note', () => {
    it('draws no error line and marks the field valid while the note is clean', async () => {
        const mounted = mountNote({ value: { information: { hyperion_courier_note: '2 > 1, a < b' } } });
        await mounted.element.updateComplete;
        expect(errorLine(mounted.element)).toBeNull();
        expect(area(mounted.element).getAttribute('aria-invalid')).toBe('false');
        expect(area(mounted.element).getAttribute('aria-describedby')).toBe(
            mounted.element.querySelector('[data-delivery-note-count]')?.id,
        );
        expect(mounted.events.all.map((entry) => entry.type)).toEqual(['hyperion-shipping:valid']);
    });

    it('shows the error when the pause after the last keystroke ends, not on a key press, and leaves the focus where it is', async () => {
        vi.useFakeTimers();
        const mounted = mountNote();
        await mounted.element.updateComplete;
        area(mounted.element).focus();
        type(mounted.element, '<b');
        vi.advanceTimersByTime(NOTE_DEBOUNCE_MS - 1);
        type(mounted.element, '<b>ring twice</b>');
        await mounted.element.updateComplete;
        expect(errorLine(mounted.element)).toBeNull();
        expect(area(mounted.element).getAttribute('aria-invalid')).toBe('false');
        expect(mounted.events.of('hyperion-shipping:invalid')).toHaveLength(0);

        vi.advanceTimersByTime(NOTE_DEBOUNCE_MS);
        await mounted.element.updateComplete;
        expect(errorLine(mounted.element)?.textContent?.trim()).toBe(NOTE_MARKUP_MESSAGE);
        expect(area(mounted.element).getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement).toBe(area(mounted.element));
        expect(mounted.events.all.map((entry) => [entry.type, entry.detail])).toEqual([
            ['hyperion-shipping:valid', {}],
            ['hyperion-shipping:invalid', { message: NOTE_MARKUP_MESSAGE }],
        ]);
    });

    it('ties the error line and the characters left to the field, the error first', async () => {
        const mounted = mountNote();
        await mounted.element.updateComplete;
        type(mounted.element, 'Gate <4>');
        blur(mounted.element);
        await mounted.element.updateComplete;
        const ids = (area(mounted.element).getAttribute('aria-describedby') ?? '').split(' ');
        expect(ids).toHaveLength(2);
        expect(mounted.element.querySelector(`#${ids[0]}`)).toBe(errorLine(mounted.element));
        expect(mounted.element.querySelector(`#${ids[1]}`)).toBe(mounted.element.querySelector('[data-delivery-note-count]'));
        expect(errorLine(mounted.element)?.classList.contains('hc-error')).toBe(true);
    });

    it('reports the sentence through the phrases of the context', async () => {
        const mounted = mountNote({ phrases: { [NOTE_MARKUP_MESSAGE]: SENTENCE } });
        await mounted.element.updateComplete;
        type(mounted.element, '<br>');
        blur(mounted.element);
        await mounted.element.updateComplete;
        expect(errorLine(mounted.element)?.textContent?.trim()).toBe(SENTENCE);
        expect(mounted.events.last('hyperion-shipping:invalid')?.detail).toEqual({ message: SENTENCE });
    });

    it('never reports a note with markup: the note reported last stays the one the host has', async () => {
        const mounted = mountNote();
        await mounted.element.updateComplete;
        type(mounted.element, 'Gate 4');
        blur(mounted.element);
        type(mounted.element, 'Gate 4 < script');
        blur(mounted.element);
        const box = mounted.element.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
        box.checked = true;
        box.dispatchEvent(new Event('change', { bubbles: true }));
        mounted.element.remove();
        expect(notesReported(mounted.events)).toEqual(['Gate 4']);
        for (const note of notesReported(mounted.events)) expect(noteHasMarkup(note)).toBe(false);
        expect(mounted.events.of('hyperion-shipping:invalid')).toHaveLength(1);
    });

    it('reports the clean note and valid once the markup is gone, and drops the error line', async () => {
        const mounted = mountNote();
        await mounted.element.updateComplete;
        type(mounted.element, '<b>Ring twice</b>');
        blur(mounted.element);
        await mounted.element.updateComplete;
        type(mounted.element, 'Ring twice');
        blur(mounted.element);
        await mounted.element.updateComplete;
        expect(errorLine(mounted.element)).toBeNull();
        expect(area(mounted.element).getAttribute('aria-invalid')).toBe('false');
        expect(area(mounted.element).getAttribute('aria-describedby')).toBe(
            mounted.element.querySelector('[data-delivery-note-count]')?.id,
        );
        expect(mounted.events.all.map((entry) => [entry.type, entry.detail])).toEqual([
            ['hyperion-shipping:valid', {}],
            ['hyperion-shipping:invalid', { message: NOTE_MARKUP_MESSAGE }],
            ['hyperion-shipping:data', { information: { hyperion_courier_note: 'Ring twice', hyperion_leave_safe: false } }],
            ['hyperion-shipping:valid', {}],
        ]);
    });

    it('reports only valid when the shopper goes back to the note reported last', async () => {
        const mounted = mountNote({ value: { information: { hyperion_courier_note: 'Back door' } } });
        await mounted.element.updateComplete;
        type(mounted.element, 'Back door <i>');
        blur(mounted.element);
        type(mounted.element, 'Back door');
        blur(mounted.element);
        expect(mounted.events.all.map((entry) => entry.type)).toEqual([
            'hyperion-shipping:valid',
            'hyperion-shipping:invalid',
            'hyperion-shipping:valid',
        ]);
    });

    it('holds the order in validate(): false, the error shown and the focus on the text area', async () => {
        vi.useFakeTimers();
        const mounted = mountNote();
        await mounted.element.updateComplete;
        const elsewhere = document.createElement('button');
        document.body.appendChild(elsewhere);
        type(mounted.element, 'Leave it <here>');
        elsewhere.focus();
        expect(await mounted.element.validate()).toBe(false);
        expect(document.activeElement).toBe(area(mounted.element));
        expect(errorLine(mounted.element)?.textContent?.trim()).toBe(NOTE_MARKUP_MESSAGE);
        expect(area(mounted.element).getAttribute('aria-invalid')).toBe('true');
        expect(mounted.events.last('hyperion-shipping:invalid')?.detail).toEqual({ message: NOTE_MARKUP_MESSAGE });
        expect(mounted.events.of('hyperion-shipping:data')).toHaveLength(0);
        // The pause that was running reports nothing more.
        vi.advanceTimersByTime(NOTE_DEBOUNCE_MS);
        expect(mounted.events.of('hyperion-shipping:invalid')).toHaveLength(1);
    });

    it('answers true in validate() for a clean note without moving the focus', async () => {
        const mounted = mountNote();
        await mounted.element.updateComplete;
        const elsewhere = document.createElement('button');
        document.body.appendChild(elsewhere);
        type(mounted.element, 'a < b');
        elsewhere.focus();
        expect(await mounted.element.validate()).toBe(true);
        expect(document.activeElement).toBe(elsewhere);
        expect(notesReported(mounted.events)).toEqual(['a < b']);
    });

    it('shows the error at mount and reports invalid for a restored draft with markup', async () => {
        const mounted = mountNote({ value: { information: { hyperion_courier_note: '<b>Back door</b>' } } });
        await mounted.element.updateComplete;
        expect(area(mounted.element).value).toBe('<b>Back door</b>');
        expect(errorLine(mounted.element)?.textContent?.trim()).toBe(NOTE_MARKUP_MESSAGE);
        expect(area(mounted.element).getAttribute('aria-invalid')).toBe('true');
        expect(mounted.events.all.map((entry) => [entry.type, entry.detail])).toEqual([
            ['hyperion-shipping:invalid', { message: NOTE_MARKUP_MESSAGE }],
        ]);
        expect(await mounted.element.validate()).toBe(false);
    });

    it('reports invalid again when it is connected again with markup in the text area', async () => {
        const mounted = mountNote();
        await mounted.element.updateComplete;
        type(mounted.element, '<br>');
        const parent = mounted.element.parentNode!;
        mounted.element.remove();
        parent.appendChild(mounted.element);
        expect(mounted.events.all.map((entry) => entry.type)).toEqual([
            'hyperion-shipping:valid',
            'hyperion-shipping:invalid',
            'hyperion-shipping:invalid',
        ]);
        expect(mounted.events.of('hyperion-shipping:data')).toHaveLength(0);
    });
});

describe('<hc-delivery-note> contract, through a note with markup and its fix', () => {
    runShippingExtensionContract({
        tag: DELIVERY_NOTE_TAG,
        it,
        expect,
        options: {
            options: { maxLength: 200, label: null, leaveSafe: false },
            interact: (element) => {
                const field = element.querySelector('textarea');
                if (!field) return;
                for (const note of ['<b>Gate code</b>', 'Gate code 1234']) {
                    field.value = note;
                    field.dispatchEvent(new Event('input', { bubbles: true }));
                    field.dispatchEvent(new Event('blur'));
                }
            },
        },
    });
});
