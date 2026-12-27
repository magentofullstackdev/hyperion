// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { LitElement, html, css, nothing } from 'lit';
import { trapTabKey } from '../lib/focus-trap.js';
import { dismissAllNotifications, lockBodyScroll, setPageInert, unlockBodyScroll } from '../lib/scroll-lock.js';
import { clearEntering, markEntering } from '../lib/entering-panel.js';
import { hasSessionMarker, HEADER_STATE_EVENT } from '../lib/page-lifecycle.js';
import { errorPhrase, isToastRefusal, isUnselectedFullPage, requestErrorText } from '../lib/request-errors.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { keyed } from 'lit/directives/keyed.js';
import { HyperionConfirm } from './confirm.js';
import { reducedMotion } from '../lib/motion-styles.js';

const REMOVE_SELECTOR = '[data-hyperion-minicart-remove]';
const QTY_STEP_SELECTOR = '[data-hyperion-minicart-qty-step]';
const QTY_INPUT_SELECTOR = '[data-hyperion-minicart-qty]';
const ITEM_SELECTOR = '[data-hyperion-minicart-item]';
const UPDATE_URL_SELECTOR = '[data-hyperion-minicart-update-url]';
const FOOTER_SELECTOR = '[data-hyperion-minicart-footer]';
const COUNT_SELECTOR = '[data-hyperion-minicart-count]';
const CONTINUE_SELECTOR = '[data-hyperion-minicart-continue]';
const CROSSSELL_SELECTOR = '[data-hyperion-minicart-crosssell]';
const NOTIFICATION_SELECTOR = '[data-hyperion-notification]';
const TOAST_SELECTOR = '#hyperion-notification, [data-hyperion-notification]';
const STATUS_SELECTOR = '[data-hyperion-minicart-status]';
// The name of a line: the element a template marks with
// `data-hyperion-minicart-item-name`, else the first link or text of the
// column after the thumbnail (the shape of the fragment template).
const ITEM_NAME_SELECTORS = ['[data-hyperion-minicart-item-name]', ':scope > div:not([role]) > :is(a, span):first-child'];
const CART_ITEMS_TARGET = '#hyperion-cart-items';
const CHANNEL_NAME = 'hyperion-cart';
// Quiet time after the last step or typed value of a line before its
// quantity is posted: a burst of taps becomes one request.
const QTY_QUIET_MS = 250;
// A fragment request that takes longer is given up: the drawer shows the
// error with Try again instead of waiting for it.
const FRAGMENT_TIMEOUT_MS = 15000;
// The htmx error events of a request; the page shows a toast for each.
const REQUEST_ERROR_EVENTS = ['htmx:responseError', 'htmx:sendError', 'htmx:timeout'];

// The quantity rules of a line, read from its number input. The stepper
// moves by a numeric `step` (1 while it is absent or `any`); a decimal or
// `any` step makes the line a decimal one, parsed as a float. `min` falls
// back to 1 for whole quantities and to "above zero" for decimal ones.
function qtyRulesOf(input) {
    const stepAttribute = input.getAttribute('step');
    const stepNumber = stepAttribute === null || stepAttribute === '' ? NaN : Number(stepAttribute);
    const hasNumericStep = Number.isFinite(stepNumber) && stepNumber > 0;
    const decimal = stepAttribute === 'any' || (hasNumericStep && !Number.isInteger(stepNumber));
    const parse = (raw) => {
        const value = decimal ? parseFloat(raw) : parseInt(raw, 10);
        // Float steps (0.1 + 0.2) are rounded to the four decimals a quantity keeps.
        return Number.isFinite(value) ? Math.round(value * 10000) / 10000 : NaN;
    };
    const min = parse(input.getAttribute('min'));
    const max = parse(input.getAttribute('max'));
    return {
        parse,
        step: hasNumericStep ? stepNumber : 1,
        min: Number.isFinite(min) ? min : (decimal ? 0 : 1),
        // Without a `min` a decimal quantity only has to be above zero.
        minExclusive: !Number.isFinite(min) && decimal,
        max: Number.isFinite(max) ? max : Infinity,
    };
}

function isQtyAllowed(rules, qty) {
    if (!Number.isFinite(qty)) return false;
    return rules.minExclusive ? qty > rules.min : qty >= rules.min;
}
// Attributes a slotted trigger link gives up while the component is upgraded
// (see _neutralizeTriggerLink), each kept in a data attribute for the restore.
const TRIGGER_LINK_ATTRIBUTES = [
    ['href', 'data-hyperion-href'],
    ['aria-label', 'data-hyperion-aria-label'],
];

// The light child slotted as the trigger, when it is a link.
function triggerLinkOf(host) {
    for (const child of host.children) {
        if (child.tagName === 'A' && child.getAttribute('slot') === 'trigger') return child;
    }
    return null;
}

function readFormKeyCookie() {
    for (const piece of document.cookie.split(';')) {
        const trimmed = piece.trim();
        if (trimmed.indexOf('form_key=') === 0) return trimmed.substring('form_key='.length);
    }
    return '';
}

// Inert parse of server HTML: the content of a <template> runs no script,
// loads no image and fires no handler until it is imported into the page.
function parseInert(markup) {
    const template = document.createElement('template');
    template.innerHTML = markup;
    return template;
}

function serialize(nodes) {
    const template = document.createElement('template');
    template.content.append(...nodes);
    return template.innerHTML;
}

// The fragment of `/hyperion/minicart/fragment` cut into the two regions of
// the drawer: the scrolling list (everything but the footer) and the pinned
// footer (`data-hyperion-minicart-footer`: subtotal, checkout links, express
// buttons). `count` is the quantity the fragment states for the title.
function splitFragment(markup) {
    const template = parseInert(markup);
    const content = template.content;
    const footer = content.querySelector(FOOTER_SELECTOR);
    const footerHtml = footer ? serialize([footer]) : '';
    const count = content.querySelector(COUNT_SELECTOR)?.getAttribute('data-hyperion-minicart-count') ?? null;
    return { list: serialize(Array.from(content.childNodes)), footer: footerHtml, count };
}

// The text of the toast an htmx action answer carries (a refused quantity,
// an expired session), read through an inert parse.
function notificationTextOf(markup) {
    if (typeof markup !== 'string' || !markup.includes('data-hyperion-notification')) return '';
    const toast = parseInert(markup).content.querySelector(NOTIFICATION_SELECTOR);
    return (toast?.textContent || '').replace(/\s+/g, ' ').trim();
}

// Whether an answer carries an error toast: core saves a quantity the stock
// refuses and the answer says why in a red toast, so the change did not
// simply succeed.
function hasErrorNotification(markup) {
    if (typeof markup !== 'string' || !markup.includes('data-hyperion-notification')) return false;
    const toast = parseInert(markup).content.querySelector(NOTIFICATION_SELECTOR);
    return toast?.getAttribute('data-tone') === 'error' && (toast.textContent || '').trim() !== '';
}

// A phrase with `%1`, `%2` replaced by the values in that order.
function fillPhrase(phrase, ...values) {
    return phrase.replace(/%(\d)/g, (match, index) => (values[Number(index) - 1] === undefined ? match : String(values[Number(index) - 1])));
}

// The same answer without its toast: the out of band parts (the header
// badge, the cart page section) still apply.
function withoutNotification(markup) {
    const template = parseInert(markup);
    template.content.querySelectorAll(TOAST_SELECTOR).forEach((toast) => toast.remove());
    return template.innerHTML;
}

function isEscapeForADialog(event) {
    const target = event.composedPath?.()[0] ?? event.target;
    if (target && typeof target.closest === 'function' && target.closest('dialog[open]')) return true;
    try {
        return document.querySelector('dialog:modal') !== null;
    } catch (_e) {
        // A browser without the :modal selector: an open dialog is enough.
        return document.querySelector('dialog[open]') !== null;
    }
}

