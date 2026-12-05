// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { LitElement, html, css, nothing } from 'lit';
import { prefersReducedMotion, scrollBehavior } from '../lib/reduced-motion.js';
import { reducedMotion } from '../lib/motion-styles.js';

/**
 * Attribute converter for booleans that default to TRUE: the attribute may be
 * absent (keep the default) or carry an explicit "false".
 */
const explicitBoolean = {
    fromAttribute: (value) => value !== null && value !== 'false' && value !== '0',
    toAttribute: (value) => (value ? 'true' : 'false'),
};

/**
 * Multi-item scroll carousel.
 *
 * Own API: `autoplay`, `autoplay-interval`, `show-arrows`, `show-dots`,
 * `loop`, `label` (the accessible name of the carousel region),
 * `roledescription-label`, `prev-label`, `next-label`, `dot-label`,
 * `pause-label`, `play-label` (the translated copy; English defaults).
 *
 * PageBuilder API: inside a "Products" content type with the carousel
 * appearance, the settings core's slick widget reads from the content type
 * element win: `data-autoplay`, `data-autoplay-speed`, `data-infinite-loop`,
 * `data-show-arrows`, `data-show-dots`, `data-carousel-mode` and
 * `data-center-padding` ("continuous" mode lets the neighbors peek in).
 *
 * Semantics: the host is a `region` with `aria-roledescription` and the
 * name of `label`. The ends of the track are read from the rects of the
 * first and last items against the track (never from the sign of
 * `scrollLeft`, which is negative in a right-to-left track): without `loop`
 * the arrow of an end is disabled and hidden, the focus it held moves to the
 * other arrow, and the track fades the edge that still has items behind it.
 * The arrows sit over the track edges, outside them from `lg` when the page
 * leaves room for them, and are left out for a coarse pointer (native
 * swipe).
 *
 * A slide the track cuts at an edge is `inert` (neither a pointer target
 * nor a Tab stop) until a move brings it fully into view.
 *
 * Autoplay runs only while it is wanted and seen: never under reduced
 * motion, with a visible pause / play button, held while the pointer or the
 * focus is on the carousel, while it is off screen or the tab is hidden, and
 * stopped for good by the first use of an arrow or a dot.
 */
export class HyperionCarousel extends LitElement {
    static properties = {
        autoplay: { type: Boolean, reflect: true },
        autoplayInterval: { type: Number, attribute: 'autoplay-interval', reflect: true },
        showArrows: { attribute: 'show-arrows', converter: explicitBoolean },
        showDots: { attribute: 'show-dots', converter: explicitBoolean },
        loop: { converter: explicitBoolean },
        label: { type: String },
        roledescriptionLabel: { type: String, attribute: 'roledescription-label' },
        prevLabel: { type: String, attribute: 'prev-label' },
        nextLabel: { type: String, attribute: 'next-label' },
        dotLabel: { type: String, attribute: 'dot-label' },
        pauseLabel: { type: String, attribute: 'pause-label' },
        playLabel: { type: String, attribute: 'play-label' },
        _pageCount: { state: true },
        _currentPage: { state: true },
        _atLeft: { state: true },
        _atRight: { state: true },
        _paused: { state: true },
    };

