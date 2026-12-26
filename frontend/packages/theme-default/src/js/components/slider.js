// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { LitElement, html, css, nothing } from 'lit';
import { reducedMotion } from '../lib/motion-styles.js';
import { prefersReducedMotion } from '../lib/reduced-motion.js';

/** Events by which the visitor takes the slider over from autoplay. */
const INTERACTIONS = ['pointerdown', 'keydown', 'focusin'];

/**
 * Attribute converter for booleans that default to TRUE: the attribute may be
 * absent (keep the default) or carry an explicit "false".
 */
const explicitBoolean = {
    fromAttribute: (value) => value !== null && value !== 'false' && value !== '0',
    toAttribute: (value) => (value ? 'true' : 'false'),
};

/**
 * One-slide-per-view slider: each slotted child is a slide. The labels are
 * the translated copy the template passes; the English defaults only keep
 * the controls named without them. API: `goTo(index)`, `prev()`, `next()`.
 *
 * Semantics: the host is a `region` described as a carousel; each slide is a
 * group named by its position. With autoplay on, a pause / play button is
 * always shown; autoplay waits while the slider is off screen or the tab is
 * hidden, and stops for good once the visitor touches, clicks, focuses or
 * types inside the slider (the button starts it again).
 *
 * PageBuilder API: HyperionCms turns the stored slider into this element and
 * keeps the attributes core's slick widget reads, so whatever the merchant set
 * in the admin wins: `data-autoplay`, `data-autoplay-speed`, `data-fade`,
 * `data-infinite-loop`, `data-show-arrows`, `data-show-dots`.
 *
 * @summary One-slide-per-view slider with arrows, dots and autoplay.
 *
 * @attr autoplay - When present, the slides advance on their own.
 * @attr autoplay-interval - Milliseconds between two automatic moves (default 5000).
 * @attr show-arrows - "false" or "0" hides the previous and next arrows (shown by default).
 * @attr show-dots - Any value other than "false" or "0" shows one dot per slide (hidden by default).
 * @attr loop - "false" or "0" stops at the ends instead of wrapping (wraps by default).
 * @attr fade - When present, the slides cross-fade instead of sliding.
 * @attr label - Accessible name of the slider region.
 * @attr roledescription-label - `aria-roledescription` of the region (default "carousel").
 * @attr slide-label - Name of a slide, `%1` its position and `%2` the count (default "%1 of %2").
 * @attr prev-label - Name of the previous arrow (default "Previous slide").
 * @attr next-label - Name of the next arrow (default "Next slide").
 * @attr dot-label - Name of a dot, followed by the slide number (default "Go to slide").
 * @attr pause-label - Name of the autoplay button while the rotation runs (default "Stop automatic slide show").
 * @attr play-label - Name of the autoplay button while the rotation is stopped (default "Start automatic slide show").
 *
 * @fires hyperion-slide-change - Bubbles and is composed; `detail: { index }`, the new current slide (from 0). Sent whenever the current slide changes (arrows, dots, swipe, keys, autoplay, `goTo()`).
 *
 * @slot - The slides, one child each.
 *
 * @csspart viewport - Box of the track and the arrows.
 * @csspart track - The row of slides.
 * @csspart prev-button - The previous arrow.
 * @csspart next-button - The next arrow.
 * @csspart autoplay-toggle - The pause and play button.
 * @csspart dots - Row of the dots.
 * @csspart dot - One dot; the current one has `aria-current="true"`.
 *
 * @cssproperty --slide-gap - Gap between two slides (default 0px).
 * @cssproperty --slide-transition-duration - Duration of a move (the `slow` motion token).
 * @cssproperty --slider-button-background - Background of the arrows and the autoplay button.
 * @cssproperty --slider-button-color - Icon color of the arrows and the autoplay button.
 * @cssproperty --slider-button-focus-ring - Color of the focus outline of the controls.
 * @cssproperty --slider-dot-color - Color of a dot (the `field` token, 3:1 or more against the page).
 * @cssproperty --slider-dot-active-color - Color of the current dot, which is also drawn larger.
 *
 * @example
 * <hyperion-slider label="Featured" prev-label="Previous slide" next-label="Next slide" show-dots="true">
 *     <div>First slide</div>
 *     <div>Second slide</div>
 * </hyperion-slider>
 */
