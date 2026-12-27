// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev


import { LitElement, html, css, nothing } from 'lit';
import { videoEmbedUrl } from '../lib/video-embed.js';
import { reducedMotion } from '../lib/motion-styles.js';
import { prefersReducedMotion, scrollBehavior } from '../lib/reduced-motion.js';
import { collectFocusable } from '../lib/focus-trap.js';

const DEFAULT_ZOOM_SCALE = 2.5;
const DEFAULT_IMAGE_LABEL = 'Image %1';
/** The `sizes` of the stage candidates when the server image carries none. */
const DEFAULT_SIZES = '(min-width: 1024px) calc(min(100vw, 80rem) / 2 - 3.5rem), calc(100vw - 2rem)';
/** Width of the candidate a slide names as its `src` (browsers without `srcset`). */
const DEFAULT_SRC_WIDTH = 800;
/** Milliseconds of the `slow` motion token when the document does not declare it. */
const SLOW_TOKEN_FALLBACK = 320;
const FINE_POINTER = '(hover: hover) and (pointer: fine)';
const HISTORY_KEY = 'hyperionLightbox';

/** What tells two entries apart: the files they request and the video they play. */
function imageKey(image) {
    return [image.type, image.img, image.full, image.videoUrl, image.sources.map((source) => source.url).join(' ')].join('|');
}

/** Whether two normalized lists show the same entries in the same order. */
function sameImages(a, b) {
    if (a === b) return true;
    return a.length === b.length && a.every((image, i) => imageKey(image) === imageKey(b[i]));
}

/**
 * PhotoSwipe loads slides through JavaScript and never sees a `<picture>`,
 * so the lightbox and the zoom pick the format themselves. Each probe decodes
 * a tiny inline image once per page (no network request).
 */
let webpSupport = null;
let avifSupport = null;

function detectFormatSupport(dataUrl) {
    return new Promise((resolve) => {
        const probe = new Image();
        probe.onload = () => resolve(probe.naturalWidth > 0);
        probe.onerror = () => resolve(false);
        probe.src = dataUrl;
    });
}

function supportsWebP() {
    webpSupport ??= detectFormatSupport('data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==');
    return webpSupport;
}

function supportsAVIF() {
    avifSupport ??= detectFormatSupport(
        // 1x1 AVIF (under 200 bytes), valid main image item.
        'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAAAEQAABAAEAAAAAARYAAQAAABgAAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQAMAAAAABNjb2xybmNseAACAAIABoAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACBtZGF0EgAKCBgABogQEDQgMgkQAAAAB8dSLfI='
    );
    return avifSupport;
}

/**
 * The best supported URL of a slide's `full` file: AVIF, then WebP, then the
 * JPEG. A companion is only named when the server found it on disk.
 */
export async function pickBestSlideSrc(image) {
    const fullJpg = image.full || image.img || '';
    if (image.fullAvif && (await supportsAVIF())) return image.fullAvif;
    if (image.fullWebp && (await supportsWebP())) return image.fullWebp;
    return fullJpg;
}

const positiveInt = (value) => (Number.isInteger(+value) && +value > 0 ? +value : null);

function normalizeSources(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
        .map((source) => ({
            w: positiveInt(source?.w),
            url: String(source?.url || ''),
            webp: String(source?.webp || ''),
            avif: String(source?.avif || ''),
        }))
        .filter((source) => source.w !== null && source.url !== '')
        .sort((a, b) => a.w - b.w);
}

/**
 * The canonical shape of an entry: the payload of the product page (with
 * `label`) and the rows of core's configurable `jsonConfig.images` (with
 * `caption`). Null for an entry without a usable URL.
 */
function normalizeImage(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const full = raw.full || raw.url || raw.img || raw.thumb || '';
    const img = raw.img || raw.url || raw.full || raw.thumb || '';
    const thumb = raw.thumb || raw.img || raw.url || raw.full || '';
    if (!img) return null;
    const fullW = positiveInt(raw.fullW);
    const fullH = positiveInt(raw.fullH);
    return {
        thumb,
        img,
        full,
        thumbWebp: String(raw.thumbWebp || ''),
        imgWebp: String(raw.imgWebp || ''),
        fullWebp: String(raw.fullWebp || ''),
        thumbAvif: String(raw.thumbAvif || ''),
        imgAvif: String(raw.imgAvif || ''),
        fullAvif: String(raw.fullAvif || ''),
        sources: normalizeSources(raw.sources),
        fullW: fullW && fullH ? fullW : null,
        fullH: fullW && fullH ? fullH : null,
        caption: String(raw.caption || raw.label || ''),
        isMain: Boolean(raw.isMain),
        position: Number.isFinite(+raw.position) ? +raw.position : 0,
        // Magento_ProductVideo entries; the image URLs are the preview frame.
        type: raw.videoUrl && String(raw.type || '').includes('video') ? 'video' : 'image',
        videoUrl: String(raw.videoUrl || ''),
        videoTitle: String(raw.videoTitle || ''),
    };
}

function parseImages(source) {
    if (!source) return [];
    if (Array.isArray(source)) return source.map(normalizeImage).filter(Boolean);
    if (typeof source === 'string') {
        const trimmed = source.trim();
        if (!trimmed) return [];
        try {
            return parseImages(JSON.parse(trimmed));
        } catch (_e) {
            return [];
        }
    }
    return [];
}

/** `srcset` of one format: only the candidates that have that file. */
function srcsetOf(sources, key) {
    const listed = sources.filter((source) => source[key]);
    return listed.map((source) => `${source[key]} ${source.w}w`).join(', ');
}

/** A URL inside `url("...")`: the characters that would end the string are encoded. */
function cssUrl(url) {
    return `url("${String(url).replace(/["\\\n\r]/g, (char) => encodeURIComponent(char))}")`;
}

/** Milliseconds of a CSS time value (`320ms`, `.32s`), null when unreadable. */
function parseTime(value) {
    const match = /^\s*(\d*\.?\d+)(ms|s)\s*$/.exec(String(value || ''));
    if (!match) return null;
    return Math.round(parseFloat(match[1]) * (match[2] === 's' ? 1000 : 1));
}

/** Open and close duration of the lightbox: the `slow` motion token, 0 under reduced motion. */
export function lightboxDuration() {
    if (prefersReducedMotion()) return 0;
    const token = typeof getComputedStyle === 'function'
        ? getComputedStyle(document.documentElement).getPropertyValue('--hyperion-motion-slow')
        : '';
    return parseTime(token) ?? SLOW_TOKEN_FALLBACK;
}

const raf = (callback) => (typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame(callback)
    : setTimeout(callback, 16));
const cancelRaf = (id) => (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame(id) : clearTimeout(id));

let lightboxTokens = 0;

