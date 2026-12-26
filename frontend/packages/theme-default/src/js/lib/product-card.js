// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Product card templates for the client-rendered lists (wishlist sidebar,
// recently viewed / compared widgets). The records are the
// `data-hyperion-product-meta` shape (HyperionCore\ViewModel\Catalog\
// ProductSummary); the grid and list cards follow the server-rendered tile of
// Magento_Catalog::product/list/tile.phtml: one tab stop to the product (the
// name; the image link is out of the tab order and hidden from assistive
// technology), a two line name, the wish list / compare icon buttons on the
// image corner (in grid mode right after the image in the source, so the Tab
// order follows the eye, in list and sidebar mode in the text column), and
// the same Add to Cart contract (`hx-sync="this:drop"`, a
// `data-hyperion-atc` button with the label and busy spans, styled in
// _components.css). Forms show the toast and let the header fragments ride
// out of band. The caller runs `htmx.process()` and `ensureFormKey()` on the
// rendered root.

import { html, nothing } from 'lit';

const TOAST_TARGET = '#hyperion-notification';

export function formKeyInput(formKey) {
    return html`<input type="hidden" name="form_key" value=${formKey || ''} />`;
}

export function cartIcon() {
    return html`<svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2" aria-hidden="true">
        <path stroke-linecap="round" stroke-linejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"/>
    </svg>`;
}

const iconButton = 'btn-icon inline-flex h-11 w-11 items-center justify-center rounded-full bg-surface/90 text-secondary shadow-sm hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary md:h-9 md:w-9';

/** A symbol of the page's icon sprite (light DOM only: a shadow root cannot reach it). */
function spriteIcon(name, cls = 'h-5 w-5', extra = {}) {
    return html`<svg class=${cls} aria-hidden="true" focusable="false" fill=${extra.fill || nothing}><use href=${'#hi-' + name}></use></svg>`;
}

/** HTMX POST form that only shows the toast (the fragments ride out of band). */
export function toastForm(action, fields, formKey, content, extra = {}) {
    return html`<form action=${action} method="post" hx-post=${action} hx-target=${TOAST_TARGET}
                      hx-swap="outerHTML" hx-select=${TOAST_TARGET} hx-sync="this:drop" class=${extra.class || 'flex'}
                      hx-confirm=${extra.confirm || nothing}>
        ${formKeyInput(formKey)}
        ${Object.entries(fields).map(([name, value]) => html`<input type="hidden" name=${name} value=${value} />`)}
        ${content}
    </form>`;
}

/**
 * @param {object} item product record
 * @param {object} o options: mode, showImage, showName, showPrice, showMore, canCart, cartUrl,
 *   wishlistEnabled, wishlistUrl, compareEnabled, compareUrl, labels {cart, adding, options, wishlist, compare, more}, formKey
 */
export function renderProductCard(item, o) {
    const labels = o.labels || {};
    const sidebar = o.mode === 'sidebar';
    const list = o.mode === 'list';
    const image = o.showImage !== false && item.image
        ? html`<a href=${item.url} class=${sidebar ? 'block h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-surface-raised' : list ? 'block w-32 shrink-0 overflow-hidden bg-surface-raised' : 'block aspect-square overflow-hidden bg-surface-raised'} tabindex="-1" aria-hidden="true">
                <img src=${item.image} alt="" class="h-full w-full object-cover" loading="lazy" width="300" height="300" />
            </a>`
        : nothing;
    const cart = o.canCart && item.saleable
        ? (item.buy_from_list
            ? toastForm(o.cartUrl, { product: item.id, qty: 1 }, o.formKey, html`<button type="submit" data-hyperion-tile-cart data-hyperion-atc class="btn-primary w-full min-h-11 gap-2 px-3 py-2 text-sm leading-tight"><svg class="h-4 w-4 shrink-0" aria-hidden="true" focusable="false" data-hyperion-tile-cart-icon><use href="#hi-cart"></use></svg><span data-hyperion-atc-label>${labels.cart || 'Add to Cart'}</span><span data-hyperion-atc-busy aria-hidden="true">${labels.adding || 'Adding to cart...'}</span></button>`)
            : html`<a href=${item.url} data-hyperion-tile-cart class="btn-secondary flex w-full min-h-11 items-center justify-center px-3 py-2 text-center text-sm leading-tight">${labels.options || 'Select Options'}</a>`)
        : nothing;
    const wishlistLabel = labels.wishlist || 'Add to Wish List';
    const compareLabel = labels.compare || 'Add to Compare';
    const wishlist = o.wishlistEnabled
        ? toastForm(o.wishlistUrl, { product: item.id }, o.formKey, html`<button type="submit" class=${iconButton} aria-label=${wishlistLabel} title=${wishlistLabel}>${spriteIcon('heart', 'h-5 w-5', { fill: 'none' })}</button>`)
        : nothing;
    const compare = o.compareEnabled
        ? toastForm(o.compareUrl, { product: item.id }, o.formKey, html`<button type="submit" class=${iconButton} aria-label=${compareLabel} title=${compareLabel}>${spriteIcon('arrows-right-left')}</button>`, { class: 'hidden md:flex' })
        : nothing;
    const toggles = wishlist !== nothing || compare !== nothing
        ? html`<div class=${sidebar || list ? 'flex gap-2' : 'absolute end-1 top-1 flex gap-1'}>${wishlist}${compare}</div>`
        : nothing;
    const actions = cart !== nothing || o.showMore
        ? html`<div class="mt-auto flex flex-col gap-2 pt-1" data-hyperion-tile-actions>
            ${cart}
            ${o.showMore ? html`<a href=${item.url} class="btn-link text-xs font-medium">${labels.more || 'Learn More'} <span class="sr-only">${item.name}</span></a>` : nothing}
        </div>`
        : nothing;
    const name = o.showName !== false
        ? html`<a href=${item.url} class=${'block text-sm font-medium leading-5 text-secondary transition-colors hover:text-primary line-clamp-2' + (sidebar ? '' : ' min-h-10')}>${item.name}</a>`
        : nothing;
    const inFlow = sidebar || list;
    const body = html`<div class=${sidebar ? 'min-w-0 flex-1 space-y-1' : 'flex min-w-0 flex-1 flex-col gap-1 p-3'}>
        ${name}
        ${o.showPrice !== false && item.price_formatted ? html`<div class="min-h-5 text-sm font-bold text-secondary">${item.price_formatted}</div>` : nothing}
        ${inFlow ? toggles : nothing}
        ${actions}
    </div>`;
    return html`<article class=${sidebar
            ? 'flex gap-3 py-3 border-b border-subtle last:border-b-0'
            : 'card group relative flex overflow-hidden transition-shadow duration-base hover:shadow-lg ' + (list ? 'flex-row' : 'flex-col')}
                     data-hyperion-product-id=${item.id}>
        ${image}
        ${inFlow ? nothing : toggles}
        ${body}
    </article>`;
}
