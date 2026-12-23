// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev


import { LitElement, nothing } from 'lit';
import { sanitizeMessageHtml } from '@magentofullstackdev/hyperion-shared/html';
import { announce } from '../lib/announce.js';

const COOKIE = 'mage-messages';
const TONE_CLASSES = {
    success: 'border-success/40 bg-success/10 text-success-strong',
    error: 'border-error/40 bg-error/10 text-error-strong',
    warning: 'border-warning/40 bg-warning/10 text-warning-strong',
    notice: 'border-info/40 bg-info/10 text-info-strong',
};

function readCookieMessages() {
    for (const piece of document.cookie.split(';')) {
        const trimmed = piece.trim();
        if (trimmed.indexOf(COOKIE + '=') !== 0) continue;
        try {
            const parsed = JSON.parse(decodeURIComponent(trimmed.substring(COOKIE.length + 1)));
            return Array.isArray(parsed) ? parsed : [];
        } catch (_e) {
            return [];
        }
    }
    return [];
}

// The messages announced since the last frame by every element of the page.
// `announce()` replaces a write still waiting for its frame, so two elements
// that connect in the same frame (the page messages and a second box of a
// review page) would leave only the last one to the reader: each element
// announces the whole batch instead, joined in the order they came, and the
// batch starts again on the next frame.
let batch = null;

function announceMessages(boxes) {
    if (!batch) {
        batch = { texts: [], assertive: false };
        requestAnimationFrame(() => { batch = null; });
    }
    batch.texts.push(...boxes.map((box) => box.textContent));
    batch.assertive ||= boxes.some((box) => box.getAttribute('data-tone') === 'error');
    announce(batch.texts.join(' '), { assertive: batch.assertive });
}

function clearCookie() {
    document.cookie = `${COOKIE}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
}

// A response that sends the browser to another page (HX-Redirect, HX-Location,
// HX-Refresh) leaves the cookie alone: its messages belong to the page that loads next.
function leavesThePage(event) {
    const xhr = event?.detail?.xhr;
    if (!xhr || typeof xhr.getResponseHeader !== 'function') return false;
    return ['HX-Redirect', 'HX-Location', 'HX-Refresh'].some((name) => !!xhr.getResponseHeader(name));
}

/**
 * Page-level Magento messages. Magento_Theme's MessagePlugin moves session
 * messages (login errors, "Thanks for contacting us", "reCAPTCHA
 * verification failed", ...) into the `mage-messages` cookie so cached pages
 * can still show them. This element reads the cookie, appends one box per
 * message after the ones the server printed, deletes the cookie so the
 * messages show once, and scrolls itself into view when it added any.
 *
 * The cookie can arrive after the page: a cached page carries none, and a
 * message waiting in the session (a form post refused before dispatch, for
 * example by the reCAPTCHA check) only reaches the browser with the first
 * response PHP renders, usually the header state request. The cookie is
 * therefore read again each time an htmx request finishes, except after a
 * response that sends the browser to another page (`HX-Redirect`,
 * `HX-Location`, `HX-Refresh`): its messages belong to the next page.
 *
 * The cookie is readable and writable by any script and by sibling
 * subdomains, so its text is untrusted: it is rebuilt from core's message
 * allowlist (div span b strong i em u a[href]) before it is inserted.
 *
 * The boxes carry no live region role: a region that enters the page
 * together with its text is often silent. Their text is announced once
 * through the page's announcer regions (`lib/announce.js`), the messages
 * that arrive together as one announcement, assertive when one of them is
 * an error. That holds across elements: two `<hyperion-messages>` of one
 * page that announce in the same frame are joined in that order.
 *
 * Light DOM contract: the server prints the messages it holds as
 * `<div data-tone="...">` children; the element appends its own in the same
 * shape (`data-tone` is `success`, `error`, `warning` or `notice`) and
 * announces both. A printed child that has a `role` or `aria-live` of its
 * own is left to the browser.
 *
 * @summary Shows the Magento page messages of the `mage-messages` cookie.
 *
 * @example
 * <hyperion-messages class="block container mx-auto px-4 empty:hidden" data-hyperion-messages></hyperion-messages>
 */
export class HyperionMessages extends LitElement {
    createRenderRoot() {
        return this;
    }

    render() {
        return nothing;
    }

    connectedCallback() {
        super.connectedCallback();
        this._onRequestFinished = (event) => {
            if (leavesThePage(event)) return;
            this._renderCookieMessages();
        };
        document.addEventListener('htmx:afterRequest', this._onRequestFinished);
        // The messages the server printed: once, not again when the element is moved.
        const printed = this._announcedPrinted ? [] : [...this.querySelectorAll(':scope > [data-tone]:not([role], [aria-live])')];
        this._announcedPrinted = true;
        this._renderCookieMessages(printed);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        document.removeEventListener('htmx:afterRequest', this._onRequestFinished);
    }

    /**
     * Appends the messages of the cookie to the ones already on screen and
     * deletes the cookie, so a second read (this element after a later
     * request, or another element on the page) finds nothing to repeat.
     *
     * @param {Element[]} [printed] boxes already on screen that nobody announced yet
     */
    _renderCookieMessages(printed = []) {
        const messages = readCookieMessages();
        if (messages.length > 0) clearCookie();
        const added = [];
        for (const message of messages) {
            if (!message || typeof message.text !== 'string') continue;
            const html = sanitizeMessageHtml(message.text);
            if (html.trim() === '') continue;
            const tone = typeof message.type === 'string' && TONE_CLASSES[message.type] ? message.type : 'notice';
            const box = document.createElement('div');
            box.setAttribute('data-tone', tone);
            box.className = `my-3 rounded-lg border px-4 py-3 text-sm ${TONE_CLASSES[tone]}`;
            box.innerHTML = html;
            this.appendChild(box);
            added.push(box);
        }
        if (added.length > 0) {
            this.scrollIntoView({ block: 'nearest' });
        }
        const spoken = [...printed, ...added];
        if (spoken.length === 0) return;
        announceMessages(spoken);
    }
}
