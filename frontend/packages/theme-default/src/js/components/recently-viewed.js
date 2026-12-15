// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { html, nothing } from 'lit';
import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';
import { COMPARED_KEY, HISTORY_EVENT, VIEWED_KEY, currentProductMeta, getHistory } from '../lib/product-history.js';
import { ensureFormKey, getCachedFormKey } from '../lib/form-key.js';
import { renderProductCard } from '../lib/product-card.js';

const csv = (value) => String(value || '').split(',').map((s) => s.trim()).filter(Boolean);

/**
 * The Recently Viewed and Recently Compared Products widgets, rendered from
 * the localStorage history of `lib/product-history.js`, so the widget markup
 * is the same for every visitor and safe to cache. The product of the
 * current product page is left out; the list renders again when the history
 * changes on the page (a compare from a tile with the compared widget in the
 * sidebar). The cards come from `lib/product-card.js`; the element is
 * hidden while it has no product to show.
 *
 * Light DOM contract: the element renders its own markup; the template
 * (`Magento_Catalog::product/widget/history.phtml`) prints it empty.
 * API: `refresh()` reads the history again.
 *
 * @summary Recently viewed or compared products, from the browser history.
 *
 * @attr kind - `viewed` (default) or `compared`.
 * @attr mode - `grid` (default), `list` or `sidebar`.
 * @attr limit - Number of products shown (default 5).
 * @attr scope - History scope of the store (store code and currency).
 * @attr heading - Heading of the widget.
 * @attr show-attributes - Comma separated: `name`, `image`, `price`, `learn_more` (default `name,image,price`).
 * @attr show-buttons - Comma separated: `add_to_cart`, `add_to_wishlist`, `add_to_compare`.
 * @attr cart-url - POST URL of the add to cart action.
 * @attr wishlist-url - POST URL of the add to wish list action.
 * @attr compare-url - POST URL of the add to compare action.
 * @attr can-cart - Boolean; the shopper may add to the cart.
 * @attr wishlist-enabled - Boolean; the wish list is enabled.
 * @attr compare-enabled - Boolean; the compare list is enabled.
 * @attr cart-label - Text of the Add to Cart button (default "Add to Cart").
 * @attr adding-label - Busy text of the Add to Cart button (default "Adding to cart...").
 * @attr options-label - Text of the link of a product that needs options (default "Select Options").
 * @attr wishlist-label - Name of the wish list button (default "Add to Wish List").
 * @attr compare-label - Name of the compare button (default "Add to Compare").
 * @attr more-label - Text of the Learn More link (default "Learn More").
 * @attr data-history-ttl - Lifetime of a record in seconds (the catalog's recently viewed or compared lifetime; seven days when absent): older records are not shown, and a record older than an hour is shown without its price.
 *
 * @example
 * <hyperion-recently-viewed class="block" kind="viewed" mode="grid" limit="5" scope="default:USD"
 *     data-history-ttl="604800" heading="Recently Viewed" show-attributes="name,image,price"
 *     show-buttons="add_to_cart" cart-url="/checkout/cart/add/" can-cart></hyperion-recently-viewed>
 */
export class HyperionRecentlyViewed extends HyperionLightElement {
    static properties = {
        kind: { type: String },
        mode: { type: String },
        limit: { type: Number },
        scope: { type: String },
        heading: { type: String },
        showAttributes: { type: String, attribute: 'show-attributes' },
        showButtons: { type: String, attribute: 'show-buttons' },
        cartUrl: { type: String, attribute: 'cart-url' },
        wishlistUrl: { type: String, attribute: 'wishlist-url' },
        compareUrl: { type: String, attribute: 'compare-url' },
        canCart: { type: Boolean, attribute: 'can-cart' },
        wishlistEnabled: { type: Boolean, attribute: 'wishlist-enabled' },
        compareEnabled: { type: Boolean, attribute: 'compare-enabled' },
        cartLabel: { type: String, attribute: 'cart-label' },
        addingLabel: { type: String, attribute: 'adding-label' },
        optionsLabel: { type: String, attribute: 'options-label' },
        wishlistLabel: { type: String, attribute: 'wishlist-label' },
        compareLabel: { type: String, attribute: 'compare-label' },
        moreLabel: { type: String, attribute: 'more-label' },
        historyTtl: { type: Number, attribute: 'data-history-ttl' },
        items: { state: true },
    };

    constructor() {
        super();
        this.kind = 'viewed';
        this.mode = 'grid';
        this.limit = 5;
        this.scope = 'default';
        this.heading = '';
        this.showAttributes = 'name,image,price';
        this.showButtons = '';
        this.cartUrl = '';
        this.wishlistUrl = '';
        this.compareUrl = '';
        this.canCart = false;
        this.wishlistEnabled = false;
        this.compareEnabled = false;
        this.cartLabel = 'Add to Cart';
        this.addingLabel = 'Adding to cart...';
        this.optionsLabel = 'Select Options';
        this.wishlistLabel = 'Add to Wish List';
        this.compareLabel = 'Add to Compare';
        this.moreLabel = 'Learn More';
        this.historyTtl = 0;
        this.items = [];
        this.refresh = this.refresh.bind(this);
    }

    connectedCallback() {
        super.connectedCallback();
        document.addEventListener(HISTORY_EVENT, this.refresh);
        this.refresh();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        document.removeEventListener(HISTORY_EVENT, this.refresh);
    }

    /** Re-read the history; the current product page's product is excluded. */
    refresh() {
        const key = this.kind === 'compared' ? COMPARED_KEY : VIEWED_KEY;
        const exclude = currentProductMeta()?.id || 0;
        this.items = getHistory(key, this.scope, { limit: this.limit, exclude, ttl: this.historyTtl });
        this.hidden = this.items.length === 0;
    }

    updated() {
        ensureFormKey(this);
        window.htmx?.process?.(this);
    }

    render() {
        if (this.items.length === 0) return nothing;
        const attributes = csv(this.showAttributes);
        const buttons = csv(this.showButtons);
        const options = {
            mode: this.mode,
            showImage: attributes.includes('image'),
            showName: attributes.includes('name'),
            showPrice: attributes.includes('price'),
            showMore: attributes.includes('learn_more'),
            canCart: this.canCart && buttons.includes('add_to_cart'),
            cartUrl: this.cartUrl,
            wishlistEnabled: this.wishlistEnabled && buttons.includes('add_to_wishlist'),
            wishlistUrl: this.wishlistUrl,
            compareEnabled: this.compareEnabled && buttons.includes('add_to_compare'),
            compareUrl: this.compareUrl,
            labels: { cart: this.cartLabel, adding: this.addingLabel, options: this.optionsLabel, wishlist: this.wishlistLabel, compare: this.compareLabel, more: this.moreLabel },
            formKey: getCachedFormKey() || '',
        };
        const listClass = this.mode === 'sidebar'
            ? 'flex flex-col'
            : this.mode === 'list'
                ? 'flex flex-col gap-4'
                : 'grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-5';
        return html`<section class=${this.mode === 'sidebar' ? 'card p-4 mb-6' : 'mb-10'} data-hyperion-history=${this.kind}>
            ${this.heading ? html`<h2 class=${this.mode === 'sidebar' ? 'text-base font-semibold text-heading mb-2' : 'text-2xl font-bold text-heading mb-6 tracking-tight'}>${this.heading}</h2>` : nothing}
            <div class=${listClass}>
                ${this.items.map((item) => renderProductCard(item, options))}
            </div>
        </section>`;
    }
}