// The drawer body is the HTML returned by `/hyperion/minicart/fragment`, a
// Tailwind-styled section using utility classes (flex, text-muted,
// bg-surface-raised, ...). Those classes only resolve if the page's theme
// stylesheets are ALSO present inside the shadow root: every
// `link[rel="stylesheet"][data-hyperion-theme-css]` of the page, in document
// order, is fetched once, parsed and adopted into every instance's shadow
// root. A link that cannot be read that way (another origin without CORS, a
// failed fetch) is linked again inside the shadow root instead: the browser
// takes it from its HTTP cache and no CORS is needed.
//
// The sheet is about 100 KB and `replaceSync` parses it on the main thread;
// it is adopted at upgrade (a later adoption moves the header for a frame,
// see connectedCallback) and the parsed sheets are cached module wide, so a
// second instance or the open never fetches them again.
let _sharedThemeSheetsPromise = null;

function themeStylesheetLinks() {
    // The theme marks its stylesheets with `data-hyperion-theme-css`
    // (HyperionCore::head/scripts.phtml; a child theme that links its own
    // build sets the same attribute). The href pattern is a fallback for
    // markup rendered before that attribute existed.
    const marked = Array.from(document.querySelectorAll('link[rel="stylesheet"][data-hyperion-theme-css]'));
    if (marked.length) return marked;
    const legacy = document.querySelector('link[rel="stylesheet"][href*="/assets/entry."]');
    return legacy ? [legacy] : [];
}

async function readThemeSheet(link) {
    const href = link.href;
    let sameOrigin;
    try {
        sameOrigin = new URL(href, document.baseURI).origin === window.location.origin;
    } catch (_e) {
        sameOrigin = false;
    }
    if (sameOrigin) {
        try {
            const res = await fetch(href, { credentials: 'same-origin' });
            if (res.ok) {
                const sheet = new CSSStyleSheet();
                sheet.replaceSync(await res.text());
                return { sheet };
            }
        } catch (_e) {
            // Linked again below.
        }
    }
    console.warn('[hyperion-mini-cart] the theme stylesheet could not be read, it is linked inside the drawer instead:', href);
    return { href };
}

function _loadSharedThemeSheets() {
    if (_sharedThemeSheetsPromise) return _sharedThemeSheetsPromise;
    _sharedThemeSheetsPromise = Promise.all(themeStylesheetLinks().map(readThemeSheet));
    return _sharedThemeSheetsPromise;
}

/**
 * The cart drawer of the header. The trigger stays in the header; the
 * backdrop and the panel are fixed to the viewport, the panel sliding in
 * from the right edge over a dark overlay, full width on phones and capped to
 * `--panel-width`. The panel is a flex column: the header with the title,
 * the list that scrolls, and the footer pinned to the bottom (the safe area
 * of a phone included). A note, an error or the cross-sell row lives in the
 * list and never moves the footer.
 *
 * The body is the HTML of `fragment-url` (`/hyperion/minicart/fragment`),
 * fetched on the first intent (a pointer over the trigger, a touch, the
 * focus) or on open, and again after the cart changed (a product added on
 * this page, a change in another tab). The fragment is styled with the
 * theme's utility classes: the theme stylesheets
 * (`link[data-hyperion-theme-css]`) are adopted into the shadow root at
 * upgrade. A visitor without a session cookie sees the empty state without a
 * request; a failed fetch shows an error row with Try again, never an empty
 * cart. Quantity steps and removals made in the drawer are posted through
 * htmx (removals confirmed by `<hyperion-confirm>` with `remove-confirm`);
 * on the cart page the answer also replaces the item list of the page.
 *
 * Status line: the open drawer makes the page inert, so the page's live
 * regions cannot speak for it. A visually hidden `role="status"` line of the
 * panel, outside the list the fragment replaces, says what a quantity change
 * or a removal made in the drawer did once the server accepted it. A refused
 * change is told by the notice of the panel (`role="alert"`) and leaves the
 * status line alone.
 *
 * Light DOM contract: the slotted trigger link (`slot="trigger"`) is the
 * fallback before the upgrade; once upgraded the shadow button is the only
 * control (the link gives up its `href` and name, kept in `data-hyperion-*`
 * attributes). The badge `#hyperion-mini-cart-count` inside it shows the
 * quantity and is followed by the element. API: `openPanel()`, `close()`,
 * `refresh()` (the next open fetches again).
 *
 * @summary Cart drawer of the header.
 *
 * @attr count - Quantity of the cart, read from the badge; reflected.
 * @attr fragment-url - URL of the drawer body fragment.
 * @attr trigger-url - URL of the cart page, the link of the error row.
 * @attr trigger-label - Name of the trigger while the cart is empty, and text of the cart page link of the error row.
 * @attr trigger-count-label - Name of the trigger while the badge shows a count, `%1` the badge text.
 * @attr close-label - Name of the close button.
 * @attr title-label - Title of the drawer, `%1` the quantity (default "Cart (%1)").
 * @attr error-label - Text of the error row (default "We could not load your cart.").
 * @attr retry-label - Text of the Try again button (default "Try again").
 * @attr remove-label - Name of the remove buttons and of the confirming button of the remove question (default "Remove").
 * @attr remove-confirm - Question asked before a line is removed; without it a line is removed at once.
 * @attr empty-label - Text of the empty cart state.
 * @attr empty-message - Older name of `empty-label`, used when `empty-label` is absent.
 * @attr continue-label - Text of the continue shopping control (default "Continue shopping").
 * @attr crosssell-label - Name of the cross-sell row (default "You might also like").
 * @attr line-updated-label - Status line after a quantity change, `%1` the product name and `%2` the new quantity (default "Quantity updated: %1, %2").
 * @attr line-removed-label - Status line after a removal, `%1` the product name (default "%1 was removed from your cart.").
 * @attr data-open-after-add - When present, the drawer opens after a product was added on the page (`hyperion:cart-added`).
 *
 * @fires hyperion:rendered - Bubbles and is composed; `detail: { root }` is the shadow root. Sent once per new body while the drawer is open, so the theme's chunk loader finds the custom elements of the body (the express buttons).
 * @fires hyperion-mini-cart-error - Bubbles and is composed; `detail: { status }`, the HTTP status (0 for a network failure or a time out). Sent when the body could not be fetched.
 * @fires hyperion:header-state-refresh - Dispatched on the document when another tab reports a cart change; the entry asks for the header state again.
 *
 * @slot trigger - The header link to the cart page with the count badge.
 * @slot loading - Shown while the first body loads.
 * @slot empty-message - Text of the empty state; the `empty-label` attribute otherwise.
 * @slot footer - Extra content at the end of the pinned footer.
 *
 * @csspart trigger - The trigger button.
 * @csspart backdrop - The overlay behind the open drawer.
 * @csspart panel - The drawer (`role="dialog"`).
 * @csspart header - Header of the drawer.
 * @csspart title - Title of the drawer.
 * @csspart close - Close button.
 * @csspart status - The visually hidden status line.
 * @csspart item-list - The scrolling list.
 * @csspart footer - The pinned footer (subtotal, checkout links, express buttons).
 * @csspart notice - The notice of a refused change.
 * @csspart error - The error row.
 *
 * @cssproperty --panel-width - Maximum width of the drawer (default 32rem).
 * @cssproperty --panel-background - Background of the drawer.
 * @cssproperty --panel-overshoot-color - Plain color of the strip that covers the gap the entering curve opens past the right edge; keep it the panel's color when `--panel-background` is a gradient or an image.
 * @cssproperty --panel-header-background - Background of the drawer header.
 * @cssproperty --panel-text-color - Text color of the trigger and the drawer.
 * @cssproperty --panel-focus-ring - Color of the focus outline.
 * @cssproperty --panel-shadow - Shadow of the drawer.
 * @cssproperty --backdrop-color - Color of the overlay.
 * @cssproperty --transition-duration - Duration of the drawer entering.
 * @cssproperty --transition-exit-duration - Duration of the drawer leaving.
 *
 * @example
 * <hyperion-mini-cart fragment-url="/hyperion/minicart/fragment/" trigger-url="/checkout/cart/"
 *     trigger-label="Shopping cart" trigger-count-label="Shopping cart, items: %1"
 *     close-label="Close shopping cart" title-label="Cart (%1)">
 *     <a slot="trigger" href="/checkout/cart/">
 *         <span class="sr-only">Shopping cart</span>
 *         <span id="hyperion-mini-cart-count" class="hidden"></span>
 *     </a>
 * </hyperion-mini-cart>
 */