/**
 * The product page media gallery. A horizontal scroll snap
 * track (native swipe physics), thumbnails from md and dots below, keyboard
 * navigation, a hover zoom on fine pointers, variant aware image sets and a
 * lazily loaded PhotoSwipe lightbox.
 *
 * -- Markup the template prints --------------------------------------
 *
 *     <hyperion-gallery product-id="42" images="<json>" alt="Product name"
 *                       zoom-scale="2.5" gallery-label="..." ...>
 *         <picture>
 *             <source type="image/avif" srcset="..." sizes="...">
 *             <img slot="main" data-hyperion-gallery-main
 *                  src srcset sizes width height ...>
 *         </picture>
 *         <div data-hyperion-gallery-skeleton>...</div>
 *     </hyperion-gallery>
 *
 * The server image is the largest paint of the product page and is painted
 * before this element exists, so it is ADOPTED: while the first image of the
 * base set is the active set's first slide, that slide renders
 * `<slot name="main">` and the server element stays the painted one (never
 * replaced, re-requested or faded). When the image sits in a `<picture>`
 * that is a direct child of the host, the `<picture>` is the element that
 * takes `slot="main"` (only a direct child can be slotted). The stage ratio
 * comes from the `width` / `height` attributes of that image, the same
 * numbers the template takes from the theme's `etc/view.xml`; the `sizes` of
 * the shadow slides is the server image's `sizes`, so every slide picks its
 * candidate exactly like the first one. The skeleton is a light child that
 * no slot renders: it disappears at upgrade.
 *
 * -- Payload (`images`, JSON) -----------------------------------------
 *
 *     GalleryImage = {
 *       thumb, img, full: string,              // cache URLs per role
 *       thumbWebp, imgWebp, fullWebp: string,  // companions, '' when missing
 *       thumbAvif, imgAvif, fullAvif: string,
 *       sources?: [{ w, url, webp, avif }],    // stage candidates, width order
 *       fullW?, fullH?: number | null,         // pixel size of `full`
 *       caption | label?: string, isMain?, position?,
 *       type?: 'image' | 'video', videoUrl?, videoTitle?
 *     }
 *
 * An entry without `sources` renders its `img` as the only candidate (with
 * its WebP / AVIF companion when present). An entry without `fullW` / `fullH`
 * gets its lightbox size from the loaded file.
 *
 * -- Deferred slides --------------------------------------------------
 *
 * `loading="lazy"` does not hold inside the track: the browser's distance
 * threshold covers more than one slide of a horizontal scroller. So only the
 * active slide and its direct neighbors carry a fetchable source (`src`,
 * `srcset`, `<source srcset>`); a farther slide renders the same box without
 * one (`data-deferred`) and gets its sources when it becomes a neighbor of
 * the active slide. A slide that has its sources keeps them. The slides are
 * rendered only in the shadow root (the server prints the first image), so
 * no request of a farther slide can have started before the upgrade. The
 * slide box is sized by the track, never by its image.
 *
 * -- Variant images ---------------------------------------------------
 *
 * `hyperion:gallery-update` on the document, `detail: { productId, images }`.
 * When the element has a `product-id`, an update for another product id is
 * ignored (a second gallery or a related product's swatches on the page).
 * An empty `images` array restores the base set. An update that resolves to
 * the set already shown (same files, the base set included) changes nothing:
 * the active slide and the track stay where they are. A different set closes
 * an open lightbox and starts again from its first slide.
 *
 * The swatches and the gallery are separate chunks defined in no fixed
 * order, so the gallery dispatches `hyperion:gallery-request` on the document
 * (`detail: { productId }`) when it connects: swatches that already hold a
 * selection (default values, a deep link) answer with their update.
 *
 * @summary Product media gallery with thumbnails, zoom and lightbox.
 *
 * @attr images - JSON list of the base set (`GalleryImage` entries, see above).
 * @attr alt - Alternative text of the images (the product name).
 * @attr product-id - Product id; a `hyperion:gallery-update` for another product is ignored.
 * @attr zoom-scale - Magnification of the hover zoom (default 2.5).
 * @attr gallery-label - Name of the stage, the thumbnail group and the lightbox dialog (default "Product image gallery").
 * @attr roledescription-label - Role description of the track; none without it.
 * @attr expand-label - Name of the fullscreen button (default "Open fullscreen").
 * @attr play-label - Name of the video play button (default "Play video").
 * @attr close-label - Name of the lightbox close button (default "Close").
 * @attr zoom-label - Name of the lightbox zoom button (default "Zoom").
 * @attr previous-label - Name of the lightbox previous button (default "Previous image").
 * @attr next-label - Name of the lightbox next button (default "Next image").
 * @attr image-label - Name of an image thumbnail, `%1` the position (default "Image %1").
 * @attr video-label - Name of a video thumbnail, `%1` the position (default "Video %1").
 * @attr position-label - Optional live position text for screen readers below md, `%1` the position and `%2` the count.
 *
 * @fires hyperion:gallery-request - Dispatched on the document when the element connects; `detail: { productId }` (a number, or null without `product-id`). Swatches that already hold a selection answer with their `hyperion:gallery-update`.
 *
 * @slot main - The server image (or its `<picture>`), adopted as the first slide of the base set.
 * @slot - Rendered only when the payload holds no image: the server content stays as it is.
 *
 * @csspart main - The stage, the box of the server image.
 * @csspart track - The scroll snap track of the slides.
 * @csspart slide - One slide.
 * @csspart main-image - The image of a slide.
 * @csspart video - The video of a slide (poster or player).
 * @csspart video-frame - The player frame of a playing video.
 * @csspart play-button - The play button of a video slide.
 * @csspart zoom-overlay - The hover zoom layer.
 * @csspart expand-button - The fullscreen button.
 * @csspart spinner - Busy indicator of the fullscreen button while the lightbox loads.
 * @csspart status - The live position text.
 * @csspart thumbs - The thumbnail strip (from md) or the dots.
 * @csspart thumb - One thumbnail or dot; the current one has `aria-selected="true"`.
 * @csspart thumb-play - Play mark of a video thumbnail.
 *
 * @cssproperty --hg-radius - Corner radius of the stage (default 1rem).
 * @cssproperty --hg-thumb-size - Size of a thumbnail (default 5rem).
 * @cssproperty --hg-zoom-scale - Magnification of the hover zoom; set from `zoom-scale`.
 * @cssproperty --hg-ratio - Aspect ratio of the stage (default 4 / 5); set from the server image.
 * @cssproperty --hg-border - Border of the round buttons over the stage.
 * @cssproperty --hg-border-active - Border of the current thumbnail.
 * @cssproperty --hg-surface - Background of the stage and the slides.
 * @cssproperty --hg-surface-raised - Background of the thumbnails.
 *
 * @example
 * <hyperion-gallery product-id="42" images='[{"img":"/media/catalog/product/cache/x/a.jpg","full":"/media/catalog/product/a.jpg","thumb":"/media/catalog/product/cache/y/a.jpg"}]'
 *                   alt="Fusion Backpack" gallery-label="Product image gallery">
 *     <img slot="main" data-hyperion-gallery-main src="/media/catalog/product/cache/x/a.jpg" width="700" height="875" alt="Fusion Backpack">
 *     <div data-hyperion-gallery-skeleton>...</div>
 * </hyperion-gallery>
 */
export class HyperionGallery extends LitElement {
    static properties = {
        images: { type: String },
        alt: { type: String },
        productId: { type: String, attribute: 'product-id' },
        zoomScale: { type: Number, attribute: 'zoom-scale', reflect: true },
        galleryLabel: { type: String, attribute: 'gallery-label' },
        roledescriptionLabel: { type: String, attribute: 'roledescription-label' },
        expandLabel: { type: String, attribute: 'expand-label' },
        playLabel: { type: String, attribute: 'play-label' },
        closeLabel: { type: String, attribute: 'close-label' },
        zoomLabel: { type: String, attribute: 'zoom-label' },
        previousLabel: { type: String, attribute: 'previous-label' },
        nextLabel: { type: String, attribute: 'next-label' },
        imageLabel: { type: String, attribute: 'image-label' },
        videoLabel: { type: String, attribute: 'video-label' },
        positionLabel: { type: String, attribute: 'position-label' },
        _base: { state: true },
        _current: { state: true },
        _activeIndex: { state: true },
        _zoomActive: { state: true },
        _lightboxBusy: { state: true },
        _videoPlaying: { state: true },
    };

