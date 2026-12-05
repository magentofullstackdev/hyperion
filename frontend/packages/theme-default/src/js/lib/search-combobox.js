// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The header search as a combobox over the suggestions listbox.
//
// `#header-search-input` (Magento_Theme::html/header.phtml) carries
// role="combobox" and requests `hyperion/search/suggest` itself through
// htmx; the answer (HyperionSearch::suggest.phtml) is a listbox whose
// entries are `role="option"` elements with ids, out of the Tab sequence;
// the Add to Cart controls of the cards follow the listbox in the swap target
// and are the stops Tab reaches after the field. This module adds:
//   - the keyboard model: ArrowDown / ArrowUp move `aria-activedescendant`
//     over the visible options (painted through `data-active`), Home / End
//     jump to the first / last one while an option is active (the caret
//     keys of the field otherwise), Enter follows the active option or
//     submits the form when none is active, Escape closes the panel and
//     gives the focus back to the toggle that opened it (the header toggle
//     when the panel opened otherwise);
//   - the request discipline: a query of fewer than two characters is never
//     sent, an answer already received on this page is shown again without
//     a request, and the requests of one page stay under a budget well below
//     the server's rate limit;
//   - the instant panel: with an empty query the panel shows the recent
//     searches and the recently viewed products of the browser, plus the
//     popular terms and top categories of `suggest?q=` (requested once per
//     page, a skeleton holds the place meanwhile);
//   - the phone sheet: below lg the open panel covers the screen, the body
//     scroll is locked and the page behind it is inert;
//   - the keyboard leaving the search: from lg, a focus move from the field,
//     its form or the panel to another element of the page closes the panel,
//     so the controls the focus reaches are not hidden under it;
//   - the close button of the sheet, the outside click, the status line that
//     announces the number of suggestions after each answer, the
//     `aria-expanded` states of the toggles and the field, and the field's
//     `aria-controls`, which names the listbox while the swap container
//     (`[data-hyperion-search-suggestions]`) holds one and is absent otherwise.
//
// The panel is opened by the entry (the toggle click and the keyboard
// shortcut flip its `hidden` attribute); this module follows the attribute,
// so it also picks up a panel that opened before the module arrived. The
// module is loaded on the first intent towards the search; when that intent
// was a click on the toggle or on the sheet's close button, the click has no
// handler of this module yet, so the install performs its action once.

import { initSearchHistory, hydrateRecentSearches, normalizeTerm, MIN_LENGTH } from './search-history.js';
import { VIEWED_KEY, currentProductMeta, getHistory } from './product-history.js';
import { lockBodyScroll, unlockBodyScroll, setPageInert, dismissAllNotifications } from './scroll-lock.js';
import { ensureFormKey } from './form-key.js';

export const PANEL_SELECTOR = '[data-hyperion-search-panel]';
export const TOGGLE_SELECTOR = '[data-hyperion-search-toggle]';
export const INPUT_SELECTOR = 'input[role="combobox"]';
export const SUGGESTIONS_SELECTOR = '[data-hyperion-search-suggestions]';
export const LISTBOX_SELECTOR = '[role="listbox"][id]';
// The container of a header that does not print the data attribute (a child
// theme's own header template): the element its field names in
// `aria-controls`, else the element with this id.
const LEGACY_SUGGESTIONS_ID = 'header-search-suggestions';
export const CLOSE_SELECTOR = '[data-hyperion-search-close]';
export const STATUS_SELECTOR = '[data-hyperion-search-status]';
export const OPTION_SELECTOR = '[role="option"]';
export const SHEET_QUERY = '(max-width: 1023.98px)';
export const VIEWED_LIMIT = 4;
// At most this many suggest requests in any window of WINDOW_MS: the server
// refuses the 31st in 10 s, so a fast typist never meets the limit.
export const REQUEST_BUDGET = 20;
export const WINDOW_MS = 10000;
export const ANSWER_LIMIT = 12;
export const ANSWER_TTL_MS = 300000;

const ACTIVE = 'data-active';
const SKELETON_ROW = 'h-7 rounded-full bg-surface-raised motion-safe:animate-pulse';
const VIEWED_ACTIVE = ['data-[active]:text-primary', 'data-[active]:outline', 'data-[active]:outline-2', 'data-[active]:outline-offset-2', 'data-[active]:outline-primary'];