export class HyperionMiniCart extends LitElement {
    static properties = {
        count: { type: Number, reflect: true },
        triggerLabel: { type: String, attribute: 'trigger-label' },
        triggerCountLabel: { type: String, attribute: 'trigger-count-label' },
        emptyMessage: { type: String, attribute: 'empty-message' },
        closeLabel: { type: String, attribute: 'close-label' },
        fragmentUrl: { type: String, attribute: 'fragment-url' },
        triggerUrl: { type: String, attribute: 'trigger-url' },
        removeConfirm: { type: String, attribute: 'remove-confirm' },
        titleLabel: { type: String, attribute: 'title-label' },
        errorLabel: { type: String, attribute: 'error-label' },
        retryLabel: { type: String, attribute: 'retry-label' },
        removeLabel: { type: String, attribute: 'remove-label' },
        emptyLabel: { type: String, attribute: 'empty-label' },
        continueLabel: { type: String, attribute: 'continue-label' },
        crosssellLabel: { type: String, attribute: 'crosssell-label' },
        lineUpdatedLabel: { type: String, attribute: 'line-updated-label' },
        lineRemovedLabel: { type: String, attribute: 'line-removed-label' },
        _countText: { state: true },
        _open: { state: true },
        _loading: { state: true },
        _parts: { state: true },
        _error: { state: true },
        _notice: { state: true },
    };

    static styles = [css`
        :host {
            --panel-width: 32rem;
            --panel-background: rgb(var(--color-surface));
            --panel-overshoot-color: rgb(var(--color-surface));
            --panel-header-background: rgb(var(--color-surface));
            --panel-text-color: rgb(var(--color-secondary));
            --panel-focus-ring: rgb(var(--color-primary));
            --panel-shadow: 0 10px 40px rgba(0, 0, 0, 0.25);
            --backdrop-color: rgba(0, 0, 0, 0.5);
            /* The drawer enters at the first duration and leaves at the
               second (motion tokens of the shared package). */
            --transition-duration: var(--hyperion-motion-slow);
            --transition-exit-duration: var(--hyperion-motion-base);
            display: inline-block;
        }

        [part="trigger"] {
            background: transparent;
            border: none;
            cursor: pointer;
            color: var(--panel-text-color);
            display: inline-flex;
            align-items: center;
            gap: 0.375rem;
            padding: 0.5rem;
        }

        [part="trigger"]:focus-visible {
            outline: 2px solid var(--panel-focus-ring);
            outline-offset: 2px;
        }

        [part="backdrop"] {
            position: fixed;
            inset: 0;
            background: var(--backdrop-color);
            opacity: 0;
            visibility: hidden;
            transition: opacity var(--transition-exit-duration) var(--hyperion-ease-in), visibility var(--transition-exit-duration);
            z-index: 9998;
        }

        :host([open]) [part="backdrop"] {
            opacity: 1;
            visibility: visible;
            transition: opacity var(--transition-duration) var(--hyperion-ease-out), visibility 0s;
        }

        [part="panel"] {
            position: fixed;
            top: 0;
            right: 0;
            bottom: 0;
            /* 100% of the viewport minus the scrollbar: a viewport unit
               includes the scrollbar and, with the root's stable gutter,
               overflows the page by its width. */
            width: 100%;
            max-width: var(--panel-width);
            background: var(--panel-background);
            /* The first shadow is a strip of the panel's color past
               its right edge: the entering curve overshoots its end by up to
               2% of the width (10px at 32rem) and the strip covers the gap
               that would show the page behind. At rest it lies outside the
               viewport. */
            box-shadow: 1rem 0 0 var(--panel-overshoot-color), var(--panel-shadow);
            /* Closed, the panel takes no box at all. Parked past the right
               edge it would still be layout: when an ancestor becomes its
               containing block (the header translated away on scroll), it
               widens the page, and a phone zooms the whole layout viewport
               out to show it. display switches at the end of the closing
               slide and at once when opening (allow-discrete), so the focus
               can move into the panel in the same frame; @starting-style
               gives the entering panel its off-screen first frame, and only
               while it enters (lib/entering-panel.js). A browser without
               them shows and hides the drawer at once. */
            display: none;
            flex-direction: column;
            transform: translateX(100%);
            transition: transform var(--transition-exit-duration) var(--hyperion-ease-in), display var(--transition-exit-duration) allow-discrete;
            z-index: 9999;
        }

        :host([open]) [part="panel"] {
            display: flex;
            transform: translateX(0);
            transition: transform var(--transition-duration) var(--hyperion-ease-drawer), display var(--transition-duration) allow-discrete;
        }

        @starting-style {
            :host([open]) [part="panel"][data-entering] {
                transform: translateX(100%);
            }
        }

        header[part="header"] {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            background: var(--panel-header-background);
            padding-block: 0.5rem;
            padding-inline: 1rem 0.5rem;
            border-block-end: 1px solid rgb(var(--color-subtle));
            flex-shrink: 0;
        }

        [part="title"] {
            margin: 0;
            font-size: 1rem;
            line-height: 1.5rem;
            font-weight: 600;
            color: var(--panel-text-color);
        }

        /* 44px hit areas for every control of the drawer. */
        header[part="header"] button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-inline-size: 2.75rem;
            min-block-size: 2.75rem;
            background: transparent;
            border: none;
            cursor: pointer;
            color: var(--panel-text-color);
            font-size: 1.25rem;
            line-height: 1;
            padding: 0;
            border-radius: 0.25rem;
        }

        header[part="header"] button:hover {
            background: rgba(0, 0, 0, 0.05);
        }

        header[part="header"] button:focus-visible {
            outline: 2px solid var(--panel-focus-ring);
            outline-offset: 2px;
        }

        [data-hyperion-minicart-qty-step] {
            min-inline-size: 2.75rem;
            min-block-size: 2.75rem;
        }

        [part="item-list"] {
            flex: 1 1 auto;
            min-block-size: 0;
            overflow-y: auto;
            overscroll-behavior: contain;
            padding: 0;
        }

        /* The fragment markup uses <ul role="list"> -- browsers still show
           disc bullets on those unless we explicitly strip them inside the
           component's scope. Same for the implicit start padding. */
        [part="item-list"] ul {
            list-style: none;
            margin: 0;
            padding: 0;
        }

        /* Visually hidden, still read by assistive technology. */
        [part="status"] {
            position: absolute;
            inline-size: 1px;
            block-size: 1px;
            margin: -1px;
            padding: 0;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
        }

        footer[part="footer"] {
            flex-shrink: 0;
            padding-block-end: env(safe-area-inset-bottom, 0px);
            background: var(--panel-background);
        }

        @media (forced-colors: active) {
            [part="trigger"] {
                outline: 1px solid ButtonText;
                outline-offset: -1px;
            }

            [part="panel"] {
                border-inline-start: 1px solid CanvasText;
            }

            header[part="header"] button,
            [data-hyperion-minicart-qty-step],
            [data-hyperion-minicart-remove],
            [data-hyperion-minicart-retry],
            [data-hyperion-minicart-continue] {
                border: 1px solid ButtonText;
            }

            :focus-visible {
                outline: 2px solid Highlight;
                outline-offset: 2px;
            }
        }
    `, reducedMotion];

