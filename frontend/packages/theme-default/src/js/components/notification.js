// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev


import { LitElement, html, svg, css, nothing } from 'lit';
import { reducedMotion } from '../lib/motion-styles.js';
import { announce, clearAnnouncements, syncAnnouncers, topModal } from '../lib/announce.js';

const DEFAULT_AUTO_CLOSE_MS = 6000;
const SUCCESS_AUTO_CLOSE_MS = 3500;
const OTHER_AUTO_CLOSE_MS = 8000;
// A toast left after a hover never closes in less than this.
const MIN_RESUME_MS = 1000;
// How long the buttons of a form that added to the cart keep their added state.
const ADDED_MS = 1200;
const TONES = ['success', 'error', 'warning', 'info'];
const ERROR_ATTRIBUTES = ['data-error-generic', 'data-error-network', 'data-error-status', 'data-error-rate-limit'];

const ICONS = {
    success: svg`<circle cx="12" cy="12" r="9"></circle><path d="M8 12.5l2.75 2.75L16 10"></path>`,
    error: svg`<circle cx="12" cy="12" r="9"></circle><path d="M9 9l6 6M15 9l-6 6"></path>`,
    warning: svg`<path d="M12 3.75 2.75 20h18.5L12 3.75z"></path><path d="M12 10v4.25M12 17.25h.01"></path>`,
    info: svg`<circle cx="12" cy="12" r="9"></circle><path d="M12 11v5.25M12 7.75h.01"></path>`,
};

const supportsPopover = () => typeof HTMLElement !== 'undefined'
    && typeof HTMLElement.prototype.showPopover === 'function';

/** The page's toast: the swap target every HTMX answer replaces. */
const pageToast = (doc) => doc.getElementById('hyperion-notification')
    ?? doc.querySelector('hyperion-notification[data-hyperion-notification]');

/** The `data-error-*` strings of the first toast that carried them. */
let errorStrings = null;
const installed = new WeakSet();
const addedTimers = new WeakMap();
// Document -> the comment that marks the place the page's toast left while
// it is inside a modal dialog. One per document: created at the first move,
// removed when the toast comes back.
const homes = new WeakMap();
// The modal dialogs the page's toast entered, each with its close listener.
const watched = new WeakSet();

/** The home marker of a document while it is in the document, or null. */
function homeOf(doc) {
    const marker = homes.get(doc);
    if (marker?.isConnected) return marker;
    homes.delete(doc);
    return null;
}

/**
 * Puts the page's toast back at its home marker and drops the marker; a
 * marker swapped away leaves the end of the body as the home.
 */
function returnHome(toast) {
    const doc = toast.ownerDocument;
    const marker = homeOf(doc);
    homes.delete(doc);
    if (marker) marker.replaceWith(toast);
    else doc.body?.append(toast);
    syncAnnouncers(doc);
}

/**
 * A modal that closes while it holds the page's toast hands it to the modal
 * that is now on top, or back home.
 */
function onModalClose(event) {
    const modal = event.currentTarget;
    const toast = pageToast(modal.ownerDocument);
    if (!toast || !modal.contains(toast)) return;
    const next = topModal(modal.ownerDocument);
    if (next && !toast.hidden && toast.hasAttribute('popover')) enterModal(toast, next);
    else returnHome(toast);
}

function enterModal(toast, modal) {
    if (!watched.has(modal)) {
        watched.add(modal);
        modal.addEventListener('close', onModalClose);
    }
    modal.append(toast);
    syncAnnouncers(toast.ownerDocument);
}

function onNotify(event) {
    const doc = event.currentTarget;
    const toast = pageToast(doc);
    if (toast && typeof toast.show === 'function') toast.show(event.detail ?? {});
}

function markAdded(button) {
    clearTimeout(addedTimers.get(button));
    button.setAttribute('data-hyperion-added', '');
    addedTimers.set(button, setTimeout(() => {
        addedTimers.delete(button);
        button.removeAttribute('data-hyperion-added');
    }, ADDED_MS));
}