// Document -> the replay of a later call (see installSearchCombobox).
const installed = new WeakMap();
// The clicks dispatched while the listeners existed, and the clicks a call
// already performed: none of them is performed by a call.
const seen = new WeakSet();

/**
 * Wire the header search of a document. The wiring happens once per
 * document; a later call only performs the click it carries (one that came
 * while the module was loading) when it is a click on the close button that
 * the listeners of this module did not see. A click dispatched after the
 * install, or one a call already performed, is never performed again.
 * @param {Document} doc
 * @param {Event} [intent] the event that requested the module: a click on the
 *     toggle opens the panel (when the entry's opener has not) and focuses
 *     the field, a click on the close button closes the panel
 */
export function installSearchCombobox(doc = document, intent = undefined) {
    const replay = installed.get(doc);
    if (replay) {
        if (intent?.type === 'click' && !seen.has(intent)) {
            seen.add(intent);
            replay(intent);
        }
        return;
    }
    installed.set(doc, () => {});
    initSearchHistory(doc);

    const panel = doc.querySelector(PANEL_SELECTOR);
    const input = panel?.querySelector(INPUT_SELECTOR);
    const list = panel?.querySelector(SUGGESTIONS_SELECTOR)
        || (input && doc.getElementById(input.getAttribute('aria-controls') || LEGACY_SUGGESTIONS_ID));
    if (!panel || !input || !list) return;
    // The header toggle, and the toggle that opened the panel (a page may
    // print one of its own): the focus goes back to the opener on close.
    const toggle = doc.querySelector(TOGGLE_SELECTOR);
    let opener = null;
    const status = panel.querySelector(STATUS_SELECTOR) || doc.querySelector(STATUS_SELECTOR);
    const view = doc.defaultView || window;
    const sheet = view.matchMedia?.(SHEET_QUERY);
    const htmx = () => view.htmx;

    const answers = new Map();
    const sent = [];
    let instant = null;
    let instantState = 'none';
    let allowInstantRequest = false;
    let retryTimer = 0;
    let sheetLocked = false;
    let viewedRun = 0;

    const isOpen = () => !panel.hidden;
    const options = () => Array.from(list.querySelectorAll(OPTION_SELECTOR)).filter((o) => !o.closest('[hidden]'));
    const activeOption = () => {
        const id = input.getAttribute('aria-activedescendant');
        return id ? doc.getElementById(id) : null;
    };

    function setActive(option) {
        list.querySelectorAll('[' + ACTIVE + ']').forEach((o) => {
            o.removeAttribute(ACTIVE);
            o.removeAttribute('aria-selected');
        });
        if (!option) {
            input.removeAttribute('aria-activedescendant');
            return;
        }
        option.setAttribute(ACTIVE, '');
        option.setAttribute('aria-selected', 'true');
        input.setAttribute('aria-activedescendant', option.id);
        option.scrollIntoView?.({ block: 'nearest' });
    }

    // The listbox is part of the swapped answer: the field controls it while
    // it is there, and names no element that is gone.
    function syncControls() {
        const listbox = list.querySelector(LISTBOX_SELECTOR);
        if (listbox) input.setAttribute('aria-controls', listbox.id);
        else input.removeAttribute('aria-controls');
    }

    // After every change of the list: no stale active option, the expanded
    // state, and the polite announcement of the count.
    function contentChanged() {
        syncControls();
        setActive(null);
        const count = options().length;
        input.setAttribute('aria-expanded', String(isOpen() && count > 0));
        if (!status) return;
        if (list.querySelector('[data-hyperion-search-skeleton]')) {
            status.textContent = '';
            return;
        }
        const empty = list.querySelector('[data-hyperion-suggest-empty]');
        const label = status.getAttribute('data-hyperion-search-status-label') || '%1';
        status.textContent = count === 0 && empty ? empty.textContent.trim() : label.replace('%1', String(count));
    }

    function snapshot() {
        const fragment = doc.createDocumentFragment();
        for (const node of list.childNodes) fragment.appendChild(node.cloneNode(true));
        fragment.querySelectorAll?.('.htmx-added, .htmx-settling').forEach((el) => el.classList.remove('htmx-added', 'htmx-settling'));
        return fragment;
    }

    // An answer received earlier on this page, shown again: the same nodes
    // htmx swapped in, cloned, with the form keys and the htmx attributes of
    // the cards wired again.
    function restore(fragment) {
        list.replaceChildren(fragment.cloneNode(true));
        ensureFormKey(list);
        htmx()?.process?.(list);
        return hydrate();
    }

    // The parts that come from the browser: recent searches, recently viewed.
    function hydrate() {
        syncControls();
        hydrateRecentSearches(list);
        return renderViewed().then(contentChanged);
    }

    function renderViewed() {
        const section = list.querySelector('[data-hyperion-suggest-viewed]');
        const target = section?.querySelector('[data-hyperion-suggest-viewed-list]');
        if (!section || !target) return Promise.resolve();
        const scope = section.getAttribute('data-hyperion-history-scope') || 'default';
        const items = getHistory(VIEWED_KEY, scope, { limit: VIEWED_LIMIT, exclude: currentProductMeta(doc)?.id || 0 });
        section.hidden = items.length === 0;
        if (items.length === 0) return Promise.resolve();
        const run = ++viewedRun;
        return Promise.all([import('lit'), import('./product-card.js')]).then(([lit, cards]) => {
            if (run !== viewedRun || !section.isConnected) return;
            const host = doc.createElement('div');
            host.setAttribute('role', 'none');
            target.replaceChildren(host);
            lit.render(items.map((item) => cards.renderProductCard(item, { mode: 'sidebar', showImage: true, canCart: false })), host);
            host.querySelectorAll('article, article > div').forEach((el) => el.setAttribute('role', 'none'));
            host.querySelectorAll('article').forEach((card, index) => {
                const name = card.querySelector('a:not([tabindex])');
                if (!name) return;
                name.id = 'hyperion-suggest-viewed-' + (index + 1);
                name.setAttribute('role', 'option');
                name.tabIndex = -1;
                name.classList.add(...VIEWED_ACTIVE);
            });
        }).catch((error) => console.error('[hyperion] recently viewed products failed to render', error));
    }

    function skeleton() {
        const box = doc.createElement('div');
        box.setAttribute('aria-hidden', 'true');
        box.setAttribute('data-hyperion-search-skeleton', '');
        box.className = 'rounded-lg border border-subtle bg-surface p-4 space-y-3 shadow-lg';
        for (const widths of [['w-20', 'w-28', 'w-16'], ['w-24', 'w-16', 'w-20'], ['w-16', 'w-24', 'w-28']]) {
            const row = doc.createElement('div');
            row.className = 'flex gap-2';
            for (const width of widths) {
                const pill = doc.createElement('span');
                pill.className = SKELETON_ROW + ' ' + width;
                row.appendChild(pill);
            }
            box.appendChild(row);
        }
        return box;
    }

    // The panel of an empty or one character query: never empty, one
    // request for the popular terms per page.
    function showInstant() {
        if (instant) {
            if (list.querySelector('[data-hyperion-suggest-instant]')) return hydrate();
            return restore(instant);
        }
        if (instantState === 'pending' || !htmx()?.ajax) return Promise.resolve();
        instantState = 'pending';
        list.replaceChildren(skeleton());
        contentChanged();
        // htmx reads the field for the parameters, so the query of this
        // request is set apart from a character typed meanwhile; the request
        // is configured in the same task, so the flag only spans this call.
        allowInstantRequest = true;
        htmx().ajax('GET', input.getAttribute('hx-get'), { source: input, target: list, swap: 'innerHTML', values: { q: '' } });
        if (allowInstantRequest) {
            // No request started: no skeleton without an answer behind it,
            // and a later open asks again.
            allowInstantRequest = false;
            instantState = 'none';
            list.querySelector('[data-hyperion-search-skeleton]')?.remove();
            contentChanged();
        }
        return Promise.resolve();
    }

    function underBudget(now) {
        while (sent.length && now - sent[0] >= WINDOW_MS) sent.shift();
        return sent.length < REQUEST_BUDGET;
    }

    function onConfigRequest(event) {
        const params = event.detail?.parameters;
        if (allowInstantRequest) {
            allowInstantRequest = false;
            if (params) params.q = '';
            sent.push(Date.now());
            return;
        }
        const query = normalizeTerm(params?.q ?? input.value);
        if (query.length < MIN_LENGTH) {
            event.preventDefault();
            queueMicrotask(showInstant);
            return;
        }
        const known = answers.get(query);
        if (known && Date.now() - known.at < ANSWER_TTL_MS) {
            event.preventDefault();
            queueMicrotask(() => restore(known.fragment));
            return;
        }
        const now = Date.now();
        if (!underBudget(now)) {
            // The last query is asked once the window has room again.
            event.preventDefault();
            view.clearTimeout(retryTimer);
            retryTimer = view.setTimeout(() => htmx()?.trigger?.(input, 'search'), WINDOW_MS - (now - sent[0]) + 10);
            return;
        }
        sent.push(now);
    }

    function requestQuery(detail) {
        const params = detail?.requestConfig?.parameters;
        return normalizeTerm(params?.q ?? '');
    }

    function onAfterSettle(event) {
        if (event.detail?.target !== list && event.target !== list) return;
        const fromInput = event.detail?.requestConfig?.elt === input;
        const query = fromInput ? requestQuery(event.detail) : null;
        if (list.querySelector('[data-hyperion-suggest-instant]')) {
            instant = snapshot();
            instantState = 'done';
        } else if (query && list.querySelector('[data-hyperion-search-suggest]')) {
            if (answers.size >= ANSWER_LIMIT) answers.delete(answers.keys().next().value);
            answers.set(query, { at: Date.now(), fragment: snapshot() });
        }
        hydrate();
    }

    // The instant request did not answer (aborted by typing, network error,
    // an error status): its skeleton goes, a later open asks again.
    function onRequestEnd(event) {
        if (event.detail?.successful === true) return;
        if (instantState === 'pending') instantState = 'none';
        list.querySelector('[data-hyperion-search-skeleton]')?.remove();
    }

    function move(option) {
        if (option) setActive(option);
    }

    function onKeydown(event) {
        if (event.isComposing) return;
        const all = options();
        const current = activeOption();
        const index = current ? all.indexOf(current) : -1;
        switch (event.key) {
        case 'ArrowDown':
            event.preventDefault();
            move(all[index + 1] || all[0]);
            break;
        case 'ArrowUp':
            event.preventDefault();
            move(index > 0 ? all[index - 1] : all[all.length - 1]);
            break;
        case 'Home':
        case 'End':
            if (!current) return;
            event.preventDefault();
            move(event.key === 'Home' ? all[0] : all[all.length - 1]);
            break;
        case 'Enter':
            if (!current || !list.contains(current)) return;
            event.preventDefault();
            current.click();
            break;
        default:
        }
    }

    function onInput() {
        if (activeOption()) setActive(null);
    }

    function close({ refocus = false } = {}) {
        if (!isOpen()) return;
        const back = opener?.isConnected ? opener : toggle;
        panel.hidden = true;
        sync();
        if (refocus) back?.focus({ preventScroll: true });
    }

    // Below lg the open panel is a sheet: scroll locked, page inert.
    function syncSheet() {
        const want = isOpen() && !!sheet?.matches;
        if (want === sheetLocked) return;
        sheetLocked = want;
        if (want) {
            dismissAllNotifications(doc);
            lockBodyScroll();
            setPageInert(true, panel);
        } else {
            setPageInert(false, panel);
            unlockBodyScroll();
        }
    }

    function sync() {
        const open = isOpen();
        for (const el of new Set([toggle, opener])) el?.setAttribute('aria-expanded', String(open));
        syncSheet();
        if (!open) {
            opener = null;
            setActive(null);
            input.setAttribute('aria-expanded', 'false');
            return;
        }
        input.setAttribute('aria-expanded', String(options().length > 0));
        if (normalizeTerm(input.value).length < MIN_LENGTH) showInstant();
        if (sheetLocked && doc.activeElement !== input) {
            view.requestAnimationFrame(() => { if (isOpen()) input.focus({ preventScroll: true }); });
        }
    }

    function onFocus() {
        if (isOpen() && normalizeTerm(input.value).length < MIN_LENGTH) showInstant();
    }

    // A click on the toggle of an open panel closes it, whatever the
    // opener of the entry did with it (read before it ran, acted on after).
    let openAtPointer = false;
    function onClickCapture(event) {
        seen.add(event);
        pressing = false;
        const hit = event.target?.closest?.(TOGGLE_SELECTOR);
        openAtPointer = isOpen() && !!hit;
        if (hit && !isOpen()) opener = hit;
    }

    function onClick(event) {
        const target = event.target;
        if (target?.closest?.(CLOSE_SELECTOR)) {
            close({ refocus: true });
            return;
        }
        if (target?.closest?.(TOGGLE_SELECTOR)) {
            if (openAtPointer && isOpen()) close();
            openAtPointer = false;
            return;
        }
        if (isOpen() && target instanceof view.Node && !panel.contains(target)) close();
    }

    function onDocumentKeydown(event) {
        if (event.key !== 'Escape' || !isOpen()) return;
        const inside = panel.contains(doc.activeElement);
        close({ refocus: inside });
    }

    // The keyboard leaving the search closes the panel, without moving the
    // focus. A pointer press is left to the click handlers (one inside keeps
    // the panel, one outside or on the toggle closes it on its click), so the
    // focus move of a press is not acted on until the press ends in a click
    // or a key is pressed. A focusout that names no element is the window
    // losing the focus, the focused element going away, or the focus entering
    // a frame: only the last one closes, once the focus settled. The sheet
    // below lg keeps its own close path (its button, Escape), with the page
    // behind it inert.
    let pressing = false;
    const inSearch = (node) => panel.contains(node) || list.contains(node) || !!input.form?.contains(node);

    function onFocusOut(event) {
        if (!isOpen() || sheetLocked || pressing || !inSearch(event.target)) return;
        const next = event.relatedTarget;
        if (next instanceof view.Node) {
            if (!inSearch(next)) close();
            return;
        }
        view.setTimeout(() => {
            const active = doc.activeElement;
            if (!isOpen() || sheetLocked || !doc.hasFocus() || !active || active === doc.body || inSearch(active)) return;
            close();
        }, 0);
    }

    input.addEventListener('keydown', onKeydown);
    input.addEventListener('input', onInput);
    input.addEventListener('focus', onFocus);
    input.addEventListener('htmx:configRequest', onConfigRequest);
    input.addEventListener('htmx:afterRequest', (event) => {
        if (requestQuery(event.detail) === '') onRequestEnd(event);
    });
    doc.body.addEventListener('htmx:afterSettle', onAfterSettle);
    doc.addEventListener('click', onClickCapture, true);
    doc.addEventListener('click', onClick);
    doc.addEventListener('keydown', onDocumentKeydown);
    for (const type of ['pointerdown', 'mousedown']) doc.addEventListener(type, () => { pressing = true; }, true);
    doc.addEventListener('keydown', () => { pressing = false; }, true);
    doc.addEventListener('focusout', onFocusOut);
    sheet?.addEventListener?.('change', syncSheet);
    if (typeof view.MutationObserver === 'function') {
        new view.MutationObserver(sync).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
        new view.MutationObserver(syncControls).observe(list, { childList: true });
    }
    syncControls();
    sync();

    // A click that came while the module was loading: the toggle was handled
    // by the entry's opener (open or closed) and is only remembered as the
    // opener, the close button of the sheet is left to perform.
    installed.set(doc, (click) => {
        const hit = click.target?.closest?.(TOGGLE_SELECTOR);
        if (hit && isOpen()) {
            opener = hit;
            hit.setAttribute('aria-expanded', 'true');
        }
        if (click.target?.closest?.(CLOSE_SELECTOR)) close({ refocus: true });
    });

    // The click that requested the module. The entry's opener already ran for
    // it (the panel is open), so the toggle never closes here: open when
    // needed, then the field.
    const target = intent?.type === 'click' && !seen.has(intent) ? intent.target : null;
    if (target) seen.add(intent);
    if (target?.closest?.(CLOSE_SELECTOR)) {
        close({ refocus: true });
    } else if (target?.closest?.(TOGGLE_SELECTOR)) {
        opener = target.closest(TOGGLE_SELECTOR);
        if (!isOpen()) panel.hidden = false;
        sync();
        input.focus({ preventScroll: true });
    }
}