    constructor() {
        super();
        this.count        = 0;
        this.triggerLabel = '';
        this.triggerCountLabel = '';
        // The badge text as printed (a decimal quantity prints "2.5").
        this._countText   = '';
        this.emptyMessage = '';
        this.closeLabel   = '';
        this.fragmentUrl  = '';
        this.triggerUrl   = '';
        this.removeConfirm = '';
        this.titleLabel   = 'Cart (%1)';
        this.errorLabel   = 'We could not load your cart.';
        this.retryLabel   = 'Try again';
        this.removeLabel  = 'Remove';
        this.emptyLabel   = '';
        this.continueLabel = 'Continue shopping';
        this.crosssellLabel = 'You might also like';
        this.lineUpdatedLabel = 'Quantity updated: %1, %2';
        this.lineRemovedLabel = '%1 was removed from your cart.';
        // The animation frame that writes the next text of the status line.
        this._statusFrame = 0;
        this._open        = false;
        this._loading     = false;
        // The fetched fragment cut into its regions: { list, footer, count }.
        this._parts       = null;
        // The last fetch failed: { status } (0 for a network failure).
        this._error       = null;
        // The message of a refused cart action (an expired session).
        this._notice      = '';
        this._stale       = true;
        this._renderedPending = false;
        this._onKeyDown   = this._onKeyDown.bind(this);
        this._onCartChanged = () => this._markStale();
        // The page was hidden since the body was asked for: only then may the
        // session have changed under it (another tab, another window).
        this._hiddenSinceFetch = false;
        this._onVisibility = () => { if (document.visibilityState === 'hidden') this._hiddenSinceFetch = true; };
        this._onHeaderState = () => { if (this._hiddenSinceFetch) this._dropBody(true); };
        this._onPageShow = (event) => { if (event.persisted) this._dropBody(false); };
        this._onBeforeSwap = this._onBeforeSwap.bind(this);
        this._onRequestError = this._onRequestError.bind(this);
        this._onCartAdded = this._onCartAdded.bind(this);
        this._onChannelMessage = this._onChannelMessage.bind(this);
        this._onShadowClick = this._onShadowClick.bind(this);
        this._onShadowChange = this._onShadowChange.bind(this);
        this._onIntent = this._onIntent.bind(this);
        this._onTriggerSlotChange = () => this._neutralizeTriggerLink();
        this._intentOptions = { handleEvent: this._onIntent, passive: true };
        // The control to focus again once the drawer body is re-rendered:
        // { itemId, selector } after a quantity change, { removeIndex } after
        // a Remove, { retry: true } after Try again.
        this._pendingFocus = null;
        // Quantity changes being collected or sent, by item id:
        // { url, pending, sent, confirmed, timer }. `pending` is the value
        // the shopper sees, `sent` the one in flight (null when none),
        // `confirmed` the last one the server holds.
        this._qtyLines = new Map();
    }

    // The light DOM trigger is a link to the cart page (header.phtml), the
    // no-JS fallback. Once upgraded it is slotted INSIDE the shadow
    // `<button part="trigger">`, which is the one interactive control (its
    // aria-label, aria-haspopup, aria-expanded and aria-controls describe the
    // drawer): a link nested in a button is a second tab stop with a second
    // name (axe `nested-interactive`). The link keeps its classes, its icon
    // and the count badge, so the footprint of the header does not change;
    // only `href` and `aria-label` go (kept in data attributes and restored
    // when the element leaves the document, e.g. a swap of the header).
    _neutralizeTriggerLink() {
        const link = triggerLinkOf(this);
        if (!link || !link.hasAttribute('href')) return;
        for (const [name, store] of TRIGGER_LINK_ATTRIBUTES) {
            if (!link.hasAttribute(name)) continue;
            link.setAttribute(store, link.getAttribute(name));
            link.removeAttribute(name);
        }
        link.setAttribute('role', 'presentation');
        link.setAttribute('tabindex', '-1');
    }

    _restoreTriggerLink() {
        const link = triggerLinkOf(this);
        if (!link || !link.hasAttribute('data-hyperion-href')) return;
        for (const [name, store] of TRIGGER_LINK_ATTRIBUTES) {
            if (!link.hasAttribute(store)) continue;
            link.setAttribute(name, link.getAttribute(store));
            link.removeAttribute(store);
        }
        link.removeAttribute('role');
        link.removeAttribute('tabindex');
    }

    updated(changed) {
        if (changed.has('_open')) {
            if (this._open) {
                this.setAttribute('open', '');
                markEntering(this.shadowRoot?.querySelector('[part="panel"]'));
                lockBodyScroll();
                setPageInert(true, this);
            } else if (changed.get('_open') === true) {
                this.removeAttribute('open');
                clearEntering(this.shadowRoot?.querySelector('[part="panel"]'));
                unlockBodyScroll();
                setPageInert(false, this);
            }
        }
        if (changed.has('_parts') && this._parts) {
            this._renderedPending = true;
            this._labelCrosssell();
        }
        // Custom elements of the fetched body (the express buttons) live in
        // the shadow root, where the chunk loader of the entry does not look:
        // it scans the root announced here. Announced once per new body and
        // only while the drawer is open, so a body prefetched on hover loads
        // nothing (no express button chunk, no wallet script) before the open.
        if (this._renderedPending && this._open) {
            this._renderedPending = false;
            this.dispatchEvent(new CustomEvent('hyperion:rendered', {
                bubbles: true,
                composed: true,
                detail: { root: this.shadowRoot },
            }));
        }
    }

    // The cross-sell row of the fragment is a named region; the fragment
    // normally labels it with its own heading.
    _labelCrosssell() {
        const row = this.shadowRoot?.querySelector(CROSSSELL_SELECTOR);
        if (!row || !this.crosssellLabel) return;
        if (row.hasAttribute('aria-label') || row.hasAttribute('aria-labelledby')) return;
        row.setAttribute('aria-label', this.crosssellLabel);
    }

    // Cart-change detection.
    //
    // The visible badge is the slotted light-DOM `#hyperion-mini-cart-count`
    // (it carries the styling and is what HTMX swaps); the component does
    // NOT render its own count next to it, or two numbers show up.
    //
    // Nothing sets `count` from the outside: the header badge
    // (`#hyperion-mini-cart-count`, slotted in light DOM) is what the
    // add-to-cart / cart-update responses refresh out-of-band, and what
    // `/hyperion/header/state` fills on page load. Watch it and derive
    // `count` from its text. Any change marks the cached drawer body
    // stale: refetch right away if the drawer is open, or on the next
    // open.
    _observeBadge() {
        if (this._badgeObserver) return;
        this._badgeObserver = new MutationObserver(() => this._syncCountFromBadge());
        this._badgeObserver.observe(this, {
            childList: true,
            subtree: true,
            characterData: true,
        });
        this._syncCountFromBadge();
    }

    // `markStale` false: the change is already read by the request about to
    // leave (`_takeBadgeChanges()`).
    _syncCountFromBadge(markStale = true) {
        const badge = this.querySelector('#hyperion-mini-cart-count');
        if (!badge) return;
        const text = (badge.textContent || '').trim();
        this._countText = text;
        const next = parseFloat(text) || 0;
        if (next === this.count) return;
        this.count = next;
        if (markStale) this._markStale();
    }

    // A badge swapped in by an answer that already arrived and whose observer
    // has not run yet (it runs after the task that swapped it, the task that
    // also dispatched `hyperion:cart-changed` for the same answer) tells of a
    // change the fragment request about to leave reads anyway: its count is
    // taken now, and it asks for no second request. A badge swapped in after
    // the request left still queues one.
    _takeBadgeChanges() {
        if (this._badgeObserver?.takeRecords().length) this._syncCountFromBadge(false);
    }

    // The name of the trigger button. The slotted badge shows the count as
    // visible text inside the button, and a name that leaves visible text out
    // fails speech input users (axe `label-content-name-mismatch`): while the
    // badge prints something the name is `trigger-count-label` with the badge
    // text, exactly as printed, in place of `%1` (appended when the phrase has
    // no placeholder). An empty cart prints nothing and keeps the plain
    // `trigger-label`, which is also the start of the name when the template
    // gives no count phrase.
    _triggerName() {
        const shown = this._countText;
        if (!shown) return this.triggerLabel;
        const phrase = this.triggerCountLabel;
        if (!phrase) return `${this.triggerLabel} ${shown}`.trim();
        return phrase.includes('%1') ? phrase.replace('%1', shown) : `${phrase} ${shown}`;
    }

    // The drawer title, "Cart (%1)" with the quantity the last fragment
    // stated (the badge text before the first fetch, 0 for an empty badge).
    _titleText() {
        const phrase = this.titleLabel || this.triggerLabel || '';
        const count = this._parts?.count ?? (this._countText || '0');
        return phrase.includes('%1') ? phrase.replace('%1', count) : phrase;
    }

    // A visitor without any session cookie has no cart: the drawer shows the
    // empty state without asking the server. A badge that prints a count
    // means a session in any case.
    _hasSession() {
        return this.count > 0 || hasSessionMarker(document);
    }

