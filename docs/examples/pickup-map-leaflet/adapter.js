// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * A pickup map adapter for the Hyperion checkout, drawn with Leaflet.
 *
 * The checkout imports this module only when the shopper presses "Show
 * map", calls its default export (a factory) and mounts the adapter in a
 * box of fixed height. Only then does the adapter load Leaflet and ask for
 * tiles, from the URLs the merchant set in `options`:
 *
 *   scriptUrl            Leaflet's script (`leaflet.js`)                 required
 *   stylesheetUrl        Leaflet's stylesheet (`leaflet.css`)            required
 *   scriptIntegrity      Subresource Integrity hash of the script       optional
 *   stylesheetIntegrity  Subresource Integrity hash of the stylesheet   optional
 *   tileUrl              tile template (`https://.../{z}/{x}/{y}.png`)   required
 *   attribution          the attribution the tile provider requires     required by most providers
 *   maxZoom              19 by default
 *   color                the stroke and fill of a point, `#2563eb`
 *   selectedColor        the chosen point, `#b91c1c`
 *
 * The attribution is HTML from the merchant's own configuration (Leaflet
 * prints it as HTML). Point names come from a carrier's endpoint and are
 * untrusted: they are only ever set as text.
 *
 * The map is an addition to the list of points, which stays the accessible
 * control: the adapter does not declare itself `accessible`, so the
 * checkout keeps its box away from assistive technology and its markers
 * out of the tab order.
 */

/** @type {Map<string, Promise<void>>} */
const loads = new Map();

/**
 * Load a script or a stylesheet once per URL; a failed load is forgotten so
 * a later attempt can succeed.
 *
 * @param {'script' | 'style'} kind
 * @param {string} url
 * @param {string | undefined} integrity
 * @returns {Promise<void>}
 */
function load(kind, url, integrity) {
    const key = `${kind}:${url}`;
    const running = loads.get(key);
    if (running) return running;
    const promise = new Promise((resolve, reject) => {
        const node = kind === 'script' ? document.createElement('script') : document.createElement('link');
        if (node instanceof HTMLScriptElement) {
            node.src = url;
            node.async = true;
        } else {
            node.rel = 'stylesheet';
            node.href = url;
        }
        if (integrity) {
            node.integrity = integrity;
            node.crossOrigin = 'anonymous';
        }
        node.addEventListener('load', () => resolve(undefined), { once: true });
        node.addEventListener('error', () => {
            loads.delete(key);
            node.remove();
            reject(new Error(`could not load ${url}`));
        }, { once: true });
        document.head.append(node);
    });
    loads.set(key, promise);
    return promise;
}

/**
 * @param {Readonly<Record<string, unknown>>} options
 * @param {string} name
 * @returns {string}
 */
function required(options, name) {
    const value = options[name];
    if (typeof value !== 'string' || value.trim() === '') throw new Error(`the Leaflet map adapter needs the "${name}" option`);
    return value;
}

/**
 * @param {Readonly<Record<string, unknown>>} options
 * @param {string} name
 * @param {string} fallback
 * @returns {string}
 */
function optional(options, name, fallback) {
    const value = options[name];
    return typeof value === 'string' && value.trim() !== '' ? value : fallback;
}

/**
 * @typedef {{ id: string; name: string; lat: number; lng: number; selected: boolean }} MapPoint
 */

class LeafletPickupMap {
    constructor() {
        /** @type {any} */
        this.map = null;
        /** @type {any} */
        this.layer = null;
        /** @type {(id: string) => void} */
        this.onSelect = () => undefined;
        this.color = '#2563eb';
        this.selectedColor = '#b91c1c';
        this.destroyed = false;
    }

    /**
     * @param {HTMLElement} container
     * @param {{ points: readonly MapPoint[]; locale: string; options: Readonly<Record<string, unknown>>; onSelect: (id: string) => void }} init
     */
    async mount(container, init) {
        const options = init.options ?? {};
        const scriptUrl = required(options, 'scriptUrl');
        const stylesheetUrl = required(options, 'stylesheetUrl');
        const tileUrl = required(options, 'tileUrl');
        this.color = optional(options, 'color', this.color);
        this.selectedColor = optional(options, 'selectedColor', this.selectedColor);
        this.onSelect = init.onSelect;

        await Promise.all([
            load('style', stylesheetUrl, typeof options.stylesheetIntegrity === 'string' ? options.stylesheetIntegrity : undefined),
            load('script', scriptUrl, typeof options.scriptIntegrity === 'string' ? options.scriptIntegrity : undefined),
        ]);
        if (this.destroyed) return;
        const L = /** @type {any} */ (window).L;
        if (!L || typeof L.map !== 'function') throw new Error('Leaflet did not define window.L');

        const maxZoom = typeof options.maxZoom === 'number' ? options.maxZoom : 19;
        this.map = L.map(container, { scrollWheelZoom: false, keyboard: false });
        L.tileLayer(tileUrl, {
            maxZoom,
            attribution: optional(options, 'attribution', ''),
        }).addTo(this.map);
        this.layer = L.layerGroup().addTo(this.map);
        this.update(init.points, true);
    }

    /**
     * @param {readonly MapPoint[]} points
     * @param {boolean} [fit]
     */
    update(points, fit = false) {
        const L = /** @type {any} */ (window).L;
        if (!this.map || !this.layer || !L) return;
        this.layer.clearLayers();
        /** @type {[number, number][]} */
        const bounds = [];
        let selected = null;
        for (const point of points) {
            const marker = L.circleMarker([point.lat, point.lng], {
                radius: point.selected ? 10 : 7,
                color: point.selected ? this.selectedColor : this.color,
                fillColor: point.selected ? this.selectedColor : this.color,
                fillOpacity: point.selected ? 0.9 : 0.6,
                weight: 2,
            });
            // The name is text: a DOM node, never an HTML string.
            const label = document.createElement('span');
            label.textContent = point.name;
            marker.bindTooltip(label);
            marker.on('click', () => this.onSelect(point.id));
            marker.addTo(this.layer);
            bounds.push([point.lat, point.lng]);
            if (point.selected) selected = point;
        }
        if (selected) {
            this.map.setView([selected.lat, selected.lng], Math.max(this.map.getZoom() || 0, 15));
        } else if (fit && bounds.length > 0) {
            this.map.fitBounds(bounds, { padding: [24, 24], maxZoom: 16 });
        } else if (fit) {
            this.map.setView([0, 0], 2);
        }
    }

    destroy() {
        this.destroyed = true;
        if (this.map) this.map.remove();
        this.map = null;
        this.layer = null;
    }
}

/** The factory the checkout calls. */
export default function createLeafletPickupMap() {
    return new LeafletPickupMap();
}
