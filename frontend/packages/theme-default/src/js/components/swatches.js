// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev


import { LitElement, html, css, nothing } from 'lit';
import { formatPrice } from '../lib/price-format.js';
import { reducedMotion } from '../lib/motion-styles.js';
import { scrollBehavior } from '../lib/reduced-motion.js';

// Magento\Swatches\Model\Swatch constants. Type is a numeric-string
// in jsonSwatchConfig:
//   '0' -- empty (no swatch, fall back to option label; never matched explicitly)
//   '1' -- visual color swatch (value is a hex like "#8f8f8f")
//   '2' -- visual image swatch (value is a relative image path)
//   '3' -- textual swatch (value is a short display string like "XL")
const SWATCH_TYPE_VISUAL_COLOR = '1';
const SWATCH_TYPE_VISUAL_IMAGE = '2';
const SWATCH_TYPE_TEXTUAL = '3';

const TIER_PRICES_SELECTOR = '[data-hyperion-tier-prices]';
const HTMX_FORM = '[hx-post], [data-hx-post]';
// Steps of the focus inside a radio group. Left and Right follow the reading
// direction (mirrored in a right-to-left page), Up and Down follow the order
// of the options.
const NAVIGATION_KEYS = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1, Home: 'first', End: 'last' };
const INLINE_KEYS = new Set(['ArrowRight', 'ArrowLeft']);

/** A URI component decoded, or '' when it is malformed. */
export function safeDecode(value) {
    try {
        return decodeURIComponent(String(value ?? ''));
    } catch (_e) {
        return '';
    }
}

/** Every element matching a selector list, none when the list is empty or invalid. */
function queryAll(selector) {
    if (!selector) return [];
    try {
        return Array.from(document.querySelectorAll(selector));
    } catch (_e) {
        return [];
    }
}

/**
 * Configurable-product swatch selector.
 *
 * Replaces Magento's native swatch-renderer.js entirely.
 * The component accepts the merged Magento jsonConfig + jsonSwatchConfig blob
 * as a JSON string on its `config` attribute (produced by
 * Hyperion\Catalog\ViewModel\SwatchConfig::getEncodedConfigAttribute()): the
 * full config on the product page, the compact one on listing tiles and in
 * the quick add dialog. The compact config leaves out what equals a default,
 * so every price and flag is read with a fallback: no `oldPrice` means no old
 * price, no `basePrice` means the final price, no `tierPrices` means none, no
 * `isMain` means the first image, no swatch entry means the option label.
 *
 * Behavior:
 *   * Every attribute is a `role="radiogroup"` named by its label and marked
 *     `aria-required`; every option is a `<button type="button">` with
 *     `role="radio"` and `aria-checked`. One tab stop per group (roving
 *     tabindex): ArrowLeft / ArrowRight / ArrowUp / ArrowDown / Home / End
 *     move the focus without choosing, Space / Enter choose the focused
 *     option. A screen reader enters its focus mode on a radio, so the
 *     arrows reach the group.
 *   * A click on the selected option clears that attribute. An option the
 *     other picks make unreachable stays focusable (`aria-disabled`,
 *     `data-available="false"`, struck through): choosing it keeps the pick and
 *     clears every attribute that conflicts with it. When exactly one option
 *     of an attribute remains reachable it is selected too.
 *   * A child product is resolved only when every attribute has a value; then
 *     the price, the SKU and the image follow it -- NO network request. While
 *     no child is resolved the server-rendered price comes back.
 *   * Hidden `super_attribute[<id>]` inputs of the Add-to-Cart form are kept
 *     in sync with the selection so the HTMX POST carries the right payload.
 *   * Inline validation: a submit of that form with an attribute left empty
 *     is canceled (`htmx:configRequest`, or `submit` for a form htmx does not
 *     drive), the group gets `aria-invalid` and the `select-label` message,
 *     and the focus moves to its first option. The message clears on a pick.
 *   * The displayed image follows the selection: the element matching the
 *     `gallery-target` CSS selector when one is set, otherwise the
 *     `[data-tile-image]` of the surrounding product tile; the
 *     `hyperion:gallery-update` event carries `{ productId, images }`, the
 *     product id being the configurable's own (`config.productId`).
 *   * `hyperion-swatch-change` event is dispatched with
 *     `{ detail: { superAttributes, price, sku, productId, image, stockNotice, state } }`;
 *     `state` is the matched variant's availability (`low`, `backorder`,
 *     `preorder`, or `in_stock` for a variant without a notice record and
 *     while no variant matches).
 *   * `config.defaultValues` (`{attributeId: optionId}`, the options of the
 *     buy request a wish list or cart item was saved with) are applied on
 *     first render exactly like clicks, so the edit page opens preselected.
 *     Without them the product page reads a deep link once: the hash
 *     `#<attributeId>=<optionId>&...` and the query `?<attributeCode>=<optionId>`.
 *     With `preselect-from-url` (set by the product page when the
 *     MageOS_ShoppingFeed module is enabled) a link without a hash may also
 *     name an attribute by its id in the query, `?<attributeId>=<optionId>`,
 *     the second form that module's variant links accept.
 *   * `config.stockNotices` (`{childId: {state, text}}`, the variants that
 *     are low in stock, on back order or on preorder) fills the
 *     `stock-target` element with the matched variant's `text` ("Only 3
 *     left", "Available on backorder") and hides it while no variant matches
 *     or the text is empty.
 *
 * Without a usable config the light DOM children (the server-rendered
 * skeleton or controls) stay visible through the default slot.
 *
 * @summary Swatch selector of a configurable product.
 *
 * @attr config - JSON of the merged swatch configuration (required).
 * @attr gallery-target - CSS selector of the main image element (optional).
 * @attr form-id - Id of the Add to Cart form whose hidden `super_attribute[]` inputs are updated and whose submit is validated (optional; without it the inputs are looked up in the document and nothing is validated).
 * @attr price-currency-format - Sprintf-style currency template (default "$%s").
 * @attr price-target - CSS selector list of light DOM elements that mirror the variant price; every match is written (optional; without it the component renders its own `price-display` part).
 * @attr summary-target - CSS selector of a light DOM element that gets the selected option labels as text ("S / Orange").
 * @attr stock-target - CSS selector of the light DOM element that shows the matched variant's stock notice (optional; nothing is written without it, so the tiles of a listing never touch the product page's element).
 * @attr preselect-from-url - Boolean; a link without a hash may also name an attribute by its id in the query (`?<attributeId>=<optionId>`).
 * @attr select-label - The validation message, `%1` is the attribute label (default "Select %1").
 * @attr tier-price-label - Phrase of a quantity discount row, "Buy %1 for %2 each".
 * @attr tier-save-label - Phrase of the saving of a quantity discount, "save %1%".
 * @attr tier-list-label - Name of the quantity discount list, "Quantity discounts".
 * @attr compact - Boolean; the listing tile mode: no attribute labels, no price of its own, no validation line, only the row of chips.
 *
 * @fires hyperion-swatch-change - Bubbles and is composed; `detail: { superAttributes, price, sku, productId, image, stockNotice, state }`. Sent after every change of the selection.
 * @fires hyperion:gallery-update - Dispatched on the document; `detail: { productId, images }`, the configurable's own id and the images of the selection. Sent after every change of the selection, and again when a gallery asks for it (`hyperion:gallery-request`).
 *
 * @slot - Server-rendered fallback, shown only while the config is missing or cannot be parsed.
 *
 * @csspart swatch-list - Box of all attribute groups.
 * @csspart attribute-group - One attribute (`role="radiogroup"`): label line, options row and message line.
 * @csspart attribute-label - Label line of an attribute with the chosen option.
 * @csspart options - Row of the options of an attribute.
 * @csspart swatch-item - One option button (`role="radio"`, `aria-checked`, `aria-disabled` when unavailable, `data-swatch-type`, `data-available`).
 * @csspart message - Validation line of an attribute.
 * @csspart price-display - Price the component renders when no `price-target` is set.
 *
 * @cssproperty --swatch-size - Height and minimum width of an option (default 2rem).
 * @cssproperty --swatch-border-radius - Corner radius of a text option.
 * @cssproperty --swatch-border-color - Border of a text option.
 * @cssproperty --swatch-selected-border-color - Border or ring of the selected option.
 * @cssproperty --swatch-chip-border-color - Edge of a color or image chip.
 * @cssproperty --swatch-text-color - Text of the labels and the options.
 * @cssproperty --swatch-focus-ring-color - Focus outline of an option.
 * @cssproperty --swatch-message-color - Text of the validation message.
 * @cssproperty --swatch-unavailable-opacity - Opacity of an option the other picks make unreachable (default 0.4).
 *
 * @example
 * <hyperion-swatches class="block" config="{...}" form-id="product_addtocart_form"
 *     price-target="#hyperion-product-price, [data-hyperion-sticky-price]" select-label="Select %1">
 * </hyperion-swatches>
 */