    // A controlled update (quantity change, remove) refetches once itself
    // when its work settled (`_post`, `_settleQty`): the badge observer and
    // the cart-changed event fire during that work too, and their refetch is
    // folded into that one. Two fetches back to back would re-render the body
    // twice and the second render would drop the focus `_restorePendingFocus`
    // had just put back; a refetch while a line still collects steps would
    // show a quantity the shopper has already moved past.
    _markStale() {
        this._stale = true;
        if (this._open && !this._updating && this._qtyLines.size === 0) {
            this._fetchFragment();
        }
    }

    /** Public hook: force the next open (or the open drawer) to refetch. */
    refresh() {
        this._markStale();
    }

    // Prefetch on intent: a pointer over the trigger, a touch or the focus
    // moving onto it starts the fetch of a stale body, so the open usually
    // finds it ready. The focus coming back on close is not an intent.
    _onIntent() {
        if (this._open || this._returningFocus || this._fetching) return;
        if (!this.fragmentUrl || (this._parts && !this._stale)) return;
        if (!this._hasSession()) return;
        this._fetchFragment();
    }

    // A product was added on this page: the badge swap marks the body stale
    // as well; other tabs hear of it and the drawer opens when the store
    // asks for it.
    _onCartAdded() {
        this._markStale();
        this._broadcast();
        if (this.hasAttribute('data-open-after-add') && !this._open) {
            // The body held is the cart without the product just added: the
            // drawer opens on the loading state until the fresh fragment.
            this._parts = null;
            this._error = null;
            this.openPanel();
        }
    }

    // The session may have changed under the page: the header state is asked
    // again after the page was hidden (`hyperion:header-state`: a sign in or
    // out in another tab) or the page came back from the back / forward
    // cache. The body held may be the cart of another session, so it is
    // dropped, never painted again: the loading state stands until the fresh
    // fragment arrives. A body asked for while the page stayed visible is
    // the session of now (the first header state request of a page) and is
    // kept.
    //
    // `refetch`: an open drawer asks for the fragment once the other
    // listeners of the event ran, so a refresh they started (the
    // `hyperion:cart-changed` that follows the header state on a restore) is
    // that one request. A restore asks for nothing: the page lifecycle closes
    // the drawers and the next open fetches.
    _dropBody(refetch) {
        this._stale = true;
        if (!this._parts && !this._error) return;
        this._parts = null;
        this._error = null;
        if (!refetch || !this._open) return;
        if (this._hasSession()) this._loading = true;
        queueMicrotask(() => {
            if (this._open) {
                if (!this._fetching) this._markStale();
            } else if (!this._fetching) {
                this._loading = false;
            }
        });
    }

    // A refused action of the open drawer is told once, by the drawer's
    // notice (role="alert"): the page toast is a top layer popover painted
    // over the drawer and would say the same. A refusal that carries a toast
    // swaps without it (its out of band parts still apply); a whole page
    // answer is not swapped; the error events of the request stop at the
    // drawer. A closed drawer leaves its answers to the page toast.
    _onBeforeSwap(event) {
        const detail = event.detail || {};
        if (!this._open || detail.requestConfig?.elt !== this) return;
        const xhr = detail.xhr;
        if (isToastRefusal(xhr)) {
            detail.serverResponse = withoutNotification(xhr.responseText);
            detail.shouldSwap = true;
            detail.isError = false;
            return;
        }
        if (isUnselectedFullPage(detail)) {
            event.preventDefault();
            this._notice = errorPhrase('errorGeneric') || this._notice;
        }
    }

    _onRequestError(event) {
        if (this._open && event.target === this) event.stopPropagation();
    }

    // Another tab changed the cart: this body is stale and the header state
    // (badge, wish list, account) is asked for again by the entry.
    _onChannelMessage(event) {
        if (event?.data?.type !== 'changed') return;
        this._markStale();
        document.dispatchEvent(new CustomEvent('hyperion:header-state-refresh'));
    }

    _broadcast() {
        try {
            this._channel?.postMessage({ type: 'changed' });
        } catch (_e) {
            // A closed channel (the element is leaving the page).
        }
    }

    // Clicks inside the drawer body.
    //
    // The fragment's controls sit inside the shadow root, where HTMX does not
    // scan for hx-* attributes, so the click is handled here and the POST
    // goes through `htmx.ajax`. The response of the delete plugin carries the
    // header badge and the toast out-of-band (processed even with swap
    // "none"), and the full cart body; when the cart page is open its
    // `#hyperion-cart-items` section is swapped too, otherwise that part is
    // dropped.
    _onShadowClick(event) {
        const step = event.target.closest(QTY_STEP_SELECTOR);
        if (step) {
            event.preventDefault();
            this._stepQty(step);
            return;
        }
        if (event.target.closest(CONTINUE_SELECTOR)) {
            event.preventDefault();
            this.close();
            return;
        }
        const button = event.target.closest(REMOVE_SELECTOR);
        if (!button) return;
        event.preventDefault();
        // A line whose quantity is being saved, or that is being removed, is
        // busy: its Remove button waits (it is not disabled, so the focus and
        // what a screen reader says of it do not change under the shopper).
        if (button.closest(ITEM_SELECTOR)?.getAttribute('aria-busy') === 'true') return;
        const url = button.getAttribute('data-remove-url');
        if (!url) return;
        const question = this.removeConfirm;
        // The confirming button of the dialog says what it does.
        const proceed = question
            ? HyperionConfirm.ask(question, { confirmLabel: this.removeLabel || 'Remove' })
            : Promise.resolve(true);
        proceed.then((ok) => {
            if (ok) this._removeItem(url, button);
        });
    }

    // Quantity change from the drawer.
    //
    // Each line carries a stepper (minus, number input, plus) and the list
    // the URL of core's checkout/cart/updatePost, the cart page's "Update
    // Cart" action: `cart[<item>][qty]` with `update_cart_action=update_qty`,
    // answered for HTMX by HyperionCore's UpdatePostPlugin exactly like the
    // delete (cart body, badge and toast out of band). A quantity the stock
    // refuses is SAVED by core's UpdatePost all the same (it catches the
    // validation exception and saves the cart, Luma validates client side):
    // the plugin answers with the item's error as the toast and the refetched
    // line prints the same message under the stepper. A request the server
    // refuses outright (an expired form key answers 422) changed nothing: the
    // line goes back to what the server holds and the drawer shows why.
    //
    // Steps accumulate: the input shows the new value at once, and one
    // request carries the final quantity once the line has been quiet for
    // QTY_QUIET_MS. The stepper stays enabled while that request runs; steps
    // made meanwhile only move the pending value, and a follow-up request
    // goes out after the answer when the two differ.
    _onShadowChange(event) {
        const input = event.target.closest(QTY_INPUT_SELECTOR);
        if (!input) return;
        const rules = qtyRulesOf(input);
        this._queueQty(input, rules, rules.parse(input.value), QTY_INPUT_SELECTOR);
    }

    _stepQty(button) {
        const item = button.closest(ITEM_SELECTOR);
        const input = item?.querySelector(QTY_INPUT_SELECTOR);
        if (!input) return;
        const direction = Math.sign(parseInt(button.getAttribute('data-hyperion-minicart-qty-step'), 10) || 0);
        if (direction === 0) return;
        const rules = qtyRulesOf(input);
        const current = this._qtyLines.get(this._itemIdOf(input))?.pending ?? rules.parse(input.value);
        const next = Math.round(((Number.isFinite(current) ? current : 0) + direction * rules.step) * 10000) / 10000;
        if (!isQtyAllowed(rules, next) || next > rules.max) return;
        this._queueQty(input, rules, next, `${QTY_STEP_SELECTOR.slice(0, -1)}="${button.getAttribute('data-hyperion-minicart-qty-step')}"]`);
    }

    _itemIdOf(control) {
        return control.closest(ITEM_SELECTOR)?.getAttribute('data-item-id') || '';
    }

