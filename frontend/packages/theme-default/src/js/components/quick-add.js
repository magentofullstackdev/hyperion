// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev


import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';
import { lockBodyScroll, unlockBodyScroll, dismissAllNotifications } from '../lib/scroll-lock.js';
import { errorPhrase, isToastRefusal, isUnselectedFullPage, requestErrorText } from '../lib/request-errors.js';

const TRIGGER = '[data-hyperion-quick-add]';
const installed = new WeakSet();
// The clicks dispatched while the trigger listener existed, and the clicks
// an install call already performed: none of them is performed again.
const seen = new WeakSet();

// The loading state: the image row (a 6rem plate at the ratio of the image,
// 4:5 unless `_imageRatio()` knows better, beside three text bars in a column
// of the 104px minimum of the content's text column), two option groups of
// 73px with the 16px gap between them, and the 44px quantity row and button
// 12px apart; 16px between the three parts. A constant: nothing from a
// response or a cookie is parsed here.
const SKELETON = '<div class="flex flex-col gap-4" data-hyperion-quick-add-skeleton aria-hidden="true">'
    + '<div class="flex gap-4"><span class="block aspect-[4/5] w-24 shrink-0 self-start rounded-lg bg-surface-raised" data-hyperion-quick-add-plate></span>'
    + '<span class="flex min-h-[6.5rem] flex-1 flex-col gap-2 pt-1"><span class="block h-4 w-3/4 rounded bg-surface-raised"></span>'
    + '<span class="block h-4 w-1/2 rounded bg-surface-raised"></span><span class="block h-4 w-1/3 rounded bg-surface-raised"></span></span></div>'
    + '<span class="block h-[10.125rem] rounded-lg bg-surface-raised"></span>'
    + '<span class="flex flex-col gap-3"><span class="block h-11 w-40 rounded-lg bg-surface-raised"></span>'
    + '<span class="block h-11 w-full rounded-lg bg-surface-raised"></span></span></div>';

const TOAST = '#hyperion-notification, [data-hyperion-notification]';

/**
 * Splits an answer that carries a toast: the toast's message text, and the
 * answer without the toast (the out of band parts stay, the toast goes even
 * when it is itself marked out of band). Parsed the way htmx parses a
 * fragment, inside a template of a DOMParser document: nothing runs, nothing
 * loads, and nothing of it is inserted here.
 *
 * @param {string} html
 * @returns {{ text: string, rest: string }}
 */
function splitToast(html) {
    const parsed = new DOMParser().parseFromString(`<body><template>${html}</template></body>`, 'text/html');
    const template = parsed.querySelector('template');
    const content = template?.content;
    const toasts = content ? [...content.querySelectorAll(TOAST)] : [];
    const message = toasts[0]?.querySelector('p') || toasts[0];
    const text = (message?.textContent || '').replace(/\s+/g, ' ').trim();
    toasts.forEach((toast) => toast.remove());
    return { text, rest: template ? template.innerHTML : '' };
}

// The `width / height` of an image's attributes, or ''.
function ratioOf(image) {
    const width = Number(image?.getAttribute('width'));
    const height = Number(image?.getAttribute('height'));
    return width > 0 && height > 0 ? `${width} / ${height}` : '';
}

function triggerOf(event) {
    const target = event?.target;
    return target && typeof target.closest === 'function' ? target.closest(TRIGGER) : null;
}