export class HyperionSlider extends LitElement {
    static properties = {
        autoplay: { type: Boolean, reflect: true },
        autoplayInterval: { type: Number, attribute: 'autoplay-interval', reflect: true },
        showArrows: { attribute: 'show-arrows', converter: explicitBoolean },
        showDots: { attribute: 'show-dots', converter: explicitBoolean },
        loop: { converter: explicitBoolean },
        fade: { type: Boolean, reflect: true },
        prevLabel: { type: String, attribute: 'prev-label' },
        nextLabel: { type: String, attribute: 'next-label' },
        dotLabel: { type: String, attribute: 'dot-label' },
        label: { type: String },
        roledescriptionLabel: { type: String, attribute: 'roledescription-label' },
        slideLabel: { type: String, attribute: 'slide-label' },
        pauseLabel: { type: String, attribute: 'pause-label' },
        playLabel: { type: String, attribute: 'play-label' },
        _currentIndex: { state: true },
        _slideCount: { state: true },
        _paused: { state: true },
    };

    static styles = [css`
        :host {
            --slide-gap: 0px;
            --slide-transition-duration: var(--hyperion-motion-slow);
            --slider-button-background: rgb(var(--color-surface-raised));
            --slider-button-color: rgb(var(--color-primary));
            --slider-button-focus-ring: rgb(var(--color-primary));
            --slider-dot-color: rgb(var(--color-field));
            --slider-dot-active-color: rgb(var(--color-primary));
            display: block;
            position: relative;
        }

        /* min-height set on the host (PageBuilder writes it there) has to
           reach the slides: each level hands it down. */
        [part="viewport"] {
            min-height: inherit;
            overflow: hidden;
            position: relative;
        }

        [part="track"] {
            display: flex;
            gap: var(--slide-gap);
            min-height: inherit;
            transition: transform var(--slide-transition-duration) var(--hyperion-ease-standard);
            will-change: transform;
            /* Vertical pans scroll the page; horizontal ones are the swipe,
               which the browser would otherwise cancel after a few pixels. */
            touch-action: pan-y;
        }

        slot {
            min-height: inherit;
        }

        ::slotted(*) {
            box-sizing: border-box;
            flex-shrink: 0;
            min-width: 100%;
            width: 100%;
        }

        :host([fade]) [part="track"] {
            display: grid;
            transform: none !important;
        }

        :host([fade]) ::slotted(*) {
            grid-area: 1 / 1;
            opacity: 0;
            transition: opacity var(--slide-transition-duration) var(--hyperion-ease-standard), visibility var(--slide-transition-duration);
            visibility: hidden;
        }

        :host([fade]) ::slotted([data-hyperion-active]) {
            opacity: 1;
            visibility: visible;
        }

        [part="prev-button"],
        [part="next-button"] {
            position: absolute;
            top: 50%;
            transform: translateY(-50%);
            background: var(--slider-button-background);
            color: var(--slider-button-color);
            border: none;
            cursor: pointer;
            padding: 0.5rem 0.75rem;
            font-size: 1.5rem;
            line-height: 1;
            z-index: 10;
        }

        [part="prev-button"]:disabled,
        [part="next-button"]:disabled {
            cursor: default;
            opacity: 0.35;
        }

        [part="prev-button"]:focus-visible,
        [part="next-button"]:focus-visible,
        [part="dot"]:focus-visible,
        [part="autoplay-toggle"]:focus-visible {
            outline: 2px solid var(--slider-button-focus-ring);
            outline-offset: 2px;
        }

        [part="prev-button"] { left: 0; }
        [part="next-button"] { right: 0; }

        [part="autoplay-toggle"] {
            position: absolute;
            inset-block-start: 0.5rem;
            inset-inline-end: 0.5rem;
            z-index: 11;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            inline-size: 2rem;
            block-size: 2rem;
            padding: 0;
            border: none;
            border-radius: 9999px;
            background: var(--slider-button-background);
            color: var(--slider-button-color);
            cursor: pointer;
        }

        [part="autoplay-toggle"] svg {
            inline-size: 1rem;
            block-size: 1rem;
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

        /* A dot fills the content box only, the current one the whole button:
           the size tells them apart without the color, and every button keeps
           its box when the current one changes. */
        [part="dot"] {
            background: var(--slider-dot-color) content-box;
            border: 0;
            border-radius: 9999px;
            cursor: pointer;
            box-sizing: border-box;
            height: 14px;
            padding: 3px;
            width: 14px;
        }

        [part="dot"][aria-current="true"] {
            background: var(--slider-dot-active-color);
        }
    `, reducedMotion];