export class HyperionSwatches extends LitElement {
    static properties = {
        config: { type: String },
        galleryTarget: { type: String, attribute: 'gallery-target' },
        formId: { type: String, attribute: 'form-id' },
        priceCurrencyFormat: { type: String, attribute: 'price-currency-format' },
        priceTarget: { type: String, attribute: 'price-target' },
        summaryTarget: { type: String, attribute: 'summary-target' },
        stockTarget: { type: String, attribute: 'stock-target' },
        preselectFromUrl: { type: Boolean, attribute: 'preselect-from-url' },
        selectLabel: { type: String, attribute: 'select-label' },
        tierPriceLabel: { type: String, attribute: 'tier-price-label' },
        tierSaveLabel: { type: String, attribute: 'tier-save-label' },
        tierListLabel: { type: String, attribute: 'tier-list-label' },
        // Compact PLP-tile mode -- hides the "Color: Black / Size: XS"
        // attribute legends + the in-component price display so tiles only
        // show the bare chip row, and reserves no validation line.
        compact: { type: Boolean, reflect: true },
        _parsedConfig: { state: true },
        _selected: { state: true },
        _currentProductId: { state: true },
        _invalid: { state: true },
        _status: { state: true },
        _tabStops: { state: true },
    };

    // The shadow sheet. Comments live here, not inside the `css` literal,
    // because the minifier keeps a template literal as written.
    //   - `:host([compact])`: tiles pull the groups in tight (no row gap) and
    //     hide the labels and the in-component price; the tile's price is the
    //     external `price-target`.
    //   - A group stacks its label line, options row and (product page)
    //     message line with no gap: 21px + 32px + 20px, the rows of the server
    //     skeleton. The message line is always there, so a message moves nothing.
    //   - Color and image swatches drop the button border so only the round
    //     chip shows (the rule comes after the selected one and wins over it); their selected state is a ring on the chip, so the row
    //     stays on one line. The chip's own boundary is the field color
    //     (3:1 on the surface), so a white chip still shows its edge.
    //   - The chosen option's name beside the label is lighter in weight
    //     only: its color stays the full text color. Text swatches keep the bordered box. An
    //     unavailable chip has no text to strike: a diagonal bar crosses it.
    //   - `.sr-only` is local: Tailwind's utility does not reach a shadow root.
    //   - Prices follow `_pricing.css`: final and old inherit the size, weight
    //     and color of the price line, only the strikethrough marks the old one.
    //   - Forced colors drop backgrounds and box shadows: the chip keeps its
    //     own color with a system border, the selected option gets a Highlight
    //     outline and an unavailable one a dashed border. The focus outline
    //     replaces the one of the checked state on the button, so a checked
    //     chip carries a Highlight outline of its own as well.
    static styles = [css`
        :host {
            --swatch-size: 2rem;
            --swatch-border-radius: 0.25rem;
            --swatch-selected-border-color: rgb(var(--color-primary));
            --swatch-border-color: rgb(var(--color-subtle));
            --swatch-chip-border-color: rgb(var(--color-field));
            --swatch-text-color: rgb(var(--color-secondary));
            --swatch-focus-ring-color: rgb(var(--color-primary));
            --swatch-message-color: rgb(var(--color-error-strong));
            --swatch-unavailable-opacity: 0.4;
            display: block;
        }

        [part="swatch-list"] {
            display: flex;
            flex-direction: column;
            gap: 1rem;
        }

        :host([compact]) [part="swatch-list"] {
            gap: 0.375rem;
        }

        [part="attribute-group"] {
            display: flex;
            flex-direction: column;
        }

        [part="attribute-label"] {
            font-weight: 600;
            font-size: 0.875rem;
            color: var(--swatch-text-color);
            display: flex;
            align-items: center;
            gap: 0.5rem;
        }

        [part="attribute-label"] .selected-option {
            font-weight: 400;
            color: var(--swatch-text-color);
        }

        :host([compact]) [part="attribute-label"],
        :host([compact]) [part="price-display"] {
            display: none;
        }

        [part="options"] {
            display: flex;
            flex-wrap: wrap;
            gap: 0.5rem;
        }

        [part="message"] {
            margin: 0;
            min-height: 1.25rem;
            font-size: 0.875rem;
            line-height: 1.25rem;
            font-weight: 500;
            color: var(--swatch-message-color);
        }

        [part="swatch-item"] {
            position: relative;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-width: var(--swatch-size);
            height: var(--swatch-size);
            padding: 0 0.75rem;
            background: transparent;
            border: 1px solid var(--swatch-border-color);
            border-radius: var(--swatch-border-radius);
            color: var(--swatch-text-color);
            cursor: pointer;
            font: inherit;
            font-size: 0.875rem;
            transition: border-color var(--hyperion-motion-fast) var(--hyperion-ease-standard);
        }

        [part="swatch-item"][aria-checked="true"] {
            border-color: var(--swatch-selected-border-color);
            border-width: 2px;
            padding: 0 calc(0.75rem - 1px);
        }

        [part="swatch-item"][data-swatch-type="1"],
        [part="swatch-item"][data-swatch-type="2"] {
            border: 0;
            padding: 0;
            min-width: 0;
        }

        [part="swatch-item"][data-swatch-type="1"][aria-checked="true"] .color-chip,
        [part="swatch-item"][data-swatch-type="2"][aria-checked="true"] .color-chip {
            box-shadow: 0 0 0 2px var(--swatch-selected-border-color);
        }

        [part="swatch-item"]:focus-visible {
            outline: 2px solid var(--swatch-focus-ring-color);
            outline-offset: 2px;
        }

        [part="swatch-item"][data-available="false"] {
            opacity: var(--swatch-unavailable-opacity);
            cursor: not-allowed;
            text-decoration: line-through;
        }

        [part="swatch-item"][data-available="false"][data-swatch-type="1"]::after,
        [part="swatch-item"][data-available="false"][data-swatch-type="2"]::after {
            content: '';
            position: absolute;
            inset-block-start: 50%;
            inset-inline: 0.125rem;
            border-block-start: 2px solid var(--swatch-text-color);
            rotate: -45deg;
        }

        [part="swatch-item"] .color-chip {
            display: inline-block;
            width: calc(var(--swatch-size) - 0.625rem);
            height: calc(var(--swatch-size) - 0.625rem);
            border-radius: 9999px;
            border: 1px solid var(--swatch-chip-border-color);
            background-size: cover;
            background-position: center;
        }

        .sr-only {
            position: absolute;
            width: 1px;
            height: 1px;
            padding: 0;
            margin: -1px;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
        }

        [part="price-display"] {
            font-weight: 700;
            font-size: 1.125rem;
            color: var(--swatch-text-color);
            margin: 0;
            display: inline-flex;
            align-items: baseline;
            gap: 0.5rem;
        }

        [part="price-display"] .old {
            text-decoration: line-through;
        }

        @media (forced-colors: active) {
            .color-chip {
                forced-color-adjust: none;
                border: 1px solid CanvasText;
            }

            [aria-checked="true"] {
                outline: 2px solid Highlight;
                outline-offset: 2px;
            }

            [aria-checked="true"] .color-chip {
                outline: 2px solid Highlight;
                outline-offset: 1px;
            }

            [data-available="false"],
            [data-available="false"] .color-chip {
                border-style: dashed;
            }
        }
    `, reducedMotion];