    _queueQty(input, rules, qty, focusSelector) {
        const item = input.closest(ITEM_SELECTOR);
        const url = input.closest(UPDATE_URL_SELECTOR)?.getAttribute('data-hyperion-minicart-update-url');
        const itemId = this._itemIdOf(input);
        let line = this._qtyLines.get(itemId);
        if (!item || !url || !itemId || !isQtyAllowed(rules, qty)) {
            // Not a quantity (empty, 0, negative): nothing is sent and the
            // input goes back to the value it stood for.
            input.value = String(line ? line.pending : (input.getAttribute('value') || '1'));
            return;
        }
        if (!line) {
            line = {
                url,
                pending: qty,
                sent: null,
                confirmed: rules.parse(input.getAttribute('value')),
                timer: null,
                name: this._itemNameOf(item),
                // The last answer of the line was accepted without an error.
                saved: false,
            };
            this._qtyLines.set(itemId, line);
        }
        line.pending = qty;
        this._notice = '';
        // A new change starts: the sentence of the previous one goes, so a
        // change refused or saved with a warning leaves none standing.
        this._writeStatus('');
        this._pendingFocus = { itemId, selector: focusSelector };
        this._paintQty(item, qty);
        clearTimeout(line.timer);
        line.timer = setTimeout(() => {
            line.timer = null;
            // A request of the line is in flight: its answer decides.
            if (line.sent === null) this._flushQty(itemId);
        }, QTY_QUIET_MS);
    }

    // The optimistic state of a line: the pending value in the input, minus
    // disabled at the minimum and plus at the maximum.
    _paintQty(item, qty) {
        const input = item.querySelector(QTY_INPUT_SELECTOR);
        if (!input) return;
        const rules = qtyRulesOf(input);
        input.value = String(qty);
        for (const button of item.querySelectorAll(QTY_STEP_SELECTOR)) {
            const direction = Math.sign(parseInt(button.getAttribute('data-hyperion-minicart-qty-step'), 10) || 0);
            const next = Math.round((qty + direction * rules.step) * 10000) / 10000;
            button.disabled = !isQtyAllowed(rules, next) || next > rules.max;
        }
    }

    _itemOf(itemId) {
        return this.shadowRoot?.querySelector(`${ITEM_SELECTOR}[data-item-id="${itemId}"]`) || null;
    }

    // Send the pending quantity of a quiet line, or settle the line when the
    // server already holds it.
    _flushQty(itemId) {
        const line = this._qtyLines.get(itemId);
        if (!line || line.sent !== null || line.timer !== null) return;
        if (line.pending === line.confirmed) {
            if (line.saved) this._writeStatus(fillPhrase(this.lineUpdatedLabel, line.name, line.confirmed));
            this._settleQty(itemId);
            return;
        }
        const values = { update_cart_action: 'update_qty', [`cart[${itemId}][qty]`]: line.pending };
        const htmx = window.htmx;
        if (!htmx || typeof htmx.ajax !== 'function') {
            this._qtyLines.delete(itemId);
            this._post(line.url, values, []);
            return;
        }
        line.sent = line.pending;
        // Removing the line while its quantity is being saved would race the
        // save: the line is busy until it is in step with the server.
        this._itemOf(itemId)?.setAttribute('aria-busy', 'true');
        this._ajax(line.url, values).then(({ ok, warned }) => {
            if (this._qtyLines.get(itemId) !== line) return;
            if (!ok) {
                this._refuseQty(itemId, line);
                return;
            }
            line.confirmed = line.sent;
            line.sent = null;
            line.saved = !warned;
            this._broadcast();
            // Steps still arriving: the quiet timer sends the follow-up.
            this._flushQty(itemId);
        });
    }

    // The server refused the request (or it never arrived): the quantity it
    // holds is unknown here. The line drops its pending steps, shows the last
    // confirmed value at once and the drawer is refetched from the server.
    _refuseQty(itemId, line) {
        clearTimeout(line.timer);
        this._qtyLines.delete(itemId);
        const item = this._itemOf(itemId);
        item?.removeAttribute('aria-busy');
        if (item && Number.isFinite(line.confirmed)) this._paintQty(item, line.confirmed);
        this._stale = true;
        if (this._qtyLines.size === 0) this._markStale();
    }

    // The line is in step with the server: one refetch re-renders the drawer
    // (totals, messages, the Remove button) once no line has work left.
    _settleQty(itemId) {
        this._qtyLines.delete(itemId);
        this._itemOf(itemId)?.removeAttribute('aria-busy');
        if (this._qtyLines.size === 0) this._markStale();
    }

    // A re-render that lands while a line still collects steps would show
    // the server value again: put the pending values back.
    _repaintPendingQty() {
        for (const [itemId, line] of this._qtyLines) {
            const item = this._itemOf(itemId);
            if (item) this._paintQty(item, line.pending);
        }
    }

    _removeItem(url, button) {
        // A quantity still waiting for its quiet time goes with the line.
        const itemId = this._itemIdOf(button);
        clearTimeout(this._qtyLines.get(itemId)?.timer);
        this._qtyLines.delete(itemId);
        // The focus goes to the Remove button that takes this one's place
        // (the next line), else the previous line's, else the close button.
        const removes = Array.from(this.shadowRoot?.querySelectorAll(REMOVE_SELECTOR) ?? []);
        this._pendingFocus = { removeIndex: Math.max(0, removes.indexOf(button)) };
        this._notice = '';
        this._writeStatus('');
        const name = this._itemNameOf(button.closest(ITEM_SELECTOR));
        this._post(url, {}, [button], fillPhrase(this.lineRemovedLabel, name));
    }

    _itemNameOf(item) {
        if (!item) return '';
        for (const selector of ITEM_NAME_SELECTORS) {
            let node = null;
            try {
                node = item.querySelector(selector);
            } catch (_e) {
                // A browser without :scope or :is() keeps the marked name only.
            }
            const name = (node?.textContent || '').replace(/\s+/g, ' ').trim();
            if (name) return name;
        }
        return '';
    }

    // The status line of the panel: emptied, then the text on the next frame,
    // so the same sentence twice is announced twice. An empty text only
    // empties it, and a closed drawer gets no text (it would be read out of
    // date when the panel shows again). The element is rendered once and
    // never re-rendered (no binding inside), so the text written here stays.
    _writeStatus(text) {
        const status = this.shadowRoot?.querySelector(STATUS_SELECTOR);
        if (!status) return;
        if (this._statusFrame) cancelAnimationFrame(this._statusFrame);
        this._statusFrame = 0;
        status.textContent = '';
        if (!text) return;
        this._statusFrame = requestAnimationFrame(() => {
            this._statusFrame = 0;
            if (this._open) status.textContent = text;
        });
    }

    // One cart action through htmx.ajax, resolved with `{ ok, warned }`:
    // whether the server accepted it, and whether its answer still carried an
    // error toast (a quantity saved beyond the stock). htmx resolves its
    // promise for every answer (a 422 included) and rejects only when nothing
    // came back; the status is read
    // from the request it sends for this element (`htmx:beforeSend` fires
    // while `htmx.ajax` runs). A request htmx queued behind another one has
    // no request yet and counts as accepted: its own answer is reconciled by
    // the refetch that follows. A refused answer is told in the drawer's
    // notice: the text of its toast, else the phrase the page toast would
    // show (`lib/request-errors.js`), while the drawer is open
    // (`_onBeforeSwap` keeps the page toast from saying it too).
    _ajax(url, values) {
        const htmx = window.htmx;
        const cartBody = document.querySelector(CART_ITEMS_TARGET);
        let xhr = null;
        const capture = (event) => {
            if (!xhr) xhr = event?.detail?.xhr ?? null;
        };
        this.addEventListener('htmx:beforeSend', capture);
        let request;
        try {
            request = htmx.ajax('POST', url, {
                source: this,
                target: cartBody ? CART_ITEMS_TARGET : this,
                swap: cartBody ? 'outerHTML' : 'none',
                values: { ...values, form_key: readFormKeyCookie() },
            });
        } catch (_e) {
            request = Promise.reject(_e);
        } finally {
            this.removeEventListener('htmx:beforeSend', capture);
        }
        return Promise.resolve(request).then(() => {
            const status = xhr ? Number(xhr.status) : 200;
            const ok = status >= 200 && status < 300;
            if (!ok) this._notice = notificationTextOf(xhr?.responseText) || (this._open ? requestErrorText({ xhr }) : '') || this._notice;
            return { ok, warned: ok && hasErrorNotification(xhr?.responseText) };
        }, () => {
            if (this._open) this._notice = errorPhrase('errorNetwork') || this._notice;
            return { ok: false, warned: false };
        });
    }

