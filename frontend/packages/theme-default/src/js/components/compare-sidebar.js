// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { html, nothing } from 'lit';
import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';
import { subscribe } from '../lib/list-state.js';
import { ensureFormKey, getCachedFormKey } from '../lib/form-key.js';
import { formKeyInput, toastForm } from '../lib/product-card.js';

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
 * The compare products sidebar of two and three column pages. It renders
 * from the compare list the header state fragment carries
 * (`lib/list-state.js`, `{ id, name, url }` records) and is hidden while the
 * list is empty; it makes no request of its own. Remove is an htmx POST to
 * `remove-url` (the response brings the toast and the refreshed fragment),
 * Compare links to the compare page, Clear All is a plain POST to
 * `clear-url` behind the `<hyperion-confirm>` dialog.
 *
 * Light DOM contract: the element renders its own markup; the template
 * prints it empty. The rendered forms are processed by htmx and get the
 * form key after each render.
 *
 * @summary Sidebar of the products in the compare list.
 *
 * @attr compare-url - URL of the compare page.
 * @attr remove-url - POST URL that removes one product from the list.
 * @attr clear-url - POST URL that empties the list.
 * @attr heading - Heading of the sidebar (default "Compare Products").
 * @attr compare-label - Text of the compare link (default "Compare").
 * @attr clear-label - Text of the Clear All button (default "Clear All").
 * @attr remove-label - Name of the remove buttons (default "Remove This Item").
 * @attr confirm-label - Question asked before Clear All; without it the list is cleared without asking.
 * @attr count-labels - JSON map of plural categories (`one`, `few`, `many`, `other`) to the count line, `%1` for the number; without it the bare number shows.
 *
 * @example
 * <hyperion-compare-sidebar class="block"
 *     compare-url="/catalog/product_compare/"
 *     remove-url="/catalog/product_compare/remove/"
 *     clear-url="/catalog/product_compare/clear/"
 *     heading="Compare Products"
 *     confirm-label="Are you sure you want to remove all items from your Compare Products list?"
 *     count-labels='{"one":"%1 item","other":"%1 items"}' hidden></hyperion-compare-sidebar>
 */
export class HyperionCompareSidebar extends HyperionLightElement {
    static properties = {
        compareUrl: { type: String, attribute: 'compare-url' },
        removeUrl: { type: String, attribute: 'remove-url' },
        clearUrl: { type: String, attribute: 'clear-url' },
        heading: { type: String },
        compareLabel: { type: String, attribute: 'compare-label' },
        clearLabel: { type: String, attribute: 'clear-label' },
        removeLabel: { type: String, attribute: 'remove-label' },
        confirmLabel: { type: String, attribute: 'confirm-label' },
        countLabels: { attribute: 'count-labels', converter: LABELS_CONVERTER },
        items: { state: true },
    };

    constructor() {
        super();
        this.compareUrl = '';
        this.removeUrl = '';
        this.clearUrl = '';
        this.heading = 'Compare Products';
        this.compareLabel = 'Compare';
        this.clearLabel = 'Clear All';
        this.removeLabel = 'Remove This Item';
        this.confirmLabel = '';
        this.countLabels = null;
        this.items = [];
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
        this.items = Array.isArray(state.compareItems) ? state.compareItems : [];
        this.hidden = this.items.length === 0;
    }

    updated() {
        ensureFormKey(this);
        window.htmx?.process?.(this);
    }

    render() {
        if (this.items.length === 0) return nothing;
        const formKey = getCachedFormKey() || '';
        return html`<section class="bg-surface rounded-xl border border-subtle p-4 mb-6" aria-labelledby="hyperion-compare-sidebar-heading" data-hyperion-compare-sidebar>
            <h2 id="hyperion-compare-sidebar-heading" class="text-base font-semibold text-secondary mb-1">${this.heading}</h2>
            <p class="text-xs text-muted mb-2">${countText(this.countLabels, this.items.length)}</p>
            <ol class="divide-y divide-subtle">
                ${this.items.map((item) => html`<li class="flex items-center justify-between gap-2 py-2" data-hyperion-product-id=${item.id}>
                    <a href=${item.url} class="text-sm font-medium text-secondary hover:text-primary line-clamp-2">${item.name}</a>
                    ${toastForm(this.removeUrl, { product: item.id }, formKey,
                        html`<button type="submit" class="shrink-0 text-muted hover:text-error" title=${this.removeLabel} aria-label=${this.removeLabel} data-hyperion-compare-sidebar-remove>
                            <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                        </button>`, { class: 'flex' })}
                </li>`)}
            </ol>
            <div class="mt-3 flex items-center gap-3">
                <a href=${this.compareUrl} class="inline-flex items-center rounded-lg bg-primary px-3 py-2 text-xs font-bold uppercase tracking-wider text-on-primary hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2" data-hyperion-compare-sidebar-link>${this.compareLabel}</a>
                <form action=${this.clearUrl} method="post" class="flex" data-hyperion-confirm=${this.confirmLabel || nothing}>
                    ${formKeyInput(formKey)}
                    <button type="submit" class="text-xs text-muted hover:text-error underline-offset-2 hover:underline" data-hyperion-compare-sidebar-clear>${this.clearLabel}</button>
                </form>
            </div>
        </section>`;
    }
}
