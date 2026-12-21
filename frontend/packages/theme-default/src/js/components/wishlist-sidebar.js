// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { html, nothing } from 'lit';
import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';
import { subscribe } from '../lib/list-state.js';
import { ensureFormKey, getCachedFormKey } from '../lib/form-key.js';
import { cartIcon, formKeyInput, toastForm } from '../lib/product-card.js';

/** `count-labels`: a JSON map of plural categories to labels; anything else is no map. */
const LABELS_CONVERTER = {
    fromAttribute(value) {
        try {
            const labels = JSON.parse(value ?? '');
            return labels && typeof labels === 'object' ? labels : null;
        } catch {
            return null;
        }
    },
};

/**
 * The count line of the list: the label of the count's plural category in
 * the document language (`one`, `few`, `many`, ...), `other` when the
 * catalog gave that category no label of its own, the bare number without
 * labels.
 */
function countText(labels, count) {
    let category = 'other';
    try {
        category = new Intl.PluralRules(document.documentElement.lang || undefined).select(count);
    } catch {
        // An unknown language tag: the `other` form.
    }
    const label = labels?.[category] ?? labels?.other;
    return typeof label === 'string' ? label.replace('%1', String(count)) : String(count);
}

/**
 * The wish list sidebar of two and three column pages. It renders from the
 * wish list of the header state fragment (`lib/list-state.js`,
 * `state.wishlistItems`: the newest items as product records with the wish
 * list item id and quantity), so a cached page shows the visitor's own wish
 * list without a request of its own. Hidden for guests and empty wish
 * lists. Remove is an htmx POST to `remove-url` (the wish list plugin
 * answers with the toast and the refreshed fragment, which renders this
 * list again); Add to Cart is a plain POST to `cart-url`
 * (`wishlist/index/cart`, which may redirect to the configure page).
 *
 * Light DOM contract: the element renders its own markup; the template
 * prints it empty.
 *
 * @summary Sidebar of the newest products in the wish list.
 *
 * @attr wishlist-url - URL of the wish list page.
 * @attr remove-url - POST URL that removes one item.
 * @attr cart-url - POST URL that moves one item to the cart.
 * @attr heading - Heading of the sidebar (default "My Wish List").
 * @attr cart-label - Text of the Add to Cart buttons (default "Add to Cart").
 * @attr remove-label - Text of the remove buttons (default "Remove This Item").
 * @attr view-label - Text of the link to the wish list page (default "Go to Wish List").
 * @attr confirm-label - Question asked before an item is removed; without it the item is removed without asking.
 * @attr count-labels - JSON map of plural categories (`one`, `few`, `many`, `other`) to the count line, `%1` for the number; without it the bare number shows.
 *
 * @example
 * <hyperion-wishlist-sidebar class="block"
 *     wishlist-url="/wishlist/" remove-url="/wishlist/index/remove/" cart-url="/wishlist/index/cart/"
 *     heading="My Wish List" confirm-label="Remove this item from your wish list?"
 *     count-labels='{"one":"%1 item","other":"%1 items"}' hidden></hyperion-wishlist-sidebar>
 */
export class HyperionWishlistSidebar extends HyperionLightElement {
    static properties = {
        wishlistUrl: { type: String, attribute: 'wishlist-url' },
        removeUrl: { type: String, attribute: 'remove-url' },
        cartUrl: { type: String, attribute: 'cart-url' },
        heading: { type: String },
        cartLabel: { type: String, attribute: 'cart-label' },
        removeLabel: { type: String, attribute: 'remove-label' },
        viewLabel: { type: String, attribute: 'view-label' },
        confirmLabel: { type: String, attribute: 'confirm-label' },
        countLabels: { attribute: 'count-labels', converter: LABELS_CONVERTER },
        items: { state: true },
        count: { state: true },
    };

    constructor() {
        super();
        this.wishlistUrl = '';
        this.removeUrl = '';
        this.cartUrl = '';
        this.heading = 'My Wish List';
        this.cartLabel = 'Add to Cart';
        this.removeLabel = 'Remove This Item';
        this.viewLabel = 'Go to Wish List';
        this.confirmLabel = '';
        this.countLabels = null;
        this.items = [];
        this.count = 0;
        this._onState = this._onState.bind(this);
    }

    connectedCallback() {
        super.connectedCallback();
        this._unsubscribe = subscribe(this._onState);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._unsubscribe?.();
        this._unsubscribe = null;
    }

    _onState(state) {
        this.items = Array.isArray(state.wishlistItems) ? state.wishlistItems : [];
        this.count = state.wishlist?.size || 0;
        this.hidden = this.items.length === 0;
    }

    updated() {
        ensureFormKey(this);
        window.htmx?.process?.(this);
    }

    render() {
        if (this.items.length === 0) return nothing;
        const formKey = getCachedFormKey() || '';
        return html`<section class="bg-surface rounded-xl border border-subtle p-4 mb-6" aria-labelledby="hyperion-wishlist-sidebar-heading" data-hyperion-wishlist-sidebar>
            <h2 id="hyperion-wishlist-sidebar-heading" class="text-base font-semibold text-secondary mb-1">${this.heading}</h2>
            <p class="text-xs text-muted mb-2">${countText(this.countLabels, this.count)}</p>
            <ol class="divide-y divide-subtle">
                ${this.items.map((item) => this._renderItem(item, formKey))}
            </ol>
            <a href=${this.wishlistUrl} class="mt-3 inline-block text-sm font-medium text-primary hover:underline" data-hyperion-wishlist-sidebar-link>${this.viewLabel}</a>
        </section>`;
    }

    _renderItem(item, formKey) {
        const cart = item.saleable
            ? (item.buy_from_list
                ? html`<form action=${this.cartUrl} method="post" class="flex">
                    ${formKeyInput(formKey)}
                    <input type="hidden" name="item" value=${item.item} />
                    <input type="hidden" name="qty" value=${item.qty || 1} />
                    <button type="submit" class="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-bold uppercase tracking-wider text-on-primary hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2" data-hyperion-wishlist-sidebar-cart>${cartIcon()}<span>${this.cartLabel}</span></button>
                </form>`
                : html`<a href=${item.url} class="inline-flex items-center rounded-lg bg-primary px-2.5 py-1.5 text-xs font-bold uppercase tracking-wider text-on-primary hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">${this.cartLabel}</a>`)
            : nothing;
        const remove = toastForm(this.removeUrl, { item: item.item }, formKey,
            html`<button type="submit" class="text-xs text-muted hover:text-error underline-offset-2 hover:underline" title=${this.removeLabel} data-hyperion-wishlist-sidebar-remove>${this.removeLabel}</button>`,
            { class: 'flex', confirm: this.confirmLabel || undefined });
        return html`<li class="flex gap-3 py-3" data-hyperion-product-id=${item.id}>
            ${item.image ? html`<a href=${item.url} class="block w-16 h-16 shrink-0 overflow-hidden rounded-lg bg-surface-raised" tabindex="-1" aria-hidden="true"><img src=${item.image} alt="" class="w-full h-full object-cover" loading="lazy" width="64" height="64" /></a>` : nothing}
            <div class="min-w-0 flex-1 space-y-1">
                <a href=${item.url} class="block text-sm font-medium text-secondary hover:text-primary line-clamp-2">${item.name}</a>
                ${item.price_formatted ? html`<div class="text-sm font-bold text-secondary">${item.price_formatted}</div>` : nothing}
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">${cart}${remove}</div>
            </div>
        </li>`;
    }
}
