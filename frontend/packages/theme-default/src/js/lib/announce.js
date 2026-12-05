// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Status messages for assistive technology through two live regions that
 * stay in the page: `#hyperion-announce-polite` (`role="status"`) and
 * `#hyperion-announce-assertive` (`role="alert"`), both `aria-atomic`,
 * visually hidden, printed by `Magento_Theme::html/notifications.phtml`.
 *
 * Screen readers announce a change of the text inside a region they already
 * track; a region inserted, replaced or shown together with its text is
 * often silent. So the regions are never replaced and only their text
 * changes: `announce()` empties both regions, then writes the text into one
 * on the next animation frame (the same sentence twice is announced twice).
 *
 * A page that lacks the regions (a template override that dropped them)
 * gets them at the end of the body, with inline visually hidden styles
 * because the `sr-only` utility may not be in its stylesheet.
 *
 * An open modal `<dialog>` makes everything outside it inert, these regions
 * included: before a write the pair moves into the topmost modal dialog and
 * goes back when that dialog closes (or into the modal then on top). A
 * comment marks its place while it is away. The page's toast follows a modal
 * the same way and calls `syncAnnouncers()` when it moves, so the two always
 * sit in the same dialog. Every move empties the regions, so a moved region
 * never carries old text into its new place.
 */

const POLITE_ID = 'hyperion-announce-polite';
const ASSERTIVE_ID = 'hyperion-announce-assertive';
const MARKER_TEXT = ' hyperion-announce ';
const HIDDEN_STYLE = 'position:absolute;width:1px;height:1px;padding:0;margin:-1px;'
    + 'overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0';

// Region -> the animation frame that writes its next text.
const frames = new WeakMap();
// Document -> the comment that marks the place the pair left while it is
// inside a modal dialog.
const homes = new WeakMap();
// The modal dialogs the pair entered, each with its close listener.
const watched = new WeakSet();

/**
 * The topmost open modal dialog of a document, or null: among the open
 * modals that hold no other open modal, the one that holds the focus, else
 * the last in tree order. Everything outside the topmost modal is inert and
 * showModal() moves the focus into the dialog it opens, so the focus tells
 * sibling modals apart; a nested modal is always above the one that holds it.
 *
 * @param {Document} doc
 * @returns {HTMLDialogElement | null}
 */
export function topModal(doc) {
    let open;
    try {
        open = [...doc.querySelectorAll('dialog[open]')].filter((dialog) => dialog.matches(':modal'));
    } catch (_error) {
        return null;
    }
    const leaves = open.filter((dialog) => !open.some((other) => other !== dialog && dialog.contains(other)));
    const active = doc.activeElement;
    return leaves.find((dialog) => active && dialog.contains(active)) ?? leaves.at(-1) ?? null;
}

function createRegion(doc, id, assertive) {
    const region = doc.createElement('div');
    region.id = id;
    region.setAttribute('role', assertive ? 'alert' : 'status');
    region.setAttribute('aria-live', assertive ? 'assertive' : 'polite');
    region.setAttribute('aria-atomic', 'true');
    region.className = 'sr-only';
    region.style.cssText = HIDDEN_STYLE;
    return region;
}

/** The pair of a document, created at the end of the body when missing. */
function regionsOf(doc) {
    let polite = doc.getElementById(POLITE_ID);
    let assertive = doc.getElementById(ASSERTIVE_ID);
    if (polite && assertive) return { polite, assertive };
    if (!doc.body) return null;
    if (!polite) {
        polite = createRegion(doc, POLITE_ID, false);
        if (assertive) assertive.before(polite);
        else doc.body.append(polite);
    }
    if (!assertive) {
        assertive = createRegion(doc, ASSERTIVE_ID, true);
        polite.after(assertive);
    }
    return { polite, assertive };
}

function cancelWrite(region) {
    const frame = frames.get(region);
    if (frame === undefined) return;
    frames.delete(region);
    (region.ownerDocument.defaultView ?? window).cancelAnimationFrame(frame);
}

function onDialogClose(event) {
    syncAnnouncers(event.currentTarget.ownerDocument);
}

/** The home marker of a document while it is in the document, or null. */
function homeOf(doc) {
    const marker = homes.get(doc);
    if (marker?.isConnected) return marker;
    homes.delete(doc);
    return null;
}

/**
 * Puts the pair where it can speak: inside the topmost open modal dialog
 * while there is one, else back at its home. Creates the pair when the page
 * has none. Returns the pair, or null without a body.
 *
 * @param {Document} [doc]
 * @returns {{ polite: HTMLElement, assertive: HTMLElement } | null}
 */
export function syncAnnouncers(doc = document) {
    const regions = regionsOf(doc);
    if (!regions) return null;
    const { polite, assertive } = regions;
    const modal = topModal(doc);
    if (modal) {
        if (polite.parentNode === modal && assertive.parentNode === modal) return regions;
        if (!homeOf(doc)) {
            const marker = doc.createComment(MARKER_TEXT);
            // A pair inside a dialog (its home was swapped away) keeps a home
            // at the end of the body.
            if (polite.closest('dialog')) doc.body.append(marker);
            else polite.before(marker);
            homes.set(doc, marker);
        }
        if (!watched.has(modal)) {
            watched.add(modal);
            modal.addEventListener('close', onDialogClose);
        }
        polite.textContent = '';
        assertive.textContent = '';
        modal.append(polite, assertive);
        return regions;
    }
    if (!homes.has(doc)) return regions;
    // Back from a dialog: to the marker, or to the end of the body when the
    // marker was swapped away.
    const marker = homeOf(doc);
    homes.delete(doc);
    // A write still waiting spoke for the dialog that closed: it is dropped,
    // not written at home a frame later.
    cancelWrite(polite);
    cancelWrite(assertive);
    polite.textContent = '';
    assertive.textContent = '';
    if (marker) marker.replaceWith(polite, assertive);
    else doc.body.append(polite, assertive);
    return regions;
}

/**
 * Announce `text` through the polite region, or the assertive one. The other
 * region is emptied too (and its waiting write dropped): an error replaced
 * by a success must not leave the error sentence for a reader who browses
 * to it. An empty or blank text only empties the regions.
 *
 * @param {string} text
 * @param {{ assertive?: boolean }} [options]
 */
export function announce(text, { assertive = false } = {}) {
    const doc = document;
    const regions = syncAnnouncers(doc);
    if (!regions) return;
    const region = assertive ? regions.assertive : regions.polite;
    const other = assertive ? regions.polite : regions.assertive;
    const message = String(text ?? '').replace(/\s+/g, ' ').trim();
    cancelWrite(other);
    other.textContent = '';
    cancelWrite(region);
    region.textContent = '';
    if (message === '') return;
    const view = doc.defaultView ?? window;
    frames.set(region, view.requestAnimationFrame(() => {
        frames.delete(region);
        region.textContent = message;
    }));
}

/** Empty both regions and drop the writes still waiting for their frame. */
export function clearAnnouncements(doc = document) {
    for (const id of [POLITE_ID, ASSERTIVE_ID]) {
        const region = doc.getElementById(id);
        if (!region) continue;
        cancelWrite(region);
        region.textContent = '';
    }
}