    static styles = [css`
        :host {
            --hg-radius: 1rem;
            --hg-thumb-size: 5rem;
            --hg-zoom-scale: 2.5;
            --hg-ratio: 4 / 5;
            --hg-border: rgb(var(--color-subtle));
            --hg-border-active: rgb(var(--color-primary));
            --hg-surface: rgb(var(--color-surface));
            --hg-surface-raised: rgb(var(--color-surface-raised));
            display: block;
        }

        @keyframes hg-fade-in {
            from {
                opacity: 0;
            }
        }

        @keyframes hg-spin {
            to {
                transform: rotate(1turn);
            }
        }

        /* The stage: the box of the server image (same ratio, same corners). The
           pictures are framed on white into the ratio, so the plate is white too. */
        [part="main"] {
            position: relative;
            aspect-ratio: var(--hg-ratio);
            background: var(--hg-surface);
            border-radius: var(--hg-radius);
            overflow: hidden;
        }

        /* The track is the scroll region and the one tab stop of the slides
           (a scroll region must be keyboard reachable). Its ring is drawn
           inside its box: the stage clips everything outside it. */
        [part="track"]:focus-visible {
            outline: 2px solid rgb(var(--color-primary));
            outline-offset: -2px;
        }

        /* Where the stage can see the focused track, the ring goes around the
           stage instead, outside the clip and above the slides. */
        @supports selector(:has(*)) {
            /* Replaced by the stage ring below (a transparent outline would
               turn visible in forced colors and draw two rings). */
            [part="track"]:focus-visible {
                outline-style: none;
            }

            [part="main"]:has(> [part="track"]:focus-visible) {
                outline: 2px solid rgb(var(--color-primary));
                outline-offset: 2px;
            }
        }

        /* One slide per view; a native scroll is the swipe, vertical drags stay the page's. */
        [part="track"] {
            display: flex;
            height: 100%;
            overflow-x: auto;
            overflow-y: hidden;
            scroll-snap-type: x mandatory;
            scrollbar-width: none;
            overscroll-behavior-x: contain;
        }

        [part="track"]::-webkit-scrollbar {
            display: none;
        }

        [part="slide"] {
            position: relative;
            flex: 0 0 100%;
            height: 100%;
            scroll-snap-align: start;
            scroll-snap-stop: always;
        }

        [part="slide"][data-type="image"] {
            cursor: zoom-in;
        }

        ::slotted([slot="main"]) {
            display: block;
            width: 100%;
            height: 100%;
        }

        [part="slide"] picture {
            display: block;
            width: 100%;
            height: 100%;
        }

        [part="main-image"] {
            display: block;
            width: 100%;
            height: 100%;
            object-fit: contain;
            user-select: none;
        }

        [part="zoom-overlay"] {
            position: absolute;
            inset: 0;
            display: none;
            background-repeat: no-repeat;
            background-size: calc(var(--hg-zoom-scale) * 100%);
            background-position: var(--origin-x, 50%) var(--origin-y, 50%);
            background-color: var(--hg-surface);
            pointer-events: none;
            opacity: 0;
            transition: opacity var(--hyperion-motion-fast) var(--hyperion-ease-standard);
        }

        /* The loupe needs a pointer that hovers precisely (a touch laptop with a
           mouse included); touch screens get the lightbox. */
        @media (hover: hover) and (pointer: fine) {
            [part="zoom-overlay"] {
                display: block;
            }

            [part="zoom-overlay"][data-active="true"] {
                opacity: 1;
            }
        }

        [part="expand-button"] {
            position: absolute;
            bottom: 0.75rem;
            inset-inline-end: 0.75rem;
            width: 2.75rem;
            height: 2.75rem;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            padding: 0;
            background: rgb(var(--color-surface) / 0.9);
            color: rgb(var(--color-secondary));
            border: 1px solid var(--hg-border);
            border-radius: 9999px;
            cursor: pointer;
            box-shadow: 0 1px 3px rgb(0 0 0 / 0.1);
            transition: background-color var(--hyperion-motion-fast) var(--hyperion-ease-standard), color var(--hyperion-motion-fast) var(--hyperion-ease-standard);
        }

        [part="expand-button"]:hover,
        [part="expand-button"]:focus-visible {
            background: var(--hg-surface);
            color: rgb(var(--color-primary));
        }

        [part="expand-button"]:focus-visible {
            outline: 2px solid rgb(var(--color-primary));
            outline-offset: 2px;
        }

        [part="expand-button"] svg {
            width: 1rem;
            height: 1rem;
            stroke: currentColor;
            fill: none;
            stroke-width: 2;
            stroke-linecap: round;
            stroke-linejoin: round;
        }

        /* Shown while the lightbox chunk loads (first open only). */
        [part="spinner"] {
            width: 1rem;
            height: 1rem;
            border: 2px solid currentColor;
            border-block-start-color: transparent;
            border-radius: 9999px;
            animation: hg-spin calc(var(--hyperion-motion-slow) * 2.5) linear infinite;
        }

        [part="status"] {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }

        [part="video"] {
            position: relative;
            width: 100%;
            height: 100%;
            overflow: hidden;
            background: #000;
        }

        [part="video"][data-player] {
            display: flex;
            align-items: center;
        }

        [part="video-frame"] {
            display: block;
            width: 100%;
            aspect-ratio: 16 / 9;
            border: 0;
        }

        [part="video"][data-poster] img {
            width: 100%;
            height: 100%;
            object-fit: cover;
        }

        [part="play-button"],
        [part="thumb-play"] {
            position: absolute;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 9999px;
            background: rgb(0 0 0 / 0.6);
            color: #fff;
            border: 0;
        }

        [part="play-button"] {
            top: 50%;
            left: 50%;
            width: 4rem;
            height: 4rem;
            transform: translate(-50%, -50%);
            cursor: pointer;
        }

        [part="play-button"]:focus-visible {
            outline: 2px solid #fff;
            outline-offset: 2px;
        }

        [part="play-button"] svg,
        [part="thumb-play"] svg {
            width: 55%;
            height: 55%;
            fill: currentColor;
        }

        [part="thumb-play"] {
            top: 50%;
            left: 50%;
            width: 1.75rem;
            height: 1.75rem;
            transform: translate(-50%, -50%);
            pointer-events: none;
            z-index: 1;
        }

        /* Position cue. Below md: a row of dots, 44px high (8px marks in 24px wide
           buttons whose padding makes the 44px hit height). From md: the strip of
           5rem thumbnails, 0.75rem apart, 0.5rem above and below (96px). The
           template's skeleton has the same two heights. A row of dots wider
           than the stage scrolls inside its own box (the page never widens):
           the auto margins center a row that fits and fall to 0 when it does
           not, so the first dot stays reachable. */
        [part="thumbs"] {
            display: flex;
            gap: 0.5rem;
            height: 2.75rem;
            padding: 0;
            overflow-x: auto;
            scrollbar-width: none;
            animation: hg-fade-in var(--hyperion-motion-fast) var(--hyperion-ease-out);
        }

        [part="thumb"]:first-child {
            margin-inline-start: auto;
        }

        [part="thumb"]:last-child {
            margin-inline-end: auto;
        }

        [part="thumb"] {
            position: relative;
            flex: 0 0 1.5rem;
            width: 1.5rem;
            height: 2.75rem;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            padding: 0;
            background: transparent;
            border: 0;
            cursor: pointer;
        }

        [part="thumb"]::before {
            content: '';
            width: 0.5rem;
            height: 0.5rem;
            border-radius: 9999px;
            background: rgb(var(--color-muted));
        }

        /* The current dot is wider as well as colored. */
        [part="thumb"][aria-selected="true"]::before {
            width: 1.25rem;
            background: rgb(var(--color-primary));
        }

        [part="thumb"]:focus-visible {
            outline: 2px solid rgb(var(--color-primary));
            outline-offset: -2px;
            border-radius: 0.25rem;
        }

        [part="thumb"] picture,
        [part="thumb-play"] {
            display: none;
        }

        @media (min-width: 768px) {
            [part="thumbs"] {
                justify-content: flex-start;
                gap: 0.75rem;
                height: auto;
                padding: 0.5rem 0.25rem;
                overflow-x: auto;
                scroll-behavior: smooth;
                scrollbar-width: thin;
            }

            [part="thumb"],
            [part="thumb"]:first-child,
            [part="thumb"]:last-child {
                margin-inline: 0;
            }

            [part="thumb"] {
                flex: 0 0 var(--hg-thumb-size);
                width: var(--hg-thumb-size);
                height: var(--hg-thumb-size);
                display: block;
                background: var(--hg-surface-raised);
                border: 2px solid transparent;
                border-radius: 0.5rem;
                overflow: hidden;
                transition: border-color var(--hyperion-motion-fast) var(--hyperion-ease-standard);
            }

            [part="thumb"]::before {
                content: none;
            }

            [part="thumb"]:hover {
                border-color: rgb(var(--color-primary) / 0.4);
            }

            [part="thumb"][aria-selected="true"] {
                border-color: var(--hg-border-active);
            }

            [part="thumb"]:focus-visible {
                outline-offset: 2px;
                border-radius: 0.5rem;
            }

            [part="thumb"] picture {
                display: block;
                width: 100%;
                height: 100%;
            }

            [part="thumb-play"] {
                display: flex;
            }

            [part="thumb"] img {
                display: block;
                width: 100%;
                height: 100%;
                object-fit: cover;
            }

            /* The strip names the current thumbnail itself. */
            [part="status"] {
                display: none;
            }
        }

        @media (forced-colors: active) {
            [part="thumb"]::before {
                forced-color-adjust: none;
                background: CanvasText;
            }

            [part="thumb"][aria-selected="true"]::before {
                background: Highlight;
            }

            [part="thumb"][aria-selected="true"] {
                border-color: Highlight;
            }

            /* Two rules: an engine without :has() drops a list that holds it. */
            [part="track"]:focus-visible {
                outline-color: Highlight;
            }

            [part="main"]:has(> [part="track"]:focus-visible) {
                outline-color: Highlight;
            }
        }
    `, reducedMotion];

