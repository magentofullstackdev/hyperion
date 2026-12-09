// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, describe, expect, it } from 'vitest';

import '../point-list.js';
import type { PointList } from '../point-list.js';
import { HOSTILE_NAME, HOURS_LABELS, POINTS, labelledName, text } from './fixtures.js';

async function mount(props: Partial<PointList> = {}): Promise<PointList> {
    const el = document.createElement('hc-point-list');
    Object.assign(el, {
        points: POINTS,
        status: 'ready',
        statusText: 'Pickup points found: 3',
        selectLabel: 'Select',
        label: 'Pickup points',
        hoursLabels: HOURS_LABELS,
        now: new Date(2024, 0, 1, 10, 0),
        ...props,
    });
    document.body.appendChild(el);
    await el.updateComplete;
    return el;
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('<hc-point-list>', () => {
    it('names every Select button after its point and tells the chosen one', async () => {
        const el = await mount({ selectedId: 'IT1' });
        const buttons = [...el.querySelectorAll('[data-point-select]')];
        expect(buttons).toHaveLength(3);
        expect(labelledName(buttons[0]!)).toBe('Select Locker Porta Venezia');
        expect(buttons[0]!.getAttribute('aria-pressed')).toBe('true');
        expect(buttons[2]!.getAttribute('aria-pressed')).toBe('false');
        expect(el.querySelector('ul')!.getAttribute('aria-labelledby')).toBe(el.querySelector('h4')!.id);
    });

    it('draws Select as a button: an edge and a fill for a point to choose, the accent fill for the chosen one', async () => {
        const el = await mount({ selectedId: POINTS[1]!.id });
        const buttons = [...el.querySelectorAll<HTMLButtonElement>('[data-point-select]')];
        for (const button of buttons) expect(button.classList.contains('border-solid')).toBe(true);
        expect([...buttons[0]!.classList]).toEqual(expect.arrayContaining(['border-field', 'bg-surface-raised']));
        expect([...buttons[1]!.classList]).toEqual(expect.arrayContaining(['border-accent', 'bg-accent']));
        expect(buttons[0]!.classList.contains('border-subtle')).toBe(false);
    });

    it('lists an unavailable point with its reason and a disabled button', async () => {
        const el = await mount();
        const item = el.querySelector('[data-point-id="IT2"]')!;
        const button = item.querySelector<HTMLButtonElement>('[data-point-select]')!;
        expect(button.disabled).toBe(true);
        expect(text(item.querySelector('[data-point-unavailable]'))).toBe('Full today');
        expect(button.getAttribute('aria-describedby')).toContain(item.querySelector('[data-point-unavailable]')!.id);
        const events: string[] = [];
        el.addEventListener('point-select', (event) => events.push((event as CustomEvent<{ id: string }>).detail.id));
        button.click();
        expect(events).toEqual([]);
    });

    it('reports point-select with the id of the pressed point', async () => {
        const el = await mount();
        const events: unknown[] = [];
        el.addEventListener('point-select', (event) => events.push((event as CustomEvent).detail));
        el.querySelector<HTMLButtonElement>('[data-point-id="IT1"] [data-point-select]')!.click();
        expect(events).toEqual([{ id: 'IT1' }]);
    });

    it('keeps one status line in every state', async () => {
        const el = await mount({ status: 'loading', statusText: 'Searching...', points: [] });
        const status = () => el.querySelectorAll('[role="status"]');
        expect(status()).toHaveLength(1);
        expect(text(status()[0])).toBe('Searching...');
        for (const [state, message] of [['ready', 'Pickup points found: 3'], ['empty', 'No pickup point matches your search.'], ['error', 'We could not load the pickup points. Try again.']] as const) {
            el.status = state;
            el.statusText = message;
            el.points = state === 'ready' ? POINTS : [];
            await el.updateComplete;
            expect(status()).toHaveLength(1);
            expect(text(status()[0])).toBe(message);
            expect(el.querySelectorAll('[aria-live]')).toHaveLength(0);
        }
    });

    it('renders a hostile name as text', async () => {
        const el = await mount();
        expect(el.querySelector('img')).toBeNull();
        expect(text(el.querySelector('[data-point-id="IT3"] [data-point-name]'))).toBe(HOSTILE_NAME);
        expect((window as unknown as { __pointXss?: number }).__pointXss).toBeUndefined();
    });

    it('shows the distance and the opening state of the moment', async () => {
        const el = await mount();
        const first = el.querySelector('[data-point-id="IT1"]')!;
        expect(text(first.querySelector('[data-point-distance]'))).toBe('850 m');
        expect(text(first.querySelector('[data-point-hours]'))).toBe('Open now · Closes at 20:00');
    });

    it('prints the lines of the chosen point in the secondary color on its tint, the others stay muted', async () => {
        const el = await mount({ selectedId: 'IT1' });
        const chosen = el.querySelector('[data-point-id="IT1"]')!;
        expect(chosen.className).toContain('bg-accent/5');
        expect(chosen.querySelectorAll('.text-muted')).toHaveLength(0);
        expect(chosen.querySelector('[data-point-distance]')!.classList.contains('text-brand')).toBe(true);
        expect(chosen.querySelector('[data-point-hours]')!.classList.contains('text-brand')).toBe(true);
        expect(el.querySelector('[data-point-id="IT3"]')!.querySelectorAll('.text-muted').length).toBeGreaterThan(0);
    });

    it('makes no button act while disabled', async () => {
        const el = await mount({ disabled: true });
        const buttons = [...el.querySelectorAll<HTMLButtonElement>('[data-point-select]')];
        expect(buttons.every((button) => button.disabled)).toBe(true);
    });

    it('focuses the Select button of a point', async () => {
        const el = await mount();
        expect(el.focusPoint('IT1')).toBe(true);
        expect(document.activeElement).toBe(el.querySelector('[data-point-id="IT1"] [data-point-select]'));
        expect(el.focusPoint('IT2')).toBe(false);
    });
});
