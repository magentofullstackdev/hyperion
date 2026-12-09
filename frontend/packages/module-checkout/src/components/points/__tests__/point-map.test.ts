// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetExtensionLoaderForTests, setModuleImporterForTests } from '../../../extension/loader.js';
import type { PickupMapAdapter, PickupMapPoint } from '../../../types/pickup-map.js';
import '../point-map.js';
import { MAP_MOUNT_TIMEOUT_MS, mapPoints, type PointMap } from '../point-map.js';
import { POINTS, text } from './fixtures.js';

const ORIGIN = 'https://shop.example';
const MODULE_URL = `${ORIGIN}/static/frontend/Vendor/theme/en_US/Vendor_Map/js/adapter.js`;

interface FakeAdapter extends PickupMapAdapter {
    readonly mounted: { container: HTMLElement; points: readonly PickupMapPoint[]; locale: string; options: unknown; onSelect: (id: string) => void }[];
    readonly updates: (readonly PickupMapPoint[])[];
    destroyed: number;
}

function fakeAdapter(overrides: Partial<PickupMapAdapter> = {}): FakeAdapter {
    const adapter: FakeAdapter = {
        mounted: [],
        updates: [],
        destroyed: 0,
        mount(container, init) {
            adapter.mounted.push({ container, ...init });
            const marker = document.createElement('button');
            marker.textContent = 'marker';
            container.append(marker);
        },
        update(points) {
            adapter.updates.push(points);
        },
        destroy() {
            adapter.destroyed += 1;
        },
        ...overrides,
    };
    return adapter;
}

let importer: ReturnType<typeof vi.fn<(url: string) => Promise<unknown>>>;

async function mount(props: Partial<PointMap> = {}): Promise<PointMap> {
    const el = document.createElement('hc-point-map');
    Object.assign(el, {
        adapter: { moduleUrl: MODULE_URL, options: { tiles: 'https://tiles.example/{z}/{x}/{y}.png' } },
        points: POINTS,
        selectedId: null,
        locale: 'it_IT',
        showLabel: 'Show map',
        hideLabel: 'Hide map',
        errorText: 'The map could not be loaded.',
        ...props,
    });
    document.body.appendChild(el);
    await el.updateComplete;
    return el;
}

const toggle = (el: PointMap): HTMLButtonElement => el.querySelector<HTMLButtonElement>('[data-point-map-toggle]')!;

