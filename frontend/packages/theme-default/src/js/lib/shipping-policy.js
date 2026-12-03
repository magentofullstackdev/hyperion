// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The shipping policy dialog of the cart estimator in browsers without
// Invoker Commands. The estimator opens a native `<dialog>` with
// `commandfor` / `command="show-modal"` on the opener and `command="close"`
// on the close button; a browser that does not know the `command` attribute
// does nothing on those buttons. There, one delegated click listener on the
// document (the estimator comes and goes with the swaps of the cart) calls
// `showModal()` / `close()` on the dialog the button names. Where the feature
// exists nothing is installed, so a click never acts twice.
//
// Focus. `showModal()` moves the focus into the dialog, and Escape closes a
// modal dialog by itself. When the dialog closes and the focus was left on
// the body or inside the dialog, the opener takes it back, without
// scrolling, provided it is still in the document.

const OPEN = '[data-hyperion-shipping-policy-open]';
const CLOSE = '[data-hyperion-shipping-policy-close]';

const installed = new WeakSet();

/** Whether the browser runs Invoker Commands on its own. */
export function hasInvokerCommands(doc = document) {
    const Button = doc.defaultView?.HTMLButtonElement ?? globalThis.HTMLButtonElement;
    return typeof Button === 'function' && 'command' in Button.prototype;
}

/** The dialog a button names with `commandfor`, null when it names none. */
function dialogOf(button) {
    const id = button.getAttribute('commandfor') ?? '';
    const target = id === '' ? null : button.ownerDocument.getElementById(id);
    return target?.tagName === 'DIALOG' ? target : null;
}

function open(dialog, opener) {
    if (dialog.open) return;
    dialog.showModal();
    dialog.addEventListener('close', () => {
        const doc = dialog.ownerDocument;
        const active = doc.activeElement;
        if (!opener.isConnected) return;
        if (!active || active === doc.body || dialog.contains(active)) opener.focus({ preventScroll: true });
    }, { once: true });
}

/**
 * Install the fallback on a document when the browser lacks Invoker
 * Commands; once per document, nothing where the feature exists.
 *
 * @param {Document} doc
 */
export function installShippingPolicy(doc = document) {
    if (installed.has(doc) || hasInvokerCommands(doc)) return;
    installed.add(doc);
    doc.addEventListener('click', (event) => {
        const button = event.defaultPrevented ? null : event.target?.closest?.(`${OPEN}, ${CLOSE}`);
        const dialog = button ? dialogOf(button) : null;
        if (!dialog) return;
        if (button.matches(OPEN)) open(dialog, button);
        else if (dialog.open) dialog.close();
    });
}