/**
 * The options dialog of a product tile.
 *
 * Light DOM contract: the host and its native `<dialog>` come from
 * `Magento_Theme::html/notifications.phtml` (printed once per page while the
 * quick add is on), so Tailwind reaches the content and htmx processes the
 * form inside it. Styles: `_quick-add.css`. The host holds:
 *
 *   `dialog`                              opened with `showModal()` (top layer,
 *                                         focus trap, Escape, `::backdrop`)
 *   `[data-hyperion-quick-add-close]`     the close button (focus on open)
 *   `[data-hyperion-quick-add-body]`      the content area, empty until the
 *                                         first open
 *   `[data-hyperion-quick-add-status]`    the polite status line (loading)
 *   `[data-hyperion-quick-add-alert]`     the alert line of a refused add
 *
 * The page prints the first three only (every page carries the host); the
 * component adds the two lines after the body when it wires the dialog,
 * before the first open, so the live regions exist before they speak and
 * the alert line has its place when the dialog first shows.
 *
 * `open(productId, fragmentUrl, opener)` shows the dialog at once with the
 * skeleton (`[data-hyperion-quick-add-skeleton]`, added to the body on the
 * first open: image plate, three text bars, the options and the button bar
 * at the heights of `Magento_Catalog::product/list/quick-add.phtml`) and loads `hyperion/product/quickadd?id=` through `htmx.ajax`
 * into a container of its own inside the body, so htmx processes the Add to
 * Cart form and the chunk loader finds `<hyperion-swatches>` after the
 * settle. Each product is loaded once in the page's life: its container
 * stays in the body (hidden while another product shows). A failed load
 * shows the error text, a Try again button and the product link.
 *
 * A successful add (`hyperion:cart-added`, the `HX-Trigger` of the add
 * answer, dispatched on the form) closes the dialog before the mini-cart
 * may open on the same event, and its toast shows on the page. A failed
 * add of the open dialog (an Add to Cart form inside it, the
 * `data-hyperion-atc` button) keeps the dialog open and is told ONLY in the
 * alert line, next to the button: the page toast is neither swapped nor
 * shown for it, so one alert speaks. A 422 that carries the toast markup
 * gives the line the toast's text and still applies its out of band parts
 * (the header badge: such an answer may follow an add that went through
 * with a warning), with the toast taken out and no main swap; any other
 * failed answer, a send error, a timeout or a whole page answer gives it the
 * phrase the page toast would show (`lib/request-errors.js`) and is
 * canceled. The answer is claimed in a capturing `htmx:beforeSwap` listener
 * of the document, before the page's own listener runs (`entry.js` leaves a
 * canceled swap alone and only repeats the flags of the 422); send errors
 * and timeouts stop at the dialog. The answer of a product no longer shown
 * (the dialog was closed, or shows another product now) is left to the
 * page toast.
 *
 * Closing (the button, Escape, the backdrop) releases the scroll lock and
 * returns the focus to the opener with `preventScroll`.
 *
 * Triggers: `HyperionQuickAdd.install(document, event)` wires every
 * `[data-hyperion-quick-add="<productId>"]` control of the document (one
 * delegated listener). The control may carry `data-hyperion-quick-add-url`
 * (the fragment URL; default `fragment-url` + `?id=`) and `data-product-url`
 * (the product page, for the link of the error state; an `<a>` trigger's
 * own `href` serves too). `event` is the event that made the chunk loader
 * request this chunk, or a click that came while it was loading: a click
 * on a trigger that the listener did not see is performed once, and the call
 * answers true only then (the loader follows a held link on any other
 * answer). The listener prevents the default of a later click only when the
 * dialog opens for it: otherwise a link trigger navigates.
 *
 * @summary Quick add dialog of the product tiles.
 *
 * @attr fragment-url - URL of the product fragment (`hyperion/product/quickadd`); the product id is added as `?id=`.
 * @attr loading-label - Text of the status line while a product loads (default "Loading product...").
 * @attr error-label - Text of a failed load (default "We could not load this product. Try again.").
 * @attr retry-label - Text of the Try again button (default "Try again").
 * @attr details-label - Text of the product page link of a failed load (default "View full details").
 * @attr close-label - Name of the close button (default "Close"; the template prints it on the button too).
 *
 * @example
 * <hyperion-quick-add fragment-url="/hyperion/product/quickadd/" loading-label="Loading product..."
 *     error-label="We could not load this product. Try again." retry-label="Try again"
 *     details-label="View full details" close-label="Close">
 *     <dialog id="hyperion-quick-add" aria-labelledby="hyperion-quick-add-title">
 *         <div><h2 id="hyperion-quick-add-title">Quick add</h2><button data-hyperion-quick-add-close aria-label="Close">...</button></div>
 *         <div data-hyperion-quick-add-body></div>
 *     </dialog>
 * </hyperion-quick-add>
 */
