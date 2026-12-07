// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// A fake map adapter of the pickup points kit, registered in
// Magentofullstackdev\HyperionCheckout\Model\Shipping\MapAdapterPool as
// `hyperion_sample_map`. Plain DOM: no import, no script, no stylesheet, no
// tile and no request of any kind. It draws the points the kit passes as
// buttons placed by their coordinates inside the box the kit gives it.
//
// - The default export is the factory the kit calls: `() => PickupMapAdapter`.
// - `mount(container, init)`: one root `[data-sample-map]` in the container,
//   `data-sample-map-title` carrying `init.options.title` (the options the
//   server resolved), `data-sample-map-locale` carrying `init.locale`.
// - One marker per point: `button[data-sample-map-marker="<point id>"]`, its
//   accessible name is the point's name (an attribute value, never parsed as
//   markup), its text the position in the list; the chosen point carries
//   `data-sample-map-selected` and `aria-pressed="true"`.
// - A marker click reports the point with `init.onSelect(id)`; the kit then
//   selects it in the list as if its Select button had been pressed.
// - `update(points)` draws the markers again; `destroy()` removes the root.
// - `accessible` is false: the kit hides the box from assistive technology
//   and keeps the markers out of the tab order; the list stays the control.

const PADDING = 8; // percent of the box kept free on each side

function placeOf(points) {
    const lats = points.map((point) => point.lat);
    const lngs = points.map((point) => point.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const span = (min, max, value) => (max - min === 0 ? 50 : ((value - min) / (max - min)) * (100 - 2 * PADDING) + PADDING);
    return (point) => ({ left: span(minLng, maxLng, point.lng), top: 100 - span(minLat, maxLat, point.lat) });
}

function marker(point, index, place, onSelect) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('data-sample-map-marker', point.id);
    button.setAttribute('aria-label', point.name);
    button.setAttribute('aria-pressed', point.selected ? 'true' : 'false');
    if (point.selected) button.setAttribute('data-sample-map-selected', '');
    button.textContent = String(index + 1);
    const { left, top } = place(point);
    Object.assign(button.style, {
        position: 'absolute',
        left: `${left}%`,
        top: `${top}%`,
        transform: 'translate(-50%, -50%)',
        minWidth: '2rem',
        minHeight: '2rem',
        borderRadius: '9999px',
        border: '2px solid #ffffff',
        background: point.selected ? '#1d4ed8' : '#374151',
        color: '#ffffff',
        font: '600 0.875rem/1 sans-serif',
        cursor: 'pointer',
    });
    button.addEventListener('click', () => onSelect(point.id));
    return button;
}

export default function createSampleMap() {
    let root = null;
    let onSelect = () => {};

    function draw(points) {
        if (root === null) return;
        const list = Array.isArray(points) ? points : [];
        const place = placeOf(list.length > 0 ? list : [{ lat: 0, lng: 0 }]);
        root.replaceChildren(...list.map((point, index) => marker(point, index, place, onSelect)));
        root.setAttribute('data-sample-map-count', String(list.length));
    }

    return {
        accessible: false,
        mount(container, init) {
            root = document.createElement('div');
            root.setAttribute('data-sample-map', '');
            const title = init?.options?.title;
            if (typeof title === 'string') root.setAttribute('data-sample-map-title', title);
            root.setAttribute('data-sample-map-locale', String(init?.locale ?? ''));
            Object.assign(root.style, {
                position: 'absolute',
                inset: '0',
                overflow: 'hidden',
                background: 'repeating-linear-gradient(45deg, #eef2f7 0 12px, #e2e8f0 12px 24px)',
            });
            onSelect = typeof init?.onSelect === 'function' ? init.onSelect : () => {};
            container.append(root);
            draw(init?.points);
        },
        update(points) {
            draw(points);
        },
        destroy() {
            root?.remove();
            root = null;
            onSelect = () => {};
        },
    };
}