    static styles = [css`
        :host {
            /* Items per viewport size -- overridable per-instance with
               style="--items-base: 1; --items-md: 4;" if a usage
               needs a different ramp. The CSS-var approach keeps the
               component declarative without growing the JS API
               surface (no extra attributes, no Lit re-renders on
               viewport change). */
            --items-base: 2; /* < 640 px */
            --items-sm: 3; /* >= 640 px (Tailwind sm) */
            --items-lg: 4; /* >= 1024 px (Tailwind lg) */
            --items-xl: 5; /* >= 1280 px (Tailwind xl) -- max */

            --carousel-gap: 16px;
            --carousel-button-background: rgb(var(--color-surface-raised));
            --carousel-button-color: rgb(var(--color-primary));
            --carousel-dot-color: rgb(var(--color-subtle));
            --carousel-dot-active-color: rgb(var(--color-primary));
            --carousel-center-padding: 0px;
            --carousel-fade: 2rem;
            --carousel-arrow-size: 2.75rem;

            /* Active items-per-view, set by media queries below. The
               width formula divides the available track width minus
               the inter-item gaps by the count. Resulting item width
               adjusts smoothly to the viewport. */
            --items-per-view: var(--items-base);

            display: block;
            position: relative;
        }

        @media (min-width: 640px) {
            :host { --items-per-view: var(--items-sm); }
        }
        @media (min-width: 1024px) {
            :host { --items-per-view: var(--items-lg); }
            /* Set by the component when the page has room beside the track:
               the arrows move out of it, the track keeps its width. */
            :host([data-arrows-outside]) { --carousel-arrow-outset: var(--carousel-arrow-size); }
        }
        @media (min-width: 1280px) {
            :host { --items-per-view: var(--items-xl); }
        }

        /* position: relative makes the track the containing block of
           absolutely positioned descendants (sr-only labels in the cards);
           otherwise they are laid out against the host, escape the scroll
           clipping and widen the whole page. */
        [part="track"] {
            position: relative;
            display: flex;
            gap: var(--carousel-gap);
            overflow-x: auto;
            padding-inline: var(--carousel-center-padding);
            scroll-behavior: smooth;
            scroll-padding-inline: var(--carousel-center-padding);
            scroll-snap-type: x mandatory;
            scrollbar-width: none; /* Firefox */
        }

        [part="track"]::-webkit-scrollbar {
            display: none;
        }

        /* Edge cue: the edge with items behind it fades out. */
        [part="track"][data-fade="right"] {
            mask-image: linear-gradient(to right, black calc(100% - var(--carousel-fade)), transparent);
        }
        [part="track"][data-fade="left"] {
            mask-image: linear-gradient(to left, black calc(100% - var(--carousel-fade)), transparent);
        }
        [part="track"][data-fade="both"] {
            mask-image: linear-gradient(to right, transparent, black var(--carousel-fade), black calc(100% - var(--carousel-fade)), transparent);
        }

        ::slotted(*) {
            /* (track width - total gaps) / items-per-view. The
               (n - 1) gap count makes the math correct regardless
               of how many items the slot ends up with. */
            width: calc(
                (100% - var(--carousel-gap) * (var(--items-per-view) - 1))
                / var(--items-per-view)
            );
            flex-shrink: 0;
            scroll-snap-align: start;
            scroll-snap-stop: normal;
        }

        [part="viewport"] {
            position: relative;
        }

        [part="prev-button"],
        [part="next-button"] {
            position: absolute;
            top: 50%;
            transform: translateY(-50%);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: var(--carousel-arrow-size);
            height: var(--carousel-arrow-size);
            background: var(--carousel-button-background);
            color: var(--carousel-button-color);
            border: none;
            border-radius: 9999px;
            cursor: pointer;
            padding: 0;
            font-size: 1.5rem;
            line-height: 1;
            z-index: 10;
        }

        [part="prev-button"][disabled],
        [part="next-button"][disabled] {
            visibility: hidden;
        }

        [part="prev-button"]:focus-visible,
        [part="next-button"]:focus-visible,
        [part="dot"]:focus-visible,
        [part="autoplay-toggle"]:focus-visible {
            outline: 2px solid var(--carousel-button-color);
            outline-offset: 2px;
        }

        [part="prev-button"] { left: calc(-1 * var(--carousel-arrow-outset, 0px)); }
        [part="next-button"] { right: calc(-1 * var(--carousel-arrow-outset, 0px)); }

        /* A touch screen swipes the track. */
        @media (pointer: coarse) {
            [part="prev-button"],
            [part="next-button"] {
                display: none;
            }
        }

        [part="autoplay-toggle"] {
            position: absolute;
            top: 0.5rem;
            inset-inline-end: 0.5rem;
            z-index: 11;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 2rem;
            height: 2rem;
            padding: 0;
            border: none;
            border-radius: 9999px;
            background: var(--carousel-button-background);
            color: var(--carousel-button-color);
            cursor: pointer;
        }

        [part="autoplay-toggle"] svg {
            width: 1rem;
            height: 1rem;
            fill: currentColor;
        }

        [part="dots"] {
            display: flex;
            gap: 10px;
            justify-content: center;
            padding: 15px 0;
        }

        [part="dots"][hidden] {
            display: none;
        }

        [part="dot"] {
            background: var(--carousel-dot-color);
            border: 0;
            border-radius: 9999px;
            cursor: pointer;
            height: 14px;
            padding: 0;
            width: 14px;
        }

        [part="dot"][aria-current="true"] {
            background: var(--carousel-dot-active-color);
        }
    `, reducedMotion];

