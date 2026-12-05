// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { videoEmbedUrl } from './video-embed.js';

// PageBuilder storefront behavior.
//
// Core drives a handful of content types with RequireJS widgets
// (module-page-builder/view/base/web/js). Layout and every admin setting that
// is a style come from CSS (generated `data-pb-style` rules plus
// css/source/_pagebuilder.css); this module covers what is left, reading the
// very same data attributes the core widgets read:
//
//   tabs                  content-type/tabs/appearance/default/widget.js
//   show-on-hover         widget/show-on-hover.js (banner, slide)
//   equal-width buttons   content-type/buttons/appearance/inline/widget.js
//   video backgrounds     widget/video-background.js (row, banner, slide),
//                         plus a pause / play control core does not have
//   maps                  content-type/map/appearance/default/widget.js
//
// Slider and products carousel are Lit components (hyperion-slider,
// hyperion-carousel). The module is loaded by entry.js only when the page
// holds PageBuilder content, and initPageBuilder() is idempotent so it can
// run again after an HTMX swap.

const READY = 'data-hyperion-ready';

// --- Tabs ------------------------------------------------------------------

// Direct children only: tabs can be nested inside a tab item.
function tabNavigation(tabs) {
    return [...tabs.children].find((child) => child.dataset.element === 'navigation') ?? null;
}

function tabHeaders(tabs) {
    const navigation = tabNavigation(tabs);
    return navigation ? [...navigation.children].filter((child) => child.classList.contains('tab-header')) : [];
}