function onCartAdded(event) {
    const source = event.target;
    if (!(source instanceof Element)) return;
    const form = source.closest('form') ?? source.form ?? null;
    if (!form) return;
    const buttons = new Set(form.querySelectorAll('button[type="submit"], button[data-hyperion-atc]'));
    // The phone add bar submits the same form from outside it (`form` attribute).
    if (form.id) {
        for (const button of form.ownerDocument.querySelectorAll('button[form]')) {
            if (button.getAttribute('form') === form.id) buttons.add(button);
        }
    }
    buttons.forEach(markAdded);
}

/**
 * Show a message in the page's toast (the `hyperion:notify` event).
 *
 * @param {{ tone?: 'error'|'success'|'warning'|'info', text: string, autoClose?: number|boolean }} detail
 * @param {Document} [doc]
 */
export function notify(detail, doc = document) {
    doc.dispatchEvent(new CustomEvent('hyperion:notify', { detail }));
}

/**
 * Dismissable toast with an auto-hide timer. It wraps the server-rendered notification payload used by the HTMX add-to-
 * cart / wishlist / compare response fragments. Responsibilities:
 *
 *   * Render the icon of its tone, a close button with a 44 px hit area
 *     (Shadow DOM) and a `<slot>` for the server-emitted content: the `<p>`
 *     message and, when the server adds one, an action link
 *     `<a data-hyperion-notification-action href>` ("View cart" after an
 *     add to cart). Clicking the button, or Escape inside the toast, hides
 *     the host by adding the `hidden` attribute.
 *   * Start an auto-hide timer on connect when the host carries an
 *     `auto-close` millisecond value (default 6s); the timer clears if
 *     the element is removed from the DOM or explicitly dismissed, and
 *     it pauses while the pointer or the keyboard focus is on the toast
 *     (WCAG 2.2.1: a way to extend a time limit), resuming with the
 *     remaining time when both leave.
 *   * Paint above everything: where the Popover API exists the host is a
 *     `popover="manual"` element shown in the top layer while it is not
 *     `hidden`, so a toast raised while a drawer or a dialog is open is
 *     painted over it. The `hidden` attribute stays the contract (HTMX swaps
 *     `#hyperion-notification` with `outerHTML`, the drawers dismiss the
 *     visible toasts through `lib/scroll-lock.js`); without the API the
 *     host keeps the fixed positioning of `_components.css`.
 *   * Stay operable over a modal dialog: everything outside an open modal
 *     `<dialog>` is inert, a top layer toast included, so the page's toast
 *     moves into that dialog while it shows (still in the top layer, above
 *     the dialog) and back to its place when the dialog closes, or into the
 *     modal that is then on top. A comment marks its place while it is away;
 *     a toast removed with its dialog (no close event) comes back to it. The
 *     id goes with it, so the `#hyperion-notification` swap targets keep
 *     working.
 *   * Keep the layout contract of a plain `<div>` toast -- the
 *     host carries `id="hyperion-notification"` and the data
 *     attributes the theme stylesheet positions and colors.
 *   * Speak through the page's live regions, never as one itself: an answer
 *     replaces the whole toast and the placeholder is hidden until it shows,
 *     so a region on the toast would reach assistive technology together
 *     with its text, which is often not announced. The host drops any
 *     `role` / `aria-live` a renderer printed, and every time a toast
 *     becomes visible (swapped in with content, revealed, `show()`) its
 *     message, followed by the label of its action link, goes to
 *     `announce()` of `lib/announce.js`: the assertive region for
 *     `data-tone="error"`, the polite one for every other tone. A toast that
 *     closes (button, Escape, timer, a drawer, an empty toast swapped over
 *     it) empties the regions. The regions follow a modal dialog together
 *     with the toast.
 *
 * Document listeners, installed once by the first connected toast (the
 * placeholder of `Magento_Theme::html/notifications.phtml` is on every page):
 *
 *   * `hyperion:notify` with `detail: { tone, text, autoClose }` shows
 *     `text` (plain text) in the page's toast. `tone` is `error` (default),
 *     `success`, `warning` or `info`; `autoClose` is a number of
 *     milliseconds, `0` or `false` for a toast that stays, absent for the
 *     server's defaults (3.5 s for a success, 8 s otherwise).
 *   * `hyperion:cart-added` (the `HX-Trigger` of a successful add to cart,
 *     dispatched on the requesting form) marks the submit buttons of that
 *     form, and the buttons outside it that name it in their `form`
 *     attribute, with `data-hyperion-added` for a moment.
 *
 * The strings of the error toasts the theme raises itself travel as
 * `data-error-*` attributes on the placeholder. A toast swapped in by an
 * HTMX answer carries none, so a connecting toast takes them over from the
 * first one it saw.
 *
 * Light DOM contract: the message is the light content (a `<p>` and, when
 * the server adds one, an action link `<a data-hyperion-notification-action
 * href>`). The page placeholder carries `id="hyperion-notification"` and
 * `data-hyperion-notification`. API: `show({ tone, text, autoClose })`,
 * `dismiss()`, and the static `install(document)` that adds the document
 * listeners.
 *
 * @summary Toast of the page, shown by htmx answers and `hyperion:notify`.
 *
 * @attr auto-close - Milliseconds before the toast hides itself (default 6000); `0` disables the timer (the hidden placeholder of the page).
 * @attr close-label - Name of the close button (default "Dismiss notification").
 * @attr data-tone - `success`, `error`, `warning` or `info`: icon, colors and politeness of the announcement.
 * @attr data-error-generic - Placeholder only: text of the generic error toast the theme raises itself.
 * @attr data-error-network - Placeholder only: text of the network error toast.
 * @attr data-error-status - Placeholder only: text of the error toast of a failed response.
 * @attr data-error-rate-limit - Placeholder only: text of the error toast of a refused request rate.
 *
 * @slot - The message: a paragraph and an optional action link.
 *
 * @example
 * <hyperion-notification id="hyperion-notification" data-hyperion-notification data-tone="success"
 *                        auto-close="3500" close-label="Dismiss notification">
 *     <p class="font-medium">You added Fusion Backpack to your shopping cart.</p>
 * </hyperion-notification>
 */