    constructor() {
        super();
        this.images = '';
        this.alt = '';
        this.productId = '';
        this.zoomScale = DEFAULT_ZOOM_SCALE;
        this.galleryLabel = 'Product image gallery';
        // No English fallback: without the translated word the track is a
        // plain named group.
        this.roledescriptionLabel = '';
        this.expandLabel = 'Open fullscreen';
        this.playLabel = 'Play video';
        this.closeLabel = 'Close';
        this.zoomLabel = 'Zoom';
        this.previousLabel = 'Previous image';
        this.nextLabel = 'Next image';
        this.imageLabel = DEFAULT_IMAGE_LABEL;
        this.videoLabel = 'Video %1';
        this.positionLabel = '';
        this._base = [];
        this._current = this._base;
        this._activeIndex = 0;
        /** Indexes of the active set whose slide may request its image. */
        this._armed = new Set();
        this._zoomActive = false;
        this._lightboxBusy = false;
        this._videoPlaying = false;
        this._lightboxPromise = null;
        /** Counts the lightbox opens a variant update or a disconnect cancels. */
        this._lightboxGeneration = 0;
        /** The shadow control that opened the lightbox, focused again when it closes. */
        this._lightboxOpener = null;
        this._probeCache = new Map();
        this._mainSlotted = null;
        this._sizes = DEFAULT_SIZES;
        this._scrollTarget = null;
        this._resetScroll = false;
        this._observer = null;
        this._zoomRect = null;
        this._zoomPoint = null;
        this._zoomFrame = 0;
        this._lightbox = null;
        this._historyToken = null;
        this._closingFromHistory = false;
        this._awaitingBack = false;
        this._onGalleryUpdate = this._onGalleryUpdate.bind(this);
        this._onIntersect = this._onIntersect.bind(this);
        this._onPopState = this._onPopState.bind(this);
        this._onWindowScroll = () => { this._zoomRect = null; };
    }

    connectedCallback() {
        super.connectedCallback();
        this._adoptMainImage();
        // Dispatched on the document with bubbles + composed by the swatches.
        document.addEventListener('hyperion:gallery-update', this._onGalleryUpdate);
        // Swatches defined before this element announced their selection to
        // nobody: they answer this request synchronously.
        document.dispatchEvent(new CustomEvent('hyperion:gallery-request', {
            detail: { productId: this.productId ? Number(this.productId) : null },
        }));
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        document.removeEventListener('hyperion:gallery-update', this._onGalleryUpdate);
        window.removeEventListener('scroll', this._onWindowScroll);
        this._observer?.disconnect();
        this._observer = null;
        if (this._zoomFrame) cancelRaf(this._zoomFrame);
        this._zoomFrame = 0;
        this._lightboxGeneration += 1;
        this._closeLightbox();
    }

    /**
     * Find the server image and give it the `main` slot: the image itself, or
     * the `<picture>` around it when that is the host's direct child. Its
     * `width` / `height` give the stage ratio, its `sizes` the shadow slides'.
     */
    _adoptMainImage() {
        const main = this.querySelector('[data-hyperion-gallery-main]');
        if (!main) {
            this._mainSlotted = null;
            return;
        }
        const parent = main.parentElement;
        const slotted = parent && parent !== this && parent.tagName === 'PICTURE' && parent.parentElement === this
            ? parent
            : main;
        if (slotted.parentElement !== this) {
            this._mainSlotted = null;
            return;
        }
        if (slotted.getAttribute('slot') !== 'main') slotted.setAttribute('slot', 'main');
        this._mainSlotted = slotted;
        const width = positiveInt(main.getAttribute('width'));
        const height = positiveInt(main.getAttribute('height'));
        if (width && height) this.style.setProperty('--hg-ratio', `${width} / ${height}`);
        const sizes = (main.getAttribute('sizes') || '').trim();
        if (sizes) this._sizes = sizes;
    }

