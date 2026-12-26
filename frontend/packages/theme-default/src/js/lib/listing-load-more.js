// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Keyboard focus for the infinite loading of the listings.
//
// The "Load more" link appends the next page's tiles and is itself replaced
// out of band by the next link (or by the final status line). A pointer user
// notices nothing; a keyboard user who activated the link would lose the
// focus to the body. When the request was started by the focused link, the
// focus moves to the new link, or to the status line once every page is on
// the page. Requests started by the viewport (automatic mode) leave the
// focus alone. Delegated on the document: the listing may be swapped later.
//
// The cap of the automatic mode. A Load more answer is cached by its URL and
// cannot know where the grid starts (a listing opened at `?p=3` starts at
// page 3), so the server prints the viewport trigger on every appended page
// of the automatic mode. Before htmx inserts the new foot, the script copies
// the first page of the grid from the foot on the page to the new one and,
// once the pages loaded from it reach the cap
// (`data-hyperion-load-more-auto-pages`, 0 = no cap), leaves the next link
// with its click trigger only: the shopper continues with the button.
//
// The retry of the automatic mode. `intersect once` is spent by the first
// entry into the viewport, also when the request then fails, answers with an
// error row, or is dropped because the grid had one in flight that failed. The
// link that is still on the page after such a request is armed again once it
// has left the viewport, without `once`: every new entry asks once, and a link
// that stays in view never asks by itself, so a server that keeps failing is
// not asked in a loop.

const FOOT_ID = 'hyperion-load-more';
const CONTAINER = '[data-hyperion-load-more]';
const BUTTON = '[data-hyperion-load-more-button]';
const STATUS = '[data-hyperion-load-more-status]';
const AUTO_PAGES = 'data-hyperion-load-more-auto-pages';
const FIRST = 'data-hyperion-load-more-first';
const PAGE = 'data-hyperion-load-more-page';
const MODE = 'data-hyperion-load-more-mode';
const GRID = '[data-hyperion-product-grid]';
const TILES = '[data-hyperion-tiles]';
const ERROR_ROW = '[data-hyperion-listing-error]';
const ONCE = 'intersect once';

export function installLoadMoreFocus(root = document) {
    let restore = false;

    const onBeforeRequest = (event) => {
        const elt = event.detail?.elt;
        restore = !!(elt && elt.matches?.(BUTTON) && root.activeElement === elt);
    };

    const onAfterSettle = () => {
        if (!restore) return;
        restore = false;
        const container = root.querySelector(CONTAINER);
        const target = container?.querySelector(BUTTON) || container?.querySelector(STATUS);
        target?.focus({ preventScroll: true });
    };

    root.addEventListener('htmx:beforeRequest', onBeforeRequest);
    root.addEventListener('htmx:afterSettle', onAfterSettle);

    return () => {
        root.removeEventListener('htmx:beforeRequest', onBeforeRequest);
        root.removeEventListener('htmx:afterSettle', onAfterSettle);
    };
}

const pageNumber = (element, name) => {
    const value = Number.parseInt(element?.getAttribute(name) ?? '', 10);
    return Number.isFinite(value) ? value : null;
};

/**
 * Apply the cap of the automatic mode to the feet that Load more answers
 * bring in out of band. Returns the uninstall function.
 *
 * @param {Document} root
 */
export function installLoadMoreCap(root = document) {
    const onOobBeforeSwap = (event) => {
        const detail = event.detail;
        const current = detail?.target;
        if (!(current instanceof Element) || current.id !== FOOT_ID) return;
        const fragment = detail.fragment;
        const foot = fragment?.querySelector?.(`#${FOOT_ID}`) ?? (fragment instanceof Element ? fragment : null);
        if (!foot) return;
        const first = pageNumber(foot, FIRST) ?? pageNumber(current, FIRST);
        if (first === null) return;
        foot.setAttribute(FIRST, String(first));
        const cap = pageNumber(foot, AUTO_PAGES);
        const page = pageNumber(foot, PAGE);
        // The pages loaded so far, the one of this answer included: within
        // the cap the next one may still load by itself.
        if (cap === null || cap <= 0 || page === null || page - first + 1 <= cap) return;
        const link = foot.querySelector(BUTTON);
        const trigger = link?.getAttribute('hx-trigger');
        if (!link || !trigger) return;
        const kept = trigger.split(',').map((part) => part.trim()).filter((part) => part !== '' && !part.startsWith('intersect'));
        link.setAttribute('hx-trigger', kept.length > 0 ? kept.join(', ') : 'click');
        foot.setAttribute(MODE, 'button');
    };

    root.addEventListener('htmx:oobBeforeSwap', onOobBeforeSwap);
    return () => root.removeEventListener('htmx:oobBeforeSwap', onOobBeforeSwap);
}

/**
 * Arm the automatic mode again after a request that did not bring the next
 * page. Returns the uninstall function.
 *
 * @param {Document} root
 */
export function installLoadMoreRetry(root = document) {
    // The link that asked last: `htmx:trigger` comes before the queue of the
    // grid may drop its request.
    let asked = null;
    let observer = null;

    const rearm = (link) => {
        if (typeof IntersectionObserver !== 'function') return;
        observer?.disconnect();
        observer = new IntersectionObserver((entries) => {
            const away = !entries[entries.length - 1].isIntersecting;
            if (link.isConnected && !away) return;
            observer.disconnect();
            if (!link.isConnected) return;
            link.setAttribute('hx-trigger', link.getAttribute('hx-trigger').replace(ONCE, 'intersect'));
            window.htmx?.process(link);
        });
        observer.observe(link);
    };

    const onTrigger = (event) => {
        if (event.target.matches?.(BUTTON)) asked = event.target;
    };

    const onAfterRequest = (event) => {
        // The link of an answer that replaced it is off the page: the event names what is left around it, the
        // request still names the link.
        const { elt, target } = event.detail?.requestConfig ?? {};
        // The requests of the listing answer into the grid or its tiles.
        if (!target?.matches(`${GRID}, ${TILES}`)) return;
        const own = elt?.matches(BUTTON) === true;
        if (own) {
            // The row of an earlier failure goes with the next answer; the row of this one is the last child.
            for (const row of target.querySelectorAll(ERROR_ROW)) if (row !== target.lastElementChild) row.remove();
        }
        const link = asked ?? (own ? elt : null);
        asked = null;
        // An answer that brought a page replaced the link.
        if (link?.isConnected && link.getAttribute('hx-trigger')?.includes(ONCE)) rearm(link);
    };

    root.addEventListener('htmx:trigger', onTrigger);
    root.addEventListener('htmx:afterRequest', onAfterRequest);
    return () => {
        observer?.disconnect();
        root.removeEventListener('htmx:trigger', onTrigger);
        root.removeEventListener('htmx:afterRequest', onAfterRequest);
    };
}