    constructor() {
        super();
        this.config = '';
        this.galleryTarget = '';
        this.formId = '';
        this.priceCurrencyFormat = '$%s';
        this.priceTarget = '';
        this.summaryTarget = '';
        this.stockTarget = '';
        this.preselectFromUrl = false;
        this.selectLabel = 'Select %1';
        this.tierPriceLabel = '';
        this.tierSaveLabel = '';
        this.tierListLabel = '';
        this.compact = false;
        this._parsedConfig = null;
        this._selected = {};
        this._currentProductId = null;
        this._invalid = {};
        this._status = {};
        this._tabStops = {};
        // What the server rendered into each light-DOM target, put back while
        // the selection resolves no child.
        this._serverState = new WeakMap();
    }

    connectedCallback() {
        super.connectedCallback();
        document.addEventListener('submit', this._onSubmit, true);
        document.addEventListener('htmx:configRequest', this._onConfigRequest);
        document.addEventListener('hyperion:gallery-request', this._onGalleryRequest);
    }

    disconnectedCallback() {
        document.removeEventListener('submit', this._onSubmit, true);
        document.removeEventListener('htmx:configRequest', this._onConfigRequest);
        document.removeEventListener('hyperion:gallery-request', this._onGalleryRequest);
        super.disconnectedCallback();
    }

    // Chip colors and images are written through the CSSOM after each render
    // (no `style` attribute in the markup, which a strict style policy would
    // block); the value rides in a data attribute of the chip.
    updated() {
        for (const chip of this.renderRoot.querySelectorAll('.color-chip')) {
            chip.style.backgroundColor = chip.dataset.chipColor ?? '';
            chip.style.backgroundImage = chip.dataset.chipImage ?? '';
        }
    }

    // The config is parsed here, once per value, before the render that needs it.
    willUpdate(changed) {
        if (!changed.has('config')) return;
        const replaced = changed.get('config') !== undefined;
        this._parseConfig();
        if (replaced) {
            this._selected = {};
            this._currentProductId = null;
            this._invalid = {};
            this._status = {};
            this._tabStops = {};
        }
        if (!this._applyInitialSelection(this._parsedConfig?.defaultValues) && !replaced && !this.compact) {
            this._applyInitialSelection(this._readDeepLink());
        }
    }

    _parseConfig() {
        if (!this.config) {
            this._parsedConfig = null;
            return;
        }
        try {
            const parsed = JSON.parse(this.config);
            this._parsedConfig = (parsed && typeof parsed === 'object') ? parsed : null;
        } catch (_e) {
            this._parsedConfig = null;
        }
    }

    /**
     * Preselect `{attributeId: optionId}`: the options of `config.defaultValues`
     * (wish list item edit, cart item configure) or of a deep link. Options are
     * applied in attribute order and an option that the earlier picks make
     * unreachable is skipped, then the side effects of a click follow once:
     * hidden inputs, gallery, price, change event. A selection already made by
     * the shopper is kept. Returns whether anything was applied.
     */
    _applyInitialSelection(values) {
        if (!values || typeof values !== 'object' || Object.keys(this._selected).length) return false;

        let applied = false;
        for (const attr of this._getAttributes()) {
            const optionId = values[String(attr.id)];
            if (optionId == null || optionId === '') continue;
            if (!this._isOptionAvailable(attr.id, optionId)) continue;
            this._selected = { ...this._selected, [String(attr.id)]: String(optionId) };
            applied = true;
        }
        if (applied) {
            this._autoSelectSingleOptions();
            this._commitSelection();
        }
        return applied;
    }

