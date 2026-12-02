// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The size guide of the product page.
//
// `Magento_Catalog::product/view/swatches.phtml` prints a button
// `[data-hyperion-size-guide="<fragment URL>"]` and a native
// `<dialog data-hyperion-size-guide-dialog>` (named by the button's
// `aria-controls`) with an empty `[data-hyperion-size-guide-body]` (the
// scrolling region, a tab stop) and a `[data-hyperion-size-guide-status]`
// line. A click on the button opens the dialog as a modal and, on the first
// open, fetches the guide from the public fragment `hyperion/block/sizeguide`
// into the body.
// The fragment is the store's own CMS block; it is parsed into an inert
// document and moved in without its scripts or inline handlers. The close
// button, Escape and a click on the backdrop close the dialog; the focus goes
// back to the button. The enter and exit motion of `dialog` lives in the
// theme stylesheet.

import { lockBodyScroll, unlockBodyScroll, dismissAllNotifications } from './scroll-lock.js';

const TRIGGER = '[data-hyperion-size-guide]';
const installed = new WeakSet();
// The clicks dispatched while the listener existed, and the clicks a call
// already performed: none of them is performed by a call.
const seen = new WeakSet();

function dialogOf(trigger, doc) {
    const id = trigger.getAttribute('aria-controls');
    const dialog = (id && doc.getElementById(id)) || doc.querySelector('[data-hyperion-size-guide-dialog]');
    return dialog && typeof dialog.showModal === 'function' ? dialog : null;
}

// The fragment's nodes without anything that would run code.
function inertNodes(html, doc) {
    const parsed = new DOMParser().parseFromString(String(html), 'text/html');
    parsed.querySelectorAll('script, object, embed, base, meta, link').forEach((el) => el.remove());
    parsed.querySelectorAll('*').forEach((el) => {
        for (const { name, value } of Array.from(el.attributes)) {
            const lower = name.toLowerCase();
            if (lower.startsWith('on') || lower === 'srcdoc'
                || (/^(href|src|action|formaction|xlink:href)$/.test(lower) && /^\s*javascript:/i.test(value))) {
                el.removeAttribute(name);
            }
        }
    });
    // A leading <style> of PageBuilder content is parsed into the head.
    return [...parsed.head.querySelectorAll('style'), ...parsed.body.childNodes].map((node) => doc.adoptNode(node));
}

async function load(dialog, url, doc) {
    const body = dialog.querySelector('[data-hyperion-size-guide-body]');
    if (!body || !url || dialog.dataset.loaded === 'true' || dialog.dataset.loaded === 'loading') return;
    // One status line outside the body announces the loading; the body itself
    // is no live region (it receives the whole guide).
    const status = dialog.querySelector('[data-hyperion-size-guide-status]');
    const loading = dialog.dataset.loadingLabel || '';
    dialog.dataset.loaded = 'loading';
    body.setAttribute('aria-busy', 'true');
    body.textContent = loading;
    if (status) status.textContent = loading;
    let failed = false;
    try {
        const response = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'text/html' } });
        if (!response.ok) throw new Error(`size guide answered ${response.status}`);
        body.replaceChildren(...inertNodes(await response.text(), doc));
        dialog.dataset.loaded = 'true';
    } catch (error) {
        console.error('[hyperion] the size guide could not be loaded', error);
        failed = true;
        delete dialog.dataset.loaded;
    } finally {
        if (status) status.textContent = '';
        body.removeAttribute('aria-busy');
    }
    if (failed) {
        // Written after aria-busy is gone: a busy subtree would hold the alert back.
        const alert = doc.createElement('p');
        alert.setAttribute('role', 'alert');
        alert.textContent = dialog.dataset.errorLabel || '';
        body.replaceChildren(alert);
        return;
    }
    // Components and PageBuilder content inside the guide are loaded like those of a swap.
    doc.dispatchEvent(new CustomEvent('hyperion:rendered', { bubbles: true, composed: true, detail: { root: body } }));
}

function open(trigger, doc) {
    const dialog = dialogOf(trigger, doc);
    if (!dialog || dialog.open) return;
    dismissAllNotifications(doc);
    lockBodyScroll();
    dialog.addEventListener('close', () => {
        unlockBodyScroll();
        if (trigger.isConnected) trigger.focus({ preventScroll: true });
    }, { once: true });
    dialog.showModal();
    dialog.querySelector('[data-hyperion-size-guide-close]')?.focus();
    load(dialog, trigger.getAttribute('data-hyperion-size-guide'), doc);
}

function onClick(event, doc) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const trigger = target.closest(TRIGGER);
    if (trigger) {
        event.preventDefault?.();
        open(trigger, doc);
        return;
    }
    const dialog = target.closest('[data-hyperion-size-guide-dialog]');
    // A click on the dialog element itself is a click on its backdrop.
    if (dialog?.open && (target === dialog || target.closest('[data-hyperion-size-guide-close]'))) {
        dialog.close();
    }
}

/**
 * Wires the size guide buttons of a document (one delegated listener, also
 * for a button that arrives later). Safe to call more than once: the
 * listener is added once per document.
 *
 * `event` is the event that made the loader request this module, or a click
 * that came while it was loading (passed on a later call). A click on a size
 * guide button that the listener of this module did not handle (it was
 * dispatched before the listener existed) opens the dialog now. Every click
 * is acted on at most once: a click dispatched after the install, and one a
 * call already performed, is recorded and ignored here. Any other event is
 * ignored.
 *
 * @param {Document} [doc]
 * @param {Event} [event]
 */
export function installSizeGuide(doc = document, event = undefined) {
    if (!installed.has(doc)) {
        installed.add(doc);
        // Every click dispatched from now on reaches the document in the
        // capture phase, also one whose propagation a control stops later.
        doc.addEventListener('click', (click) => seen.add(click), true);
        doc.addEventListener('click', (click) => onClick(click, doc));
    }
    if (event?.type !== 'click' || seen.has(event)) return;
    if (event.target instanceof Element && event.target.closest(TRIGGER)) {
        seen.add(event);
        onClick(event, doc);
    }
}