async function flush(el: PointMap): Promise<void> {
    for (let i = 0; i < 5; i += 1) {
        await Promise.resolve();
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
    await el.updateComplete;
}

beforeEach(() => {
    resetExtensionLoaderForTests(() => ORIGIN);
    importer = vi.fn<(url: string) => Promise<unknown>>();
    setModuleImporterForTests(importer);
});

afterEach(() => {
    vi.useRealTimers();
    setModuleImporterForTests(null);
    resetExtensionLoaderForTests();
    document.body.innerHTML = '';
});

describe('<hc-point-map>', () => {
    it('renders nothing at all without an adapter module', async () => {
        const none = await mount({ adapter: null });
        const withoutUrl = await mount({ adapter: { moduleUrl: null } });
        expect(none.children).toHaveLength(0);
        expect(withoutUrl.children).toHaveLength(0);
        expect(none.querySelector('button')).toBeNull();
        expect(importer).not.toHaveBeenCalled();
    });

    it('renders one button and imports nothing before its click', async () => {
        const el = await mount();
        expect(el.querySelectorAll('button')).toHaveLength(1);
        expect(text(toggle(el))).toBe('Show map');
        expect(toggle(el).getAttribute('aria-expanded')).toBe('false');
        expect(el.querySelector('[data-point-map-box]')).toBeNull();
        expect(document.head.querySelector('link[rel="preconnect"], link[rel="prefetch"], link[rel="modulepreload"]')).toBeNull();
        await flush(el);
        expect(importer).not.toHaveBeenCalled();
    });

    it('draws its button as a secondary one: an edge and a fill that stand out from the page, never the primary color', async () => {
        const el = await mount();
        const classes = [...toggle(el).classList];
        // A native button of the checkout page has no border style of its own: the edge needs one.
        expect(classes).toEqual(expect.arrayContaining(['border', 'border-solid', 'border-field', 'bg-surface-raised', 'text-brand', 'min-h-11']));
        for (const absent of ['border-subtle', 'bg-surface', 'bg-accent']) expect(classes).not.toContain(absent);
    });

    it('imports the module on click and mounts the adapter in the fixed box, hidden from assistive technology', async () => {
        const adapter = fakeAdapter();
        importer.mockResolvedValue({ default: () => adapter });
        const el = await mount({ selectedId: 'IT1' });
        toggle(el).click();
        await el.updateComplete;
        const box = el.querySelector('[data-point-map-box]')!;
        expect(box.classList.contains('h-80')).toBe(true);
        expect(toggle(el).getAttribute('aria-expanded')).toBe('true');
        expect(toggle(el).getAttribute('aria-controls')).toBe(box.id);
        expect(text(toggle(el))).toBe('Hide map');
        await flush(el);
        expect(importer).toHaveBeenCalledTimes(1);
        expect(importer.mock.calls[0]![0]).toBe(MODULE_URL);
        expect(adapter.mounted).toHaveLength(1);
        const init = adapter.mounted[0]!;
        expect(init.container).toBe(el.querySelector('[data-point-map-canvas]'));
        expect(init.locale).toBe('it_IT');
        expect(init.options).toEqual({ tiles: 'https://tiles.example/{z}/{x}/{y}.png' });
        // Only points with coordinates, the chosen one marked.
        expect(init.points).toEqual([
            { id: 'IT1', name: 'Locker Porta Venezia', lat: 45.4781, lng: 9.2055, selected: true },
            { id: 'IT3', name: POINTS[2]!.name, lat: 45.48, lng: 9.21, selected: false },
        ]);
        const canvas = el.querySelector('[data-point-map-canvas]')!;
        expect(canvas.getAttribute('aria-hidden')).toBe('true');
        expect(canvas.querySelector('button')!.getAttribute('tabindex')).toBe('-1');
    });

    it('leaves an accessible adapter in the tab order and visible to assistive technology', async () => {
        const adapter = fakeAdapter({ accessible: true });
        importer.mockResolvedValue({ default: () => adapter });
        const el = await mount();
        toggle(el).click();
        await flush(el);
        const canvas = el.querySelector('[data-point-map-canvas]')!;
        expect(canvas.hasAttribute('aria-hidden')).toBe(false);
        expect(canvas.querySelector('button')!.hasAttribute('tabindex')).toBe(false);
    });

    it('updates the adapter on every change of points or selection and destroys it on hide and removal', async () => {
        const adapter = fakeAdapter();
        importer.mockResolvedValue({ default: () => adapter });
        const el = await mount();
        toggle(el).click();
        await flush(el);
        el.selectedId = 'IT3';
        await el.updateComplete;
        expect(adapter.updates.at(-1)?.find((p) => p.id === 'IT3')?.selected).toBe(true);
        el.points = POINTS.slice(0, 1);
        await el.updateComplete;
        expect(adapter.updates.at(-1)).toHaveLength(1);
        toggle(el).click();
        await el.updateComplete;
        expect(adapter.destroyed).toBe(1);
        expect(el.querySelector('[data-point-map-box]')).toBeNull();
        toggle(el).click();
        await flush(el);
        expect(adapter.mounted).toHaveLength(2);
        el.remove();
        expect(adapter.destroyed).toBe(2);
    });

    it('reports a point chosen on the map', async () => {
        const adapter = fakeAdapter();
        importer.mockResolvedValue({ default: () => adapter });
        const el = await mount();
        const events: unknown[] = [];
        el.addEventListener('point-select', (event) => events.push((event as CustomEvent).detail));
        toggle(el).click();
        await flush(el);
        adapter.mounted[0]!.onSelect('IT1');
        adapter.mounted[0]!.onSelect('unknown');
        expect(events).toEqual([{ id: 'IT1' }]);
    });

    it.each([
        ['a failed import', () => Promise.reject(new Error('404'))],
        ['a module without a factory', () => Promise.resolve({ default: 42 })],
        ['a mount that throws', () => Promise.resolve({ default: () => fakeAdapter({ mount: () => { throw new Error('boom'); } }) })],
    ])('shows the failure message after %s', async (_name, answer) => {
        const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        importer.mockImplementation(answer);
        const el = await mount();
        // The status line is there, empty, before anything is asked.
        const announcer = el.querySelector('[role="status"]')!;
        expect(announcer).not.toBeNull();
        expect(text(announcer)).toBe('');
        toggle(el).click();
        await flush(el);
        const status = el.querySelector('[data-point-map-status]')!;
        expect(text(status)).toBe('The map could not be loaded.');
        // The failure is announced by the same line, which also describes the button.
        expect(el.querySelector('[role="status"]')).toBe(announcer);
        expect(text(announcer)).toBe('The map could not be loaded.');
        expect(el.querySelectorAll('[role="status"], [role="alert"], [aria-live]')).toHaveLength(1);
        expect(toggle(el).getAttribute('aria-describedby')).toBe(announcer.id);
        // The visible copy in the box is not read a second time.
        expect(status.getAttribute('aria-hidden')).toBe('true');
        expect(errors).toHaveBeenCalled();

        // Hidden and shown again: the line is emptied, and a new failure is news.
        toggle(el).click();
        await flush(el);
        expect(text(announcer)).toBe('');
        toggle(el).click();
        await flush(el);
        expect(el.querySelector('[role="status"]')).toBe(announcer);
        expect(text(announcer)).toBe('The map could not be loaded.');
    });

    it('keeps its status line empty while the map loads fine: the search around it says the results', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        importer.mockResolvedValue({ default: () => fakeAdapter() });
        const el = await mount();
        toggle(el).click();
        await flush(el);
        expect(el.querySelector('[data-point-map-box]')).not.toBeNull();
        expect(el.querySelectorAll('[role="status"], [role="alert"], [aria-live]')).toHaveLength(1);
        expect(text(el.querySelector('[role="status"]'))).toBe('');
        expect(toggle(el).hasAttribute('aria-describedby')).toBe(false);
    });

    it('gives up on a mount that does not settle in time', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const adapter = fakeAdapter({ mount: () => new Promise<void>(() => undefined) });
        importer.mockResolvedValue({ default: () => adapter });
        const el = await mount();
        vi.useFakeTimers();
        toggle(el).click();
        for (let i = 0; i < 10; i += 1) await Promise.resolve();
        await vi.advanceTimersByTimeAsync(MAP_MOUNT_TIMEOUT_MS);
        await el.updateComplete;
        expect(text(el.querySelector('[data-point-map-status]'))).toBe('The map could not be loaded.');
        expect(adapter.destroyed).toBe(1);
    });

    it('refuses a module of another origin', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const el = await mount({ adapter: { moduleUrl: 'https://cdn.elsewhere.example/adapter.js' } });
        toggle(el).click();
        await flush(el);
        expect(importer).not.toHaveBeenCalled();
        expect(text(el.querySelector('[data-point-map-status]'))).toBe('The map could not be loaded.');
    });
});

describe('mapPoints', () => {
    it('passes only points with numeric coordinates', () => {
        const points = [
            ...POINTS,
            { ...POINTS[0]!, id: 'bad', lat: Number.NaN, lng: 9 },
            { ...POINTS[0]!, id: 'text', lat: '45' as unknown as number, lng: 9 },
        ];
        expect(mapPoints(points, null).map((p) => p.id)).toEqual(['IT1', 'IT3']);
    });
});