    /**
     * The deep link of the product page: core's hash `#<attributeId>=<optionId>&...`
     * and the query `?<attributeCode>=<optionId>` (the hash wins for an
     * attribute named by both), plus the query by attribute id when
     * `preselect-from-url` is set. Malformed parts are ignored.
     */
    _readDeepLink() {
        // Keys that name no attribute are never read by _applyInitialSelection().
        const values = {};
        const attributes = this._getAttributes();
        const search = new URLSearchParams(window.location.search);
        for (const attr of attributes) {
            const value = attr.code && search.get(String(attr.code));
            if (value) values[String(attr.id)] = value;
        }
        // The shopping feed's second link form: the query names an attribute
        // by its id and an option by its numeric id, read only without a hash.
        if (this.preselectFromUrl && !window.location.hash) {
            for (const attr of attributes) {
                const value = search.get(String(attr.id));
                if (value && /^\d+$/.test(value)) values[String(attr.id)] = value;
            }
        }
        for (const pair of window.location.hash.slice(1).split('&')) {
            const [key, value] = pair.split('=').map(safeDecode);
            if (key && value) values[key] = value;
        }
        return values;
    }

    // --- Data accessors --------------------------------------------------

    _getAttributes() {
        const cfg = this._parsedConfig;
        if (!cfg || !cfg.attributes) return [];
        return Object.values(cfg.attributes).sort(
            (a, b) => Number(a.position ?? 0) - Number(b.position ?? 0)
        );
    }

    _getSwatchMeta(attrId, optionId) {
        return this._parsedConfig?.swatches?.[String(attrId)]?.[String(optionId)] ?? null;
    }

    _getOption(attrId, optionId) {
        const attr = this._parsedConfig?.attributes?.[String(attrId)];
        if (!attr) return null;
        return (attr.options ?? []).find(o => String(o.id) === String(optionId)) ?? null;
    }

    _productsOf(option) {
        return (option?.products ?? []).map(String);
    }

    // Products still in play given current partial selection, optionally
    // excluding one attribute from the filter (used to decide if an
    // individual option is still reachable).
    _getCompatibleProductIds(excludeAttrId = null) {
        const cfg = this._parsedConfig;
        if (!cfg || !cfg.attributes) return [];
        let compatible = null;
        for (const [attrId, optionId] of Object.entries(this._selected)) {
            if (excludeAttrId !== null && String(attrId) === String(excludeAttrId)) continue;
            const option = this._getOption(attrId, optionId);
            if (!option) continue;
            const set = new Set(this._productsOf(option));
            compatible = compatible === null ? set : new Set([...compatible].filter(x => set.has(x)));
        }
        if (compatible === null) {
            // No selection yet -- every product addressed by any option is in play.
            compatible = new Set();
            for (const attr of Object.values(cfg.attributes)) {
                for (const opt of (attr.options ?? [])) {
                    for (const p of this._productsOf(opt)) compatible.add(p);
                }
            }
        }
        return [...compatible];
    }

    _isOptionAvailable(attrId, optionId) {
        const products = this._productsOf(this._getOption(attrId, optionId));
        if (!products.length) return false;
        const compatible = new Set(this._getCompatibleProductIds(attrId));
        return products.some(p => compatible.has(p));
    }

    // A child is resolved only once every attribute has a value.
    _resolveUniqueProduct() {
        const attrs = this._getAttributes();
        if (!attrs.length || attrs.some((attr) => !this._selected[String(attr.id)])) return null;
        return this._getCompatibleProductIds()[0] ?? null;
    }

    _getPrices(productId) {
        if (!productId) return null;
        return this._parsedConfig?.optionPrices?.[String(productId)] ?? null;
    }

    _getFinalPriceAmount(productId) {
        const prices = this._getPrices(productId);
        if (!prices) return null;
        const amount = prices.finalPrice?.amount ?? prices.basePrice?.amount ?? null;
        return amount == null ? null : Number(amount);
    }

    // The amount excluding tax; the compact config leaves `basePrice` out
    // when it equals the final price.
    _getBasePriceAmount(productId) {
        const prices = this._getPrices(productId);
        if (!prices) return null;
        const raw = prices.basePrice?.amount;
        return raw == null ? this._getFinalPriceAmount(productId) : Number(raw);
    }

    // The price the customer would pay WITHOUT the discount -- used to render
    // the strikethrough "was X, now Y" pair on PDP and tile when the variant
    // is on sale. Magento's Configurable block exposes this as
    // `optionPrices[productId].oldPrice.amount` (left out of the compact
    // config when there is no discount). An oldPrice that is equal to or
    // lower than the finalPrice means "no discount" and returns null.
    _getOldPriceAmount(productId) {
        const prices = this._getPrices(productId);
        if (!prices) return null;
        const raw = prices.oldPrice?.amount;
        if (raw == null) return null;
        const amount = Number(raw);
        const final = this._getFinalPriceAmount(productId);
        if (final == null || !(amount > final)) return null;
        return amount;
    }

    _getTierPrices(productId) {
        const tiers = this._getPrices(productId)?.tierPrices;
        return Array.isArray(tiers) ? tiers : [];
    }

    // The amount the way the server printed it for this store view: Magento's
    // `priceFormat` of the JSON config (decimal and group symbols, precision,
    // pattern). Without it, two decimals inside the currency pattern.
    _formatPrice(amount) {
        if (amount == null) return '';
        const config = this._parsedConfig;
        return formatPrice(amount, config?.priceFormat, config?.currencyFormat || this.priceCurrencyFormat || '$%s');
    }

    // Render a <span> for the final price and, when the variant is on sale,
    // an additional <span> with the original price struck through, then the
    // extra lines of the price box (the amount excluding tax when the server
    // printed one). Kept as plain HTML (not a tagged template) so it can be
    // written into the light DOM via innerHTML without dragging the Lit
    // runtime into the host page.
    _buildPriceHtml(productId, { exclTaxLabel = null } = {}) {
        const final = this._getFinalPriceAmount(productId);
        if (final == null) return '';

        const old = this._getOldPriceAmount(productId);
        // Unified appearance: final and old prices share weight, size, and
        // color; only the strikethrough distinguishes the old price. Per
        // the design, the post-swatch state
        // must not switch to a red sale tone.
        const parts = [`<span class="font-bold text-secondary">${this._escape(this._formatPrice(final))}</span>`];
        if (old != null) {
            parts.push(` <span class="line-through font-bold text-secondary">${this._escape(this._formatPrice(old))}</span>`);
        }
        parts.push(...this._priceLines(productId, { exclTaxLabel }));
        return parts.join('');
    }