    // POST through htmx.ajax (the drawer is a shadow root, HTMX does not scan
    // it). The response of the cart mutation plugins carries the header badge
    // and the toast out of band (processed even with swap "none") and the full
    // cart body; when the cart page is open its `#hyperion-cart-items` section
    // is swapped too, otherwise that part is dropped. The badge change
    // re-fetches the drawer through the observer; the refetch once the answer
    // is in covers an unchanged badge (an error toast came back). `done` is
    // the sentence of the status line once the server accepted the change.
    _post(url, values, controls, done = '') {
        const htmx = window.htmx;
        if (!htmx || typeof htmx.ajax !== 'function') {
            // No HTMX (should not happen on a Hyperion page): fall back to a
            // classic form POST so the change still happens.
            const form = document.createElement('form');
            form.method = 'post';
            form.action = url;
            for (const [name, value] of Object.entries({ ...values, form_key: readFormKeyCookie() })) {
                const field = document.createElement('input');
                field.type = 'hidden';
                field.name = name;
                field.value = String(value);
                form.appendChild(field);
            }
            document.body.appendChild(form);
            form.submit();
            return;
        }
        // The lines of the controls that asked are busy until the answer.
        const lines = controls.map((control) => control.closest(ITEM_SELECTOR)).filter(Boolean);
        lines.forEach((line) => line.setAttribute('aria-busy', 'true'));
        this._updating = true;
        this._ajax(url, values).then(({ ok, warned }) => {
            lines.forEach((line) => line.removeAttribute('aria-busy'));
            this._updating = false;
            if (ok) this._broadcast();
            if (ok && !warned && done) this._writeStatus(done);
            this._markStale();
        });
    }

    // After the body is re-rendered from the fragment, put the keyboard
    // focus back where the shopper was: the control of a quantity change (a
    // disabled minus at the minimum quantity falls back to the input of the
    // line), the Remove button that took the place of a removed line, or
    // Try again while the error stays (the close button once it is gone).
    _restorePendingFocus() {
        const pending = this._pendingFocus;
        if (!pending) return;
        this._pendingFocus = null;
        const root = this.shadowRoot;
        if (!root) return;
        const closeButton = root.querySelector('[part="close"]');
        if (pending.retry) {
            (root.querySelector('[data-hyperion-minicart-retry]') || closeButton)?.focus();
            return;
        }
        if (pending.removeIndex !== undefined) {
            const removes = Array.from(root.querySelectorAll(REMOVE_SELECTOR));
            (removes[pending.removeIndex] || removes[pending.removeIndex - 1] || closeButton)?.focus();
            return;
        }
        const item = root.querySelector(`${ITEM_SELECTOR}[data-item-id="${pending.itemId}"]`);
        if (!item) return;
        const control = item.querySelector(pending.selector);
        const target = control && !control.disabled ? control : item.querySelector(QTY_INPUT_SELECTOR);
        target?.focus();
    }

    // One request at a time: a refetch asked for while one is in flight runs
    // once after it (the change may have landed after that request was sent),
    // never beside it, and the pending focus is restored after the LAST
    // render of the sequence. Every way out leaves a defined body: the
    // loading state only while a request runs, else the fragment, the error
    // or the empty state.
    _fetchFragment() {
        if (!this.fragmentUrl) {
            this._loading = false;
            return Promise.resolve();
        }
        if (this._fetching) {
            this._refetchQueued = true;
            return this._fetching;
        }
        this._takeBadgeChanges();
        if (!this._hasSession()) {
            // No cart without a session: the empty state, no request.
            this._parts = null;
            this._error = null;
            this._stale = false;
            this._loading = false;
            return Promise.resolve();
        }
        this._fetching = this._fetchFragmentOnce().finally(() => {
            this._fetching = null;
            if (this._refetchQueued) {
                this._refetchQueued = false;
                return this._fetchFragment();
            }
            // The last render of the sequence: the control that was used gets
            // the focus back.
            return this.updateComplete.then(() => {
                this._repaintPendingQty();
                this._restorePendingFocus();
            });
        });
        return this._fetching;
    }

