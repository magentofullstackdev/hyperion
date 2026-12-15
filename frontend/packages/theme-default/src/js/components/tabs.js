// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { LitElement, html, css, nothing } from 'lit';
import { reducedMotion } from '../lib/motion-styles.js';

/** Widths of the Tailwind breakpoints `accordion-below` accepts. */
const BREAKPOINTS = { sm: 640, md: 768, lg: 1024, xl: 1280 };

/** Where the browser reveals `hidden="until-found"` content for find in page and fragment links. */
const UNTIL_FOUND = typeof HTMLElement !== 'undefined' && 'onbeforematch' in HTMLElement.prototype;

/** `decodeURIComponent` that gives a malformed escape back as it is. */
function safeDecode(value) {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

/** The label of a panel, also before its element is upgraded. */
const labelOf = (tab) => tab.label || tab.getAttribute('label') || '';

// --- hyperion-tab (child component) -----------------------------------------

/**
 * A panel of `<hyperion-tabs>`. The parent shows or hides it through the
 * `hidden` attribute: a closed panel is `hidden="until-found"` where the
 * browser supports it (laid out as an empty box, its text still reachable by
 * find in page), plainly hidden elsewhere. The parent also gives it its
 * `slot` name.
 *
 * @summary One panel of a tab set.
 *
 * @attr label - Text of the tab button or the accordion header of this panel.
 * @attr active - Set by the parent while the panel is open.
 *
 * @slot - The content of the panel.
 *
 * @example
 * <hyperion-tab label="Details">...</hyperion-tab>
 */
export class HyperionTab extends LitElement {
    static properties = {
        label: { type: String },
        active: { type: Boolean, reflect: true },
    };

    static styles = [css`
        :host {
            display: block;
        }
        :host([hidden]:not([hidden="until-found"])) {
            display: none;
        }
    `, reducedMotion];

    constructor() {
        super();
        this.label  = '';
        this.active = false;
    }

    render() {
        return html`<slot></slot>`;
    }
}

// --- hyperion-tabs (parent component) ---------------------------------------
let _tabsInstanceCounter = 0;

/**
 * Tab set over its `<hyperion-tab>` children: a tab strip (`role="tablist"`,
 * one panel open) or, below the `accordion-below` breakpoint, an accordion
 * in which several items may be open. Switching between the two keeps the
 * open panel. A link to an element inside a closed panel (`#reviews`) and a
 * find in page match open the panel that holds it. API: `activate(index)`.
 *
 * Light DOM contract: the `<hyperion-tab>` children are the panels; every
 * other child stays in the default slot (the product page prints its
 * skeleton there, which the theme stylesheet shows only until the element
 * is defined).
 *
 * @summary Tabs that turn into an accordion on small screens.
 *
 * @attr tablist-label - Accessible name of the tab list.
 * @attr accordion-below - Breakpoint (`sm`, `md`, `lg` or `xl`) below which the set is an accordion; empty keeps the tabs at every width.
 *
 * @fires hyperion-tabs-change - Bubbles and is composed; `detail: { index }`, the panel opened. Sent when a panel opens (a tab, an accordion header, `activate()`, a link or find in page); closing an accordion item sends nothing.
 *
 * @slot - The `<hyperion-tab>` panels (each is moved to a named slot of its own) and the skeleton.
 *
 * @csspart tab-list - Row of the tab buttons.
 * @csspart tab - A tab button (`aria-selected`).
 * @csspart panel - Box of the open panel in the tab layout.
 * @csspart accordion - Box of the accordion items.
 * @csspart accordion-item - One item of the accordion.
 * @csspart accordion-heading - Heading (level 2) that holds an accordion header.
 * @csspart accordion-header - The button that opens or closes an item (`aria-expanded`).
 * @csspart accordion-icon - Chevron of an accordion header.
 * @csspart accordion-panel - Box of a panel in the accordion layout.
 *
 * @cssproperty --tabs-background - Background of the tab list.
 * @cssproperty --tabs-border-color - Rule under the tab list and between accordion items.
 * @cssproperty --tabs-active-color - Text and underline of the selected tab, and the focus outline.
 * @cssproperty --tabs-text-color - Text of a tab and color of the accordion chevron.
 * @cssproperty --tabs-heading-color - Text of an accordion header.
 * @cssproperty --tabs-header-padding - Padding of a tab button (default `0.75rem 1rem`).
 *
 * @example
 * <hyperion-tabs class="block" accordion-below="md" tablist-label="Product information">
 *     <hyperion-tab label="Details">...</hyperion-tab>
 *     <hyperion-tab label="Reviews">...</hyperion-tab>
 * </hyperion-tabs>
 */
export class HyperionTabs extends LitElement {
    static properties = {
        tablistLabel: { type: String, attribute: 'tablist-label' },
        accordionBelow: { type: String, attribute: 'accordion-below' },
        _activeIndex: { state: true },
        _tabs: { state: true },
        _accordion: { state: true },
        _open: { state: true },
    };

    static styles = [css`
        :host {
            --tabs-background: rgb(var(--color-surface));
            --tabs-border-color: rgb(var(--color-subtle));
            --tabs-active-color: rgb(var(--color-primary));
            --tabs-text-color: rgb(var(--color-secondary));
            --tabs-heading-color: rgb(var(--color-heading));
            --tabs-header-padding: 0.75rem 1rem;
            display: block;
        }

        [part="tab-list"] {
            display: flex;
            /* Narrower than the labels (three tabs at 320px) the strip wraps
               instead of widening the page: a tab is never split over two
               lines, a row is. The skeleton strip (product/view.phtml) wraps
               the same way. */
            flex-wrap: wrap;
            border-block-end: 1px solid var(--tabs-border-color);
            background: var(--tabs-background);
        }

        [part="tab"] {
            background: transparent;
            border: none;
            border-block-end: 2px solid transparent;
            color: var(--tabs-text-color);
            cursor: pointer;
            padding: var(--tabs-header-padding);
            margin-block-end: -1px;
            /* The page's font, not the UA button font: the server rendered strip
               skeleton (product/view.phtml) must measure the same (CLS). */
            font: inherit;
            line-height: 1.5;
            white-space: nowrap;
        }

        [part="tab"][aria-selected="true"] {
            color: var(--tabs-active-color);
            border-block-end-color: var(--tabs-active-color);
        }

        [part="tab"]:focus-visible,
        [part="accordion-header"]:focus-visible {
            outline: 2px solid var(--tabs-active-color);
            outline-offset: 2px;
        }

        [part="panel"] {
            padding: 1rem 0;
        }

        /* Accordion: one disclosure per tab, a rule under each item. The
           header is 48px high (24px line, 12px above and below); its end
           keeps 2rem for the chevron, so a long label wraps at the same
           width as the phone skeleton of product/view.phtml. */
        [part="accordion-item"] {
            border-block-end: 1px solid var(--tabs-border-color);
        }

        [part="accordion-heading"] {
            margin: 0;
        }

        [part="accordion-header"] {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.75rem;
            inline-size: 100%;
            min-block-size: 3rem;
            padding: 0.75rem 0;
            border: none;
            background: transparent;
            color: var(--tabs-heading-color);
            cursor: pointer;
            font: inherit;
            font-weight: 600;
            line-height: 1.5;
            text-align: start;
        }

        [part="accordion-icon"] {
            flex: none;
            inline-size: 1.25rem;
            block-size: 1.25rem;
            color: var(--tabs-text-color);
            transition: rotate var(--hyperion-motion-fast) var(--hyperion-ease-standard);
        }

        [aria-expanded="true"] > [part="accordion-icon"] {
            rotate: 180deg;
        }

        /* An open panel ends with 1rem before the rule; a closed one is an
           empty box (no padding), so the items stay 49px apart. */
        ::slotted(hyperion-tab:not([hidden])) {
            padding-block-end: 1rem;
        }

        @media (forced-colors: active) {
            [part="tab"][aria-selected="true"] {
                border-block-end-color: Highlight;
            }
        }
    `, reducedMotion];

    constructor() {
        super();
        this.tablistLabel   = '';
        this.accordionBelow = '';
        this._activeIndex   = 0;
        this._tabs          = [];
        this._accordion     = false;
        this._open          = new Set([0]);
        this._uid           = `htabs-${++_tabsInstanceCounter}`;
        this._media         = null;
        this._onMediaChange = () => this._setAccordion(Boolean(this._media?.matches));
        this._onHashChange  = () => this._revealHashTarget();
        this._onBeforeMatch = (event) => this._reveal(this._tabs.indexOf(event.target));
    }

    connectedCallback() {
        super.connectedCallback();
        window.addEventListener('hashchange', this._onHashChange);
        this.addEventListener('beforematch', this._onBeforeMatch);
        this._watchMedia();
        // The panels are known before the first render, so no frame shows
        // them all before `slotchange` reports them.
        this.onSlotChange();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        window.removeEventListener('hashchange', this._onHashChange);
        this.removeEventListener('beforematch', this._onBeforeMatch);
        this._media?.removeEventListener?.('change', this._onMediaChange);
        this._media = null;
    }

    willUpdate(changed) {
        if (changed.has('accordionBelow') && this.isConnected) this._watchMedia();
    }

    _watchMedia() {
        this._media?.removeEventListener?.('change', this._onMediaChange);
        this._media = null;
        const width = BREAKPOINTS[String(this.accordionBelow || '').trim()];
        if (width && typeof window.matchMedia === 'function') {
            this._media = window.matchMedia(`(max-width: ${width - 0.02}px)`);
            this._media.addEventListener?.('change', this._onMediaChange);
        }
        this._setAccordion(Boolean(this._media?.matches));
    }

    // Switching presentation keeps what the shopper sees: the open tab of the
    // strip is the open item of the accordion, and back.
    _setAccordion(accordion) {
        if (accordion === this._accordion) return;
        if (accordion) {
            this._open = new Set([this._activeIndex]);
        } else if (!this._open.has(this._activeIndex) && this._open.size) {
            this._activeIndex = Math.min(...this._open);
        }
        this._accordion = accordion;
        this._applyActiveState();
    }

    onSlotChange() {
        const tabs = [...this.children].filter(
            el => el.tagName?.toLowerCase() === 'hyperion-tab'
        );
        // Each panel goes to its own named slot, so the accordion can place it
        // under its header; the default slot still reports new children.
        tabs.forEach((tab, i) => {
            const name = `tab-${i}`;
            if (tab.getAttribute('slot') !== name) tab.setAttribute('slot', name);
        });
        const same = tabs.length === this._tabs.length && tabs.every((tab, i) => tab === this._tabs[i]);
        if (!same) this._tabs = tabs;
        if (this._activeIndex >= tabs.length) this._activeIndex = 0;
        this._applyActiveState();
        if (!same) this._revealHashTarget();
    }

    /**
     * A link such as `#reviews` or `#review-form` may point inside a tab
     * that is not the open one: open that tab, then scroll to the target.
     */
    _revealHashTarget() {
        const id = safeDecode(window.location.hash.slice(1));
        if (!id) return;
        const target = document.getElementById(id);
        const index = target ? this._tabs.findIndex((tab) => tab.contains(target)) : -1;
        if (index === -1) return;
        if (!this._isOpen(index)) this._reveal(index);
        this.updateComplete.then(() => target.scrollIntoView({ block: 'start' }));
    }

    _isOpen(i) {
        return this._accordion ? this._open.has(i) : i === this._activeIndex;
    }

    // Opens a panel without closing the others of the accordion (find in
    // page, a fragment link).
    _reveal(i) {
        if (i < 0) return;
        if (this._accordion) {
            this._toggle(i, true);
        } else {
            this.activate(i);
        }
    }

    activate(i) {
        this._activeIndex = i;
        if (this._accordion) this._open = new Set([...this._open, i]);
        this._applyActiveState();
        this._dispatchChange(i);
    }

    _toggle(i, force) {
        const open = force ?? !this._open.has(i);
        const next = new Set(this._open);
        if (open) {
            next.add(i);
            this._activeIndex = i;
        } else {
            next.delete(i);
        }
        this._open = next;
        this._applyActiveState();
        if (open) this._dispatchChange(i);
    }

    _dispatchChange(index) {
        this.dispatchEvent(new CustomEvent('hyperion-tabs-change', {
            bubbles: true,
            composed: true,
            detail: { index },
        }));
    }

    _applyActiveState() {
        this._tabs.forEach((tab, i) => {
            const isOpen = this._isOpen(i);
            tab.toggleAttribute('active', isOpen);
            if (isOpen) {
                tab.removeAttribute('hidden');
            } else {
                tab.setAttribute('hidden', UNTIL_FOUND ? 'until-found' : '');
            }
        });
        if (this._accordion) return;
        // Sync tabindex on tab buttons after next render
        this.updateComplete.then(() => {
            const buttons = this.shadowRoot?.querySelectorAll('[part="tab"]') ?? [];
            buttons.forEach((btn, i) => {
                btn.setAttribute('tabindex', i === this._activeIndex ? '0' : '-1');
                btn.setAttribute('aria-selected', String(i === this._activeIndex));
            });
        });
    }

    onKeyDown(e) {
        const count = this._tabs.length;
        // Alt+Arrow (Back), Cmd+Arrow and the like stay the browser's.
        if (!count || e.altKey || e.ctrlKey || e.metaKey) return;
        let next = this._activeIndex;
        // The strip runs from the inline start: a right to left page mirrors the arrows.
        const rtl = getComputedStyle(this).direction === 'rtl';
        const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
        const backward = rtl ? 'ArrowRight' : 'ArrowLeft';
        switch (e.key) {
            case forward:
                e.preventDefault();
                next = (this._activeIndex + 1) % count;
                break;
            case backward:
                e.preventDefault();
                next = (this._activeIndex - 1 + count) % count;
                break;
            case 'Home':
                e.preventDefault();
                next = 0;
                break;
            case 'End':
                e.preventDefault();
                next = count - 1;
                break;
            case 'Enter':
            case ' ': {
                e.preventDefault();
                const focused = this.shadowRoot?.activeElement;
                const buttons = [...(this.shadowRoot?.querySelectorAll('[part="tab"]') ?? [])];
                const idx     = buttons.indexOf(focused);
                if (idx !== -1) this.activate(idx);
                return;
            }
            default:
                return;
        }
        this.activate(next);
        this.updateComplete.then(() => {
            this.shadowRoot?.querySelectorAll('[part="tab"]')[next]?.focus();
        });
    }

    _renderTabs() {
        const uid = this._uid;
        return html`
            <div
                part="tab-list"
                role="tablist"
                aria-label="${this.tablistLabel || nothing}"
                @keydown=${this.onKeyDown}
            >
                ${this._tabs.map((tab, i) => html`
                    <button
                        part="tab"
                        role="tab"
                        id="hyperion-tab-${i}-${uid}"
                        aria-selected="${i === this._activeIndex}"
                        aria-controls="hyperion-panel-${uid}"
                        tabindex="${i === this._activeIndex ? '0' : '-1'}"
                        @click=${() => this.activate(i)}
                    >${labelOf(tab)}</button>
                `)}
            </div>
            <div
                part="panel"
                role="tabpanel"
                id="hyperion-panel-${uid}"
                aria-labelledby="hyperion-tab-${this._activeIndex}-${uid}"
            >
                ${this._tabs.map((_, i) => html`<slot name="tab-${i}"></slot>`)}
            </div>
        `;
    }

    _renderAccordion() {
        const uid = this._uid;
        return html`
            <div part="accordion">
                ${this._tabs.map((tab, i) => html`
                    <div part="accordion-item">
                        <div part="accordion-heading" role="heading" aria-level="2">
                            <button
                                type="button"
                                part="accordion-header"
                                id="hyperion-tab-${i}-${uid}"
                                aria-expanded="${this._open.has(i)}"
                                aria-controls="hyperion-panel-${i}-${uid}"
                                @click=${() => this._toggle(i)}
                            >
                                <span>${labelOf(tab)}</span>
                                <svg part="accordion-icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false">
                                    <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z" clip-rule="evenodd"/>
                                </svg>
                            </button>
                        </div>
                        <div part="accordion-panel" id="hyperion-panel-${i}-${uid}">
                            <slot name="tab-${i}"></slot>
                        </div>
                    </div>
                `)}
            </div>
        `;
    }

    render() {
        return html`
            ${this._accordion ? this._renderAccordion() : this._renderTabs()}
            <slot @slotchange=${this.onSlotChange}></slot>
        `;
    }
}