export class HyperionQuickAdd extends HyperionLightElement {
    static properties = {
        fragmentUrl: { type: String, attribute: 'fragment-url' },
        loadingLabel: { type: String, attribute: 'loading-label' },
        errorLabel: { type: String, attribute: 'error-label' },
        retryLabel: { type: String, attribute: 'retry-label' },
        detailsLabel: { type: String, attribute: 'details-label' },
        closeLabel: { type: String, attribute: 'close-label' },
    };

    /**
     * Wires the quick add triggers of a document once and performs a click
     * on a trigger that came before the listener existed.
     *
     * @param {Document} [doc]
     * @param {Event} [event]
     * @returns {boolean} true when this call performed `event`, that is when
     *     the dialog started opening for its trigger; false for no event, an
     *     event that is not a click, a click seen before, a click outside a
     *     trigger, a modified click on a link, and any failed precondition
     */
    static install(doc = document, event = undefined) {
        if (!installed.has(doc)) {
            installed.add(doc);
            doc.addEventListener('click', (click) => seen.add(click), true);
            doc.addEventListener('click', (click) => {
                if (HyperionQuickAdd._onTriggerClick(click, doc)) click.preventDefault();
            });
        }
        if (event?.type !== 'click' || seen.has(event)) return false;
        seen.add(event);
        return HyperionQuickAdd._onTriggerClick(event, doc);
    }