    willUpdate(changed) {
        // An element created while the parser was still adding its children.
        if (!this.hasUpdated && this._mainSlotted === null) this._adoptMainImage();
        if (changed.has('images')) {
            const parsed = parseImages(this.images);
            // A variant set announced before the first render stays, unless
            // it is the base set itself (then the server image is adopted).
            const variant = !this.hasUpdated && this._current !== this._base && !sameImages(this._current, parsed);
            this._base = parsed;
            if (!variant) this._current = parsed;
            const count = this._current.length;
            this._activeIndex = count ? Math.min(this._activeIndex, count - 1) : 0;
        }
        // A new set starts from scratch; the active slide and its neighbors
        // get their sources in the same render that shows them.
        if (changed.has('_current') || changed.has('images')) this._armed = new Set();
        this._armAround(this._activeIndex);
        if (changed.has('zoomScale')) {
            const scale = Number(this.zoomScale) > 0 ? Number(this.zoomScale) : DEFAULT_ZOOM_SCALE;
            this.style.setProperty('--hg-zoom-scale', String(scale));
        }
    }

    updated(changed) {
        if (changed.has('_current')) this._observeSlides();
        if (this._resetScroll) {
            this._resetScroll = false;
            this._scrollTarget = 0;
            this._scrollToSlide(0, 'auto');
        }
        if (changed.has('_activeIndex') && changed.get('_activeIndex') !== undefined) {
            this._revealThumb(this._activeIndex);
        }
    }

    // -- Variant images --------------------------------------------------

    _onGalleryUpdate(event) {
        const detail = event?.detail || {};
        if (this.productId && String(detail.productId ?? '') !== String(this.productId)) return;
        const next = parseImages(detail.images);
        const images = !next.length || sameImages(next, this._base) ? this._base : next;
        // Another option of the same variant images (a size after the color):
        // the shopper keeps the photo they were looking at.
        if (sameImages(images, this._current)) return;
        this._lightboxGeneration += 1;
        this._closeLightbox();
        this._videoPlaying = false;
        this._zoomActive = false;
        this._setZoomBackground('');
        this._current = images;
        this._activeIndex = 0;
        this._scrollTarget = null;
        // The track of the first render already starts at the first slide.
        this._resetScroll = this.hasUpdated;
    }

    // -- Selection --------------------------------------------------------

    _activeImage() {
        return this._current[this._activeIndex] || null;
    }

    /** Let the slide at `index` and its direct neighbors request their image. */
    _armAround(index) {
        const count = this._current.length;
        for (const i of [index - 1, index, index + 1]) {
            if (i >= 0 && i < count) this._armed.add(i);
        }
    }

    /**
     * Make `index` the active slide. From a scroll (the shopper swiped) the
     * track is already there; otherwise the track scrolls to the slide.
     */
    _select(index, { fromScroll = false, play = false } = {}) {
        const count = this._current.length;
        if (!count) return;
        const next = Math.max(0, Math.min(count - 1, index));
        const changed = next !== this._activeIndex;
        this._activeIndex = next;
        this._videoPlaying = play && this._current[next]?.type === 'video';
        if (changed) this._refreshZoom();
        if (!fromScroll) {
            this._scrollTarget = next;
            this._scrollToSlide(next, scrollBehavior());
        }
    }

    _slide(index) {
        return this.renderRoot?.querySelector?.(`[part="slide"][data-index="${index}"]`) ?? null;
    }

    /**
     * Scroll the track, never the page: `scrollIntoView()` also moves the
     * page when the photo is partly off the screen, and Safari and Firefox
     * ignore its `container` option. A slide is as wide as the track, so the
     * distance of the left edges holds in both writing directions. An
     * absolute `scrollTo()`: `scroll-snap-stop: always` ends a `scrollBy()`
     * at the next slide.
     */
    _scrollToSlide(index, behavior) {
        const slide = this._slide(index);
        const track = slide?.parentElement;
        if (typeof track?.scrollTo !== 'function') {
            if (this._scrollTarget === index) this._scrollTarget = null;
            return;
        }
        track.scrollTo({ left: track.scrollLeft + slide.getBoundingClientRect().left - track.getBoundingClientRect().left, behavior });
    }

    /** Scroll the strip so the active thumbnail is fully visible, never the page. */
    _revealThumb(index) {
        const strip = this.renderRoot?.querySelector?.('[part="thumbs"]');
        const thumb = strip?.querySelectorAll('[part="thumb"]')[index];
        if (!thumb || typeof strip.scrollBy !== 'function') return;
        const stripBox = strip.getBoundingClientRect();
        const box = thumb.getBoundingClientRect();
        const left = Math.min(0, box.left - stripBox.left) || Math.max(0, box.right - stripBox.right);
        if (left) strip.scrollBy({ left, behavior: scrollBehavior() });
    }

    _observeSlides() {
        this._observer?.disconnect();
        this._observer = null;
        const track = this.renderRoot?.querySelector?.('[part="track"]');
        if (!track || typeof IntersectionObserver !== 'function' || this._current.length < 2) return;
        this._observer = new IntersectionObserver(this._onIntersect, { root: track, threshold: 0.6 });
        track.querySelectorAll('[part="slide"]').forEach((slide) => this._observer.observe(slide));
    }

    _onIntersect(entries) {
        for (const entry of entries) {
            if (!entry.isIntersecting || entry.intersectionRatio < 0.6) continue;
            const index = Number(entry.target.getAttribute('data-index'));
            if (!Number.isInteger(index)) continue;
            if (this._scrollTarget !== null) {
                // A programmatic scroll passes the slides in between: wait for its target.
                if (index === this._scrollTarget) this._scrollTarget = null;
                continue;
            }
            if (index !== this._activeIndex) this._select(index, { fromScroll: true });
        }
    }

    /** The shopper takes the track over: a pending programmatic target no longer applies. */
    _onTrackGesture() {
        this._scrollTarget = null;
    }

    _isRtl() {
        return typeof getComputedStyle === 'function' && getComputedStyle(this).direction === 'rtl';
    }

    /** The index an arrow, Home or End key asks for, or null for another key. */
    _keyTarget(event) {
        const last = this._current.length - 1;
        const forward = this._isRtl() ? 'ArrowLeft' : 'ArrowRight';
        const backward = this._isRtl() ? 'ArrowRight' : 'ArrowLeft';
        switch (event.key) {
            case forward: return Math.min(last, this._activeIndex + 1);
            case backward: return Math.max(0, this._activeIndex - 1);
            case 'Home': return 0;
            case 'End': return last;
            default: return null;
        }
    }

    _onTrackKeydown(event) {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
        const target = this._keyTarget(event);
        if (target === null) return;
        event.preventDefault();
        this._select(target);
    }

    _onThumbsKeydown(event) {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const target = this._keyTarget(event);
        if (target === null) return;
        event.preventDefault();
        // Handled here: the stage must not move a second time.
        event.stopPropagation();
        this._select(target);
        this.updateComplete.then(() => {
            this.renderRoot.querySelectorAll('[part="thumb"]')[target]?.focus({ preventScroll: true });
        });
    }

    /** A click (pointer, Enter or Space) on a thumbnail; a video picked that way plays. */
    _onThumbClick(index) {
        this._select(index, { play: true });
    }

    _playVideo(event) {
        event?.stopPropagation();
        if (this._activeImage()?.type !== 'video') return;
        this._videoPlaying = true;
    }

