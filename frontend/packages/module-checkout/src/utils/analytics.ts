// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The GA4 events of the checkout steps, handed to the storefront's analytics
 * listener as a `hyperion:gtag` event on `document` with `{ name, payload }`.
 * The payload is the `begin_checkout` record the page prints (currency,
 * value, items, coupon) plus the field of the step, a new object for every
 * event.
 *
 * The page prints that record only while analytics is on: without it, or
 * with one that does not parse to an object, every function here does
 * nothing for the page view. The functions only read and dispatch, and a
 * failure stays inside them.
 */

type Payload = Record<string, unknown>;

/** The titles of a rate as the store holds it; anything else than a string counts as no title. */
export interface RateTitles {
    readonly carrier_title?: unknown;
    readonly method_title?: unknown;
}

export interface MethodCodes {
    readonly carrier_code: string;
    readonly method_code: string;
}

/** The parsed record, null without one; undefined until it is first asked for. */
let base: Payload | null | undefined;
let lastShipping: string | null = null;
const reportedPayments = new Set<string>();

function basePayload(): Payload | null {
    if (base === undefined) {
        base = null;
        const raw = document
            .querySelector('[data-hyperion-gtag-event="begin_checkout"]')
            ?.getAttribute('data-hyperion-gtag-payload');
        if (raw) {
            try {
                const parsed: unknown = JSON.parse(raw);
                if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) base = parsed as Payload;
            } catch {
                // A record that does not parse stands for no record: analytics is off.
            }
        }
    }
    return base;
}

function dispatch(name: string, extra: () => Payload): void {
    try {
        const payload = basePayload();
        if (payload === null) return;
        document.dispatchEvent(new CustomEvent('hyperion:gtag', { detail: { name, payload: { ...payload, ...extra() } } }));
    } catch (err) {
        console.warn('[hyperion-checkout] analytics event not sent', err);
    }
}

/**
 * "<carrier title> - <method title>", one title alone when the other is
 * empty, "<carrier_code>_<method_code>" when no title is known.
 */
export function shippingTier(method: MethodCodes, rate: RateTitles | null | undefined): string {
    const titles = [rate?.carrier_title, rate?.method_title]
        .map((title) => (typeof title === 'string' ? title.trim() : ''))
        .filter((title) => title !== '');
    return titles.length > 0 ? titles.join(' - ') : `${method.carrier_code}_${method.method_code}`;
}

/**
 * The quote confirmed `method`: `add_shipping_info` when it is not the
 * method reported last. `rateOf` finds the rate the shopper sees for it,
 * asked only when the event is sent.
 */
export function reportShippingInfo(method: MethodCodes, rateOf: () => RateTitles | null | undefined): void {
    const key = `${method.carrier_code} ${method.method_code}`;
    if (key === lastShipping) return;
    lastShipping = key;
    dispatch('add_shipping_info', () => ({ shipping_tier: shippingTier(method, rateOf()) }));
}

/** `add_payment_info` for `code`, once per method code and page view. */
export function reportPaymentInfo(code: string | null): void {
    if (code === null || code === '' || reportedPayments.has(code)) return;
    reportedPayments.add(code);
    dispatch('add_payment_info', () => ({ payment_type: code }));
}

export function resetAnalyticsForTests(): void {
    base = undefined;
    lastShipping = null;
    reportedPayments.clear();
}