    /**
     * Opens the dialog for the trigger of a click. The caller prevents the
     * default only on true: a link whose dialog cannot open navigates.
     *
     * @param {Event} event
     * @param {Document} doc
     * @returns {boolean} true when the dialog started opening
     */
    static _onTriggerClick(event, doc) {
        const trigger = triggerOf(event);
        if (!trigger) return false;
        // A modified click on a link opens the product page as the shopper asked.
        if (trigger.tagName === 'A' && (event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return false;
        const host = doc.querySelector('hyperion-quick-add');
        if (!host || typeof host.open !== 'function') return false;
        return host.open(trigger.getAttribute('data-hyperion-quick-add'), trigger.getAttribute('data-hyperion-quick-add-url') || '', trigger) === true;
    }

    constructor() {
        super();
        this.fragmentUrl = '';
        this.loadingLabel = 'Loading product...';
        this.errorLabel = 'We could not load this product. Try again.';
        this.retryLabel = 'Try again';
        this.detailsLabel = 'View full details';
        this.closeLabel = 'Close';
        // Product id -> { el, state: 'loading' | 'ready', url }.
        this._products = new Map();
        this._current = null;
        this._opener = null;
        this._detailsUrl = '';
        this._locked = false;
        this._titleId = null;
        this._ratio = '';
        this._onClick = this._onClick.bind(this);
        this._onClose = this._onClose.bind(this);
        this._onCartAdded = this._onCartAdded.bind(this);
        this._onAfterRequest = this._onAfterRequest.bind(this);
        this._onBeforeRequest = this._onBeforeRequest.bind(this);
        this._onRequestError = this._onRequestError.bind(this);
        this._onBeforeSwap = this._onBeforeSwap.bind(this);
    }

    get dialog() {
        return this.querySelector('dialog');
    }

    connectedCallback() {
        super.connectedCallback();
        // Capturing: the swap target (the page toast) is outside the dialog,
        // and this listener must run before the page's own on the body.
        this.ownerDocument.addEventListener('htmx:beforeSwap', this._onBeforeSwap, true);
        this._wire();
    }

    // Children inserted with the host (innerHTML, a fragment) exist by the
    // first update.
    firstUpdated(changed) {
        super.firstUpdated?.(changed);
        this._wire();
    }

    // The dialog's listeners. An element defined while the parser builds it
    // connects before its children exist: the first update or open() wires it then.
    _wire() {
        const dialog = this.dialog;
        if (!dialog || this._wired === dialog) return;
        this._wired = dialog;
        this._titleId ??= dialog.getAttribute('aria-labelledby') || '';
        this._addLines(dialog);
        dialog.addEventListener('click', this._onClick);
        dialog.addEventListener('close', this._onClose);
        dialog.addEventListener('hyperion:cart-added', this._onCartAdded);
        dialog.addEventListener('htmx:beforeRequest', this._onBeforeRequest);
        dialog.addEventListener('htmx:afterRequest', this._onAfterRequest);
        // The dialog shows its own error for a failed load or add; the
        // global error toast would only repeat it.
        for (const type of ['htmx:responseError', 'htmx:sendError', 'htmx:timeout']) {
            dialog.addEventListener(type, this._onRequestError);
        }
    }

    // The status and alert lines, when the markup does not carry them.
    _addLines(dialog) {
        const doc = this.ownerDocument;
        if (!dialog.querySelector('[data-hyperion-quick-add-status]')) {
            const status = doc.createElement('p');
            status.className = 'sr-only';
            status.setAttribute('role', 'status');
            status.setAttribute('data-hyperion-quick-add-status', '');
            dialog.append(status);
        }
        if (!dialog.querySelector('[data-hyperion-quick-add-alert]')) {
            const alert = doc.createElement('p');
            alert.setAttribute('role', 'alert');
            alert.setAttribute('data-hyperion-quick-add-alert', '');
            dialog.append(alert);
        }
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.ownerDocument.removeEventListener('htmx:beforeSwap', this._onBeforeSwap, true);
        const dialog = this._wired;
        if (dialog) {
            dialog.removeEventListener('click', this._onClick);
            dialog.removeEventListener('close', this._onClose);
            dialog.removeEventListener('hyperion:cart-added', this._onCartAdded);
            dialog.removeEventListener('htmx:beforeRequest', this._onBeforeRequest);
            dialog.removeEventListener('htmx:afterRequest', this._onAfterRequest);
            for (const type of ['htmx:responseError', 'htmx:sendError', 'htmx:timeout']) {
                dialog.removeEventListener(type, this._onRequestError);
            }
            this._wired = null;
        }
        this._release();
    }

    /**
     * Shows the dialog for a product and loads its options once.
     *
     * @param {number|string} productId
     * @param {string} [fragmentUrl] default: `fragment-url` with `?id=<productId>`
     * @param {HTMLElement|null} [opener] the control that gets the focus back
     * @returns {boolean} true when the dialog shows for the product; false
     *     without a dialog, a numeric id, a fragment URL or the body that
     *     holds the loaded options, or when the
     *     browser refused to show the dialog
     */
    open(productId, fragmentUrl = '', opener = null) {
        this._wire();
        const dialog = this.dialog;
        const id = String(productId ?? '').trim();
        if (!dialog || !/^\d+$/.test(id)) return false;
        const url = fragmentUrl || this._urlFor(id);
        // Without the body the options have nowhere to load: the trigger
        // keeps its own action instead of a dialog that stays empty.
        if (!url || !this._body()) return false;
        // Read before the dialog shows: showModal() moves the focus into it.
        const active = opener || this.ownerDocument.activeElement;
        if (!dialog.open) {
            dismissAllNotifications(this.ownerDocument);
            if (!this._locked) {
                lockBodyScroll();
                this._locked = true;
            }
            try {
                dialog.showModal();
            } catch (error) {
                // A dialog already shown without being modal, or one outside
                // the document: the trigger keeps its own action.
                console.error('[hyperion] the quick add dialog could not open', error);
                this._release();
                return false;
            }
        }
        this._opener = active instanceof HTMLElement && !dialog.contains(active) ? active : this._opener;
        this._detailsUrl = opener?.getAttribute?.('data-product-url')
            || (opener?.tagName === 'A' ? opener.getAttribute('href') : '')
            || '';
        this._current = id;
        this._ratio = this._imageRatio(opener);
        this._setAlert('');
        if (!this._products.has(id)) this._load(id, url);
        this._show();
        this.querySelector('[data-hyperion-quick-add-close]')?.focus();
        return true;
    }

    /** Closes the dialog (the focus goes back to the opener). */
    close() {
        if (this.dialog?.open) this.dialog.close();
    }

    /**
     * The ratio of the dialog image (the `category_page_grid` image id of
     * view.xml) before its content exists, so the skeleton plate has the box
     * of the image to come: the grid tile that opened the dialog shows the
     * same image id, and so does any content loaded before. A list mode tile
     * shows another image id. '' = the plate's 4:5.
     */
    _imageRatio(opener) {
        const inGrid = opener?.closest?.('[data-hyperion-tile]') && !opener.closest('[data-hyperion-list-mode="list"]');
        const tileImage = inGrid ? opener.closest('[data-hyperion-tile]').querySelector('img[data-tile-image]') : null;
        return ratioOf(tileImage)
            || ratioOf(this.querySelector('[data-hyperion-quick-add-content] img[width][height]'))
            || '';
    }

    _urlFor(id) {
        if (!this.fragmentUrl) return '';
        return `${this.fragmentUrl}${this.fragmentUrl.includes('?') ? '&' : '?'}id=${encodeURIComponent(id)}`;
    }

    _body() {
        return this.querySelector('[data-hyperion-quick-add-body]');
    }

    _load(id, url) {
        const body = this._body();
        if (!body) return;
        const el = this.ownerDocument.createElement('div');
        el.setAttribute('data-hyperion-quick-add-product', id);
        el.hidden = true;
        body.append(el);
        const entry = { el, state: 'loading', url };
        this._products.set(id, entry);
        const htmx = window.htmx;
        if (typeof htmx?.ajax !== 'function') {
            this._failed(entry);
            return;
        }
        // The container is the source of the request too: its events stay
        // on it, so this component tells its own loads from other requests.
        const request = htmx.ajax('GET', url, { source: el, target: el, swap: 'innerHTML' });
        request?.catch?.(() => {});
    }

    _entryOf(element) {
        for (const entry of this._products.values()) {
            if (entry.el === element) return entry;
        }
        return null;
    }

    _onBeforeRequest(event) {
        if (event.target instanceof HTMLFormElement) this._setAlert('');
    }

    _onAfterRequest(event) {
        const target = event.target;
        const detail = event.detail || {};
        const entry = this._entryOf(target);
        if (entry) {
            const status = detail.xhr?.status || 0;
            if (detail.successful !== false && status >= 200 && status < 300 && entry.el.childElementCount > 0) {
                entry.state = 'ready';
                this._show();
            } else {
                this._failed(entry);
            }
        }
    }

    /**
     * An Add to Cart form of the product the open dialog shows now, whose
     * failures the alert line tells. A closed dialog, or the hidden container
     * of a product shown before, leaves them to the page toast.
     */
    _claims(element) {
        const dialog = this.dialog;
        if (!(element instanceof HTMLFormElement) || !dialog?.open || !dialog.contains(element)
            || !element.querySelector('[data-hyperion-atc]')) return false;
        const container = element.closest('[data-hyperion-quick-add-product]');
        return !!container && !container.hidden && container.getAttribute('data-hyperion-quick-add-product') === this._current;
    }

    // A failed answer of an add: the page toast neither swaps nor shows, the
    // line says why. A refusal explained by a toast may still change the
    // page (a 422 also answers an add that went through with a warning, and
    // carries the out of band badge count): it swaps without its toast and
    // with no main swap, so only the out of band parts apply. Any other
    // failure is canceled, and htmx raises no response error for it.
    _onBeforeSwap(event) {
        const detail = event.detail || {};
        if (!this._claims(detail.requestConfig?.elt)) return;
        const xhr = detail.xhr;
        if (isToastRefusal(xhr)) {
            const { text, rest } = splitToast(xhr.responseText);
            detail.serverResponse = rest;
            detail.shouldSwap = true;
            detail.isError = false;
            detail.swapOverride = 'none';
            this._setAlert(text || errorPhrase('errorGeneric'));
            return;
        }
        let text;
        if (isUnselectedFullPage(detail)) text = errorPhrase('errorGeneric');
        else if (detail.isError) text = requestErrorText(detail);
        else return;
        event.preventDefault();
        this._setAlert(text);
    }

    _onRequestError(event) {
        if (this._entryOf(event.target)) {
            event.stopPropagation();
        } else if (this._claims(event.target)) {
            event.stopPropagation();
            this._setAlert(requestErrorText(event.detail));
        }
    }

    _failed(entry) {
        entry.el.remove();
        for (const [id, value] of this._products) {
            if (value === entry) {
                this._products.delete(id);
                if (id === this._current) this._showError(id, entry.url);
            }
        }
    }

    // Shows the current product's container, the skeleton while it loads.
    _show() {
        const body = this._body();
        if (!body) return;
        const entry = this._products.get(this._current);
        const ready = entry?.state === 'ready';
        const loading = entry?.state === 'loading';
        for (const value of this._products.values()) value.el.hidden = value !== entry || !ready;
        let skeleton = body.querySelector('[data-hyperion-quick-add-skeleton]');
        if (!skeleton && loading) {
            const template = this.ownerDocument.createElement('template');
            template.innerHTML = SKELETON;
            skeleton = template.content.firstElementChild;
            body.prepend(skeleton);
        }
        if (skeleton) {
            skeleton.hidden = !loading;
            const plate = skeleton.querySelector('[data-hyperion-quick-add-plate]');
            if (plate && loading) plate.style.aspectRatio = this._ratio || '';
        }
        if (entry) body.querySelector('[data-hyperion-quick-add-error]')?.remove();
        if (loading) body.setAttribute('aria-busy', 'true');
        else body.removeAttribute('aria-busy');
        this._setStatus(loading ? this.loadingLabel : '');
        // The dialog is named by its title and, once loaded, the product name.
        const dialog = this.dialog;
        const title = this._titleId;
        const name = ready ? entry.el.querySelector('[data-hyperion-quick-add-name]')?.id : '';
        if (dialog && title) dialog.setAttribute('aria-labelledby', name ? `${title} ${name}` : title);
    }

    _showError(id, url) {
        const body = this._body();
        if (!body) return;
        this._show();
        const doc = this.ownerDocument;
        const box = doc.createElement('div');
        box.setAttribute('data-hyperion-quick-add-error', id);
        box.className = 'flex flex-col items-start gap-3 py-4';
        const text = doc.createElement('p');
        text.setAttribute('role', 'alert');
        text.className = 'text-sm font-medium text-error-strong';
        text.textContent = this.errorLabel;
        const retry = doc.createElement('button');
        retry.type = 'button';
        retry.setAttribute('data-hyperion-quick-add-retry', '');
        retry.className = 'btn-secondary min-h-11 px-4 text-sm';
        retry.textContent = this.retryLabel;
        retry.addEventListener('click', () => {
            box.remove();
            if (this._current !== id) return;
            this._load(id, url);
            this._show();
            this.querySelector('[data-hyperion-quick-add-close]')?.focus();
        });
        box.append(text, retry);
        if (this._detailsUrl) {
            const link = doc.createElement('a');
            link.href = this._detailsUrl;
            link.className = 'inline-flex min-h-6 items-center text-sm font-medium text-primary underline underline-offset-2 hover:text-primary-hover';
            link.textContent = this.detailsLabel;
            box.append(link);
        }
        body.append(box);
    }

    _setStatus(text) {
        const status = this.querySelector('[data-hyperion-quick-add-status]');
        if (status && status.textContent !== text) status.textContent = text;
    }

    _setAlert(text) {
        const alert = this.querySelector('[data-hyperion-quick-add-alert]');
        if (alert && alert.textContent !== text) alert.textContent = text;
    }

    _onClick(event) {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) return;
        // A click on the dialog element itself is a click on its backdrop.
        if (target === this.dialog || target.closest('[data-hyperion-quick-add-close]')) this.close();
    }

    _onCartAdded() {
        this.close();
    }

    _onClose() {
        this._release();
        this._setAlert('');
        this._setStatus('');
        const opener = this._opener;
        this._opener = null;
        if (opener?.isConnected) opener.focus({ preventScroll: true });
    }

    _release() {
        if (!this._locked) return;
        this._locked = false;
        unlockBodyScroll();
    }
}