    // The lines under the amount, each a block of its own.
    _priceLines(productId, { exclTaxLabel = null } = {}) {
        const lines = [];
        if (exclTaxLabel !== null) {
            const base = this._formatPrice(this._getBasePriceAmount(productId));
            const text = exclTaxLabel ? `${exclTaxLabel}: ${base}` : base;
            lines.push(`<span class="block text-sm font-normal text-muted" data-hyperion-price-excl-tax>${this._escape(text)}</span>`);
        }
        return lines;
    }

    _escape(text) {
        return String(text)
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
            .replaceAll("'", '&#39;');
    }

    // The image list of a child. The product page config maps the child id to
    // an index into `imageSets` (the children of one color share a list), the
    // compact config to the list itself; anything else is no images.
    _imagesOf(productId) {
        const config = this._parsedConfig;
        let list = config?.images?.[String(productId)];
        if (Number.isInteger(list)) list = config.imageSets?.[list];
        return Array.isArray(list) ? list : [];
    }

    _getMainImage(productId) {
        if (!productId) return null;
        const images = this._imagesOf(productId);
        if (!images.length) return null;
        return images.find(i => i.isMain) ?? images[0];
    }

    /**
     * Full image list for a specific child product, normalized to the
     * shape hyperion-gallery expects:
     *   [{ thumb, img, full, caption, isMain, position }]
     *
     * Magento's jsonConfig.images[productId] rows already ship those
     * keys, but defensively we fall back through alternates -- some
     * third-party extensions mutate the structure before serialization,
     * and the compact config keeps only `img` (and `caption` when it
     * differs from the product name).
     */
    _getImagesForProduct(productId) {
        if (!productId) return [];
        return this._imagesOf(productId).map((image, index) => ({
            thumb: image.thumb || image.img || image.full || '',
            img: image.img   || image.full || image.thumb || '',
            full: image.full  || image.img || image.thumb || '',
            caption: String(image.caption ?? image.label ?? ''),
            isMain: Boolean(image.isMain ?? index === 0),
            position: Number.isFinite(+image.position) ? +image.position : 0,
            sources: Array.isArray(image.sources) ? image.sources : [],
            fullW: image.fullW ?? null,
            fullH: image.fullH ?? null,
        }));
    }

    /**
     * Which child product's images the selection shows: the resolved child,
     * else (a color alone is enough to preview the variant) the first child
     * the partial selection allows, else none (the base images).
     */
    _resolveImageProduct() {
        if (this._currentProductId) return this._currentProductId;
        if (!Object.keys(this._selected).length) return null;
        return this._getCompatibleProductIds()[0] ?? null;
    }

    // --- Selection -------------------------------------------------------

    // A click: the selected option clears its attribute, any other option is
    // picked. Every group the click changed announces its new value, or the
    // `select-label` prompt when it was cleared.
    _toggleOption(attrId, optionId) {
        const key = String(attrId);
        const before = this._selected;
        this._tabStops = { ...this._tabStops, [key]: String(optionId) };
        if (before[key] === String(optionId)) {
            this._selected = { ...before };
            delete this._selected[key];
            this._commitSelection();
        } else if (!this._selectOption(attrId, optionId)) {
            return;
        }
        const status = {};
        for (const attr of this._getAttributes()) {
            const id = String(attr.id);
            if (id === key || before[id] !== this._selected[id]) {
                status[id] = this._getOption(id, this._selected[id])?.label ?? this._selectText(attr);
            }
        }
        this._status = { ...this._status, ...status };
    }

    /**
     * Pick an option: every other attribute whose value conflicts with it is
     * cleared, then the attributes left with a single reachable option get it.
     * An option without any product is refused (returns false).
     */
    _selectOption(attrId, optionId) {
        const key = String(attrId);
        let inPlay = this._productsOf(this._getOption(attrId, optionId));
        if (!inPlay.length) return false;

        const next = { [key]: String(optionId) };
        for (const attr of this._getAttributes()) {
            const other = String(attr.id);
            const value = this._selected[other];
            if (other === key || !value) continue;
            const kept = this._productsOf(this._getOption(other, value)).filter((p) => inPlay.includes(p));
            if (kept.length) {
                next[other] = value;
                inPlay = kept;
            }
        }
        this._selected = next;
        this._clearInvalid([key, ...this._autoSelectSingleOptions(key)]);
        this._commitSelection();
        return true;
    }

    /**
     * Select the only reachable option of every attribute left empty, until
     * nothing changes (one pick can narrow the next attribute). `skip` is an
     * attribute the shopper just acted on. Returns the attributes it filled.
     */
    _autoSelectSingleOptions(skip = null) {
        const filled = [];
        let changed = true;
        while (changed) {
            changed = false;
            for (const attr of this._getAttributes()) {
                const key = String(attr.id);
                if (this._selected[key] || key === skip) continue;
                const reachable = (attr.options ?? []).filter((opt) => this._isOptionAvailable(key, opt.id));
                if (reachable.length !== 1) continue;
                this._selected = { ...this._selected, [key]: String(reachable[0].id) };
                filled.push(key);
                changed = true;
            }
        }
        return filled;
    }

    _selectText(attr) {
        return String(this.selectLabel || 'Select %1').replace('%1', String(attr?.label ?? ''));
    }

    _clearInvalid(keys) {
        if (!keys.some((key) => this._invalid[key])) return;
        const next = { ...this._invalid };
        keys.forEach((key) => delete next[key]);
        this._invalid = next;
    }

    // Everything a new selection changes outside the component.
    _commitSelection() {
        this._currentProductId = this._resolveUniqueProduct();
        this._syncHiddenInputs();
        this._syncGallery();
        this._dispatchGalleryUpdate();
        this._syncLightDomPrice();
        this._syncTierPrices();
        this._syncSummary();
        this._syncStockNotice();
        this._emitChange();
    }

    // --- Validation ------------------------------------------------------

    _form() {
        return this.formId ? document.getElementById(this.formId) : null;
    }

    _isOwnForm(event) {
        const form = this._form();
        return Boolean(form) && (event.target === form || event.detail?.elt === form);
    }

