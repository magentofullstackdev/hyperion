// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Payment failures: a routine outcome the gateway or the shopper produced
 * against an unexpected one.
 *
 * A routine outcome (the card declined, insufficient funds, a failed
 * authentication, a payment the shopper canceled, details that are missing
 * or not valid yet) is an Error that carries `expected: true` and a
 * `reason`. The checkout and the storefront show its message and write
 * nothing to the console at error level. Any other failure is logged once,
 * through `describeFailure()`: a line built from the error's name, code and
 * message, never the error object itself, whose details and cause may hold
 * what a gateway answered (card data, a nonce).
 *
 * The contract is plain data, so an element of any vendor can follow it
 * without importing this module:
 * `Object.assign(new Error(message), { expected: true, reason: 'declined' })`.
 */

/** Why a routine payment failure happened. */
export type PaymentFailureReason =
    | 'declined'
    | 'insufficient-funds'
    | 'authentication-failed'
    | 'canceled'
    | 'incomplete';

/** A routine payment failure: its message is shown, nothing is logged at error level. */
export interface ExpectedPaymentFailure extends Error {
    readonly expected: true;
    readonly reason: PaymentFailureReason;
}

const MAX_TEXT = 200;
const MAX_FRAMES = 5;
/** A run of 12 or more digits, spaces or hyphens between them allowed: a card number, or part of one. */
const DIGIT_RUN = /\d(?:[ -]?\d){11,}/g;

/** A routine failure with a message safe to show (translated by the caller). */
export function expectedFailure(message: string, reason: PaymentFailureReason): ExpectedPaymentFailure {
    const error = new Error(message) as Error & { expected: true; reason: PaymentFailureReason };
    error.name = 'PaymentFailure';
    error.expected = true;
    error.reason = reason;
    return error;
}

/** True for an error that says it is a routine outcome (`expected: true`). */
export function isExpectedFailure(error: unknown): boolean {
    return typeof error === 'object' && error !== null && (error as { expected?: unknown }).expected === true;
}

/**
 * True for what the PayPal SDK reports when the shopper closes its window before
 * the sign-in page has loaded ("Window is closed, can not determine type"): the SDK
 * calls `onError` then, and `onCancel` only for a window closed later.
 */
export function isClosedWindow(error: unknown): boolean {
    const message = typeof error === 'object' && error !== null ? (error as { message?: unknown }).message : error;
    return typeof message === 'string' && /\bwindow (?:is )?closed\b/i.test(message);
}

function text(value: unknown): string {
    if (typeof value !== 'string') return '';
    const clean = value.replace(DIGIT_RUN, '[digits]').trim();
    return clean.length > MAX_TEXT ? `${clean.slice(0, MAX_TEXT)}...` : clean;
}

function head(value: object): string {
    const { name, code, message } = value as { name?: unknown; code?: unknown; message?: unknown };
    const label = text(name) || (value instanceof Error ? 'Error' : 'object');
    const coded = text(code);
    const said = text(message);
    return `${label}${coded ? ` [${coded}]` : ''}${said ? `: ${said}` : ''}`;
}

/**
 * One line that describes a failure for the console: the name, the code and
 * the message of the error (a long run of digits masked), the name and code
 * of its cause, and the first frames of its stack. Never the details of a
 * gateway error, never its cause's message.
 */
export function describeFailure(error: unknown): string {
    if (typeof error !== 'object' || error === null) {
        return typeof error === 'string' ? `a thrown string: ${text(error)}` : `a thrown ${typeof error}`;
    }
    let line = head(error);
    const cause = (error as { cause?: unknown }).cause;
    if (typeof cause === 'object' && cause !== null) {
        const { name, code } = cause as { name?: unknown; code?: unknown };
        const parts = [text(name), text(code)].filter((part) => part !== '');
        if (parts.length > 0) line += ` (cause: ${parts.join(' ')})`;
    }
    const stack = (error as { stack?: unknown }).stack;
    if (typeof stack === 'string') {
        const frames = stack.split('\n').map((frame) => frame.trim()).filter((frame) => frame.startsWith('at ') || frame.includes('@'));
        if (frames.length > 0) line += `\n    ${frames.slice(0, MAX_FRAMES).join('\n    ')}`;
    }
    return line;
}
