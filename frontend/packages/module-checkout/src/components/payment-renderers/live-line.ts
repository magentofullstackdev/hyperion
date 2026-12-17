// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Status and alert lines of the payment section that a screen reader
 * announces. A live region is announced only when its CONTENT changes
 * while it is in the page: a region created, replaced or shown together
 * with its text is often not read at all. So the line exists from the
 * first render of its component, empty, and only its text changes.
 *
 * An empty line is visually hidden (`sr-only`: out of the flow, still in
 * the accessibility tree), so it takes no room and moves nothing; with
 * text it takes the classes its caller gives. `role="status"` is polite
 * by itself and `role="alert"` assertive: no `aria-live` next to them,
 * which some readers would follow with a second announcement.
 */
import { html, type TemplateResult } from 'lit';
import type { ReactiveElement } from 'lit';

/** A line with `role` that shows `text`, or stays in the page empty and hidden. */
export function liveLine(role: 'status' | 'alert', text: string | null | undefined, visibleClass: string): TemplateResult {
    const shown = typeof text === 'string' && text !== '';
    return html`<p role=${role} class=${shown ? visibleClass : 'sr-only'}>${shown ? text : ''}</p>`;
}

/** How long a repeated sentence stays away, so the reader notices the line changed. */
export const REPEAT_GAP_MS = 100;

/**
 * Write `next` into a line whose text `read()` answers: the same sentence
 * again is emptied first and written back a moment later, so a reader
 * speaks it again (an unchanged text is not announced). The sentence comes
 * back only while the line is still empty: a later write wins.
 */
export function writeLine(
    host: ReactiveElement,
    read: () => string | null,
    next: string | null,
    write: (text: string | null) => void
): void {
    if (next === null || next !== read()) {
        write(next);
        return;
    }
    write(null);
    void host.updateComplete.then(() => {
        setTimeout(() => {
            if (host.isConnected && read() === null) write(next);
        }, REPEAT_GAP_MS);
    });
}

/**
 * Move the focus to `selector` inside `host` when a control of the host
 * gave way to it: the focus is lost (on the body, or nowhere) or still on
 * something inside the host that is no longer shown (a wallet button whose
 * window closed). A focus the shopper put elsewhere stays where it is.
 */
export function focusIfLost(host: HTMLElement, selector: string): void {
    const target = host.querySelector<HTMLElement>(selector);
    if (target === null) return;
    const active = document.activeElement;
    const lost = active === null || active === document.body || !active.isConnected
        || (host.contains(active) && active !== target && (active as HTMLElement).offsetParent === null);
    if (lost) target.focus({ preventScroll: true });
}

/**
 * A press on "Try again" takes its button away while the method loads once
 * more. Once the button has left, a focus it dropped goes to the radio
 * button of the method: named, always there, with the form as its next stop.
 */
export function focusMethodAfterRetry(host: ReactiveElement): void {
    const row = host.closest<HTMLElement>('payment-method-row');
    if (row === null) return;
    void host.updateComplete.then(() => focusIfLost(row, 'input[name="payment_method"]'));
}