    constructor() {
        super();
        this.autoplay         = false;
        this.autoplayInterval = 4000;
        this.showArrows       = true;
        this.showDots         = false;
        this.loop             = true;
        // Defaults keep the controls named when a template passes no label;
        // templates pass the translated strings.
        this.label            = '';
        this.roledescriptionLabel = 'carousel';
        this.prevLabel        = 'Previous slide';
        this.nextLabel        = 'Next slide';
        this.dotLabel         = 'Go to page';
        this.pauseLabel       = 'Stop automatic slide show';
        this.playLabel        = 'Start automatic slide show';
        this._pageCount       = 1;
        this._currentPage     = 0;
        this._atLeft          = true;
        this._atRight         = false;
        this._paused          = false;
        this._hovered         = false;
        this._focusWithin     = false;
        this._onScreen        = true;
        this._autoplayTimer   = null;
        this._resizeObserver  = null;
        this._visibilityObserver = null;
    }

    connectedCallback() {
        super.connectedCallback();
        this._readPageBuilderSettings();
        if (!this.hasAttribute('role')) this.setAttribute('role', 'region');
        this.addEventListener('pointerenter', this._onPointerEnter);
        this.addEventListener('pointerleave', this._onPointerLeave);
        this.addEventListener('focusin', this._onFocusIn);
        this.addEventListener('focusout', this._onFocusOut);
        this.ownerDocument.addEventListener('visibilitychange', this._updateAutoplay);
        if (this.autoplay && typeof IntersectionObserver === 'function') {
            this._visibilityObserver = new IntersectionObserver((entries) => {
                this._onScreen = entries[entries.length - 1].isIntersecting;
                this._updateAutoplay();
            });
            this._visibilityObserver.observe(this);
        }
        this._updateAutoplay();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._stopAutoplay();
        this._resizeObserver?.disconnect();
        this._resizeObserver = null;
        this._visibilityObserver?.disconnect();
        this._visibilityObserver = null;
        this.removeEventListener('pointerenter', this._onPointerEnter);
        this.removeEventListener('pointerleave', this._onPointerLeave);
        this.removeEventListener('focusin', this._onFocusIn);
        this.removeEventListener('focusout', this._onFocusOut);
        this.ownerDocument.removeEventListener('visibilitychange', this._updateAutoplay);
    }

    firstUpdated() {
        if (typeof ResizeObserver === 'function' && this._track) {
            // The observer reports the track once right after it is observed,
            // after the browser's own layout: that first report is the initial
            // measure. Reading the track here, straight after the first render,
            // would force a synchronous layout instead.
            this._resizeObserver = new ResizeObserver(() => this._measure());
            this._resizeObserver.observe(this._track);
            return;
        }
        this._measure();
    }

    willUpdate(changed) {
        if (changed.has('roledescriptionLabel')) {
            const text = (this.roledescriptionLabel || '').trim();
            if (text) this.setAttribute('aria-roledescription', text);
            else this.removeAttribute('aria-roledescription');
        }
        if (changed.has('label')) {
            const text = (this.label || '').trim();
            if (text) this.setAttribute('aria-label', text);
            else if (changed.get('label')) this.removeAttribute('aria-label');
        }
    }

    updated(changed) {
        // An arrow disabled under the focus hands it to the other one.
        if (changed.has('_atLeft') || changed.has('_atRight')) {
            const active = this.shadowRoot?.activeElement;
            if (active?.disabled) {
                const other = this.shadowRoot.querySelector(
                    active.getAttribute('part') === 'prev-button' ? '[part="next-button"]' : '[part="prev-button"]'
                );
                if (other && !other.disabled) other.focus({ preventScroll: true });
            }
        }
    }

    _readPageBuilderSettings() {
        const source = this.closest('[data-content-type="products"]') ?? this;
        const data = source.dataset;
        if ('autoplay' in data) this.autoplay = data.autoplay === 'true';
        if (Number(data.autoplaySpeed) > 0) this.autoplayInterval = Number(data.autoplaySpeed);
        if ('infiniteLoop' in data) this.loop = data.infiniteLoop === 'true';
        if ('showArrows' in data) this.showArrows = data.showArrows === 'true';
        if ('showDots' in data) this.showDots = data.showDots === 'true';
        if (data.carouselMode === 'continuous') {
            // Core's center mode always wraps around.
            this.loop = true;
            if (data.centerPadding) {
                this.style.setProperty('--carousel-center-padding', data.centerPadding);
            }
        }
    }

    _measure() {
        const track = this._track;
        if (!track || !track.clientWidth) return;
        this._pageCount = Math.max(1, Math.ceil((track.scrollWidth - 1) / track.clientWidth));
        this._onScroll();
        this._placeArrows();
    }