// A location hash is percent-encoded text the visitor or a link controls:
// a malformed sequence (`#%E0%A4%A`) makes decodeURIComponent() throw.
function safeDecode(value) {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

function tabPanel(tabs, header) {
    const id = header.querySelector('a')?.getAttribute('href')?.split('#')[1];
    if (!id) return null;
    return [...tabs.querySelectorAll('[data-content-type="tab-item"]')].find((panel) => panel.id === id) ?? null;
}

// The element with the tab role: the link of the header (core stores one in
// every header), the header itself only when a link is missing.
function tabOf(header) {
    return header.querySelector('a') ?? header;
}

function activateTab(tabs, index, { focus = false } = {}) {
    const headers = tabHeaders(tabs);
    headers.forEach((header, i) => {
        const active = i === index;
        const panel = tabPanel(tabs, header);
        const tab = tabOf(header);
        tab.setAttribute('aria-selected', String(active));
        tab.setAttribute('tabindex', active ? '0' : '-1');
        panel?.toggleAttribute('hidden', !active);
        if (active && focus) tab.focus();
    });
    equalizeButtons(tabs);
}

function initTabs(tabs) {
    const headers = tabHeaders(tabs);
    if (!headers.length) return;

    // The stored list is a plain <ul> of `li.tab-header` items, each holding
    // the link to its panel. The link is the focusable control, so it is the
    // tab; the list item only lays it out (`presentation`, replacing the
    // `role="tab"` core stores on it) and the list is the tablist.
    tabNavigation(tabs)?.setAttribute('role', 'tablist');

    headers.forEach((header, index) => {
        const panel = tabPanel(tabs, header);
        const tab = tabOf(header);
        if (tab !== header) {
            header.setAttribute('role', 'presentation');
            ['aria-selected', 'aria-controls', 'tabindex'].forEach((name) => header.removeAttribute(name));
        }
        tab.setAttribute('role', 'tab');
        if (panel) {
            tab.id ||= `${panel.id}-tab`;
            tab.setAttribute('aria-controls', panel.id);
            panel.setAttribute('role', 'tabpanel');
            panel.setAttribute('aria-labelledby', tab.id);
        }
        header.addEventListener('click', (event) => {
            event.preventDefault();
            activateTab(tabs, index);
        });
        header.addEventListener('keydown', (event) => {
            const last = headers.length - 1;
            const target = {
                ArrowRight: index === last ? 0 : index + 1,
                ArrowLeft: index === 0 ? last : index - 1,
                Home: 0,
                End: last,
            }[event.key];
            if (target === undefined) return;
            event.preventDefault();
            activateTab(tabs, target, { focus: true });
        });
    });

    const configured = parseInt(tabs.dataset.activeTab ?? '', 10);
    const hashTarget = window.location.hash.length > 1
        ? document.getElementById(safeDecode(window.location.hash.slice(1)))
        : null;
    const fromHash = hashTarget
        ? headers.findIndex((header) => tabPanel(tabs, header)?.contains(hashTarget))
        : -1;
    const initial = fromHash !== -1 ? fromHash : (configured >= 0 && configured < headers.length ? configured : 0);

    activateTab(tabs, initial);
}

// --- Show overlay on hover ---------------------------------------------------

// The hover rule lives in CSS; it needs the color as a custom property
// because CSS cannot read `data-overlay-color` as a color.
function initOverlay(overlay) {
    const color = overlay.dataset.overlayColor;
    if (color) overlay.style.setProperty('--pb-overlay', color);
}

// --- Buttons: "same width" ---------------------------------------------------

function equalizeButtons(root = document) {
    root.querySelectorAll('[data-content-type="buttons"][data-same-width="true"]').forEach((group) => {
        const buttons = [...group.querySelectorAll('[data-element="link"], [data-element="empty_link"]')];
        buttons.forEach((button) => { button.style.minWidth = '0'; });
        const widest = Math.max(0, ...buttons.map((button) => button.getBoundingClientRect().width));
        // Zero means the group is not rendered yet (closed tab, off-screen slide).
        buttons.forEach((button) => { button.style.minWidth = widest ? `${Math.ceil(widest)}px` : ''; });
    });
}

// --- Video backgrounds ------------------------------------------------------

function mountVideo(element) {
    const src = element.dataset.videoSrc;
    const loop = element.dataset.videoLoop !== 'false';
    const embed = videoEmbedUrl(src, { background: true, loop });
    let media;

    if (embed) {
        media = document.createElement('iframe');
        media.src = embed;
        media.allow = 'autoplay; encrypted-media; picture-in-picture';
        media.setAttribute('tabindex', '-1');
        media.setAttribute('aria-hidden', 'true');
        media.title = '';
    } else {
        media = document.createElement('video');
        media.src = src;
        media.muted = true;
        media.loop = loop;
        media.autoplay = true;
        media.playsInline = true;
        media.setAttribute('aria-hidden', 'true');
    }
    media.className = 'hyperion-pb-video';
    element.prepend(media);
    return media;
}

// The pause / play control of a video background. Its labels come
// translated from the row (`data-hyperion-video-pause-label`,
// `data-hyperion-video-play-label`, printed by HyperionCms); with neither
// of them there is no control (an English name would be wrong in every
// other store view). Two labels: the name says the action, as the
// slider's autoplay button does. One label: a toggle button whose pressed
// state says whether that action is in effect.
function videoToggleLabels(element) {
    const pause = (element.dataset.hyperionVideoPauseLabel ?? '').trim();
    const play = (element.dataset.hyperionVideoPlayLabel ?? '').trim();
    return pause || play ? { pause, play } : null;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const PAUSE_ICON = 'M7 5h4v14H7zM13 5h4v14h-4z';
const PLAY_ICON = 'M8 5v14l11-7z';

// Each corner of the row, tried in this order until one holds none of the
// row's own controls. Logical insets: the corners follow the text direction.
const TOGGLE_CORNERS = [
    ['insetBlockEnd', 'insetInlineEnd'],
    ['insetBlockStart', 'insetInlineEnd'],
    ['insetBlockEnd', 'insetInlineStart'],
    ['insetBlockStart', 'insetInlineStart'],
];
const TOGGLE_INSETS = ['insetBlockStart', 'insetBlockEnd', 'insetInlineStart', 'insetInlineEnd'];
const ROW_CONTROLS = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';

function renderVideoToggle(button, labels, paused) {
    if (labels.pause && labels.play) {
        button.setAttribute('aria-label', paused ? labels.play : labels.pause);
        button.removeAttribute('aria-pressed');
    } else if (labels.pause) {
        button.setAttribute('aria-label', labels.pause);
        button.setAttribute('aria-pressed', String(paused));
    } else {
        button.setAttribute('aria-label', labels.play);
        button.setAttribute('aria-pressed', String(!paused));
    }
    button.querySelector('path')?.setAttribute('d', paused ? PLAY_ICON : PAUSE_ICON);
}

function overlaps(a, b) {
    return b.width > 0 && b.height > 0
        && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

// The first corner whose box covers none of the links and buttons inside
// `box`; the first corner when every one does (a row filled with controls).
// A link around the whole video box (a linked banner or slide) is no
// obstacle: every corner lies on it.
function placeVideoToggle(box, element, button) {
    const controls = [...box.querySelectorAll(ROW_CONTROLS)]
        .filter((control) => control !== button && !control.hasAttribute('data-hyperion-video-toggle')
            && !control.contains(element));
    const corner = TOGGLE_CORNERS.find(([block, inline]) => {
        TOGGLE_INSETS.forEach((inset) => { button.style[inset] = ''; });
        button.style[block] = '0.5rem';
        button.style[inline] = '0.5rem';
        const rect = button.getBoundingClientRect();
        return !controls.some((control) => overlaps(rect, control.getBoundingClientRect()));
    }) ?? TOGGLE_CORNERS[0];
    TOGGLE_INSETS.forEach((inset) => { button.style[inset] = ''; });
    button.style[corner[0]] = '0.5rem';
    button.style[corner[1]] = '0.5rem';
}

// The geometry is inline (absolute, 44 px): the button appears after the
// first paint and must never take room in the row, whether the theme
// stylesheet is there yet or not. The video box is the positioned box
// (`_pagebuilder.css`); z-index 1 puts the button over its content, whose
// own stacking stays at auto. A banner or slide with a link stores the link
// around the video box, and a button cannot sit inside a link: the button
// then follows the link, inside the content type element, which becomes
// the positioned box.
function createVideoToggle(element, onToggle) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('data-hyperion-video-toggle', '');
    button.className = 'inline-flex items-center justify-center rounded-full border-2 border-on-inverted'
        + ' bg-inverted/80 text-on-inverted shadow-md hover:bg-inverted'
        + ' focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2';
    Object.assign(button.style, {
        position: 'absolute',
        zIndex: '1',
        inlineSize: '2.75rem',
        blockSize: '2.75rem',
        padding: '0',
    });
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.append(document.createElementNS(SVG_NS, 'path'));
    button.append(svg);
    button.addEventListener('click', onToggle);
    const link = element.closest('a[href]');
    const box = link?.parentElement ?? element;
    if (link) {
        const { position } = getComputedStyle(box);
        if (!position || position === 'static') box.style.position = 'relative';
        link.after(button);
    } else {
        element.append(button);
    }
    const place = () => placeVideoToggle(box, element, button);
    place();
    if (typeof ResizeObserver === 'function') {
        new ResizeObserver(place).observe(box);
    } else {
        window.addEventListener('resize', place);
    }
    return button;
}

function initVideoBackground(element) {
    const fallback = element.dataset.videoFallbackSrc;
    if (fallback) {
        element.style.backgroundImage = `url("${fallback.replace(/"/g, '%22')}")`;
        element.style.backgroundSize = 'cover';
        element.style.backgroundPosition = 'center';
    }
    // Reduced motion: no video and therefore no control.
    if (!element.dataset.videoSrc || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const playOnlyVisible = element.dataset.videoPlayOnlyVisible !== 'false';
    let media = null;
    let visible = false;
    let paused = false;

    // A paused player frame is removed (a cross-origin player cannot be
    // paused from the page; the fallback image shows) and a new one is
    // mounted on play; a <video> element pauses and plays in place.
    const apply = () => {
        if (paused) {
            if (media instanceof HTMLVideoElement) {
                media.pause();
            } else if (media) {
                media.remove();
                media = null;
            }
        } else if (visible && media) {
            if (media instanceof HTMLVideoElement) media.play().catch(() => {});
        } else if (visible) {
            media = mountVideo(element);
            if (!playOnlyVisible) observer.disconnect();
        }
    };

    const labels = videoToggleLabels(element);
    if (labels) {
        const button = createVideoToggle(element, () => {
            paused = !paused;
            apply();
            renderVideoToggle(button, labels, paused);
        });
        renderVideoToggle(button, labels, paused);
    }

    // Always lazy: a third-party player is never requested for a video the
    // visitor has not scrolled to, whatever `data-video-lazy-load` says.
    const observer = new IntersectionObserver((entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        if (paused) return;
        if (visible && !media) {
            media = mountVideo(element);
            // Without "play only when visible" the video keeps playing:
            // nothing to watch any more (only the control stops it).
            if (!playOnlyVisible) observer.disconnect();
            return;
        }
        if (media instanceof HTMLVideoElement) {
            visible ? media.play().catch(() => {}) : media.pause();
        }
    }, { rootMargin: '200px' });
    observer.observe(element);
}

// --- Video players -------------------------------------------------------------

// The player frame of a Video content type is stored without a title;
// HyperionCms prints one translated (`data-hyperion-video-title` on the
// content type element, `title` on the frame). A frame that reached the page
// without it (inserted later, or rendered where the renderer did not run)
// takes the element's title here.
function initVideoTitle(element) {
    const title = (element.dataset.hyperionVideoTitle ?? '').trim();
    if (!title) return;
    element.querySelectorAll('iframe').forEach((frame) => {
        if (!(frame.getAttribute('title') ?? '').trim()) frame.title = title;
    });
}

// --- Maps --------------------------------------------------------------------

let googleMapsPromise = null;

function loadGoogleMaps(key) {
    googleMapsPromise ??= new Promise((resolve, reject) => {
        if (window.google?.maps?.Map) {
            resolve(window.google.maps);
            return;
        }
        window.hyperionPbMapsReady = () => resolve(window.google.maps);
        const script = document.createElement('script');
        script.src = `https://maps.googleapis.com/maps/api/js?v=3.56&key=${encodeURIComponent(key)}&callback=hyperionPbMapsReady`;
        script.async = true;
        script.onerror = reject;
        document.head.append(script);
    });
    return googleMapsPromise;
}

// Labels come from the map element (HyperionCms' Map renderer prints them
// translated): `data-hyperion-maps-phone-label` with `%1` for the number.
function infoWindowContent(location, labels = {}) {
    const box = document.createElement('div');
    const title = document.createElement('h3');
    title.style.fontWeight = '700';
    title.textContent = location.location_name ?? '';
    box.append(title);
    const line = (text) => {
        if (!text) return;
        const p = document.createElement('p');
        p.style.whiteSpace = 'pre-line';
        p.textContent = text;
        box.append(p);
    };
    line(location.comment);
    const phoneLabel = labels.phone || '%1';
    line(location.phone ? phoneLabel.replace('%1', location.phone) : '');
    const cityLine = [location.city, [location.state, location.zipcode].filter(Boolean).join(' ')]
        .filter(Boolean).join(', ');
    line([location.address, cityLine, location.country].filter(Boolean).join('\n'));
    return box;
}

function mapLabels(element) {
    return {
        phone: element.dataset.hyperionMapsPhoneLabel ?? '',
        title: element.dataset.hyperionMapsTitle ?? '',
    };
}

function drawGoogleMap(element, locations, maps) {
    let styles;
    try {
        styles = JSON.parse(element.dataset.hyperionMapsStyle || '[]');
    } catch {
        styles = [];
    }
    const controls = element.dataset.showControls === 'true';
    const map = new maps.Map(element, {
        zoom: 8,
        center: { lat: 30.2672, lng: -97.7431 },
        scrollwheel: false,
        disableDefaultUI: !controls,
        mapTypeControl: controls,
        styles,
    });
    const bounds = new maps.LatLngBounds();
    let openWindow = null;

    locations.forEach((location) => {
        const position = { lat: location.position.latitude, lng: location.position.longitude };
        const marker = new maps.Marker({ map, position, title: location.location_name ?? '' });
        bounds.extend(position);
        if (!location.location_name) return;
        const infoWindow = new maps.InfoWindow({ content: infoWindowContent(location, mapLabels(element)), maxWidth: 350 });
        marker.addListener('click', () => {
            openWindow?.close();
            infoWindow.open(map, marker);
            openWindow = infoWindow;
        });
    });

    if (locations.length > 1) {
        map.fitBounds(bounds);
    } else {
        map.setCenter(bounds.getCenter());
        map.setZoom(8);
    }
}

// No API key configured: a keyless embed of the first location is more
// useful to the visitor than core's "this page can't load Google Maps".
function drawEmbeddedMap(element, locations) {
    const { latitude, longitude } = locations[0].position;
    const frame = document.createElement('iframe');
    frame.src = `https://www.google.com/maps?q=${latitude},${longitude}&z=12&output=embed`;
    frame.loading = 'lazy';
    frame.referrerPolicy = 'no-referrer-when-downgrade';
    frame.title = locations[0].location_name || mapLabels(element).title;
    element.replaceChildren(frame);
}

function initMap(element) {
    let locations = [];
    try {
        locations = JSON.parse(element.dataset.locations || '[]');
    } catch {
        locations = [];
    }
    locations = locations
        .map((location) => ({
            ...location,
            position: {
                latitude: parseFloat(location.position?.latitude),
                longitude: parseFloat(location.position?.longitude),
            },
        }))
        .filter((location) => Number.isFinite(location.position.latitude)
            && Number.isFinite(location.position.longitude));

    if (!locations.length) {
        element.style.display = 'none';
        return;
    }

    const observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        const key = element.dataset.hyperionMapsKey;
        if (!key) {
            drawEmbeddedMap(element, locations);
            return;
        }
        loadGoogleMaps(key)
            .then((maps) => drawGoogleMap(element, locations, maps))
            .catch(() => drawEmbeddedMap(element, locations));
    }, { rootMargin: '300px' });
    observer.observe(element);
}

// --- Entry point -------------------------------------------------------------

const INITIALIZERS = [
    ['[data-content-type="tabs"]', initTabs],
    ['.pagebuilder-overlay[data-overlay-color]', initOverlay],
    ['[data-background-type="video"]', initVideoBackground],
    ['[data-content-type="video"]', initVideoTitle],
    ['[data-content-type="map"]', initMap],
];

export function initPageBuilder(root = document) {
    INITIALIZERS.forEach(([selector, init]) => {
        root.querySelectorAll(selector).forEach((element) => {
            if (element.hasAttribute(READY)) return;
            element.setAttribute(READY, '');
            // One broken element (unexpected stored markup) must not leave
            // every element after it without its behavior.
            try {
                init(element);
            } catch (err) {
                console.error('[hyperion] PageBuilder element failed to initialize', element, err);
            }
        });
    });
    equalizeButtons(root);
}

let fontsHooked = false;

export function bootPageBuilder(root = document) {
    initPageBuilder(root);
    if (fontsHooked) return;
    fontsHooked = true;
    // Button widths change once the web font replaces the fallback.
    document.fonts?.ready.then(() => equalizeButtons());
}
