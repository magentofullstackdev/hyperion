// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { LitElement, html, css } from 'lit';
import { reducedMotion } from '../lib/motion-styles.js';

// --- hyperion-accordion-item (child component) -------------------------------
let _accordionItemCounter = 0;

/**
 * One section of a `<hyperion-accordion>`: a header button that shows the
 * `label` and a body region that holds the slotted content. Enter or Space on
 * the header asks the parent to toggle the section, the arrow keys ask it to
 * move the focus; the parent decides, so a single-open accordion closes the
 * other sections.
 *
 * @summary A collapsible section of `<hyperion-accordion>`.
 *
 * @attr label - Text of the header button.
 * @attr open - Present while the body is shown; set it in the markup to render the section open.
 *
 * @fires hyperion-accordion-item-toggle - Bubbles and is composed; `detail: { item }` is this element. Sent when the header is clicked or Enter or Space is pressed on it; the parent accordion handles it.
 * @fires hyperion-accordion-item-focus-next - Bubbles and is composed; `detail: { item, direction }`, `direction` 1 for ArrowDown and -1 for ArrowUp on the header. The parent accordion moves the focus to the neighbor section.
 *
 * @slot - Content of the body region.
 *
 * @csspart item - Wrapper of the header and the body, with the bottom border.
 * @csspart header - The header button.
 * @csspart body - The body region (`role="region"`, labeled by the header).
 *
 * @cssproperty --accordion-header-background - Background of the header (inherited from the parent accordion).
 * @cssproperty --accordion-header-color - Text color of the header.
 * @cssproperty --accordion-header-padding - Padding of the header.
 * @cssproperty --accordion-body-padding - Padding of the body.
 * @cssproperty --accordion-border-color - Color of the border between sections.
 *
 * @example
 * <hyperion-accordion-item label="Details" open>
 *     <p>Body text of the section.</p>
 * </hyperion-accordion-item>
 */
export class HyperionAccordionItem extends LitElement {
    static properties = {
        label: { type: String },
        open: { type: Boolean, reflect: true },
    };

    static styles = [css`
        :host {
            display: block;
        }

        [part="header"] {
            display: flex;
            align-items: center;
            justify-content: space-between;
            width: 100%;
            background: var(--accordion-header-background, rgb(var(--color-surface-raised)));
            color: var(--accordion-header-color, rgb(var(--color-secondary)));
            border: none;
            cursor: pointer;
            padding: var(--accordion-header-padding, 1rem);
            text-align: start;
        }

        [part="header"]:focus-visible {
            outline: 2px solid rgb(var(--color-primary));
            outline-offset: 2px;
        }

        [part="body"] {
            padding: var(--accordion-body-padding, 1rem);
        }

        [part="body"][hidden] {
            display: none;
        }

        [part="item"] {
            border-bottom: 1px solid var(--accordion-border-color, rgb(var(--color-subtle)));
        }
    `, reducedMotion];

    constructor() {
        super();
        this.label = '';
        this.open  = false;
        this._uid  = `hacc-${++_accordionItemCounter}`;
    }

    _toggle() {
        this.dispatchEvent(new CustomEvent('hyperion-accordion-item-toggle', {
            bubbles: true,
            composed: true,
            detail: { item: this },
        }));
    }

    _onKeyDown(e) {
        switch (e.key) {
            case 'Enter':
            case ' ':
                e.preventDefault();
                this._toggle();
                break;
            case 'ArrowDown':
                e.preventDefault();
                this.dispatchEvent(new CustomEvent('hyperion-accordion-item-focus-next', {
                    bubbles: true, composed: true, detail: { item: this, direction: 1 },
                }));
                break;
            case 'ArrowUp':
                e.preventDefault();
                this.dispatchEvent(new CustomEvent('hyperion-accordion-item-focus-next', {
                    bubbles: true, composed: true, detail: { item: this, direction: -1 },
                }));
                break;
        }
    }

    focusHeader() {
        this.shadowRoot?.querySelector('[part="header"]')?.focus();
    }

    render() {
        const uid = this._uid;
        return html`
            <div part="item">
                <button
                    part="header"
                    role="button"
                    aria-expanded="${this.open}"
                    aria-controls="hacc-body-${uid}"
                    id="hacc-trigger-${uid}"
                    @click=${this._toggle}
                    @keydown=${this._onKeyDown}
                >
                    <span>${this.label}</span>
                    <span aria-hidden="true">${this.open ? '\u2212' : '+'}</span>
                </button>
                <div
                    part="body"
                    role="region"
                    id="hacc-body-${uid}"
                    aria-labelledby="hacc-trigger-${uid}"
                    ?hidden=${!this.open}
                >
                    <slot></slot>
                </div>
            </div>
        `;
    }
}