    /** -1 in a right-to-left track, where `scrollLeft` runs from 0 down. */
    _direction() {
        return getComputedStyle(this).direction === 'rtl' ? -1 : 1;
    }

    /**
     * Which physical ends of the track are reached, from the rects of the
     * first and last items against the track's own rect.
     *
     * @returns {{ left: boolean, right: boolean }}
     */
    _ends() {
        const track = this._track;
        const items = track?.querySelector('slot')?.assignedElements() ?? [];
        if (!track || !track.clientWidth || items.length === 0) return { left: true, right: true };
        const box = track.getBoundingClientRect();
        const first = items[0].getBoundingClientRect();
        const last = items[items.length - 1].getBoundingClientRect();
        return {
            left: Math.min(first.left, last.left) >= box.left - 1,
            right: Math.max(first.right, last.right) <= box.right + 1,
        };
    }

    _onScroll() {
        const track = this._track;
        if (!track || !track.clientWidth) return;
        const ends = this._ends();
        this._atLeft = ends.left;
        this._atRight = ends.right;
        const atEnd = this._direction() > 0 ? ends.right : ends.left;
        this._currentPage = atEnd
            ? this._pageCount - 1
            : Math.round(Math.abs(track.scrollLeft) / track.clientWidth);
        this._updateInert();
    }

    /**
     * A slide the edge of the track crosses is `inert`: only a strip of its
     * wish list and compare buttons would show at the edge, a target nobody
     * can aim at. A slide entirely out of view stays reachable: with a coarse
     * pointer the arrows are hidden and the dots are off by default, so the
     * Tab key and a screen reader reach the next slides only through their
     * own controls (the focus scrolls the track to them). Run after every
     * move (scroll events) and size change (`_measure()`). The slide holding
     * the focus (`holder`) is left alone until the focus leaves it.
     *
     * @param {Element|null} [holder]
     */
    _updateInert(holder = this.ownerDocument.activeElement) {
        const track = this._track;
        const items = track?.querySelector('slot')?.assignedElements() ?? [];
        if (!track || !track.clientWidth || items.length === 0) return;
        const box = track.getBoundingClientRect();
        for (const item of items) {
            const rect = item.getBoundingClientRect();
            const visible = rect.right > box.left + 1 && rect.left < box.right - 1;
            const cut = visible && (rect.left < box.left - 1 || rect.right > box.right + 1);
            const inert = cut && !(holder instanceof Node && item.contains(holder));
            if (item.hasAttribute('inert') !== inert) item.toggleAttribute('inert', inert);
        }
    }

    /** From `lg` the arrows leave the track when the page has room beside it. */
    _placeArrows() {
        const arrow = this.shadowRoot?.querySelector('[part="prev-button"]');
        if (!arrow) return;
        const size = arrow.offsetWidth || 44;
        const host = this.getBoundingClientRect();
        const page = this.ownerDocument.documentElement.getBoundingClientRect().width;
        this.toggleAttribute('data-arrows-outside', host.left >= size && page - host.right >= size);
    }

    _goToPage(page) {
        const track = this._track;
        if (!track) return;
        this._stopForGood();
        track.scrollTo({ left: this._direction() * page * track.clientWidth, behavior: scrollBehavior() });
    }

    get _track() {
        return this.shadowRoot?.querySelector('[part="track"]');
    }

    get _autoplayWanted() {
        return this.autoplay && !this._paused && !prefersReducedMotion();
    }

    _onPointerEnter = () => { this._hovered = true; this._updateAutoplay(); };

    _onPointerLeave = () => { this._hovered = false; this._updateAutoplay(); };

    _onFocusIn = () => { this._focusWithin = true; this._updateAutoplay(); };

    _onFocusOut = (event) => {
        const next = event.relatedTarget;
        // The slide the focus leaves becomes inert when the track cuts it.
        this._updateInert(next);
        if (next && (this.contains(next) || this.shadowRoot?.contains(next))) return;
        this._focusWithin = false;
        this._updateAutoplay();
    };

    /** Runs the timer exactly while autoplay is wanted, seen and not held. */
    _updateAutoplay = () => {
        const run = this._autoplayWanted && !this._hovered && !this._focusWithin && this._onScreen
            && this.ownerDocument.visibilityState !== 'hidden';
        if (run) this._startAutoplay();
        else this._stopAutoplay();
    };

