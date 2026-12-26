// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The requests of the cart page leave one at a time.
//
// A quantity change, a removed line, a gift message and an estimate replace
// the whole cart section; a discount code replaces its form and the totals.
// Sent side by side, the answer that arrives last wins even when the server
// wrote it first: the totals of a discount code request would hide the
// quantity changed meanwhile, a late quantity answer the discount. So a
// request that targets the section or the discount form waits until the
// answer before it is in the page.
//
// A waiting request is complete: htmx has read the form, marked its
// indicators and opened the request when the shopper acted, only the sending
// is held back. The form may leave the document in the meantime and nothing
// of what was asked is lost. When another answer replaced its target
// meanwhile, its own goes to the element of the same id now in the page.
//
// `hx-sync="this:replace"` lives on the form, and a swap brings a new form
// that knows nothing of the requests of the old one: the newer request of
// such a form also ends the older ones the old form left behind.

const TARGET_IDS = ['hyperion-cart-items', 'hyperion-coupon-form'];
const ENDINGS = ['onload', 'onerror', 'onabort', 'ontimeout'];

const queues = new WeakMap();

const replacesOlder = (elt) => /^this\s*:\s*replace$/.test(elt?.getAttribute?.('hx-sync') ?? '');

/**
 * Put the requests of the cart page in one queue. Installed once per
 * document; the returned function removes it.
 *
 * @param {Document} [root]
 * @returns {() => void}
 */
export function installCartQueue(root = document) {
    if (queues.has(root)) return () => {};
    // The request under way first, then the ones that wait for it.
    const queue = [];
    queues.set(root, queue);

    const next = () => {
        const entry = queue[0];
        if (!entry || entry.sent || !entry.send) return;
        entry.sent = true;
        entry.send();
    };

    const ended = (entry) => {
        const index = queue.indexOf(entry);
        if (index === -1) return;
        queue.splice(index, 1);
        for (const { info } of queue) {
            if (!info.target.isConnected) info.target = root.getElementById(info.target.id) ?? info.target;
        }
        next();
    };

    const onBeforeSend = (event) => {
        const info = event.detail;
        const { xhr, target, requestConfig } = info ?? {};
        if (!xhr || !TARGET_IDS.includes(target?.id)) return;
        const elt = requestConfig?.elt;
        const entry = { info, sent: false, send: null };
        if (replacesOlder(elt)) {
            queue
                .filter(({ info: older }) => older.requestConfig.elt !== elt && older.requestConfig.path === requestConfig.path)
                .forEach(({ info: older }) => older.xhr.abort());
        }
        queue.push(entry);

        // htmx sets its handlers on the request before this event: the swap
        // of an answer is done when they return.
        for (const name of ENDINGS) {
            const handler = xhr[name];
            xhr[name] = function onEnding(...args) {
                try {
                    return handler?.apply(this, args);
                } finally {
                    ended(entry);
                }
            };
        }
        const { send, abort } = xhr;
        xhr.send = (body) => {
            entry.send = () => send.call(xhr, body);
            next();
        };
        // A browser reports nothing for a request that never left.
        xhr.abort = () => {
            if (entry.sent) abort.call(xhr);
            else xhr.onabort();
        };
    };

    root.addEventListener('htmx:beforeSend', onBeforeSend);
    return () => {
        root.removeEventListener('htmx:beforeSend', onBeforeSend);
        queues.delete(root);
    };
}
