// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The one place a `hyperion-*` element is defined.
 *
 * `define(tag, cls)` registers `cls` when nobody claimed `tag` yet and records
 * the claim; `define(tag, null)` claims a tag without registering anything (a
 * child theme that removes a component; refused for `hyperion-confirm`). A
 * later definition of a claimed tag is ignored with one console warning per
 * tag. The entry exposes `define` as `window.hyperion.define` and its chunk
 * loader never requests a chunk whose tags are all claimed, so a child theme
 * that defines `hyperion-gallery` first gets its own class and the parent's
 * chunk is not downloaded.
 *
 * A script that runs before the registry pushes `[tag, cls]` pairs to
 * `window.hyperionQueue`; the queue is drained when this module loads, and
 * after that a push defines at once.
 */

/** A custom element name: lower case, starts with a letter, holds a hyphen. */
const TAG_NAME = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/;

const claims = new Map();
const warned = new Set();

/**
 * True when `tag` was claimed through `define()` or is already a defined element.
 *
 * @param {string} tag
 * @returns {boolean}
 */
export function isClaimed(tag) {
    return claims.has(tag) || (TAG_NAME.test(tag) && customElements.get(tag) !== undefined);
}

/**
 * @param {string} tag
 * @param {CustomElementConstructor|null} cls null claims the tag without defining it
 * @returns {boolean} true when this call claimed the tag
 */
export function define(tag, cls) {
    if (typeof tag !== 'string' || !TAG_NAME.test(tag)) {
        console.error(`[hyperion] not a custom element name: ${String(tag)}`);
        return false;
    }
    // `hx-confirm` and the theme's confirmations need the dialog: it can be
    // replaced, never removed.
    if (!cls && tag === 'hyperion-confirm') {
        console.warn('[hyperion] <hyperion-confirm> cannot be removed: replace it with a subclass');
        return false;
    }
    if (isClaimed(tag)) {
        if (!warned.has(tag)) {
            warned.add(tag);
            console.warn(`[hyperion] <${tag}> is already claimed: a later definition is ignored`);
        }
        return false;
    }
    claims.set(tag, cls);
    if (cls) customElements.define(tag, cls);
    return true;
}

const drain = (entries) => {
    for (const entry of entries) {
        try {
            define(...entry);
        } catch (error) {
            console.error('[hyperion] a queued definition failed', error);
        }
    }
};

const queued = window.hyperionQueue;
if (Array.isArray(queued)) drain(queued.splice(0));
window.hyperionQueue = { push: (...entries) => drain(entries) };