// --- hyperion-accordion (parent component) -----------------------------------
/**
 * Groups `<hyperion-accordion-item>` children, which must be its direct
 * children. It keeps one section open at a time unless `allow-multiple` is
 * present: of the items rendered `open` it keeps the first, and opening a
 * section closes the others. The arrow keys move the focus from one header
 * to the next.
 *
 * @summary An accordion of collapsible sections.
 *
 * @attr allow-multiple - When present, several sections may be open at once.
 *
 * @slot - The `<hyperion-accordion-item>` elements.
 *
 * @cssproperty --accordion-background - Background of the accordion.
 * @cssproperty --accordion-border-color - Color of the outer border and of the borders between sections.
 * @cssproperty --accordion-header-background - Background of the section headers.
 * @cssproperty --accordion-header-color - Text color of the section headers.
 * @cssproperty --accordion-header-padding - Padding of the section headers.
 * @cssproperty --accordion-body-padding - Padding of the section bodies.
 *
 * @example
 * <hyperion-accordion>
 *     <hyperion-accordion-item label="Details" open><p>Details text.</p></hyperion-accordion-item>
 *     <hyperion-accordion-item label="Shipping"><p>Shipping text.</p></hyperion-accordion-item>
 * </hyperion-accordion>
 */
export class HyperionAccordion extends LitElement {
    static properties = {
        allowMultiple: { type: Boolean, attribute: 'allow-multiple', reflect: true },
        _openItems: { state: true },
        _itemCount: { state: true },
    };

    static styles = [css`
        :host {
            --accordion-background: rgb(var(--color-surface));
            --accordion-border-color: rgb(var(--color-subtle));
            --accordion-header-background: rgb(var(--color-surface-raised));
            --accordion-header-color: rgb(var(--color-secondary));
            --accordion-header-padding: 1rem;
            --accordion-body-padding: 1rem;
            display: block;
            background: var(--accordion-background);
            border: 1px solid var(--accordion-border-color);
        }
    `, reducedMotion];

    constructor() {
        super();
        this.allowMultiple = false;
        this._openItems    = new Set();
        this._itemCount    = 0;
        this._onItemToggle     = this._onItemToggle.bind(this);
        this._onItemFocusNext  = this._onItemFocusNext.bind(this);
    }

    connectedCallback() {
        super.connectedCallback();
        this.addEventListener('hyperion-accordion-item-toggle',    this._onItemToggle);
        this.addEventListener('hyperion-accordion-item-focus-next', this._onItemFocusNext);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.removeEventListener('hyperion-accordion-item-toggle',    this._onItemToggle);
        this.removeEventListener('hyperion-accordion-item-focus-next', this._onItemFocusNext);
    }

    _getItems() {
        // Direct-children filter instead of `:scope > hyperion-accordion-item`
        // -- the `:scope` pseudo-class is unreliable outside real browsers
        // (e.g. happy-dom returns an empty list) and tag-name filtering on
        // `this.children` is equivalent here since every item is a direct
        // child by the component contract.
        return [...this.children].filter(
            el => el.tagName?.toLowerCase() === 'hyperion-accordion-item'
        );
    }

    _onSlotChange() {
        const items = this._getItems();
        this._itemCount = items.length;
        // The items inherit the host's `--accordion-*` properties as light DOM
        // children. Items rendered `open` are the initial state; a single-open
        // accordion keeps the first of them.
        const open = items.flatMap((item, index) => (item.open || item.hasAttribute('open') ? [index] : []));
        const kept = this.allowMultiple ? open : open.slice(0, 1);
        items.forEach((item, index) => {
            if (!kept.includes(index)) item.open = false;
        });
        this._openItems = new Set(kept);
    }

    _onItemToggle(e) {
        const item  = e.detail.item;
        const items = this._getItems();
        const idx   = items.indexOf(item);
        if (idx === -1) return;

        const newOpen = new Set(this._openItems);

        if (newOpen.has(idx)) {
            newOpen.delete(idx);
            item.open = false;
        } else {
            if (!this.allowMultiple) {
                newOpen.clear();
                items.forEach((it, i) => { if (i !== idx) it.open = false; });
            }
            newOpen.add(idx);
            item.open = true;
        }

        this._openItems = newOpen;
    }

    _onItemFocusNext(e) {
        const items = this._getItems();
        const idx   = items.indexOf(e.detail.item);
        if (idx === -1) return;
        const next = idx + e.detail.direction;
        if (next >= 0 && next < items.length) {
            items[next].focusHeader();
        }
    }

    render() {
        return html`
            <slot @slotchange=${this._onSlotChange}></slot>
        `;
    }
}