export class HyperionNotification extends LitElement {
    static properties = {
        autoClose: { type: Number, attribute: 'auto-close' },
        closeLabel: { type: String, attribute: 'close-label' },
        tone: { type: String, attribute: 'data-tone' },
    };

    static styles = [css`
        :host {
            display: block;
            position: relative;
        }
        :host([hidden]) {
            display: none;
        }
        /* The browser's popover box (centered, bordered, canvas colors) gives
           way to the toast chrome of the theme stylesheet. */
        :host([popover]) {
            inset: auto;
            margin: 0;
            border: 0;
            overflow: visible;
            background: transparent;
            color: inherit;
        }
        .row {
            display: flex;
            align-items: flex-start;
            gap: 0.5rem;
        }
        .icon {
            flex: none;
            width: 1.25rem;
            height: 1.25rem;
            stroke: currentColor;
            fill: none;
            stroke-width: 2;
            stroke-linecap: round;
            stroke-linejoin: round;
        }
        .body {
            min-width: 0;
        }
        ::slotted(p) {
            margin: 0;
        }
        ::slotted(a[data-hyperion-notification-action]) {
            display: inline-flex;
            align-items: center;
            min-block-size: 1.5rem;
            margin-block-start: 0.25rem;
            border-radius: 0.25rem;
            color: inherit;
            font-weight: 600;
            text-decoration: underline;
            text-underline-offset: 2px;
        }
        ::slotted(a[data-hyperion-notification-action]:focus-visible) {
            outline: 2px solid currentColor;
            outline-offset: 2px;
        }
        .close {
            position: absolute;
            top: 0;
            inset-inline-end: 0;
            width: 2.75rem;
            height: 2.75rem;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            padding: 0;
            background: transparent;
            border: 0;
            border-radius: 9999px;
            color: inherit;
            cursor: pointer;
            opacity: 0.75;
            transition: opacity var(--hyperion-motion-fast) var(--hyperion-ease-standard), background-color var(--hyperion-motion-fast) var(--hyperion-ease-standard);
        }
        .close:hover {
            opacity: 1;
            background-color: rgba(255, 255, 255, 0.12);
        }
        .close:focus-visible {
            opacity: 1;
            outline: 2px solid currentColor;
            outline-offset: -4px;
        }
        .close svg {
            width: 1rem;
            height: 1rem;
            stroke: currentColor;
            fill: none;
            stroke-width: 2;
            stroke-linecap: round;
            stroke-linejoin: round;
        }
    `, reducedMotion];