    // Capture phase: runs before htmx reads the form, so a single remaining
    // option filled here still reaches the request.
    _onSubmit = (event) => {
        if (!this._isOwnForm(event) || !this._getAttributes().length) return;
        if (this._autoSelectSingleOptions().length) {
            this._clearInvalid(Object.keys(this._selected));
            this._commitSelection();
        }
        const form = this._form();
        const htmxDriven = Boolean(window.htmx) && form.matches(HTMX_FORM);
        if (!htmxDriven && !this.validate()) event.preventDefault();
    };

    _onConfigRequest = (event) => {
        if (!this._isOwnForm(event) || !this._getAttributes().length) return;
        if (!this.validate()) event.preventDefault();
    };

    /**
     * Whether every attribute has a value. When one has none, every empty
     * group shows its message and the focus moves to the first option of the
     * first of them.
     *
     * @returns {boolean}
     */
    validate() {
        const missing = this._getAttributes().filter((attr) => !this._selected[String(attr.id)]);
        if (!missing.length) return true;
        const invalid = {};
        missing.forEach((attr) => { invalid[String(attr.id)] = true; });
        this._invalid = invalid;

        const first = missing[0];
        const firstOption = (first.options ?? [])[0];
        if (firstOption) this._tabStops = { ...this._tabStops, [String(first.id)]: String(firstOption.id) };
        const button = this.shadowRoot?.querySelector(
            `[part="attribute-group"][data-attribute-id="${String(first.id)}"] [part="swatch-item"]`
        );
        if (button) {
            button.scrollIntoView?.({ block: 'center', behavior: scrollBehavior() });
            button.focus({ preventScroll: true });
        }
        return false;
    }

    // --- Side effects ----------------------------------------------------

    /**
     * Announce the image set the selected (or partially selected) variant
     * should render with. Consumers -- hyperion-gallery is the one we ship,
     * but any third-party listener can subscribe -- receive:
     *
     *   detail: {
     *     productId: number | null,    // the configurable product's id (config.productId)
     *     images:    GalleryImage[]    // empty array -> restore base
     *   }
     *
     * The product id lets a gallery ignore the swatches of another product
     * (a tile, the quick add dialog). The event is dispatched on `document`
     * with bubbles + composed so it escapes this component's Shadow DOM and
     * propagates across any peer custom elements mounted elsewhere on the page.
     */
    _dispatchGalleryUpdate() {
        const raw = this._parsedConfig?.productId;
        const detail = {
            productId: raw == null || raw === '' ? null : Number(raw),
            images: this._getImagesForProduct(this._resolveImageProduct()),
        };
        document.dispatchEvent(new CustomEvent('hyperion:gallery-update', {
            bubbles: true,
            composed: true,
            detail,
        }));
    }

    /**
     * A gallery that connects after the first selection was announced (its
     * chunk defined later than this one) asks for it: the selection of the
     * first render (default values, a deep link) or a later pick is sent
     * again. Nothing is sent while nothing is selected, or for another product.
     */
    _onGalleryRequest = (event) => {
        if (!Object.keys(this._selected).length) return;
        const asked = event?.detail?.productId;
        const own = this._parsedConfig?.productId;
        if (asked != null && own != null && String(asked) !== String(own)) return;
        this._dispatchGalleryUpdate();
    };

    // Every attribute's input gets its value, '' for an attribute left empty.
    _syncHiddenInputs() {
        const scope = this.formId ? this._form() : document;
        for (const attr of this._getAttributes()) {
            const input = scope?.querySelector(`input[name="super_attribute[${attr.id}]"]`);
            if (input) input.value = this._selected[String(attr.id)] ?? '';
        }
    }

    _syncGallery() {
        // PDP: the `gallery-target` selector. Product list tile: the tile's
        // own image, found from the surrounding card.
        const target = this.galleryTarget
            ? document.querySelector(this.galleryTarget)
            : this.closest('article')?.querySelector('[data-tile-image]');
        if (!target) return;
        const picture = target.parentElement?.tagName === 'PICTURE' ? target.parentElement : null;
        if (!this._serverState.has(target)) {
            this._serverState.set(target, {
                src: target.getAttribute('src'),
                srcset: target.getAttribute('srcset'),
                alt: target.getAttribute('alt'),
                sources: picture ? Array.from(picture.querySelectorAll('source')) : [],
            });
        }
        // A color alone is enough to preview the variant picture.
        const main = this._getMainImage(this._resolveImageProduct());
        if (!main) {
            this._restoreImage(target, picture);
            return;
        }
        const src = main.img || main.full || main.thumb;
        if (src) {
            // The <source> companions (AVIF / WebP) belong to the default image
            // and would win over `src`, so they go when the picture changes.
            picture?.querySelectorAll('source').forEach((source) => source.remove());
            target.src = src;
            target.removeAttribute('srcset');
        }
        if (main.caption || main.label) {
            target.alt = main.caption || main.label;
        }
    }

    _restoreImage(target, picture) {
        const state = this._serverState.get(target);
        if (!state || target.getAttribute('src') === state.src) return;
        if (picture) state.sources.forEach((source) => picture.insertBefore(source, target));
        const restore = (name, value) => (value == null ? target.removeAttribute(name) : target.setAttribute(name, value));
        restore('src', state.src);
        restore('srcset', state.srcset);
        restore('alt', state.alt);
    }

    // MAP state of a variant: `config.msrp[id]` exists only for variants whose
    // price must stay hidden (HyperionCatalog\ViewModel\SwatchConfig), the
    // amount is core's `optionPrices[id].msrpPrice`.
    _getMsrp(productId) {
        if (!productId) return null;
        const entry = this._parsedConfig?.msrp?.[String(productId)];
        if (!entry) return null;
        const raw = this._getPrices(productId)?.msrpPrice?.amount;
        const amount = raw == null ? null : Number(raw);
        return { amount, gesture: Boolean(entry.gesture), message: String(entry.message || '') };
    }

    // What the server printed into a light-DOM target, read before the first write.
    _rememberServerHtml(target) {
        if (!this._serverState.has(target)) {
            const excl = target.querySelector('[data-price-type="basePrice"]');
            this._serverState.set(target, {
                html: target.innerHTML,
                exclTaxLabel: excl ? String(excl.getAttribute('data-label') ?? '') : null,
            });
        }
        return this._serverState.get(target);
    }

    // The price box of the product page is a live region: the markup is
    // written only when it differs from the last write (or the server's), so
    // a pick that keeps the price announces nothing.
    _writePriceHtml(target, state, markup) {
        if (state.written === markup) return;
        target.innerHTML = markup;
        state.written = markup;
    }

