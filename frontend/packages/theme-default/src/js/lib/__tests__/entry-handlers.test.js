// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The entry's own handlers: error toasts with the texts the template prints,
// the quiet header state failure, a swap another listener canceled, the
// search shortcut and the confirmed plain form.

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// The eager chunks stay out: the handlers are tested on their own.
vi.mock('../../components/hyperion-notification.js', () => ({}));
vi.mock('../../components/hyperion-dropdown.js', () => ({}));
vi.mock('../../components/hyperion-mini-cart.js', () => ({}));

const PLACEHOLDER = `<hyperion-notification id="hyperion-notification" data-hyperion-notification auto-close="0"
    data-error-generic="Generic failure."
    data-error-network="Network failure."
    data-error-status="Failed with %1."
    data-error-rate-limit="Wait %1 seconds."
    hidden></hyperion-notification>`;

const SEARCH = `<button type="button" data-hyperion-search-toggle>Search</button>
    <div data-hyperion-search-panel hidden><input type="search" name="q"></div>
    <textarea id="notes"></textarea><div id="editor" contenteditable="true"></div>`;

const fail = (type, detail) => document.body.dispatchEvent(new CustomEvent(type, { bubbles: true, detail }));
const xhr = (status, retryAfter = null) => ({ status, getResponseHeader: (name) => (name === 'Retry-After' ? retryAfter : null) });
const placeholder = () => document.getElementById('hyperion-notification');

let notices;
const onNotify = (event) => notices.push(event.detail);