    /**
     * Install the document listeners once per document (idempotent).
     *
     * @param {Document} doc
     */
    static install(doc) {
        if (!doc || installed.has(doc)) return;
        installed.add(doc);
        doc.addEventListener('hyperion:notify', onNotify);
        doc.addEventListener('hyperion:cart-added', onCartAdded);
    }

    constructor() {
        super();
        this.autoClose = DEFAULT_AUTO_CLOSE_MS;
        this.closeLabel = 'Dismiss notification';
        this.tone = '';
        this._timer = null;
        this._remaining = 0;
        this._startedAt = 0;
        this._hovered = false;
        this._focused = false;
        this._popover = false;
        // The message on show was handed to announce(); a move into or out
        // of a modal reconnects the toast and must not announce it again.
        this._announced = false;
        this._onPointerEnter = () => { this._hovered = true; this._pauseTimer(); };
        this._onPointerLeave = () => { this._hovered = false; this._resumeTimer(); };
        this._onFocusIn = () => { this._focused = true; this._pauseTimer(); };
        this._onFocusOut = (event) => {
            // Focus moving between the close button and slotted content
            // stays on the toast.
            const next = event.relatedTarget;
            if (next && typeof this.contains === 'function' && this.contains(next)) return;
            this._focused = false;
            this._resumeTimer();
        };
        this._onKeyDown = (event) => {
            if (event.key === 'Escape') this._dismiss();
        };
    }

    connectedCallback() {
        super.connectedCallback();
        HyperionNotification.install(this.ownerDocument);
        this._dropLiveRegion();
        this._carryErrorStrings();
        this.addEventListener('pointerenter', this._onPointerEnter);
        this.addEventListener('pointerleave', this._onPointerLeave);
        this.addEventListener('focusin', this._onFocusIn);
        this.addEventListener('focusout', this._onFocusOut);
        this.addEventListener('keydown', this._onKeyDown);
        if (supportsPopover()) {
            if (!this.hasAttribute('popover')) this.setAttribute('popover', 'manual');
            this._popover = true;
        }
        this._syncPopover(false);
        this._startTimer();
        // Before the toast follows a modal: announce() moves the regions
        // into it first.
        this._announceIfShown();
        // After the connection (a swap, a move back): a modal open now gets it.
        queueMicrotask(() => this._followModal());
        // Watch the host's `hidden` attribute so a JS-driven reveal
        // (a `hyperion:notify` event, or the entry's own write before the
        // component is defined, toggling `hidden`) restarts the auto-close
        // timer and shows the popover. LitElement does not reflect unknown
        // attributes, so we use a MutationObserver instead of
        // attributeChangedCallback.
        this._hiddenObserver = new MutationObserver(() => {
            // A move reconnects the toast, and the connection does the rest.
            if (this._followModal()) return;
            this._clearTimer();
            this._syncPopover(true);
            this._startTimer();
            if (!this.hasAttribute('hidden')) {
                this._announceIfShown();
            } else if (this._announced) {
                this._announced = false;
                clearAnnouncements(this.ownerDocument);
            }
        });
        this._hiddenObserver.observe(this, {
            attributes: true,
            attributeFilter: ['hidden'],
        });
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.removeEventListener('pointerenter', this._onPointerEnter);
        this.removeEventListener('pointerleave', this._onPointerLeave);
        this.removeEventListener('focusin', this._onFocusIn);
        this.removeEventListener('focusout', this._onFocusOut);
        this.removeEventListener('keydown', this._onKeyDown);
        this._clearTimer();
        if (this._hiddenObserver) {
            this._hiddenObserver.disconnect();
            this._hiddenObserver = null;
        }
        queueMicrotask(() => {
            this._returnIfLost();
            this._clearIfReplaced();
        });
    }