    _startAutoplay() {
        // Autoplay never runs for visitors who asked for reduced motion.
        if (this._autoplayTimer || prefersReducedMotion()) return;
        this._autoplayTimer = setInterval(() => {
            const track = this._track;
            if (!track) return;
            const dir = this._direction();
            const ends = this._ends();
            if (dir > 0 ? ends.right : ends.left) {
                if (!this.loop) {
                    this._stopAutoplay();
                    return;
                }
                track.scrollTo({ left: 0, behavior: scrollBehavior() });
            } else {
                track.scrollBy({ left: dir * this._itemWidth(), behavior: scrollBehavior() });
            }
        }, this.autoplayInterval);
    }

    _stopAutoplay() {
        if (this._autoplayTimer) {
            clearInterval(this._autoplayTimer);
            this._autoplayTimer = null;
        }
    }

    /** The shopper took over: autoplay does not come back by itself. */
    _stopForGood() {
        if (!this.autoplay || this._paused) return;
        this._paused = true;
        this._updateAutoplay();
    }

    _toggleAutoplay() {
        this._paused = !this._paused;
        this._updateAutoplay();
    }

    /** Distance from one item to the next, gap included. */
    _itemWidth() {
        const track = this._track;
        const assigned = track?.querySelector('slot')?.assignedElements() ?? [];
        if (assigned.length > 1) {
            const distance = Math.abs(assigned[1].getBoundingClientRect().left - assigned[0].getBoundingClientRect().left);
            if (distance > 0) return distance;
        }
        return assigned[0]?.getBoundingClientRect().width || track?.clientWidth || 200;
    }

    _prev() {
        const track = this._track;
        if (!track) return;
        this._stopForGood();
        if (this._ends().left) {
            if (this.loop) track.scrollTo({ left: this._direction() > 0 ? track.scrollWidth : 0, behavior: scrollBehavior() });
            return;
        }
        track.scrollBy({ left: -track.clientWidth, behavior: scrollBehavior() });
    }

    _next() {
        const track = this._track;
        if (!track) return;
        this._stopForGood();
        if (this._ends().right) {
            if (this.loop) track.scrollTo({ left: this._direction() > 0 ? 0 : -track.scrollWidth, behavior: scrollBehavior() });
            return;
        }
        track.scrollBy({ left: track.clientWidth, behavior: scrollBehavior() });
    }

    _renderArrows() {
        if (!this.showArrows) return nothing;
        const prevOff = !this.loop && this._atLeft;
        const nextOff = !this.loop && this._atRight;
        return html`
            <button
                part="prev-button"
                type="button"
                aria-label="${this.prevLabel}"
                ?disabled=${prevOff}
                aria-hidden=${prevOff ? 'true' : nothing}
                @click=${this._prev}
            >&#8249;</button>
            <button
                part="next-button"
                type="button"
                aria-label="${this.nextLabel}"
                ?disabled=${nextOff}
                aria-hidden=${nextOff ? 'true' : nothing}
                @click=${this._next}
            >&#8250;</button>
        `;
    }

    _renderAutoplayToggle() {
        if (!this.autoplay || prefersReducedMotion()) return nothing;
        return html`
            <button
                part="autoplay-toggle"
                type="button"
                aria-label="${this._paused ? this.playLabel : this.pauseLabel}"
                @click=${this._toggleAutoplay}
            >${this._paused
                ? html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"></path></svg>`
                : html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"></path></svg>`}</button>
        `;
    }

    _renderDots() {
        if (!this._dotsVisible) return nothing;
        return Array.from({ length: this._pageCount }, (_, page) => html`
            <button
                part="dot"
                type="button"
                aria-label="${this.dotLabel ? `${this.dotLabel} ${page + 1}` : page + 1}"
                aria-current="${page === this._currentPage ? 'true' : 'false'}"
                @click=${() => this._goToPage(page)}
            ></button>
        `);
    }

    get _dotsVisible() {
        return this.showDots && this._pageCount > 1;
    }

    get _fade() {
        if (!this._atLeft && !this._atRight) return 'both';
        if (!this._atLeft) return 'left';
        if (!this._atRight) return 'right';
        return nothing;
    }

    render() {
        return html`
            ${this._renderAutoplayToggle()}
            <div part="viewport">
                <div part="track" data-fade=${this._fade} @scroll=${this._onScroll}>
                    <slot @slotchange=${this._measure}></slot>
                </div>
                ${this._renderArrows()}
            </div>
            <div part="dots" ?hidden=${!this._dotsVisible}>${this._renderDots()}</div>
        `;
    }
}
