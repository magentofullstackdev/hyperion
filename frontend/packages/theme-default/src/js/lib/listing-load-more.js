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

const FOOT_ID = 'hyperion-load-more';
const CONTAINER = '[data-hyperion-load-more]';
const BUTTON = '[data-hyperion-load-more-button]';
const STATUS = '[data-hyperion-load-more-status]';
const AUTO_PAGES = 'data-hyperion-load-more-auto-pages';
const FIRST = 'data-hyperion-load-more-first';
const PAGE = 'data-hyperion-load-more-page';
const MODE = 'data-hyperion-load-more-mode';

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
