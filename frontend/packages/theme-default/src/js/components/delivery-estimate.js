// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { nothing } from 'lit';
import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';
import { computeEstimate, dateFormatter, formatCivilDate, minutesLeft, nextMidnight } from '../lib/delivery-calendar.js';

const TEXT = '[data-hyperion-estimate-text]';
const PRODUCT_VIEW = '[data-hyperion-product-view]';
const TILE = '[data-hyperion-tile]';
const MINUTE = 60_000;
// A timer set for a minute boundary fires a little after it: a tick that
// lands this close after a boundary is computed at the boundary, so the
// minute it was set for is the one it shows.
const TICK_SLACK = 2_000;
const PHRASES = ['single', 'range', 'laterSingle', 'laterRange', 'hm', 'm'];

/** An object parsed from a JSON attribute, null when it is missing or malformed. */
function parseObject(text) {
    if (!text) return null;
    try {
        const value = JSON.parse(text);
        return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    } catch {
        return null;
    }
}

/** A phrase with its `%1`, `%2`, `%3` placeholders filled. */
const fill = (phrase, ...args) => phrase.replace(/%(\d)/g, (match, index) => {
    const value = args[Number(index) - 1];
    return value === undefined ? match : String(value);
});

/** Back orders and preorders have their own lead time; low stock is in stock. */
const stockKind = (state) => (state === 'low' || !state ? 'in_stock' : state);

/**
 * The payload that gives the dates of a variant in `state`, null when the
 * page holds no lead time for it. The printed state uses the payload as it
 * is; between in stock and back order only the handling differs, by
 * `backorderExtra` days (the printed `handling` already counts them on a page
 * printed for a back order). A preorder on either side has dates of its own.
 */
function payloadFor(payload, state) {
    const printed = stockKind(payload.state);
    const wanted = stockKind(state);
    if (wanted === printed) return payload;
    const extra = payload.backorderExtra;
    if (!Number.isInteger(extra) || extra < 0 || !Number.isInteger(payload.handling)) return null;
    if (printed === 'in_stock' && wanted === 'backorder') {
        return { ...payload, state: wanted, handling: payload.handling + extra };
    }
    if (printed === 'backorder' && wanted === 'in_stock') {
        return { ...payload, state: wanted, handling: Math.max(0, payload.handling - extra) };
    }
    return null;
}

/**
 * The server prints the element with a sentence that is true at any time
 * ("Delivery in 1 to 2 working days after dispatch") and the store's
 * calendar; the element replaces the TEXT of that sentence with the dates
 * the calendar gives now, in the store zone (lib/delivery-calendar.js):
 * "Order within 3 h 20 min for delivery on Friday 4 December" before the
 * cutoff of a dispatch day, "Order now for delivery between ... and ..."
 * otherwise. Light DOM, no rendering of its own: the server's child is the
 * final content and keeps its box, so the upgrade moves nothing.
 *
 * One timer at a time recomputes the text at its next boundary: while the
 * cutoff of today is ahead, the next minute; otherwise the next midnight of
 * the store zone, where the order day moves (a new cutoff ahead, or later
 * dates). It is paused while the document is hidden and cleared on
 * disconnect. The text is no live region: a tick is not announced. Nothing
 * animates.
 *
 * Light DOM contract: the child `[data-hyperion-estimate-text]` holds the
 * sentence that is replaced.
 *
 * Variants: on the `hyperion-swatch-change` event of the product's
 * <hyperion-swatches> (`detail.state`, the matched child's availability)
 * the text is computed again. A back-ordered child on a page printed for a
 * product in stock is computed with `handling + backorderExtra`, a child in
 * stock on a page printed for a back order with `handling - backorderExtra`
 * (never below 0). A preorder on either side, or a payload without a valid
 * `backorderExtra`, shows the server's sentence for a child of another
 * state: the payload holds no preorder date per child.
 *
 * An invalid payload, an unknown time zone or locale, a missing phrase or
 * another payload version leave the server's sentence untouched.
 *
 * @summary Delivery date estimate of the product page, kept current.
 *
 * @attr data-estimate - JSON payload, version `v` 1: `tz`, `cutoff` (`HH:MM`), `handling`, `dispatch` and `deliver` (ISO weekdays), `holidays` (ISO dates), `min`, `max`, `state` (`in_stock`, `backorder`, `preorder`), `backorderExtra` (the dispatch days a back order adds to the handling; `handling` already includes them when `state` is `backorder`), `from` (the first day of a preorder), `countdown` (false hides the remaining time), `locale` (BCP 47 tag of the store).
 * @attr data-l10n - JSON phrases translated by the server: `single`, `range` (`%1` the remaining time, `%2` and `%3` the dates), `laterSingle`, `laterRange` (`%1`, `%2` the dates), `hm` (`%1` hours, `%2` minutes), `m`.
 *
 * @example
 * <hyperion-delivery-estimate data-estimate='{"v":1,"tz":"Europe/Rome","cutoff":"14:00","handling":1,"dispatch":[1,2,3,4,5],"deliver":[1,2,3,4,5],"holidays":[],"min":1,"max":2,"state":"in_stock","locale":"en-US"}'
 *     data-l10n='{"single":"Order within %1 for delivery on %2","range":"Order within %1 for delivery between %2 and %3","laterSingle":"Order now for delivery on %1","laterRange":"Order now for delivery between %1 and %2","hm":"%1 h %2 min","m":"%1 min"}'>
 *     <p data-hyperion-estimate-text>Delivery in 1 to 2 working days after dispatch</p>
 * </hyperion-delivery-estimate>
 */