    // Bounded by FRAGMENT_TIMEOUT_MS: a stalled answer is aborted and fails
    // like a network error, so a later open or Try again is never held by it.
    async _fetchFragmentOnce() {
        this._loading = true;
        this._hiddenSinceFetch = false;
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), FRAGMENT_TIMEOUT_MS) : 0;
        try {
            const res = await fetch(this.fragmentUrl, {
                credentials: 'same-origin',
                headers: { Accept: 'text/html, */*;q=0.8', 'HX-Request': 'true' },
                signal: controller?.signal,
            });
            if (!res.ok) {
                this._fail(res.status);
                return;
            }
            this._parts = splitFragment(await res.text());
            this._stale = false;
            this._error = null;
        } catch (_e) {
            this._fail(0);
        } finally {
            clearTimeout(timer);
            this._loading = false;
        }
    }

    // A failed fetch never reads as an empty cart: the error row (with the
    // previous body under it when there is one) stays until a fetch succeeds.
    // `hyperion-mini-cart-error` is kept for integrators.
    _fail(status) {
        this._error = { status };
        this.dispatchEvent(new CustomEvent('hyperion-mini-cart-error', {
            bubbles: true,
            composed: true,
            detail: { status },
        }));
    }

    _retry() {
        this._pendingFocus = { retry: true };
        this._stale = true;
        this._fetchFragment();
    }

    async openPanel(event) {
        if (event) event.preventDefault();
        // A toast still floating from the add to cart would sit on the drawer.
        dismissAllNotifications();
        this._open = true;
        // The theme utilities reach the drawer body only through the adopted
        // sheets (adopted at upgrade, cached): wait for them alongside the
        // fragment so the body never paints unstyled.
        const adopted = this._adoptSharedTailwind();
        // The focus moves to the close button once the sheets are there, and
        // the body arrives under it: a slow answer never keeps the focus on
        // the trigger. A control of the drawer focused meanwhile keeps it.
        Promise.resolve(adopted).then(() => requestAnimationFrame(() => {
            const root = this.shadowRoot;
            if (!this._open || !root || !this.isConnected) return;
            if (root.querySelector('[part="panel"]')?.contains(root.activeElement)) return;
            root.querySelector('[part="close"]')?.focus();
        }));
        if (this.fragmentUrl) {
            // A prefetch on intent still on its way is the fetch of the open.
            if (this._fetching) await this._fetching;
            if (!this._parts || this._stale) await this._fetchFragment();
        }
        await adopted;
    }

    // The trigger sits in the sticky header: a plain focus() makes Chrome
    // scroll the page towards the trigger's in-flow position (700 px down the
    // page ends up at 250 after Escape). The header is on screen anyway, so
    // the focus return never needs to scroll.
    close() {
        this._open = false;
        this._notice = '';
        this._writeStatus('');
        this._returningFocus = true;
        try {
            this.shadowRoot?.querySelector('[part="trigger"]')?.focus({ preventScroll: true });
        } finally {
            this._returningFocus = false;
        }
    }

    _onKeyDown(e) {
        if (!this._open) return;
        if (e.key === 'Escape') {
            // Escape inside a dialog over the drawer (the Remove
            // confirmation) closes that dialog only.
            if (isEscapeForADialog(e)) return;
            this.close();
            return;
        }
        // Tab stays inside the open drawer. The handler is registered on
        // the host and on the document; only the host sees the composed
        // event first, so the trap runs once.
        if (e.key === 'Tab' && e.currentTarget === this) {
            const panel = this.shadowRoot?.querySelector('[part="panel"]');
            if (panel) trapTabKey(e, panel);
        }
    }

    connectedCallback() {
        super.connectedCallback();
        // The theme sheets are adopted at upgrade on purpose: deferring them to
        // the first open leaves the shadow trigger without the preflight for a
        // frame and moves the whole header by a few pixels under throttling
        // (CLS 0.003 on warm reloads). The parsed sheets are cached module
        // wide, so the cost is one fetch per page, no refetch for a second
        // instance or the open.
        this._adoptSharedTailwind();
        this._neutralizeTriggerLink();
        this.addEventListener('keydown', this._onKeyDown);
        document.addEventListener('keydown', this._onKeyDown);
        document.addEventListener('hyperion:cart-changed', this._onCartChanged);
        document.addEventListener('hyperion:cart-added', this._onCartAdded);
        document.addEventListener(HEADER_STATE_EVENT, this._onHeaderState);
        document.addEventListener('visibilitychange', this._onVisibility);
        window.addEventListener('pageshow', this._onPageShow);
        // Capturing: the swap target may be outside the drawer (the cart
        // page section), and this listener must run before the page's own.
        document.addEventListener('htmx:beforeSwap', this._onBeforeSwap, true);
        for (const type of REQUEST_ERROR_EVENTS) this.addEventListener(type, this._onRequestError);
        if (typeof BroadcastChannel === 'function' && !this._channel) {
            try {
                this._channel = new BroadcastChannel(CHANNEL_NAME);
                this._channel.addEventListener('message', this._onChannelMessage);
            } catch (_e) {
                this._channel = null;
            }
        }
        this._observeBadge();
        this.updateComplete.then(() => {
            this.shadowRoot?.addEventListener('click', this._onShadowClick);
            this.shadowRoot?.addEventListener('change', this._onShadowChange);
        });
    }

    async _adoptSharedTailwind() {
        if (!this.shadowRoot || this._tailwindAdopted) return;
        if (this._adopting) return this._adopting;
        this._adopting = (async () => {
            const entries = await _loadSharedThemeSheets();
            const root = this.shadowRoot;
            if (!root || this._tailwindAdopted) return;
            const current = root.adoptedStyleSheets || [];
            const sheets = entries.map((entry) => entry.sheet).filter((sheet) => sheet && !current.includes(sheet));
            if (sheets.length) root.adoptedStyleSheets = [...current, ...sheets];
            for (const entry of entries) {
                if (!entry.href) continue;
                const copies = Array.from(root.querySelectorAll('link[data-hyperion-theme-copy]'));
                if (copies.some((copy) => copy.getAttribute('href') === entry.href)) continue;
                const link = document.createElement('link');
                link.rel = 'stylesheet';
                link.href = entry.href;
                link.setAttribute('data-hyperion-theme-copy', '');
                root.appendChild(link);
            }
            this._tailwindAdopted = entries.length > 0;
        })().finally(() => {
            this._adopting = null;
        });
        return this._adopting;
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.removeEventListener('keydown', this._onKeyDown);
        document.removeEventListener('keydown', this._onKeyDown);
        document.removeEventListener('hyperion:cart-changed', this._onCartChanged);
        document.removeEventListener('hyperion:cart-added', this._onCartAdded);
        document.removeEventListener(HEADER_STATE_EVENT, this._onHeaderState);
        document.removeEventListener('visibilitychange', this._onVisibility);
        window.removeEventListener('pageshow', this._onPageShow);
        document.removeEventListener('htmx:beforeSwap', this._onBeforeSwap, true);
        for (const type of REQUEST_ERROR_EVENTS) this.removeEventListener(type, this._onRequestError);
        if (this._channel) {
            this._channel.removeEventListener('message', this._onChannelMessage);
            this._channel.close();
            this._channel = null;
        }
        this.shadowRoot?.removeEventListener('click', this._onShadowClick);
        this.shadowRoot?.removeEventListener('change', this._onShadowChange);
        for (const line of this._qtyLines.values()) clearTimeout(line.timer);
        this._qtyLines.clear();
        if (this._statusFrame) cancelAnimationFrame(this._statusFrame);
        this._statusFrame = 0;
        if (this._badgeObserver) {
            this._badgeObserver.disconnect();
            this._badgeObserver = null;
        }
        if (this._open) {
            unlockBodyScroll();
            setPageInert(false, this);
        }
        this._restoreTriggerLink();
    }

    // The error of the last fetch: what happened, Try again and the cart
    // page, which works without the drawer.
    _renderError() {
        return html`
            <div role="alert" part="error" data-hyperion-minicart-error
                 class="m-4 rounded border border-error/40 bg-error/10 px-3 py-2 text-sm text-error-strong">
                <p class="font-medium">${this.errorLabel}</p>
                <div class="mt-2 flex flex-wrap items-center gap-3">
                    <button type="button" data-hyperion-minicart-retry @click=${this._retry}
                            class="inline-flex min-h-11 items-center justify-center rounded border border-subtle bg-surface px-4
                                   font-medium text-secondary hover:border-primary hover:text-primary
                                   focus:outline-none focus:ring-2 focus:ring-primary">
                        ${this.retryLabel}
                    </button>
                    ${this.triggerUrl && this.triggerLabel ? html`
                        <a href="${this.triggerUrl}"
                           class="inline-flex min-h-11 items-center font-medium text-error-strong underline underline-offset-2
                                  focus:outline-none focus:ring-2 focus:ring-primary rounded">
                            ${this.triggerLabel}
                        </a>` : nothing}
                </div>
            </div>`;
    }

    // The message of a refused cart action, the one report of it while the
    // drawer is open (the page toast is kept from showing it).
    _renderNotice() {
        return html`
            <p role="alert" part="notice" data-hyperion-minicart-notice
               class="m-4 mb-0 rounded border border-error/40 bg-error/10 px-3 py-2 text-sm font-medium text-error-strong">
                ${this._notice}
            </p>`;
    }

    // The empty cart: the same markup the fragment prints for it.
    _renderEmpty() {
        return html`
            <div class="flex flex-col items-center gap-4 px-6 py-10 text-center" data-hyperion-minicart-empty>
                <svg class="w-12 h-12 text-muted" fill="none" stroke="currentColor" stroke-width="1.5"
                     viewBox="0 0 24 24" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"/>
                </svg>
                <p class="text-sm text-muted"><slot name="empty-message">${this.emptyLabel || this.emptyMessage || 'Your cart is empty.'}</slot></p>
                <button type="button" data-hyperion-minicart-continue
                        class="inline-flex min-h-11 items-center justify-center rounded bg-primary px-5 text-sm font-medium
                               text-on-primary hover:bg-primary-hover
                               focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2">
                    ${this.continueLabel}
                </button>
            </div>`;
    }

    _renderBody() {
        const notice = this._notice ? this._renderNotice() : nothing;
        const error = this._error ? this._renderError() : nothing;
        // Keyed on the fetch: an answer identical to the previous one still
        // replaces the optimistic state painted into the old nodes.
        if (this._parts) return html`${notice}${error}${keyed(this._parts, unsafeHTML(this._parts.list))}`;
        if (this._error) return error;
        if (this._loading) return html`<slot name="loading"></slot>`;
        return this._renderEmpty();
    }

    render() {
        return html`
            <button
                part="trigger"
                aria-label="${this._triggerName()}"
                aria-haspopup="dialog"
                aria-expanded="${this._open}"
                aria-controls="hyperion-mini-cart-panel"
                @click=${this.openPanel}
                @pointerenter=${this._intentOptions}
                @focusin=${this._intentOptions}
                @touchstart=${this._intentOptions}
            >
                <slot name="trigger" @slotchange=${this._onTriggerSlotChange}></slot>
            </button>
            <div
                part="backdrop"
                aria-hidden="${!this._open}"
                @click=${this.close}
            ></div>
            <aside
                part="panel"
                id="hyperion-mini-cart-panel"
                role="dialog"
                aria-modal="true"
                aria-labelledby="hyperion-mini-cart-title"
                aria-hidden="${!this._open}"
                ?inert=${!this._open}
            >
                <header part="header">
                    <p part="title" id="hyperion-mini-cart-title" data-hyperion-minicart-title>${this._titleText()}</p>
                    <button type="button" part="close" aria-label="${this.closeLabel}" @click=${this.close}>
                        <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"
                             viewBox="0 0 24 24" aria-hidden="true">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                        </svg>
                    </button>
                </header>
                <p part="status" role="status" data-hyperion-minicart-status></p>
                <div part="item-list" data-hyperion-minicart-list>
                    ${this._renderBody()}
                </div>
                <footer part="footer">
                    ${this._parts?.footer ? keyed(this._parts, unsafeHTML(this._parts.footer)) : nothing}
                    <slot name="footer"></slot>
                </footer>
            </aside>
        `;
    }
}