    // Restart the timer when auto-close changes at runtime. HTMX swaps
    // replace the element entirely, so this mostly covers runtime
    // callers that twiddle the attribute.
    updated(changed) {
        if (changed.has('autoClose')) {
            this._clearTimer();
            this._startTimer();
        }
    }

    /** A swapped in toast takes over the error strings of the placeholder. */
    _carryErrorStrings() {
        if (errorStrings === null && ERROR_ATTRIBUTES.some((name) => this.hasAttribute(name))) {
            errorStrings = ERROR_ATTRIBUTES.map((name) => [name, this.getAttribute(name)]);
        }
        for (const [name, value] of errorStrings ?? []) {
            if (value !== null && !this.hasAttribute(name)) this.setAttribute(name, value);
        }
    }

    /**
     * Top layer while visible. `restack` hides and shows an open popover
     * again, so a toast raised anew goes over a dialog opened after it.
     * A browser that refuses the popover keeps the fixed positioning.
     */
    _syncPopover(restack) {
        if (!this._popover || !this.isConnected) return;
        try {
            const open = this.matches(':popover-open');
            if (this.hasAttribute('hidden')) {
                if (open) this.hidePopover();
                return;
            }
            if (open && restack) this.hidePopover();
            if (!open || restack) this.showPopover();
        } catch (_error) {
            this._popover = false;
            this.removeAttribute('popover');
        }
    }

    /**
     * Moves the visible page toast into the open modal dialog (see the class
     * docblock). Only a popover toast moves: the fixed fallback would be
     * placed and clipped by the dialog. Returns whether it moved.
     */
    _followModal() {
        if (!this._popover || !this.isConnected || this.hasAttribute('hidden')) return false;
        const doc = this.ownerDocument;
        if (pageToast(doc) !== this) return false;
        const modal = topModal(doc);
        if (!modal || modal.contains(this)) return false;
        if (!homeOf(doc)) {
            const marker = doc.createComment(' hyperion-notification ');
            // A toast inside a dialog (its home was swapped away) keeps a
            // home at the end of the body.
            if (this.closest('dialog')) doc.body.append(marker);
            else this.before(marker);
            homes.set(doc, marker);
        }
        enterModal(this, modal);
        return true;
    }

    /**
     * A toast removed with the modal that held it (a swap of the region of
     * an open dialog fires no close event) goes back home, so the page keeps
     * its toast and its swap target. A move or a swap of the toast itself
     * leaves it connected, or leaves another page toast in the document.
     * The entry of `homes` tells that the toast was away from home, even
     * when its marker was swapped away (`returnHome()` then uses the end of
     * the body).
     */
    _returnIfLost() {
        if (this.isConnected) return;
        const doc = this.ownerDocument;
        if (!homes.has(doc) || pageToast(doc)) return;
        returnHome(this);
    }

    /**
     * A shown toast replaced by an answer without a message (the hidden
     * placeholder) is a toast that closed: the regions are emptied. A toast
     * replaced by another one leaves them to the newcomer, and a moved toast
     * is connected again by now.
     */
    _clearIfReplaced() {
        if (this.isConnected || !this._announced) return;
        this._announced = false;
        const doc = this.ownerDocument;
        const current = pageToast(doc);
        if (!current || current.hasAttribute('hidden')) clearAnnouncements(doc);
    }

    /** The toast is not a live region (see the class docblock). */
    _dropLiveRegion() {
        this.removeAttribute('role');
        this.removeAttribute('aria-live');
    }