    /** "Image 2 of 5": the position text for screen readers. */
    _positionText(index) {
        const count = this._current.length;
        if (this.positionLabel) {
            return this.positionLabel.replace('%1', String(index + 1)).replace('%2', String(count));
        }
        if (this.imageLabel && this.imageLabel !== DEFAULT_IMAGE_LABEL) {
            return this._positionLabel(this.imageLabel, `${index + 1} / ${count}`);
        }
        return `Image ${index + 1} of ${count}`;
    }

    /** "Image %1" with the position, or the label followed by the position. */
    _positionLabel(template, position) {
        const label = String(template || '');
        return label.includes('%1') ? label.replace('%1', String(position)) : `${label} ${position}`.trim();
    }

    // -- Hover zoom -------------------------------------------------------

    _overlay() {
        return this.renderRoot?.querySelector?.('[part="zoom-overlay"]') ?? null;
    }

    _canZoom(event) {
        if (event?.pointerType === 'touch') return false;
        if (typeof matchMedia === 'function' && !matchMedia(FINE_POINTER).matches) return false;
        return this._activeImage()?.type === 'image';
    }

    /** The first hover arms the zoom: only then is the `full` file requested. */
    _onPointerEnter(event) {
        if (!this._canZoom(event)) return;
        this._zoomRect = event.currentTarget.getBoundingClientRect();
        window.addEventListener('scroll', this._onWindowScroll, { passive: true });
        this._zoomActive = true;
        this._queueOrigin(event);
        this._loadZoomBackground();
        this._warmLightbox();
    }

    _onPointerMove(event) {
        if (!this._zoomActive) return;
        if (!this._zoomRect) this._zoomRect = event.currentTarget.getBoundingClientRect();
        this._queueOrigin(event);
    }

    _onPointerLeave() {
        window.removeEventListener('scroll', this._onWindowScroll);
        this._zoomRect = null;
        if (this._zoomActive) this._zoomActive = false;
    }

    /** One write of the origin per animation frame, from the rect cached on enter. */
    _queueOrigin(event) {
        this._zoomPoint = { x: event.clientX, y: event.clientY };
        if (this._zoomFrame) return;
        this._zoomFrame = raf(() => {
            this._zoomFrame = 0;
            const rect = this._zoomRect;
            const overlay = this._overlay();
            const point = this._zoomPoint;
            if (!rect || !overlay || !point || !rect.width || !rect.height) return;
            const x = Math.max(0, Math.min(100, ((point.x - rect.left) / rect.width) * 100));
            const y = Math.max(0, Math.min(100, ((point.y - rect.top) / rect.height) * 100));
            overlay.style.setProperty('--origin-x', `${x}%`);
            overlay.style.setProperty('--origin-y', `${y}%`);
        });
    }

    async _loadZoomBackground() {
        const image = this._activeImage();
        if (!image || image.type !== 'image') return;
        const src = await pickBestSlideSrc(image);
        if (this._zoomActive && this._activeImage() === image) this._setZoomBackground(src);
    }

    _setZoomBackground(src) {
        const overlay = this._overlay();
        if (!overlay) return;
        if (src) overlay.style.setProperty('background-image', cssUrl(src));
        else overlay.style.removeProperty('background-image');
    }

    /** The active slide changed: the loupe follows while hovered, is cleared otherwise. */
    _refreshZoom() {
        this._setZoomBackground('');
        if (this._zoomActive) this._loadZoomBackground();
    }

    // -- Lightbox (lazy) --------------------------------------------------

    /** Load the PhotoSwipe scripts ahead of a likely open (hover or focus: no image is requested). */
    _warmLightbox() {
        this._loadPhotoSwipe().catch(() => {});
    }

    async _openLightbox(event) {
        event?.preventDefault();
        if (this._lightboxBusy || this._lightbox) return;
        const images = this._current;
        if (!images.length) return;
        const index = this._activeIndex;
        // The inline slide behind the lightbox and its neighbors have their image.
        this._armAround(index);
        // PhotoSwipe returns the focus to `document.activeElement`, the host,
        // which is not focusable: the control inside the shadow root is kept.
        this._lightboxOpener = this.renderRoot.activeElement ?? null;
        const generation = this._lightboxGeneration;

        this._lightboxBusy = true;
        try {
            const [{ PhotoSwipeLightbox, PhotoSwipe }, srcs] = await Promise.all([
                this._loadPhotoSwipe(),
                Promise.all(images.map((image) => pickBestSlideSrc(image))),
            ]);
            // A variant update or a disconnect while the chunk loaded: that open is void.
            if (generation !== this._lightboxGeneration) return;

            // Sizes from the payload. Only the ACTIVE slide is probed when its size
            // is missing (the probe is the request PhotoSwipe then reuses); the
            // others start with a known size and are corrected when they load.
            let activeSize = images[index].fullW ? { w: images[index].fullW, h: images[index].fullH } : null;
            if (!activeSize) activeSize = await this._probeImage(srcs[index]);
            if (generation !== this._lightboxGeneration) return;
            const known = images.find((image) => image.fullW);
            const provisional = activeSize
                || (known ? { w: known.fullW, h: known.fullH } : null)
                || this._stageSize();

            const dataSource = images.map((image, i) => {
                const size = i === index ? activeSize : (image.fullW ? { w: image.fullW, h: image.fullH } : null);
                return {
                    src: srcs[i],
                    alt: image.caption || this.alt || '',
                    width: (size || provisional).w,
                    height: (size || provisional).h,
                    hyperionSized: Boolean(size),
                };
            });

            const duration = lightboxDuration();
            const lightbox = new PhotoSwipeLightbox({
                dataSource,
                pswpModule: PhotoSwipe,
                showHideAnimationType: 'fade',
                showAnimationDuration: duration,
                hideAnimationDuration: duration,
                // The neighbors only: PhotoSwipe adds them once the open has ended.
                preload: [1, 1],
                bgOpacity: 0.92,
                closeTitle: this.closeLabel,
                zoomTitle: this.zoomLabel,
                arrowPrevTitle: this.previousLabel,
                arrowNextTitle: this.nextLabel,
                returnFocus: false,
            });

            lightbox.on('loadComplete', ({ content, slide }) => this._fitLoadedSlide(dataSource, content, slide));
            lightbox.on('beforeOpen', () => this._pushLightboxState());
            lightbox.on('afterInit', () => this._describeLightbox(lightbox.pswp));
            lightbox.on('change', () => this._sayLightboxPosition(lightbox.pswp));
            lightbox.on('close', () => this._onLightboxClose());
            // PhotoSwipe destroys itself at the end of its close animation.
            lightbox.on('destroy', () => {
                if (this._lightbox === lightbox) {
                    this._lightbox = null;
                    this._lightboxStatus = null;
                }
                this._returnFocus();
            });

            lightbox.init();
            this._lightbox = lightbox;
            if (!lightbox.loadAndOpen(index)) {
                // Another PhotoSwipe instance of the page is open.
                this._lightbox = null;
                lightbox.destroy();
            }
        } catch (err) {
            // The shopper keeps the inline image.
            console.error('hyperion-gallery: lightbox failed to load', err);
        } finally {
            this._lightboxBusy = false;
        }
    }