    constructor() {
        super();
        this.autoplay         = false;
        this.autoplayInterval = 5000;
        this.showArrows       = true;
        this.showDots         = false;
        this.loop             = true;
        this.fade             = false;
        this.prevLabel        = 'Previous slide';
        this.nextLabel        = 'Next slide';
        this.dotLabel         = 'Go to slide';
        this.label            = '';
        this.roledescriptionLabel = 'carousel';
        this.slideLabel       = '%1 of %2';
        this.pauseLabel       = 'Stop automatic slide show';
        this.playLabel        = 'Start automatic slide show';
        this._currentIndex    = 0;
        this._slideCount      = 0;
        this._paused          = false;
        this._onScreen        = true;
        this._autoplayTimer   = null;
        this._pointerStartX   = null;
        this._suppressClick   = false;
        this._visibilityObserver = null;
    }

    connectedCallback() {
        super.connectedCallback();
        this._readPageBuilderSettings();
        if (!this.hasAttribute('role')) this.setAttribute('role', 'region');
        for (const type of INTERACTIONS) this.addEventListener(type, this._onInteraction);
        this.addEventListener('click', this._onClickCapture, true);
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
        this._visibilityObserver?.disconnect();
        this._visibilityObserver = null;
        for (const type of INTERACTIONS) this.removeEventListener(type, this._onInteraction);
        this.removeEventListener('click', this._onClickCapture, true);
        this.ownerDocument.removeEventListener('visibilitychange', this._updateAutoplay);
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
        if (changed.has('slideLabel')) this._syncSlides();
    }

    firstUpdated() {
        // `slotchange` is not guaranteed for children parsed before the upgrade.
        this.onSlotChange();
    }

    _readPageBuilderSettings() {
        const data = this.dataset;
        if ('autoplay' in data) this.autoplay = data.autoplay === 'true';
        if (Number(data.autoplaySpeed) > 0) this.autoplayInterval = Number(data.autoplaySpeed);
        if ('fade' in data) this.fade = data.fade === 'true';
        if ('infiniteLoop' in data) this.loop = data.infiniteLoop === 'true';
        if ('showArrows' in data) this.showArrows = data.showArrows === 'true';
        if ('showDots' in data) this.showDots = data.showDots === 'true';
    }

    get _autoplayWanted() {
        return this.autoplay && !this._paused && !prefersReducedMotion();
    }

    /** Runs the timer exactly while autoplay is wanted and the slider is seen. */
    _updateAutoplay = () => {
        const run = this._autoplayWanted && this._onScreen && this._slideCount > 1
            && this.ownerDocument.visibilityState !== 'hidden';
        if (run) this._startAutoplay();
        else this._stopAutoplay();
    };

    /**
     * The visitor took over (a touch, a click, the keyboard or the focus
     * inside the slider): autoplay does not come back by itself. The pause /
     * play button is the exception, it decides on its own.
     */
    _onInteraction = (event) => {
        if (event.composedPath().some((node) => node?.getAttribute?.('part') === 'autoplay-toggle')) return;
        if (!this.autoplay || this._paused) return;
        this._paused = true;
        this._updateAutoplay();
    };

    _toggleAutoplay() {
        this._paused = !this._paused;
        this._updateAutoplay();
    }

    _startAutoplay() {
        // Autoplay never runs for visitors who asked for reduced motion.
        if (this._autoplayTimer || prefersReducedMotion()) return;
        this._autoplayTimer = setInterval(() => {
            if (!this.loop && this._currentIndex >= this._slideCount - 1) {
                this._stopAutoplay();
                return;
            }
            this.next();
        }, this.autoplayInterval);
    }

    _stopAutoplay() {
        if (this._autoplayTimer) {
            clearInterval(this._autoplayTimer);
            this._autoplayTimer = null;
        }
    }

    onSlotChange() {
        this._slideCount = this.children.length;
        if (this._currentIndex >= this._slideCount && this._slideCount > 0) {
            this._currentIndex = 0;
        }
        this._syncSlides();
        this._updateAutoplay();
    }