    _syncLightDomPrice() {
        if (!this.priceTarget) return;
        const productId = this._currentProductId;
        const amount = this._getFinalPriceAmount(productId);
        for (const target of queryAll(this.priceTarget)) {
            const state = this._rememberServerHtml(target);
            if (amount == null) {
                if (target.innerHTML !== state.html) target.innerHTML = state.html;
                state.written = null;
                continue;
            }
            const msrp = this._getMsrp(productId);
            if (msrp) {
                this._syncMapPrice(target, msrp, amount, state);
                continue;
            }
            // innerHTML, so a discounted variant shows its original price struck
            // through; _buildPriceHtml escapes every text fragment.
            this._writePriceHtml(target, state, this._buildPriceHtml(productId, { exclTaxLabel: state.exclTaxLabel }));
        }
    }

    // A MAP variant never shows its real price in the page: the struck MSRP
    // and the popup's "Actual Price" (Magento_Msrp::product/price/msrp.phtml)
    // are updated in place when the server rendered that block, otherwise a
    // struck MSRP with the configured message is rendered.
    _syncMapPrice(target, msrp, finalAmount, state = {}) {
        const msrpText = msrp.amount == null ? '' : this._formatPrice(msrp.amount);
        const finalText = this._formatPrice(finalAmount);
        const block = target.querySelector('[data-hyperion-msrp]');
        if (block) {
            state.written = null;
            // The inner price span first: a selector list answers in document
            // order, so `.map-old-price .price, .map-old-price` would hand back
            // the outer wrapper and its textContent write would drop the span.
            const struck = block.querySelector('.map-old-price .price') ?? block.querySelector('.map-old-price');
            if (struck && msrpText && struck.textContent !== msrpText) struck.textContent = msrpText;
            block.querySelectorAll('hyperion-msrp-popup').forEach((popup) => {
                if (typeof popup.setActualPriceHtml === 'function') {
                    popup.setActualPriceHtml(`<span class="price">${this._escape(finalText)}</span>`);
                }
            });
            return;
        }
        const struckHtml = msrpText
            ? `<span class="old-price map-old-price line-through font-bold text-muted">${this._escape(msrpText)}</span> `
            : '';
        const message = this._escape(msrp.message || (msrp.gesture ? this._label('clickForPrice', 'Click for price') : ''));
        this._writePriceHtml(target, state, `<div data-hyperion-msrp="${msrp.gesture ? 'gesture' : 'message'}">${struckHtml}<span class="msrp-message text-sm text-secondary">${message}</span></div>`);
    }

    /**
     * The quantity discounts of the resolved child in the page's
     * `[data-hyperion-tier-prices]` element (product page only): the child's
     * tiers, nothing for a child without any, the server list again while no
     * child is resolved. A MAP variant shows none (they would reveal its price).
     */
    _syncTierPrices() {
        if (this.compact || !this.tierPriceLabel) return;
        const target = document.querySelector(TIER_PRICES_SELECTOR);
        if (!target) return;
        const state = this._rememberServerHtml(target);
        const productId = this._currentProductId;
        if (!productId) {
            if (target.innerHTML !== state.html) target.innerHTML = state.html;
            return;
        }
        const tiers = this._getMsrp(productId) ? [] : this._getTierPrices(productId);
        if (!tiers.length) {
            target.innerHTML = '';
            return;
        }
        const items = tiers.map((tier) => {
            const qty = Number(tier.qty);
            const text = String(this.tierPriceLabel)
                .replace('%1', String(qty))
                .replace('%2', this._formatPrice(Number(tier.price)));
            const percent = Math.round(tier.percentage);
            const save = percent > 0
                ? ` <span class="font-semibold text-success-strong">${this._escape(String(this.tierSaveLabel).replace('%1', String(percent)))}</span>`
                : '';
            return `<li>${this._escape(text)}${save}</li>`;
        });
        target.innerHTML = `<ul class="space-y-1 rounded-lg border border-subtle bg-surface-raised px-4 py-3 text-sm text-secondary" aria-label="${this._escape(this.tierListLabel)}">${items.join('')}</ul>`;
    }

    // The selected option labels in attribute order ("S / Orange").
    _syncSummary() {
        if (!this.summaryTarget) return;
        const labels = this._getAttributes()
            .map((attr) => this._getOption(attr.id, this._selected[String(attr.id)])?.label)
            .filter((label) => label);
        for (const target of queryAll(this.summaryTarget)) target.textContent = labels.join(' / ');
    }

    // A label the component prints itself, translated by SwatchConfig (`labels`), English otherwise.
    _label(key, fallback) {
        const value = this._parsedConfig?.labels?.[key];
        return typeof value === 'string' && value !== '' ? value : fallback;
    }

    // The notice record of a variant (HyperionCatalog\ViewModel\SwatchConfig
    // `stockNotices`): `{ state, text }`, null for a variant in stock.
    _getStockRecord(productId) {
        if (!productId) return null;
        const record = this._parsedConfig?.stockNotices?.[String(productId)];
        return record && typeof record === 'object' ? record : null;
    }

    // The sentence of a variant's notice, '' when it has none.
    _getStockNotice(productId) {
        const text = this._getStockRecord(productId)?.text;
        return typeof text === 'string' ? text : '';
    }

    // The availability of a variant: the state of its record, `in_stock`
    // without one (and while no variant matches).
    _getStockState(productId) {
        const state = this._getStockRecord(productId)?.state;
        return typeof state === 'string' && state !== '' ? state : 'in_stock';
    }

    // The notice shows only for a fully matched variant and goes away as soon
    // as the selection stops matching one (or matches one without a notice).
    _syncStockNotice() {
        if (!this.stockTarget) return;
        const target = document.querySelector(this.stockTarget);
        if (!target) return;
        const notice = this._getStockNotice(this._currentProductId);
        target.textContent = notice;
        target.hidden = notice === '';
    }

    _emitChange() {
        const productId = this._currentProductId;
        const amount = this._getFinalPriceAmount(productId);
        const sku = productId
            ? String(this._parsedConfig?.skus?.[String(productId)] ?? '')
            : '';
        this.dispatchEvent(new CustomEvent('hyperion-swatch-change', {
            bubbles: true,
            composed: true,
            detail: {
                superAttributes: { ...this._selected },
                price: amount,
                sku,
                productId: productId ? Number(productId) : null,
                image: this._getMainImage(productId),
                stockNotice: this._getStockNotice(productId),
                state: this._getStockState(productId),
            },
        }));
    }