    /**
     * PhotoSwipe's root is a `role="dialog"` without a name, and it marks its
     * slides with the English role descriptions "carousel" and "slide". The
     * dialog covers the page and keeps the focus (`_keepTabInLightbox()`):
     * it is modal, named by the gallery label; the carousel takes the
     * translated word (none without it) and the slides lose theirs.
     * PhotoSwipe keeps its slide container out of the live regions
     * (`aria-live="off"`), so a change of image is silent: the dialog gets
     * a status of its own for the position (`_sayLightboxPosition()`),
     * outside that container.
     */
    _describeLightbox(pswp) {
        const root = pswp?.element;
        if (!root) return;
        root.setAttribute('aria-modal', 'true');
        root.addEventListener('keydown', (event) => this._keepTabInLightbox(event, root));
        if (this.galleryLabel) root.setAttribute('aria-label', this.galleryLabel);
        if (this.roledescriptionLabel) pswp.scrollWrap?.setAttribute('aria-roledescription', this.roledescriptionLabel);
        else pswp.scrollWrap?.removeAttribute('aria-roledescription');
        for (const holder of pswp.mainScroll?.itemHolders ?? []) holder.el?.removeAttribute('aria-roledescription');
        const status = document.createElement('span');
        status.setAttribute('role', 'status');
        // Read, not shown: the dialog is in the page, where the styles of the shadow root do not reach.
        Object.assign(status.style, {
            position: 'absolute',
            width: '1px',
            height: '1px',
            margin: '-1px',
            padding: '0',
            overflow: 'hidden',
            clipPath: 'inset(50%)',
            whiteSpace: 'nowrap',
            border: '0',
        });
        root.append(status);
        this._lightboxStatus = status;
        // The image the dialog opens on is not announced: the dialog's name is.
        this._lightboxSaid = pswp.currIndex;
    }

    /** "Image 2 of 5" once per change of image in the lightbox (arrows, buttons, a swipe). */
    _sayLightboxPosition(pswp) {
        const status = this._lightboxStatus;
        const index = pswp?.currIndex;
        if (!status || !Number.isInteger(index) || index === this._lightboxSaid) return;
        this._lightboxSaid = index;
        status.textContent = this._positionText(index);
    }

    /**
     * Tab and Shift+Tab wrap at the ends of the lightbox. PhotoSwipe only
     * brings the focus back once it has left, on a `focusin` of the page,
     * and a frame never reports one: a frame that a payment or chat script
     * adds to the page after the lightbox would take the keyboard. The
     * controls PhotoSwipe hides with CSS (one image, no zoom) are no stops.
     */
    _keepTabInLightbox(event, root) {
        if (event.key !== 'Tab') return;
        const stops = collectFocusable(root).filter((el) => el.checkVisibility?.({ visibilityProperty: true }) ?? true);
        const at = stops.indexOf(document.activeElement);
        // From the dialog itself Tab goes on to its first control; Shift+Tab would leave it.
        const leaves = event.shiftKey ? at <= 0 : at === stops.length - 1;
        if (!leaves) return;
        event.preventDefault();
        (stops[event.shiftKey ? stops.length - 1 : 0] ?? root).focus({ preventScroll: true });
    }

    /**
     * Focus the control that opened the lightbox (or, when a variant update
     * removed it, the expand button, else the track), without scrolling.
     */
    _returnFocus() {
        const opener = this._lightboxOpener;
        this._lightboxOpener = null;
        if (!this.isConnected) return;
        const target = opener?.isConnected && this.renderRoot.contains(opener)
            ? opener
            : this.renderRoot.querySelector('[part="expand-button"]')
                ?? this.renderRoot.querySelector('[part="track"][tabindex]');
        target?.focus({ preventScroll: true });
    }

    /** Close an open lightbox, or cancel one that is still opening. */
    _closeLightbox() {
        const lightbox = this._lightbox;
        if (!lightbox) return;
        if (lightbox.pswp) {
            lightbox.pswp.close();
            return;
        }
        this._lightbox = null;
        lightbox.destroy();
    }

    /** A slide opened with a provisional size gets the size of its loaded file. */
    _fitLoadedSlide(dataSource, content, slide) {
        const item = dataSource[content?.index];
        const element = content?.element;
        if (!item || item.hyperionSized || !element?.naturalWidth || !element?.naturalHeight) return;
        item.width = element.naturalWidth;
        item.height = element.naturalHeight;
        item.hyperionSized = true;
        content.width = item.width;
        content.height = item.height;
        if (slide) {
            slide.width = item.width;
            slide.height = item.height;
            slide.resize?.();
        }
    }

    /** The stage box in device pixels: the size of last resort for the lightbox. */
    _stageSize() {
        const box = this.renderRoot?.querySelector?.('[part="main"]')?.getBoundingClientRect?.();
        const ratio = window.devicePixelRatio || 1;
        return box?.width && box?.height
            ? { w: Math.round(box.width * ratio), h: Math.round(box.height * ratio) }
            : { w: 1200, h: 1500 };
    }

    /**
     * Back closes the lightbox (Android's back gesture first of all): opening
     * pushes an entry with the same URL. The listener runs in the capture
     * phase, before htmx's own popstate handler, and stops the event when it
     * belongs to the lightbox, so htmx never treats it as a page navigation.
     */
    _pushLightboxState() {
        if (typeof history?.pushState !== 'function') return;
        lightboxTokens += 1;
        this._historyToken = `${Date.now()}-${lightboxTokens}`;
        this._closingFromHistory = false;
        this._awaitingBack = false;
        history.pushState({ [HISTORY_KEY]: this._historyToken }, '');
        window.addEventListener('popstate', this._onPopState, { capture: true });
    }

    _onPopState(event) {
        if (this._awaitingBack) {
            // The entry removed by our own history.back() after a close.
            this._awaitingBack = false;
            event.stopImmediatePropagation();
            this._releaseHistory();
            return;
        }
        if (this._lightbox?.pswp && event.state?.[HISTORY_KEY] !== this._historyToken) {
            event.stopImmediatePropagation();
            this._closingFromHistory = true;
            this._lightbox.pswp.close();
        }
    }

    _onLightboxClose() {
        if (this._historyToken === null) return;
        const ours = history.state?.[HISTORY_KEY] === this._historyToken;
        if (!this._closingFromHistory && ours) {
            // Closed through its own UI: remove the entry it pushed.
            this._awaitingBack = true;
            history.back();
            return;
        }
        this._releaseHistory();
    }

    _releaseHistory() {
        window.removeEventListener('popstate', this._onPopState, { capture: true });
        this._historyToken = null;
        this._closingFromHistory = false;
    }

    /**
     * Intrinsic size of one image, memoized per URL. Null when it does not load
     * (the lightbox then opens on a known or provisional size).
     */
    _probeImage(src) {
        if (!src) return Promise.resolve(null);
        if (this._probeCache.has(src)) return this._probeCache.get(src);
        const promise = new Promise((resolve) => {
            const probe = new Image();
            probe.onload = () => resolve(probe.naturalWidth && probe.naturalHeight
                ? { w: probe.naturalWidth, h: probe.naturalHeight }
                : null);
            probe.onerror = () => resolve(null);
            probe.src = src;
        });
        this._probeCache.set(src, promise);
        return promise;
    }

