// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../point-search.js';
import type { PointSearch } from '../point-search.js';
import { text } from './fixtures.js';

async function mount(props: Partial<PointSearch> = {}): Promise<{ el: PointSearch; searches: unknown[]; locates: number[] }> {
    const el = document.createElement('hc-point-search');
    Object.assign(el, {
        label: 'Find a pickup point',
        buttonLabel: 'Search',
        locateLabel: 'Use my location',
        allLabel: 'All',
        typesLabel: 'Point type',
        ...props,
    });
    const searches: unknown[] = [];
    const locates: number[] = [];
    el.addEventListener('point-search', (event) => searches.push((event as CustomEvent).detail));
    el.addEventListener('point-locate', () => locates.push(1));
    document.body.appendChild(el);
    await el.updateComplete;
    return { el, searches, locates };
}

function type(el: PointSearch, value: string): void {
    const input = el.querySelector('input')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
});

describe('<hc-point-search>', () => {
    it('labels the search field with the visible label', async () => {
        const { el } = await mount();
        const input = el.querySelector('input')!;
        const label = el.querySelector('label')!;
        expect(label.htmlFor).toBe(input.id);
        expect(text(label)).toBe('Find a pickup point');
        expect(el.querySelector('[role="search"]')).not.toBeNull();
    });

    it('turns autofill off unless the caller names what the field holds', async () => {
        const { el } = await mount();
        const input = el.querySelector('input')!;
        expect(input.getAttribute('autocomplete')).toBe('off');

        el.autocomplete = 'postal-code';
        await el.updateComplete;
        expect(input.getAttribute('autocomplete')).toBe('postal-code');

        el.autocomplete = '';
        await el.updateComplete;
        expect(input.getAttribute('autocomplete')).toBe('off');
    });

    it('takes the autofill token from its attribute', async () => {
        const el = document.createElement('hc-point-search');
        el.setAttribute('autocomplete', 'postal-code');
        document.body.appendChild(el);
        await el.updateComplete;
        expect(el.querySelector('input')!.getAttribute('autocomplete')).toBe('postal-code');
    });

    it('reports a typed term after the pause, from the minimum length only', async () => {
        const { el, searches } = await mount({ debounceMs: 350, minLength: 3 });
        type(el, '20');
        vi.advanceTimersByTime(1000);
        expect(searches).toEqual([]);
        type(el, '201');
        vi.advanceTimersByTime(349);
        expect(searches).toEqual([]);
        type(el, '2012');
        vi.advanceTimersByTime(349);
        expect(searches).toEqual([]);
        vi.advanceTimersByTime(1);
        expect(searches).toEqual([{ term: '2012', type: '' }]);
    });

    it('reports at once on Enter and on the button, whatever the length', async () => {
        const { el, searches } = await mount();
        type(el, ' 20 ');
        el.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        expect(searches).toEqual([{ term: '20', type: '' }]);
        type(el, '20121');
        el.querySelector<HTMLButtonElement>('[data-point-search-submit]')!.click();
        vi.advanceTimersByTime(1000);
        expect(searches).toEqual([{ term: '20', type: '' }, { term: '20121', type: '' }]);
    });

    it('offers the point types as pressed toggles in a labeled group', async () => {
        const { el, searches } = await mount({
            term: '20121',
            pointTypes: [{ code: 'locker', label: 'Lockers' }, { code: 'shop', label: 'Shops' }],
        });
        const group = el.querySelector('[role="group"]')!;
        expect(group.getAttribute('aria-label')).toBe('Point type');
        const buttons = [...group.querySelectorAll<HTMLButtonElement>('button')];
        expect(buttons.map((button) => text(button))).toEqual(['All', 'Lockers', 'Shops']);
        expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
        // The pressed toggle is told by its edge: a native button of the checkout page draws none without a style.
        for (const button of buttons) expect(button.classList.contains('border-solid')).toBe(true);
        expect(buttons[0]!.classList.contains('border-accent')).toBe(true);
        buttons[1]!.click();
        await el.updateComplete;
        expect(searches).toEqual([{ term: '20121', type: 'locker' }]);
        expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
    });

    it('shows the location button only when geolocation is a search mode', async () => {
        const { el, locates } = await mount();
        expect(el.querySelector('[data-point-search-locate]')).toBeNull();
        el.searchBy = ['postcode', 'geolocation'];
        await el.updateComplete;
        el.querySelector<HTMLButtonElement>('[data-point-search-locate]')!.click();
        expect(locates).toEqual([1]);
    });

    it('ties the error to the field', async () => {
        const { el } = await mount({ error: 'Choose a pickup point.' });
        const input = el.querySelector('input')!;
        expect(input.getAttribute('aria-invalid')).toBe('true');
        const message = document.getElementById(input.getAttribute('aria-describedby')!);
        expect(text(message)).toBe('Choose a pickup point.');
        el.focusField();
        expect(document.activeElement).toBe(input);
    });

    it('acts on nothing while disabled', async () => {
        const { el, searches } = await mount({ disabled: true, searchBy: ['postcode', 'geolocation'] });
        expect(el.querySelector('input')!.readOnly).toBe(true);
        expect([...el.querySelectorAll('button')].every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
        el.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        expect(searches).toEqual([]);
    });

    it('drops a pending search when it is removed', async () => {
        const { el, searches } = await mount();
        type(el, '20121');
        el.remove();
        vi.advanceTimersByTime(1000);
        expect(searches).toEqual([]);
    });
});
