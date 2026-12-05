// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// PageBuilder storefront behavior: tabs, hover overlay color, maps.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { initPageBuilder } from '../pagebuilder.js';

const TABS = `
    <div data-content-type="tabs" data-active-tab="1" class="tab-align-left">
        <ul class="tabs-navigation" data-element="navigation">
            <li role="tab" class="tab-header" data-element="headers"><a href="#T1" class="tab-title"><span>One</span></a></li>
            <li role="tab" class="tab-header" data-element="headers"><a href="#T2" class="tab-title"><span>Two</span></a></li>
            <li role="tab" class="tab-header" data-element="headers"><a href="#T3" class="tab-title"><span>Three</span></a></li>
        </ul>
        <div class="tabs-content" data-element="content">
            <div data-content-type="tab-item" id="T1">one</div>
            <div data-content-type="tab-item" id="T2">two</div>
            <div data-content-type="tab-item" id="T3">three</div>
        </div>
    </div>`;

function observerStub() {
    const instances = [];
    globalThis.IntersectionObserver = class {
        constructor(callback) {
            this.callback = callback;
            instances.push(this);
        }
        observe() {}
        disconnect() {}
    };
    return instances;
}

describe('pagebuilder tabs', () => {
    beforeEach(() => {
        document.body.innerHTML = TABS;
        window.location.hash = '';
        initPageBuilder();
    });

    const headers = () => [...document.querySelectorAll('.tab-header')];
    const tabs = () => headers().map((header) => header.querySelector('a'));
    const hiddenPanels = () => [...document.querySelectorAll('[data-content-type="tab-item"]')].map((p) => p.hidden);

    test('opens the tab configured in data-active-tab', () => {
        expect(hiddenPanels()).toEqual([true, false, true]);
        expect(tabs().map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false']);
    });

    test('wires the ARIA relationships', () => {
        const panel = document.getElementById('T2');
        expect(tabs()[1].getAttribute('aria-controls')).toBe('T2');
        expect(panel.getAttribute('role')).toBe('tabpanel');
        expect(panel.getAttribute('aria-labelledby')).toBe(tabs()[1].id);
    });

    test('click and arrow keys switch tabs', () => {
        tabs()[2].click();
        expect(hiddenPanels()).toEqual([true, true, false]);
        tabs()[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        expect(hiddenPanels()).toEqual([false, true, true]);
        expect(tabs()[0].getAttribute('tabindex')).toBe('0');
        expect(document.activeElement).toBe(tabs()[0]);
    });

    test('the tab role, its state and the roving tabindex sit on the inner link, the list item is presentation', () => {
        const navigation = document.querySelector('[data-element="navigation"]');
        expect(navigation.getAttribute('role')).toBe('tablist');
        expect(headers().every((h) => h.getAttribute('role') === 'presentation')).toBe(true);
        expect(headers().some((h) => h.hasAttribute('aria-selected') || h.hasAttribute('tabindex') || h.hasAttribute('aria-controls'))).toBe(false);
        expect(tabs().every((t) => t.getAttribute('role') === 'tab')).toBe(true);
        expect(tabs().map((t) => t.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
        // Home and End reach the ends, the panel stays labeled by its tab.
        tabs()[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
        expect(document.activeElement).toBe(tabs()[2]);
        expect(tabs()[2].getAttribute('aria-selected')).toBe('true');
        tabs()[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
        expect(document.activeElement).toBe(tabs()[0]);
        expect(document.getElementById('T1').getAttribute('aria-labelledby')).toBe(tabs()[0].id);
    });

    test('running again does not double-bind', () => {
        initPageBuilder();
        tabs()[0].click();
        expect(hiddenPanels()).toEqual([false, true, true]);
    });
});

describe('pagebuilder location hash', () => {
    test('a malformed hash opens the configured tab instead of throwing', () => {
        document.body.innerHTML = TABS;
        window.location.hash = '#%E0%A4%A';
        expect(() => initPageBuilder()).not.toThrow();
        const hidden = [...document.querySelectorAll('[data-content-type="tab-item"]')].map((p) => p.hidden);
        expect(hidden).toEqual([true, false, true]);
        window.location.hash = '';
    });

    test('a hash naming a panel opens that tab', () => {
        document.body.innerHTML = TABS;
        window.location.hash = '#T3';
        initPageBuilder();
        expect(document.getElementById('T3').hidden).toBe(false);
        window.location.hash = '';
    });
});

describe('pagebuilder initializers', () => {
    test('an element that fails to initialize leaves the elements after it working', () => {
        observerStub();
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const matchMedia = window.matchMedia;
        window.matchMedia = () => { throw new Error('unavailable'); };
        // Video backgrounds initialize before maps: the video fails, the map still runs.
        document.body.innerHTML = '<div data-background-type="video" data-video-src="https://example.test/v.mp4"></div>'
            + '<div data-content-type="map" data-locations="[]"></div>';
        try {
            expect(() => initPageBuilder()).not.toThrow();
        } finally {
            window.matchMedia = matchMedia;
        }
        expect(document.querySelector('[data-content-type="map"]').style.display).toBe('none');
        expect(error).toHaveBeenCalled();
        error.mockRestore();
    });
});

describe('pagebuilder hover overlay', () => {
    test('exposes data-overlay-color as a custom property', () => {
        document.body.innerHTML = '<div class="pagebuilder-overlay" data-overlay-color="rgba(0, 0, 0, 0.5)"></div>'
            + '<div class="pagebuilder-overlay" data-overlay-color=""></div>';
        initPageBuilder();
        const [colored, empty] = document.querySelectorAll('.pagebuilder-overlay');
        expect(colored.style.getPropertyValue('--pb-overlay')).toBe('rgba(0, 0, 0, 0.5)');
        expect(empty.style.getPropertyValue('--pb-overlay')).toBe('');
    });
});

describe('pagebuilder map', () => {
    const LOCATIONS = JSON.stringify([{ location_name: 'HQ', position: { latitude: '45.07', longitude: '7.68' } }]);

    test('a map without locations is hidden', () => {
        observerStub();
        document.body.innerHTML = '<div data-content-type="map" data-locations="[]"></div>';
        initPageBuilder();
        expect(document.querySelector('[data-content-type="map"]').style.display).toBe('none');
    });

    test('without an API key the visible map falls back to a keyless embed, and only once visible', () => {
        const observers = observerStub();
        document.body.innerHTML = '<div data-content-type="map"></div>';
        const map = document.querySelector('[data-content-type="map"]');
        map.dataset.locations = LOCATIONS;
        const append = vi.spyOn(document.head, 'append');
        initPageBuilder();
        expect(map.querySelector('iframe')).toBeNull();
        observers[0].callback([{ isIntersecting: true }]);
        expect(map.querySelector('iframe').src).toContain('q=45.07,7.68');
        expect(append).not.toHaveBeenCalled();
    });

    test('the embedded map frame takes its title from the location, else from the translated label', () => {
        const observers = observerStub();
        document.body.innerHTML = '<div data-content-type="map" data-hyperion-maps-title="Karte"></div>';
        const map = document.querySelector('[data-content-type="map"]');
        map.dataset.locations = JSON.stringify([{ position: { latitude: '1', longitude: '2' } }]);
        initPageBuilder();
        observers[0].callback([{ isIntersecting: true }]);
        expect(map.querySelector('iframe').title).toBe('Karte');
    });

    test('the info window prints the phone number with the translated label', async () => {
        const observers = observerStub();
        const windows = [];
        const maps = {
            Map: class { fitBounds() {} setCenter() {} setZoom() {} },
            LatLngBounds: class { extend() {} getCenter() { return {}; } },
            Marker: class { addListener() {} },
            InfoWindow: class { constructor(options) { windows.push(options.content); } },
        };
        window.google = { maps };
        document.body.innerHTML = '<div data-content-type="map" data-hyperion-maps-key="k" data-hyperion-maps-phone-label="Telefono: %1"></div>';
        const map = document.querySelector('[data-content-type="map"]');
        map.dataset.locations = JSON.stringify([{ location_name: 'HQ', phone: '011 555', position: { latitude: '1', longitude: '2' } }]);
        initPageBuilder();
        observers[0].callback([{ isIntersecting: true }]);
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(windows[0].textContent).toContain('Telefono: 011 555');
        expect(windows[0].textContent).not.toContain('Phone');
        delete window.google;
    });
});

describe('pagebuilder video background control', () => {
    const LABELS = 'data-hyperion-video-pause-label="Pausa video" data-hyperion-video-play-label="Riproduci video"';
    let matchMedia;

    beforeEach(() => {
        matchMedia = window.matchMedia;
        window.matchMedia = () => ({ matches: false });
    });

    afterEach(() => {
        window.matchMedia = matchMedia;
        vi.restoreAllMocks();
    });

    const row = (attrs, src = 'https://example.test/v.mp4') => {
        document.body.innerHTML = `<div data-background-type="video" data-video-src="${src}" ${attrs}><a href="/sale">Sale</a></div>`;
        return document.querySelector('[data-background-type="video"]');
    };
    const toggle = (element) => element.querySelector('[data-hyperion-video-toggle]');

    test('a row with a video background gets a pause button that stops and restarts the video', () => {
        const observers = observerStub();
        const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
        const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
        const element = row(LABELS);
        initPageBuilder();
        const button = toggle(element);
        expect(button).not.toBeNull();
        expect(button.type).toBe('button');
        expect(button.getAttribute('aria-label')).toBe('Pausa video');
        // Absolutely placed by its own style: it never moves the row.
        expect(button.style.position).toBe('absolute');
        expect(button.style.inlineSize).toBe('2.75rem');

        observers[0].callback([{ isIntersecting: true }]);
        expect(element.querySelector('video')).not.toBeNull();
        button.click();
        expect(pause).toHaveBeenCalledTimes(1);
        expect(button.getAttribute('aria-label')).toBe('Riproduci video');
        // Scrolling back into view does not restart a paused video.
        observers[0].callback([{ isIntersecting: false }]);
        observers[0].callback([{ isIntersecting: true }]);
        expect(play).not.toHaveBeenCalled();
        button.click();
        expect(play).toHaveBeenCalledTimes(1);
        expect(button.getAttribute('aria-label')).toBe('Pausa video');
    });

    test('a paused player frame is removed and a new one plays again', () => {
        const observers = observerStub();
        const element = row(LABELS, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
        initPageBuilder();
        observers[0].callback([{ isIntersecting: true }]);
        expect(element.querySelector('iframe')).not.toBeNull();
        toggle(element).click();
        expect(element.querySelector('iframe')).toBeNull();
        toggle(element).click();
        expect(element.querySelector('iframe')).not.toBeNull();
    });

    test('a single label makes a toggle button with a pressed state', () => {
        observerStub();
        const element = row('data-hyperion-video-pause-label="Pausa video"');
        initPageBuilder();
        const button = toggle(element);
        expect(button.getAttribute('aria-label')).toBe('Pausa video');
        expect(button.getAttribute('aria-pressed')).toBe('false');
        button.click();
        expect(button.getAttribute('aria-label')).toBe('Pausa video');
        expect(button.getAttribute('aria-pressed')).toBe('true');
    });

    test('without the translated labels no button is rendered', () => {
        observerStub();
        const element = row('');
        initPageBuilder();
        expect(toggle(element)).toBeNull();
        expect(element.querySelector('button')).toBeNull();
    });

    test('under reduced motion neither the video nor the button is rendered', () => {
        const observers = observerStub();
        window.matchMedia = (query) => ({ matches: query === '(prefers-reduced-motion: reduce)' });
        const element = row(LABELS);
        initPageBuilder();
        expect(observers).toHaveLength(0);
        expect(toggle(element)).toBeNull();
    });

    test('in a linked banner the button follows the link instead of sitting inside it', () => {
        observerStub();
        document.body.innerHTML = '<div data-content-type="banner"><a href="/sale">'
            + `<div class="pagebuilder-banner-wrapper" data-background-type="video" data-video-src="https://example.test/v.mp4" ${LABELS}></div>`
            + '</a></div>';
        initPageBuilder();
        const banner = document.querySelector('[data-content-type="banner"]');
        const button = banner.querySelector('[data-hyperion-video-toggle]');
        expect(button.closest('a')).toBeNull();
        expect(button.previousElementSibling).toBe(banner.querySelector('a'));
        expect(banner.style.position).toBe('relative');
    });

    test('the button leaves a corner where a link of the row sits', () => {
        observerStub();
        const element = row(LABELS);
        const link = element.querySelector('a');
        // The row is 400 x 200; the link fills its bottom end corner.
        link.getBoundingClientRect = () => ({ left: 300, right: 400, top: 150, bottom: 200, width: 100, height: 50 });
        vi.spyOn(HTMLButtonElement.prototype, 'getBoundingClientRect').mockImplementation(function rectOf() {
            const bottom = this.style.insetBlockEnd !== '';
            const end = this.style.insetInlineEnd !== '';
            const left = end ? 348 : 8;
            const top = bottom ? 148 : 8;
            return { left, right: left + 44, top, bottom: top + 44, width: 44, height: 44 };
        });
        initPageBuilder();
        const button = toggle(element);
        expect(button.style.insetBlockStart).toBe('0.5rem');
        expect(button.style.insetInlineEnd).toBe('0.5rem');
        expect(button.style.insetBlockEnd).toBe('');
    });
});

describe('pagebuilder video player title', () => {
    test('a player frame without a title takes the translated one of its content type', () => {
        document.body.innerHTML = '<div data-content-type="video" data-hyperion-video-title="Video: Our story">'
            + '<div class="pagebuilder-video-container"><iframe src="https://player.vimeo.com/video/1"></iframe></div></div>'
            + '<div data-content-type="video" data-hyperion-video-title="Video"><iframe title="Kept" src="https://player.vimeo.com/video/2"></iframe></div>';
        initPageBuilder();
        const [first, second] = document.querySelectorAll('iframe');
        expect(first.title).toBe('Video: Our story');
        expect(second.title).toBe('Kept');
    });
});
