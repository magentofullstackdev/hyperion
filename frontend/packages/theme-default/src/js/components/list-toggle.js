// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev


import { LitElement, nothing } from 'lit';
import { subscribe } from '../lib/list-state.js';
import { recordComparedFromElement } from '../lib/product-history.js';

const LABEL_SELECTOR = '[data-hyperion-toggle-label]';

/**
 * Wish list or compare button with the membership state. It wraps the
 * server-rendered htmx form (progressive enhancement: without the script the
 * form still posts the native add action). Once upgraded it:
 *
 *   * reflects membership as the `active` attribute (styled by
 *     `_components.css`), sets `aria-pressed` and `title` on the button and
 *     swaps the visible label (`add-label` / `remove-label`) when the button
 *     has one; the accessible name of an icon button (its `aria-label`)
 *     stays, `aria-pressed` carries the state, which also keeps the selected
 *     look in forced colors (an outline on `[aria-pressed="true"]`, where the
 *     tint and the fill are gone);
 *   * turns the same click into a remove when the product is already in the
 *     list, by rewriting the outgoing htmx request in `htmx:configRequest`
 *     (`remove-url`, plus `remove-param` set to the wish list item id when
 *     the list needs it);
 *   * after a successful add to compare, records the product in the recently
 *     compared history (`lib/product-history.js`).
 *
 * State comes from `lib/list-state.js`, that is from the header fragments
 * that every add and remove response refreshes out of band, so all toggles
 * of the same product on the page (grid tile, product page) stay in sync.
 *
 * Light DOM contract: one form with a submit button inside the element; an
 * optional `[data-hyperion-toggle-label]` element holds the visible label.
 *
 * @summary Wish list or compare toggle that keeps the membership state.
 *
 * @attr kind - `wishlist` (default) or `compare`.
 * @attr product-id - Catalog product id.
 * @attr remove-url - POST URL of the remove action.
 * @attr remove-param - Optional request parameter that carries the list item id (`item` for the wish list).
 * @attr add-label - Label and title while the product is not in the list (optional: the button's server-rendered title and label are kept).
 * @attr remove-label - Label and title while the product is in the list.
 * @attr active - Present while the product is in the list; set by the element.
 *
 * @example
 * <hyperion-list-toggle kind="wishlist" product-id="42" remove-url="/wishlist/index/remove/" remove-param="item" remove-label="In Wish List">
 *     <form action="/wishlist/index/add/" method="post" hx-post="/wishlist/index/add/" hx-target="#hyperion-notification"
 *           hx-swap="outerHTML" hx-select="#hyperion-notification" hx-sync="this:drop">
 *         <input type="hidden" name="product" value="42">
 *         <button type="submit" aria-label="Add Fusion Backpack to Wish List" title="Add to Wish List">...</button>
 *     </form>
 * </hyperion-list-toggle>
 */
export class HyperionListToggle extends LitElement {
    static properties = {
        kind: { type: String },
        productId: { type: Number, attribute: 'product-id' },
        removeUrl: { type: String, attribute: 'remove-url' },
        removeParam: { type: String, attribute: 'remove-param' },
        addLabel: { type: String, attribute: 'add-label' },
        removeLabel: { type: String, attribute: 'remove-label' },
        active: { type: Boolean, reflect: true },
    };

    constructor() {
        super();
        this.kind = 'wishlist';
        this.productId = 0;
        this.removeUrl = '';
        this.removeParam = '';
        this.addLabel = '';
        this.removeLabel = '';
        this.active = false;
        this._itemId = 0;
        this._unsubscribe = null;
        this._onConfigRequest = this._onConfigRequest.bind(this);
        this._onStateChange = this._onStateChange.bind(this);
        this._onAfterRequest = this._onAfterRequest.bind(this);
        this._onBeforeRequest = this._onBeforeRequest.bind(this);
        this._wasActive = false;
        this._initial = null;
    }

    // Light DOM: the server markup (form, inputs, button, svg) stays as is
    // and keeps every Tailwind utility class it was rendered with.
    createRenderRoot() {
        return this;
    }

    render() {
        return nothing;
    }

    connectedCallback() {
        super.connectedCallback();
        this.addEventListener('htmx:configRequest', this._onConfigRequest);
        this.addEventListener('htmx:beforeRequest', this._onBeforeRequest);
        this.addEventListener('htmx:afterRequest', this._onAfterRequest);
        this._unsubscribe = subscribe(this._onStateChange);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.removeEventListener('htmx:configRequest', this._onConfigRequest);
        this.removeEventListener('htmx:beforeRequest', this._onBeforeRequest);
        this.removeEventListener('htmx:afterRequest', this._onAfterRequest);
        if (this._unsubscribe) {
            this._unsubscribe();
            this._unsubscribe = null;
        }
    }

    updated(changed) {
        if (changed.has('active') || changed.has('addLabel') || changed.has('removeLabel')) {
            this._paint();
        }
    }

    _onStateChange(state) {
        const id = Number(this.productId);
        if (!id) return;
        if (this.kind === 'compare') {
            this.active = state.compare.has(id);
            this._itemId = 0;
        } else {
            this.active = state.wishlist.has(id);
            this._itemId = state.wishlist.get(id) || 0;
        }
    }

    // A successful "add to compare" (the toggle was not active when the
    // request left: htmx swaps the out-of-band fragment, which flips
    // `active`, before it fires afterRequest) puts the product on the
    // recently compared history; the record comes from the enclosing tile
    // or product page.
    _onBeforeRequest() {
        this._wasActive = this.active;
    }

    _onAfterRequest(event) {
        if (this.kind !== 'compare' || this._wasActive || !event.detail?.successful) return;
        recordComparedFromElement(this);
    }

    _onConfigRequest(event) {
        if (!this.active || !this.removeUrl) return;
        const detail = event.detail;
        if (!detail) return;
        detail.path = this.removeUrl;
        if (this.removeParam && detail.parameters) {
            detail.parameters[this.removeParam] = String(this._itemId);
        }
    }

    _paint() {
        const button = this.querySelector('button[type="submit"], button');
        const label = this.querySelector(LABEL_SELECTOR);
        // What the server rendered for the "add" state, restored when the
        // product leaves the list and no add-label is given.
        if (this._initial === null) {
            this._initial = {
                title: button?.getAttribute('title') || '',
                label: label ? label.textContent.trim() : '',
            };
        }
        if (button) {
            button.setAttribute('aria-pressed', this.active ? 'true' : 'false');
            const title = this.active ? this.removeLabel : this.addLabel || this._initial.title;
            if (title) button.setAttribute('title', title);
        }
        const text = this.active ? this.removeLabel : this.addLabel || this._initial.label;
        if (label && text) label.textContent = text;
    }
}