beforeAll(async () => {
    document.body.innerHTML = PLACEHOLDER;
    await import('../../entry.js');
    // The header state gate arrives in a chunk of its own: wait for the same
    // module, then for the entry's callback that keeps it (a fixed delay
    // can be too short under load).
    await import('../page-lifecycle.js');
    await new Promise((resolve) => setTimeout(resolve, 0));
    document.addEventListener('hyperion:notify', onNotify);
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('entry: error toasts', () => {
    it('writes the placeholder itself while the toast component is not defined', () => {
        vi.spyOn(customElements, 'get').mockReturnValue(undefined);
        document.body.innerHTML = PLACEHOLDER;
        notices = [];
        fail('htmx:responseError', { xhr: xhr(500), elt: document.body });
        const toast = placeholder();
        expect(toast.textContent).toBe('Failed with 500.');
        expect(toast.hidden).toBe(false);
        // The toast is no live region: the page announcer speaks for it.
        expect(toast.hasAttribute('role')).toBe(false);
        expect(toast.getAttribute('data-tone')).toBe('error');
        expect(toast.getAttribute('auto-close')).toBe('8000');
        expect(notices).toEqual([]);
    });

    it('raises hyperion:notify once the component is defined, with the phrases read at start', () => {
        vi.spyOn(customElements, 'get').mockImplementation((name) => (name === 'hyperion-notification' ? class extends HTMLElement {} : undefined));
        // An answer swapped in a toast without the attributes.
        document.body.innerHTML = '<hyperion-notification id="hyperion-notification" data-hyperion-notification hidden></hyperion-notification>';
        notices = [];
        fail('htmx:responseError', { xhr: xhr(503), elt: document.body });
        fail('htmx:sendError', { elt: document.body });
        fail('htmx:timeout', { elt: document.body });
        expect(notices).toEqual([
            { tone: 'error', text: 'Failed with 503.' },
            { tone: 'error', text: 'Network failure.' },
            { tone: 'error', text: 'Network failure.' },
        ]);
        expect(placeholder().hidden).toBe(true);
    });

    it('names the wait of a 429 from Retry-After, and falls back to the status text without it', () => {
        vi.spyOn(customElements, 'get').mockReturnValue(class extends HTMLElement {});
        notices = [];
        fail('htmx:responseError', { xhr: xhr(429, '30'), elt: document.body });
        fail('htmx:responseError', { xhr: xhr(429), elt: document.body });
        expect(notices.map((notice) => notice.text)).toEqual(['Wait 30 seconds.', 'Failed with 429.']);
    });

    it('shows nothing for a failed header state request and asks it once more after two seconds', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<span hidden hx-get="/hyperion/header/state" hx-trigger="hyperion:header-state" hx-swap="none"></span>';
        document.cookie = 'hyperion_state=1; path=/';
        const trigger = vi.fn();
        window.htmx = { trigger };
        vi.spyOn(customElements, 'get').mockReturnValue(class extends HTMLElement {});
        notices = [];
        const span = document.querySelector('span');
        fail('htmx:responseError', { xhr: xhr(500), elt: span, pathInfo: { requestPath: '/hyperion/header/state' } });
        fail('htmx:sendError', { elt: span });
        expect(notices).toEqual([]);
        vi.advanceTimersByTime(2000);
        expect(trigger).toHaveBeenCalledTimes(1);
        expect(trigger).toHaveBeenCalledWith(span, 'hyperion:header-state');
        document.cookie = 'hyperion_state=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
        delete window.htmx;
    });
});

// The whole path with htmx and the dialog: components/__tests__/hyperion-quick-add-swap.test.js.
describe('entry: a swap claimed by a component', () => {
    const REFUSAL = '<div id="hyperion-notification" data-hyperion-notification data-tone="error"><p>Not available</p></div>';
    // What htmx dispatches on the swap target before it swaps an answer.
    const beforeSwap = (form, status, body = '') => {
        const event = new CustomEvent('htmx:beforeSwap', {
            bubbles: true,
            cancelable: true,
            detail: { xhr: { ...xhr(status), responseText: body }, requestConfig: { elt: form }, shouldSwap: status < 400, isError: status >= 400 },
        });
        placeholder().dispatchEvent(event);
        return event;
    };

    it('leaves a swap another listener canceled alone', () => {
        vi.spyOn(customElements, 'get').mockReturnValue(class extends HTMLElement {});
        document.body.innerHTML = PLACEHOLDER;
        notices = [];
        const cancel = (event) => event.preventDefault();
        document.addEventListener('htmx:beforeSwap', cancel, true);
        try {
            const page = beforeSwap(document.body, 200, '<!doctype html><html><body></body></html>');
            expect(page.detail.shouldSwap).toBe(true);
            const refusal = beforeSwap(document.body, 422, REFUSAL);
            expect(refusal.detail.shouldSwap).toBe(false);
        } finally {
            document.removeEventListener('htmx:beforeSwap', cancel, true);
        }
        expect(notices).toEqual([]);
    });

    it('keeps the answer a component rewrote for a 422 and only sets the same two flags', () => {
        vi.spyOn(customElements, 'get').mockReturnValue(class extends HTMLElement {});
        document.body.innerHTML = PLACEHOLDER;
        notices = [];
        const rewrite = (event) => {
            Object.assign(event.detail, { serverResponse: '<span id="count" hx-swap-oob="true">2</span>', swapOverride: 'none', shouldSwap: true, isError: false });
        };
        document.addEventListener('htmx:beforeSwap', rewrite, true);
        try {
            const refusal = beforeSwap(document.body, 422, REFUSAL);
            expect(refusal.defaultPrevented).toBe(false);
            expect(refusal.detail).toMatchObject({ serverResponse: '<span id="count" hx-swap-oob="true">2</span>', swapOverride: 'none', shouldSwap: true, isError: false });
        } finally {
            document.removeEventListener('htmx:beforeSwap', rewrite, true);
        }
        expect(notices).toEqual([]);
    });
});

describe('entry: search shortcut', () => {
    const keydown = (target) => target.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));

    it('opens the panel from the page and leaves fields and editors alone', () => {
        document.body.innerHTML = SEARCH;
        const panel = document.querySelector('[data-hyperion-search-panel]');
        for (const id of ['notes', 'editor']) {
            keydown(document.getElementById(id));
            expect(panel.hidden).toBe(true);
        }
        keydown(document.querySelector('input[name="q"]'));
        expect(panel.hidden).toBe(true);
        keydown(document.body);
        expect(panel.hidden).toBe(false);
    });

    it('opens the panel from the toggle', () => {
        document.body.innerHTML = SEARCH;
        document.querySelector('[data-hyperion-search-toggle]').click();
        expect(document.querySelector('[data-hyperion-search-panel]').hidden).toBe(false);
    });

    it('focuses the field before the next key arrives', () => {
        document.body.innerHTML = SEARCH;
        const field = document.querySelector('input[name="q"]');
        document.querySelector('[data-hyperion-search-toggle]').click();
        expect(document.activeElement).toBe(field);
        field.blur();
        document.querySelector('[data-hyperion-search-panel]').hidden = true;
        keydown(document.body);
        expect(document.activeElement).toBe(field);
    });
});

describe('entry: confirmed plain forms', () => {
    it('submits once after the dialog said yes and asks again on the next submit', async () => {
        document.body.innerHTML = `<form method="post" action="/catalog/product_compare/clear/" data-hyperion-confirm="Clear the list?"><button>Clear All</button></form>
            <hyperion-confirm></hyperion-confirm>`;
        const form = document.querySelector('form');
        const submitted = vi.fn();
        form.addEventListener('submit', (event) => {
            if (form.hasAttribute('data-hyperion-confirmed')) submitted();
            event.preventDefault();
        });
        form.requestSubmit();
        const dialog = document.querySelector('hyperion-confirm');
        await vi.waitFor(() => expect(dialog.querySelector('[data-hyperion-confirm-ok]')).not.toBeNull());
        dialog.querySelector('[data-hyperion-confirm-ok]').click();
        await vi.waitFor(() => expect(submitted).toHaveBeenCalledTimes(1));
        expect(form.hasAttribute('data-hyperion-confirmed')).toBe(false);
    });
});