    /**
     * What the toast says: the message, then the label of the action link.
     * The close button lives in the shadow root and is not part of it.
     */
    _announcementText() {
        const action = this.querySelector('a[data-hyperion-notification-action]');
        const parts = [];
        for (const node of this.childNodes) {
            if (node !== action) parts.push(node.textContent ?? '');
        }
        if (action && action.parentNode === this) parts.push(action.textContent ?? '');
        return parts.join(' ').replace(/\s+/g, ' ').trim();
    }

    /** Announce a visible toast once per showing. */
    _announceIfShown() {
        if (this._announced || !this.isConnected || this.hasAttribute('hidden')) return;
        const text = this._announcementText();
        if (text === '') return;
        this._announced = true;
        announce(text, { assertive: this.getAttribute('data-tone') === 'error' });
    }

    _startTimer() {
        if (this.hasAttribute('hidden')) return;
        if (!this.autoClose || this.autoClose <= 0) return;
        this._remaining = this.autoClose;
        if (this._hovered || this._focused) return;
        this._schedule(this._remaining);
    }

    _schedule(ms) {
        this._startedAt = Date.now();
        this._timer = setTimeout(() => this._dismiss(), ms);
    }

    /** Hold the auto-dismiss while the shopper reads or operates the toast. */
    _pauseTimer() {
        if (!this._timer) return;
        const elapsed = Date.now() - this._startedAt;
        this._remaining = Math.max(this._remaining - elapsed, MIN_RESUME_MS);
        clearTimeout(this._timer);
        this._timer = null;
    }

    _resumeTimer() {
        if (this._timer || this._hovered || this._focused) return;
        if (this.hasAttribute('hidden')) return;
        if (!this.autoClose || this.autoClose <= 0) return;
        this._schedule(this._remaining || this.autoClose);
    }

    _clearTimer() {
        if (this._timer) {
            clearTimeout(this._timer);
            this._timer = null;
        }
        this._remaining = 0;
    }

    _dismiss = () => {
        this._clearTimer();
        // A hidden element holds neither the pointer nor the focus.
        this._hovered = false;
        this._focused = false;
        this.setAttribute('hidden', '');
        // At once, so a message still waiting for its frame is dropped with
        // the toast (a `hidden` set from outside is seen by the observer).
        if (this._announced) {
            this._announced = false;
            clearAnnouncements(this.ownerDocument);
        }
    };

    /** Hide the toast now (the close button, a drawer opening). */
    dismiss() {
        this._dismiss();
    }

    /**
     * Show `text` (plain text) with a tone; the `hyperion:notify` listener
     * calls it on the page's toast.
     *
     * @param {{ tone?: string, text?: string, autoClose?: number|boolean }} detail
     */
    show({ tone, text, autoClose } = {}) {
        const message = String(text ?? '').trim();
        if (message === '') return;
        const kind = TONES.includes(tone) ? tone : 'error';
        let ms;
        if (autoClose === false) ms = 0;
        else if (typeof autoClose === 'number' && autoClose >= 0) ms = autoClose;
        else ms = kind === 'success' ? SUCCESS_AUTO_CLOSE_MS : OTHER_AUTO_CLOSE_MS;
        const body = this.ownerDocument.createElement('p');
        body.className = 'font-medium';
        body.textContent = message;
        this.replaceChildren(body);
        this._dropLiveRegion();
        this.setAttribute('data-tone', kind);
        this.setAttribute('auto-close', String(ms));
        // Toggled, so the observer restarts the timer of a toast already shown.
        this.hidden = true;
        this.hidden = false;
        // A new message is announced even when the toast was already shown.
        this._announced = false;
        this._announceIfShown();
    }

    render() {
        const icon = ICONS[this.tone];
        return html`
            <div class="row">
                ${icon ? html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>` : nothing}
                <div class="body"><slot></slot></div>
            </div>
            <button
                type="button"
                class="close"
                aria-label="${this.closeLabel}"
                @click="${this._dismiss}">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
            </button>
        `;
    }
}