    /**
     * The lightbox, its core and its stylesheet, imported once. The theme of
     * the lightbox is static CSS of the theme stylesheet (`_lightbox.css`).
     */
    _loadPhotoSwipe() {
        if (!this._lightboxPromise) {
            this._lightboxPromise = Promise.all([
                import('photoswipe/lightbox'),
                import('photoswipe'),
                import('photoswipe/style.css'),
            ]).then(
                ([lightbox, core]) => ({ PhotoSwipeLightbox: lightbox.default, PhotoSwipe: core.default }),
                (err) => {
                    // A failed chunk request is tried again on the next open.
                    this._lightboxPromise = null;
                    throw err;
                },
            );
        }
        return this._lightboxPromise;
    }

    // -- Render -------------------------------------------------------------

    /** The first slide shows the server image while the base set is shown. */
    _usesMainSlot(index) {
        return index === 0 && this._mainSlotted !== null && this._current === this._base;
    }

    _renderPicture(image, index) {
        const sources = image.sources;
        const eager = index === 0;
        const alt = image.caption || this.alt || '';
        if (!this._armed.has(index)) {
            return html`
                <picture>
                    <img part="main-image" alt="${alt}" data-deferred loading="lazy" decoding="async">
                </picture>`;
        }
        if (!sources.length) {
            return html`
                <picture>
                    ${image.imgAvif ? html`<source type="image/avif" srcset="${image.imgAvif}">` : ''}
                    ${image.imgWebp ? html`<source type="image/webp" srcset="${image.imgWebp}">` : ''}
                    <img part="main-image" src="${image.img}" alt="${alt}"
                         loading="${eager ? 'eager' : 'lazy'}" decoding="async">
                </picture>`;
        }
        const avif = srcsetOf(sources, 'avif');
        const webp = srcsetOf(sources, 'webp');
        const src = (sources.find((source) => source.w >= DEFAULT_SRC_WIDTH) || sources[sources.length - 1]).url;
        return html`
            <picture>
                ${avif ? html`<source type="image/avif" srcset="${avif}" sizes="${this._sizes}">` : ''}
                ${webp ? html`<source type="image/webp" srcset="${webp}" sizes="${this._sizes}">` : ''}
                <img part="main-image" src="${src}" srcset="${srcsetOf(sources, 'url')}" sizes="${this._sizes}"
                     alt="${alt}" loading="${eager ? 'eager' : 'lazy'}" decoding="async">
            </picture>`;
    }

    _renderVideo(image, index) {
        const active = index === this._activeIndex;
        const embed = active && this._videoPlaying ? videoEmbedUrl(image.videoUrl, { autoplay: true }) : null;
        if (embed) {
            return html`
                <div part="video" data-player data-provider="${embed.includes('vimeo') ? 'vimeo' : 'youtube'}">
                    <iframe part="video-frame"
                            src="${embed}"
                            title="${image.videoTitle || image.caption || this.alt || this._positionLabel(this.videoLabel, index + 1)}"
                            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                            allowfullscreen
                            loading="lazy"
                            referrerpolicy="strict-origin-when-cross-origin"></iframe>
                </div>`;
        }
        return html`
            <div part="video" data-poster>
                <img part="main-image" src="${this._armed.has(index) && image.img ? image.img : nothing}"
                     data-deferred="${this._armed.has(index) ? nothing : ''}"
                     alt="${image.caption || this.alt || ''}"
                     loading="${index === 0 ? 'eager' : 'lazy'}" decoding="async">
                <button type="button" part="play-button" aria-label="${this.playLabel}"
                        tabindex="${active ? '0' : '-1'}" @click=${this._playVideo}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
                </button>
            </div>`;
    }

    _renderSlide(image, index, many) {
        let content;
        if (image.type === 'video') content = this._renderVideo(image, index);
        else if (this._usesMainSlot(index)) content = html`<slot name="main"></slot>`;
        else content = this._renderPicture(image, index);
        return html`
            <div part="slide"
                 id="hg-slide-${index}"
                 data-index="${index}"
                 data-type="${image.type}"
                 role="${many ? 'tabpanel' : nothing}"
                 aria-labelledby="${many ? `hg-tab-${index}` : nothing}"
                 @click=${image.type === 'image' ? this._openLightbox : null}>
                ${content}
            </div>`;
    }

    _renderThumb(image, index) {
        const selected = index === this._activeIndex;
        const name = image.type === 'video'
            ? (image.videoTitle || this._positionLabel(this.videoLabel, index + 1))
            : (image.caption || this._positionLabel(this.imageLabel, index + 1));
        return html`
            <button type="button"
                    part="thumb"
                    id="hg-tab-${index}"
                    role="tab"
                    data-type="${image.type}"
                    aria-selected="${selected ? 'true' : 'false'}"
                    aria-controls="hg-slide-${index}"
                    aria-label="${name}"
                    tabindex="${selected ? '0' : '-1'}"
                    @click=${() => this._onThumbClick(index)}>
                ${image.type === 'video' ? html`<span part="thumb-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>` : ''}
                <picture>
                    ${image.thumbAvif ? html`<source type="image/avif" srcset="${image.thumbAvif}">` : ''}
                    ${image.thumbWebp ? html`<source type="image/webp" srcset="${image.thumbWebp}">` : ''}
                    <img src="${image.thumb || image.img}" alt="" loading="lazy" decoding="async">
                </picture>
            </button>`;
    }

    render() {
        if (!this._current.length) {
            return html`<slot name="main"></slot><slot></slot>`;
        }
        const many = this._current.length > 1;
        const active = this._activeImage();
        const zoomable = active?.type === 'image';

        return html`
            <div part="main"
                 @pointerenter=${this._onPointerEnter}
                 @pointermove=${this._onPointerMove}
                 @pointerleave=${this._onPointerLeave}>
                <div part="track"
                     role="group"
                     aria-roledescription="${many && this.roledescriptionLabel ? this.roledescriptionLabel : nothing}"
                     aria-label="${this.galleryLabel}"
                     tabindex="${many ? '0' : nothing}"
                     @keydown=${many ? this._onTrackKeydown : null}
                     @pointerdown=${this._onTrackGesture}
                     @wheel=${this._onTrackGesture}
                     @touchstart=${this._onTrackGesture}>
                    ${this._current.map((image, index) => this._renderSlide(image, index, many))}
                </div>
                <div part="zoom-overlay"
                     data-active="${String(this._zoomActive && zoomable)}"
                     aria-hidden="true"></div>
                ${zoomable ? html`
                    <button type="button"
                            part="expand-button"
                            aria-label="${this.expandLabel}"
                            aria-busy="${this._lightboxBusy ? 'true' : 'false'}"
                            @focus=${this._warmLightbox}
                            @click=${this._openLightbox}>
                        ${this._lightboxBusy
                            ? html`<span part="spinner" aria-hidden="true"></span>`
                            : html`<svg viewBox="0 0 24 24" aria-hidden="true">
                                <polyline points="15 3 21 3 21 9"></polyline>
                                <polyline points="9 21 3 21 3 15"></polyline>
                                <line x1="21" y1="3" x2="14" y2="10"></line>
                                <line x1="3" y1="21" x2="10" y2="14"></line>
                            </svg>`}
                    </button>` : ''}
                ${many ? html`<span part="status" role="status">${this._positionText(this._activeIndex)}</span>` : ''}
            </div>
            ${many ? html`
                <div part="thumbs"
                     role="tablist"
                     aria-label="${this.galleryLabel}"
                     @keydown=${this._onThumbsKeydown}>
                    ${this._current.map((image, index) => this._renderThumb(image, index))}
                </div>` : ''}
        `;
    }
}