    // --- Keyboard --------------------------------------------------------

    // The option of a group that takes the Tab stop: the last one the
    // shopper moved to, else the selected one, else the first.
    _tabStop(attr) {
        const options = attr.options ?? [];
        const ids = options.map((opt) => String(opt.id));
        const key = String(attr.id);
        const candidate = this._tabStops[key] ?? this._selected[key];
        return candidate && ids.includes(candidate) ? candidate : (ids[0] ?? null);
    }

    // One handler for every group (on the swatch list): the render moves the
    // tab stop to the option the focus went to.
    _onKeydown(event) {
        const button = event.target.closest?.('[part="swatch-item"]');
        const step = NAVIGATION_KEYS[event.key];
        // Alt+Arrow (Back), Cmd+Arrow and the like stay the browser's.
        if (!button || step === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        const buttons = Array.from(button.parentElement.children);
        const last = buttons.length - 1;
        const index = buttons.indexOf(button);
        const mirrored = INLINE_KEYS.has(event.key) && getComputedStyle(this).direction === 'rtl';
        const forward = mirrored ? -step : step;
        const next = step === 'first' ? buttons[0]
            : step === 'last' ? buttons[last]
            : buttons[(index + forward + buttons.length) % buttons.length];
        this._tabStops = { ...this._tabStops, [button.dataset.attributeId]: next.dataset.optionId };
        next.focus();
    }

    // --- Render ----------------------------------------------------------

    render() {
        const attrs = this._getAttributes();
        if (!attrs.length) {
            // Fallback: let the server-rendered <select>/etc. light children
            // remain usable when config is missing or parse failed.
            return html`<slot></slot>`;
        }

        // Only render the internal price-display when no external price-target
        // element is configured. When a price-target is set (PDP), the
        // component mirrors the variant price into that light-DOM element via
        // _syncLightDomPrice() -- rendering it here as well would duplicate the
        // price on the page.
        let priceHtml = nothing;
        if (!this.priceTarget) {
            const finalAmount = this._getFinalPriceAmount(this._currentProductId);
            const oldAmount   = this._getOldPriceAmount(this._currentProductId);
            if (finalAmount != null && oldAmount != null) {
                priceHtml = html`
                    <p part="price-display" aria-live="polite">
                        <span class="final">${this._formatPrice(finalAmount)}</span>
                        <span class="old" aria-label="${this._label('regularPrice', 'Regular Price')}">${this._formatPrice(oldAmount)}</span>
                    </p>
                `;
            } else if (finalAmount != null) {
                priceHtml = html`<p part="price-display" aria-live="polite">${this._formatPrice(finalAmount)}</p>`;
            }
        }

        return html`
            <div part="swatch-list" @keydown=${this._onKeydown}>
                ${attrs.map(attr => this._renderAttributeGroup(attr))}
                ${priceHtml}
            </div>
        `;
    }

    _renderAttributeGroup(attr) {
        const key = String(attr.id);
        const selectedOption = this._getOption(key, this._selected[key]);
        const invalid = Boolean(this._invalid[key]);
        const labelId = `swatch-label-${key}`;
        const messageId = `swatch-message-${key}`;
        const tabStop = this._tabStop(attr);

        // The validation line is reserved on the product page (the server
        // skeleton reserves it too); a tile only has room for the chip row,
        // so its message is spoken, not shown.
        return html`
            <div part="attribute-group"
                 role="radiogroup"
                 aria-labelledby=${labelId}
                 aria-describedby=${messageId}
                 aria-required="true"
                 aria-invalid=${invalid ? 'true' : nothing}
                 data-attribute-id=${key}>
                <div part="attribute-label">
                    <span id=${labelId}>${attr.label || ''}</span>
                    ${selectedOption
                        ? html`<span class="selected-option">${selectedOption.label}</span>`
                        : nothing}
                </div>
                <div part="options">
                    ${(attr.options ?? []).map(opt => this._renderSwatchOption(attr, opt, tabStop))}
                </div>
                <span class="sr-only" aria-live="polite">${this._status[key] ?? ''}</span>
                <p part="message" id=${messageId} role="alert" class=${this.compact ? 'sr-only' : nothing}>${invalid ? this._selectText(attr) : ''}</p>
            </div>
        `;
    }

    _renderSwatchOption(attr, opt, tabStop) {
        const available = this._isOptionAvailable(attr.id, opt.id);
        const isSelected = String(this._selected[String(attr.id)]) === String(opt.id);
        const meta = this._getSwatchMeta(attr.id, opt.id);
        const metaType = meta ? String(meta.type ?? '') : '';
        const metaValue = meta ? String(meta.value ?? '') : '';
        const label = String(opt.label ?? '');

        // Visual swatches carry the chip AND screen-reader text, so assistive
        // technology announces "Gray" rather than "#8f8f8f". A text swatch
        // shows its own text (the option label when the config has none).
        let content;
        if (metaType === SWATCH_TYPE_VISUAL_COLOR && metaValue) {
            content = html`
                <span class="color-chip" data-chip-color=${metaValue} aria-hidden="true"></span>
                <span class="sr-only">${label}</span>
            `;
        } else if (metaType === SWATCH_TYPE_VISUAL_IMAGE && metaValue) {
            // Image swatches: background-image on the chip. Magento ships
            // both .jpg and .svg relative paths; we render the URL as-is.
            const imageUrl = metaValue.startsWith('http') || metaValue.startsWith('/')
                ? metaValue
                : `/media/attribute/swatch/${metaValue}`;
            content = html`
                <span class="color-chip" data-chip-image=${`url("${imageUrl.replaceAll('"', '%22')}")`} aria-hidden="true"></span>
                <span class="sr-only">${label}</span>
            `;
        } else if (metaType === SWATCH_TYPE_TEXTUAL && metaValue) {
            content = html`<span>${metaValue}</span>`;
        } else {
            content = html`<span>${label}</span>`;
        }

        return html`
            <button
                type="button"
                part="swatch-item"
                role="radio"
                aria-checked=${isSelected ? 'true' : 'false'}
                aria-disabled=${available ? nothing : 'true'}
                tabindex=${String(opt.id) === tabStop ? '0' : '-1'}
                data-available=${available ? 'true' : 'false'}
                data-attribute-id=${attr.id}
                data-option-id=${opt.id}
                data-swatch-type=${metaType}
                @click=${() => this._toggleOption(attr.id, opt.id)}>
                ${content}
            </button>
        `;
    }
}