    /**
     * Off-screen slides stay in the DOM (crawlers, no-JS) but must not take
     * focus or be announced; the active one is flagged for the fade styles.
     * Each slide is a group named by its position ("2 of 5").
     */
    _syncSlides() {
        const slides = Array.from(this.children);
        const template = this.slideLabel || '%1 of %2';
        slides.forEach((slide, index) => {
            const active = index === this._currentIndex;
            slide.toggleAttribute('data-hyperion-active', active);
            slide.toggleAttribute('inert', !active);
            if (!slide.hasAttribute('role')) slide.setAttribute('role', 'group');
            slide.setAttribute('aria-label', template
                .replace('%1', String(index + 1))
                .replace('%2', String(slides.length)));
        });
    }

    goTo(index) {
        if (!this._slideCount || index === this._currentIndex) return;
        if (index < 0 || index >= this._slideCount) {
            if (!this.loop) return;
            index = (index + this._slideCount) % this._slideCount;
        }
        this._currentIndex = index;
        this._syncSlides();
        this._emitChange();
    }

    prev() {
        this.goTo(this._currentIndex - 1);
    }

    next() {
        this.goTo(this._currentIndex + 1);
    }

    _emitChange() {
        this.dispatchEvent(new CustomEvent('hyperion-slide-change', {
            bubbles: true,
            composed: true,
            detail: { index: this._currentIndex },
        }));
    }

    _onPointerDown(e) {
        if (e.button !== undefined && e.button !== 0) return;
        // A new gesture: a click held back after an earlier swipe that never
        // produced one (touch) must not swallow this tap.
        this._suppressClick = false;
        this._pointerStartX = e.clientX;
        try {
            e.currentTarget?.setPointerCapture?.(e.pointerId);
        } catch {
            // The pointer is already gone: nothing to capture.
        }
    }

    _onPointerUp(e) {
        if (this._pointerStartX === null) return;
        const delta = e.clientX - this._pointerStartX;
        this._pointerStartX = null;
        if (Math.abs(delta) < 50) return;
        // A drag is a swipe, not a click on the slide's link.
        this._suppressClick = true;
        delta < 0 ? this.next() : this.prev();
    }

    // Capture phase on the host: the click reaches neither the slide's link
    // nor any other listener.
    _onClickCapture = (e) => {
        if (!this._suppressClick) return;
        this._suppressClick = false;
        e.preventDefault();
        e.stopPropagation();
    };

    _onPointerMove(e) {
        // Track only -- prevents text selection during drag.
        if (this._pointerStartX !== null) e.preventDefault();
    }

    _renderArrows() {
        if (!this.showArrows || this._slideCount < 2) return nothing;
        const atStart = !this.loop && this._currentIndex === 0;
        const atEnd = !this.loop && this._currentIndex === this._slideCount - 1;
        return html`
            <button
                part="prev-button"
                type="button"
                aria-label="${this.prevLabel}"
                ?disabled=${atStart}
                @click=${this.prev}
            >&#8249;</button>
            <button
                part="next-button"
                type="button"
                aria-label="${this.nextLabel}"
                ?disabled=${atEnd}
                @click=${this.next}
            >&#8250;</button>
        `;
    }

    _renderAutoplayToggle() {
        if (!this.autoplay || this._slideCount < 2) return nothing;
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
        return Array.from({ length: this._slideCount }, (_, index) => html`
            <button
                part="dot"
                type="button"
                aria-label="${this.dotLabel ? `${this.dotLabel} ${index + 1}` : index + 1}"
                aria-current="${index === this._currentIndex ? 'true' : 'false'}"
                @click=${() => this.goTo(index)}
            ></button>
        `);
    }

    get _dotsVisible() {
        return this.showDots && this._slideCount > 1;
    }

    render() {
        const offset = this._currentIndex * 100;
        return html`
            <div part="viewport">
                <div
                    part="track"
                    style="transform: translateX(-${offset}%);"
                    aria-live="${this._autoplayWanted ? 'off' : 'polite'}"
                    @pointerdown=${this._onPointerDown}
                    @pointermove=${this._onPointerMove}
                    @pointerup=${this._onPointerUp}
                    @pointercancel=${() => { this._pointerStartX = null; }}
                >
                    <slot @slotchange=${this.onSlotChange}></slot>
                </div>
                ${this._renderArrows()}
                ${this._renderAutoplayToggle()}
            </div>
            <div part="dots" ?hidden=${!this._dotsVisible}>${this._renderDots()}</div>
        `;
    }
}
