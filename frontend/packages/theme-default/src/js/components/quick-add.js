// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * hyperion-quick-add -- the options dialog of a product tile.
 *
 * Light DOM: the host and its native `<dialog>` come from
 * `Magento_Theme::html/notifications.phtml` (printed once per page while the
 * quick add is on), so Tailwind reaches the content and htmx processes the
 * form inside it. The host holds:
 *
 *   `dialog`                              opened with `showModal()` (top layer,
 *                                         focus trap, Escape, `::backdrop`)
 *   `[data-hyperion-quick-add-close]`     the close button (focus on open)
 *   `[data-hyperion-quick-add-body]`      the content area (fixed min-height),
 *                                         empty until the first open
 *   `[data-hyperion-quick-add-status]`    the polite status line (loading)
 *   `[data-hyperion-quick-add-alert]`     the alert line of a refused add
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
 * may open on the same event. A refused add keeps the dialog open and writes
 * the toast's text into the alert line too: a toast raised while a modal
 * dialog is open is painted above it but inert.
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
 * on a trigger that the listener did not see is performed once.
 *
 * Attributes: `fragment-url`, `loading-label`, `error-label`, `retry-label`,
 * `details-label`, `close-label` (the close button's name, printed by the
 * template too).
 */

import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';
import { lockBodyScroll, unlockBodyScroll, dismissAllNotifications } from '../lib/scroll-lock.js';

const TRIGGER = '[data-hyperion-quick-add]';
const installed = new WeakSet();
// The clicks dispatched while the trigger listener existed, and the clicks
// an install call already performed: none of them is performed again.
const seen = new WeakSet();

// The loading state: the 120px image row (a 6rem plate at 4:5 beside three
// text bars), two option groups of 73px with the 16px gap between them, and
// the 44px quantity row and button 12px apart; 16px between the three parts.
// A constant: nothing from a response or a cookie is parsed here.
const SKELETON = '<div class="flex flex-col gap-4" data-hyperion-quick-add-skeleton aria-hidden="true">'
    + '<div class="flex gap-4"><span class="block aspect-[4/5] w-24 shrink-0 rounded-lg bg-surface-raised"></span>'
    + '<span class="flex flex-1 flex-col gap-2 pt-1"><span class="block h-4 w-3/4 rounded bg-surface-raised"></span>'
    + '<span class="block h-4 w-1/2 rounded bg-surface-raised"></span><span class="block h-4 w-1/3 rounded bg-surface-raised"></span></span></div>'
    + '<span class="block h-[10.125rem] rounded-lg bg-surface-raised"></span>'
    + '<span class="flex flex-col gap-3"><span class="block h-11 w-40 rounded-lg bg-surface-raised"></span>'
    + '<span class="block h-11 w-full rounded-lg bg-surface-raised"></span></span></div>';

// The text of the page's toast when it shows an error, else ''.
function errorToastText(doc) {
    const toast = doc.getElementById('hyperion-notification');
    if (!toast || toast.hidden || toast.getAttribute('data-tone') !== 'error') return '';
    const message = toast.querySelector('p') || toast;
    return (message.textContent || '').replace(/\s+/g, ' ').trim();
}