export class HyperionDeliveryEstimate extends HyperionLightElement {
    constructor() {
        super();
        this._payload = null;
        this._phrases = null;
        this._formatter = null;
        this._staticText = null;
        this._variantState = null;
        this._timer = null;
        this._listenRoot = null;
        this._onSwatchChange = this._onSwatchChange.bind(this);
        this._onVisibilityChange = this._onVisibilityChange.bind(this);
    }

    render() {
        return nothing;
    }

    connectedCallback() {
        super.connectedCallback();
        if (this._staticText === null) this._read();
        this._listenRoot = this.closest(PRODUCT_VIEW) ?? document;
        this._listenRoot.addEventListener('hyperion-swatch-change', this._onSwatchChange);
        document.addEventListener('visibilitychange', this._onVisibilityChange);
        this._update();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._clearTimer();
        this._listenRoot?.removeEventListener('hyperion-swatch-change', this._onSwatchChange);
        this._listenRoot = null;
        document.removeEventListener('visibilitychange', this._onVisibilityChange);
    }

    _read() {
        this._staticText = this._target()?.textContent ?? '';
        const payload = parseObject(this.getAttribute('data-estimate'));
        const phrases = parseObject(this.getAttribute('data-l10n'));
        if (!payload || payload.v !== 1 || !phrases) return;
        if (!PHRASES.every((key) => typeof phrases[key] === 'string' && phrases[key] !== '')) return;
        const formatter = typeof payload.locale === 'string' && payload.locale !== '' ? dateFormatter(payload.locale) : null;
        if (!formatter) return;
        this._payload = payload;
        this._phrases = phrases;
        this._formatter = formatter;
    }

    _target() {
        return this.querySelector(TEXT);
    }

    _onSwatchChange(event) {
        const origin = event.target;
        if (origin instanceof Element && origin.closest(TILE)) return;
        const detail = event.detail ?? {};
        this._variantState = detail.productId ? String(detail.state ?? 'in_stock') : null;
        this._update();
    }

    _onVisibilityChange() {
        if (document.hidden) this._clearTimer();
        else this._update();
    }

    _clearTimer() {
        if (this._timer !== null) clearTimeout(this._timer);
        this._timer = null;
    }

    _write(text) {
        const target = this._target();
        if (target && target.textContent !== text) target.textContent = text;
    }

    _update(tick = false) {
        this._clearTimer();
        if (!this._payload || !this.isConnected) return;
        const payload = payloadFor(this._payload, this._variantState ?? this._payload.state);
        if (!payload) {
            this._write(this._staticText);
            return;
        }

        let now = Date.now();
        if (tick && now % MINUTE < TICK_SLACK) now -= now % MINUTE;
        let estimate = computeEstimate(payload, now);
        if (!estimate) {
            this._write(this._staticText);
            return;
        }
        let left = estimate.countdown ? minutesLeft(estimate.cutoffInstant, now) : 0;
        if (estimate.countdown && left === 0) {
            // Under one minute the cutoff counts as passed: the dates are
            // those of an order placed after it.
            estimate = computeEstimate(payload, Date.parse(estimate.cutoffInstant));
            left = 0;
            if (!estimate) {
                this._write(this._staticText);
                return;
            }
        }

        const phrases = this._phrases;
        const earliest = formatCivilDate(estimate.earliest, this._formatter);
        const latest = formatCivilDate(estimate.latest, this._formatter);
        const single = estimate.earliest === estimate.latest;
        if (left > 0 && payload.countdown !== false) {
            const hours = Math.floor(left / 60);
            const remaining = hours > 0 ? fill(phrases.hm, hours, left % 60) : fill(phrases.m, left);
            this._write(single ? fill(phrases.single, remaining, earliest) : fill(phrases.range, remaining, earliest, latest));
        } else {
            this._write(single ? fill(phrases.laterSingle, earliest) : fill(phrases.laterRange, earliest, latest));
        }

        // The next boundary. While the cutoff of today is ahead, the
        // remaining time, and at the cutoff the dates, change on a minute
        // boundary; otherwise nothing changes before the store's midnight
        // (a midnight a clock change skips can be found behind the clock:
        // the minute timer then runs until the day has turned).
        if (document.hidden) return;
        const wall = Date.now();
        let delay = MINUTE - (wall % MINUTE);
        if (left === 0) {
            const midnight = nextMidnight(payload.tz, wall);
            if (midnight !== null && midnight > wall) delay = midnight - wall;
        }
        this._timer = setTimeout(() => this._update(true), delay);
    }
}