function triggerOf(event) {
    const target = event?.target;
    return target && typeof target.closest === 'function' ? target.closest(TRIGGER) : null;
}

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
     */
    static install(doc = document, event = undefined) {
        if (!installed.has(doc)) {
            installed.add(doc);
            doc.addEventListener('click', (click) => seen.add(click), true);
            doc.addEventListener('click', (click) => HyperionQuickAdd._onTriggerClick(click, doc));
        }
        if (event?.type !== 'click' || seen.has(event)) return;
        seen.add(event);
        HyperionQuickAdd._onTriggerClick(event, doc);
    }

    static _onTriggerClick(event, doc) {
        const trigger = triggerOf(event);
        if (!trigger) return;
        // A modified click on a link opens the product page as the shopper asked.
        if (trigger.tagName === 'A' && (event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
        const host = doc.querySelector('hyperion-quick-add');
        if (!host || typeof host.open !== 'function') return;
        event.preventDefault?.();
        host.open(trigger.getAttribute('data-hyperion-quick-add'), trigger.getAttribute('data-hyperion-quick-add-url') || '', trigger);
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
        this._onClick = this._onClick.bind(this);
        this._onClose = this._onClose.bind(this);
        this._onCartAdded = this._onCartAdded.bind(this);
        this._onAfterRequest = this._onAfterRequest.bind(this);
        this._onBeforeRequest = this._onBeforeRequest.bind(this);
        this._onLoadError = this._onLoadError.bind(this);
    }

    get dialog() {
        return this.querySelector('dialog');
    }

    connectedCallback() {
        super.connectedCallback();
        this._wire();
    }

    // The dialog's listeners. An element defined while the parser builds it
    // connects before its children exist: open() wires it then.
    _wire() {
        const dialog = this.dialog;
        if (!dialog || this._wired === dialog) return;
        this._wired = dialog;
        this._titleId ??= dialog.getAttribute('aria-labelledby') || '';
        dialog.addEventListener('click', this._onClick);
        dialog.addEventListener('close', this._onClose);
        dialog.addEventListener('hyperion:cart-added', this._onCartAdded);
        dialog.addEventListener('htmx:beforeRequest', this._onBeforeRequest);
        dialog.addEventListener('htmx:afterRequest', this._onAfterRequest);
        // The dialog shows its own error for a failed load; the global
        // error toast would be inert behind the modal dialog.
        for (const type of ['htmx:responseError', 'htmx:sendError', 'htmx:timeout']) {
            dialog.addEventListener(type, this._onLoadError);
        }
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        const dialog = this._wired;
        if (dialog) {
            dialog.removeEventListener('click', this._onClick);
            dialog.removeEventListener('close', this._onClose);
            dialog.removeEventListener('hyperion:cart-added', this._onCartAdded);
            dialog.removeEventListener('htmx:beforeRequest', this._onBeforeRequest);
            dialog.removeEventListener('htmx:afterRequest', this._onAfterRequest);
            for (const type of ['htmx:responseError', 'htmx:sendError', 'htmx:timeout']) {
                dialog.removeEventListener(type, this._onLoadError);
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
     */
    open(productId, fragmentUrl = '', opener = null) {
        this._wire();
        const dialog = this.dialog;
        const id = String(productId ?? '').trim();
        if (!dialog || !/^\d+$/.test(id)) return;
        const url = fragmentUrl || this._urlFor(id);
        if (!url) return;
        const active = opener || this.ownerDocument.activeElement;
        this._opener = active instanceof HTMLElement && !dialog.contains(active) ? active : this._opener;
        this._detailsUrl = opener?.getAttribute?.('data-product-url')
            || (opener?.tagName === 'A' ? opener.getAttribute('href') : '')
            || '';
        this._current = id;
        this._setAlert('');
        if (!dialog.open) {
            dismissAllNotifications(this.ownerDocument);
            if (!this._locked) {
                lockBodyScroll();
                this._locked = true;
            }
            dialog.showModal();
        }
        if (!this._products.has(id)) this._load(id, url);
        this._show();
        this.querySelector('[data-hyperion-quick-add-close]')?.focus();
    }

    /** Closes the dialog (the focus goes back to the opener). */
    close() {
        if (this.dialog?.open) this.dialog.close();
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
            return;
        }
        // An Add to Cart answer: a refusal keeps the dialog open and is
        // written into the dialog too. The toast text is read once the
        // error handlers of the page wrote it.
        if (!(target instanceof HTMLFormElement)) return;
        const status = detail.xhr?.status || 0;
        if (detail.successful !== false && status >= 200 && status < 400) return;
        setTimeout(() => {
            if (!this.dialog?.open) return;
            const doc = this.ownerDocument;
            const generic = doc.getElementById('hyperion-notification')?.getAttribute('data-error-generic') || '';
            this._setAlert(errorToastText(doc) || generic);
        }, 0);
    }

    _onLoadError(event) {
        if (this._entryOf(event.target)) event.stopPropagation();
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
        if (skeleton) skeleton.hidden = !loading;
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
