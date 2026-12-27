// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { nothing } from 'lit';
import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';
import { whenActivated } from '../lib/page-lifecycle.js';
import { whenEngaged, whenPageIdle } from '../lib/engagement.js';

export const EVENT_SELECTOR = '[data-hyperion-gtag-event][data-hyperion-gtag-payload]';
export const CONSENT_COOKIE = 'user_allowed_save_cookie';
const PROCESSED = 'data-hyperion-gtag-processed';
const IDLE_DELAY = 4000;
const DEFAULT_ORIGIN = 'https://www.googletagmanager.com';
const CONTAINER_ID = /^GTM-[A-Z0-9]{4,}$/;
const LOAD_POLICIES = ['interaction', 'idle', 'immediate'];
const CONSENT_MODES = ['off', 'basic', 'advanced'];
const CONSENT_SIGNALS = ['ad_storage', 'ad_user_data', 'ad_personalization', 'analytics_storage'];
// Events a container receives flat, without the `ecommerce` object.
const FLAT_EVENTS = ['login', 'sign_up', 'search'];
const META = 'data-hyperion-product-meta';
const LIST_RECORD = '[data-hyperion-gtag-event="view_item_list"][data-hyperion-gtag-payload]';

export function readConsentCookie(name = CONSENT_COOKIE) {
    for (const piece of document.cookie.split(';')) {
        const trimmed = piece.trim();
        if (trimmed.startsWith(name + '=')) {
            try {
                return JSON.parse(decodeURIComponent(trimmed.slice(name.length + 1)));
            } catch {
                return null;
            }
        }
    }
    return null;
}

const isPlainObject = (value) => {
    if (!value || typeof value !== 'object') return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
};

const parseJson = (text) => {
    if (!text) return null;
    try {
        const value = JSON.parse(text);
        return isPlainObject(value) ? value : null;
    } catch {
        return null;
    }
};

const signals = (state) => Object.fromEntries(CONSENT_SIGNALS.map((name) => [name, state]));

/**
 * Google Analytics 4, Google Ads or a Google Tag Manager container,
 * without RequireJS.
 *
 * Rendered on every page by Magentofullstackdev_HyperionCore::html/gtag.phtml
 * while analytics is configured. It owns `window.dataLayer` and
 * `window.gtag` from the moment the page is activated, so every event is
 * queued before Google's script arrives, and a consent platform of the
 * merchant can call `window.gtag('consent', ...)` at any time.
 *
 * Two modes:
 * - direct (`measurement-id` G-..., `ads-id` AW-..., `ads-label`): gtag.js
 *   from https://www.googletagmanager.com, a `config` entry per id, events
 *   as `gtag('event', name, payload)`; a `purchase` also sends the Google
 *   Ads `conversion` when `ads-id` and `ads-label` are set.
 * - container (`container-id` GTM-..., optional `script-origin`, an https
 *   origin that serves the container instead of googletagmanager.com):
 *   no `js` or `config` entry, `{'gtm.start', event: 'gtm.js'}` and then
 *   `<origin>/gtm.js?id=<container>` when the script loads; ecommerce events
 *   as `{ecommerce: null}` followed by `{event, ecommerce: payload}`, and
 *   `login`, `sign_up`, `search` as `{event, ...payload}`.
 *
 * Loading (`load-policy`): `interaction` (the default) loads on the first
 * sign of the shopper (`whenEngaged`) or on the idle path, whichever comes
 * first; `idle` only on the idle path: the window `load` event, then
 * IDLE_DELAY, then an idle slot (`whenPageIdle`); `immediate` at once. The
 * component chunk itself is lazy, so the script is never render blocking.
 *
 * Consent (`consent-required` is printed while cookie restriction mode is
 * on; `consent-mode`): with `basic` (the default) and `off` the script
 * waits until the `user_allowed_save_cookie` cookie names `website-id`,
 * i.e. until the cookie notice's `hyperion:cookie-consent` event, and then
 * loads at once; with `advanced` it loads per the load policy. Except in
 * `off`, the first entry the component pushes is the Consent Mode default
 * with the four signals denied, followed by the update to granted once the
 * cookie names the website (at start, or on the event). A declined notice
 * leaves the defaults denied and loads nothing. An event that finds the
 * cookie no longer naming the website after a grant of this page view pushes
 * one update to denied; a script already on the page stays until the next
 * page view, governed by the signals.
 *
 * Events come from the page as elements carrying
 * `data-hyperion-gtag-event="NAME"` and `data-hyperion-gtag-payload` (the
 * JSON params), printed in the page or swapped in by htmx (out of band
 * into `#hyperion-gtag-events`). Attributes rather than JSON `<script>`
 * blocks because htmx strips script elements from swapped content while
 * `allowScriptTags` is off. Each record is pushed once; a record with an
 * empty payload is skipped. A client module sends an event with a
 * `hyperion:gtag` CustomEvent on `document` (`detail: {name, payload}`); the
 * ones dispatched before the element started are kept by the entry script and
 * sent once at the start.
 * A click on a link of a product tile (an element with
 * `data-hyperion-product-meta` that is not the product page root, which
 * carries `data-hyperion-product-view`) sends `select_item`, with the list
 * id and name of the `view_item_list` record of the product grid that holds
 * the tile.
 *
 * A page the browser prerenders or prefetches is not a page view yet:
 * nothing is queued, pushed or loaded until the page is activated
 * (`whenActivated`, lib/page-lifecycle.js).

 *
 * Light DOM contract: the element renders nothing; the event records are
 * elements anywhere in the page (`#hyperion-gtag-events` holds those an
 * htmx answer brings).
 *
 * @summary Google tag loader and ecommerce event bridge.
 *
 * @attr measurement-id - GA4 measurement id (`G-...`), direct mode.
 * @attr ads-id - Google Ads id (`AW-...`), direct mode.
 * @attr ads-label - Google Ads conversion label; with `ads-id` a `purchase` also sends the conversion.
 * @attr container-id - Google Tag Manager container id (`GTM-...`); switches to container mode.
 * @attr script-origin - Container mode: an https origin that serves the container instead of googletagmanager.com.
 * @attr load-policy - `interaction` (default), `idle` or `immediate`.
 * @attr consent-mode - `off`, `basic` (default) or `advanced`.
 * @attr website-id - Website id the consent cookie must name before the script loads.
 * @attr consent-required - Boolean; printed while the cookie restriction mode is on.
 *
 * @example
 * <hyperion-gtag measurement-id="G-XXXXXXX" load-policy="interaction" consent-mode="basic"
 *                website-id="1" consent-required hidden></hyperion-gtag>
 * <div id="hyperion-gtag-events" hidden></div>
 * <span data-hyperion-gtag-event="view_cart" data-hyperion-gtag-payload='{"currency":"USD","value":45,"items":[{"item_id":"24-MB04"}]}' hidden></span>
 */
export class HyperionGtag extends HyperionLightElement {
    static properties = {
        measurementId: { type: String, attribute: 'measurement-id' },
        adsId: { type: String, attribute: 'ads-id' },
        adsLabel: { type: String, attribute: 'ads-label' },
        containerId: { type: String, attribute: 'container-id' },
        scriptOrigin: { type: String, attribute: 'script-origin' },
        loadPolicy: { type: String, attribute: 'load-policy' },
        consentMode: { type: String, attribute: 'consent-mode' },
        websiteId: { type: String, attribute: 'website-id' },
        consentRequired: { type: Boolean, attribute: 'consent-required' },
    };

    constructor() {
        super();
        this.measurementId = '';
        this.adsId = '';
        this.adsLabel = '';
        this.containerId = '';
        this.scriptOrigin = '';
        this.loadPolicy = '';
        this.consentMode = '';
        this.websiteId = '';
        this.consentRequired = false;
        this.loaded = false;
        this._started = false;
        this._granted = false;
        // Bumped when the loader is released: a wait that resolves later finds another value and does nothing.
        this._arming = 0;
        this._onSwap = () => this.processEvents();
        this._onConsent = () => this.consentGiven();
        this._onClick = (event) => this.selectItem(event);
        this._onBridge = (event) => {
            const detail = event.detail;
            if (detail && typeof detail.name === 'string' && detail.name !== '' && isPlainObject(detail.payload)) {
                this.send(detail.name, detail.payload);
            }
        };
    }

    render() {
        return nothing;
    }

    connectedCallback() {
        super.connectedCallback();
        this.hidden = true;
        whenActivated(() => {
            if (this.isConnected && !this._started) this.start();
        });
    }

    /** Whether a valid container id puts the element in container mode. */
    get containerMode() {
        return CONTAINER_ID.test(this.containerId || '');
    }

    /** The load policy, `interaction` when the attribute is missing or unknown. */
    get policy() {
        return LOAD_POLICIES.includes(this.loadPolicy) ? this.loadPolicy : 'interaction';
    }

    /** The consent mode, `basic` when the attribute is missing or unknown. */
    get consent() {
        return CONSENT_MODES.includes(this.consentMode) ? this.consentMode : 'basic';
    }

    /** The origin of the container script: `script-origin` when it is an https URL, else Google's. */
    get origin() {
        try {
            const url = new URL(this.scriptOrigin || '');
            if (url.protocol === 'https:') return url.origin;
        } catch {
            // Not a URL: Google's origin.
        }
        return DEFAULT_ORIGIN;
    }

    /** Begin the analytics of an activated page. */
    start() {
        this._started = true;
        this.initDataLayer();
        this.processEvents();
        document.body.addEventListener('htmx:afterSettle', this._onSwap);
        document.body.addEventListener('htmx:oobAfterSwap', this._onSwap);
        document.addEventListener('hyperion:cookie-consent', this._onConsent);
        document.addEventListener('hyperion:gtag', this._onBridge);
        // The events sent before this moment, kept by the entry script.
        window.hyperion?.takeEvents?.().forEach((event) => this._onBridge(event));
        document.addEventListener('click', this._onClick, { capture: true, passive: true });
        this.arm();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        if (!this._started) return;
        this._started = false;
        document.body.removeEventListener('htmx:afterSettle', this._onSwap);
        document.body.removeEventListener('htmx:oobAfterSwap', this._onSwap);
        document.removeEventListener('hyperion:cookie-consent', this._onConsent);
        document.removeEventListener('hyperion:gtag', this._onBridge);
        document.removeEventListener('click', this._onClick, { capture: true });
        this.disarm();
    }

    /**
     * `window.gtag` queues into the dataLayer exactly like Google's snippet. The
     * consent default comes first, then the update when consent is already given,
     * then (direct mode only) the `js` and `config` entries.
     */
    initDataLayer() {
        window.dataLayer = window.dataLayer || [];
        if (typeof window.gtag !== 'function') {
            window.gtag = function gtag() {
                window.dataLayer.push(arguments);
            };
        }
        if (this._configured) return;
        this._configured = true;
        if (this.consentRequired && this.consent !== 'off') {
            window.gtag('consent', 'default', { ...signals('denied'), wait_for_update: 500 });
            if (this.hasConsent()) this.grant();
        }
        if (this.containerMode) return;
        window.gtag('js', new Date());
        if (this.measurementId) window.gtag('config', this.measurementId);
        if (this.adsId) window.gtag('config', this.adsId);
    }

    /** Whether the visitor allowed cookies for this website (always true without the restriction mode). */
    hasConsent() {
        if (!this.consentRequired) return true;
        const accepted = readConsentCookie();
        return !!(accepted && this.websiteId && Number(accepted[this.websiteId]) === 1);
    }

    /** Push the Consent Mode update to granted, once per page. */
    grant() {
        if (this._granted || !this.consentRequired || this.consent === 'off') return;
        this._granted = true;
        window.gtag('consent', 'update', signals('granted'));
    }

    /**
     * Push the Consent Mode update to denied when a grant pushed in this page
     * view is withdrawn; a later grant pushes the granted update again.
     */
    withdraw() {
        if (!this._granted) return;
        this._granted = false;
        window.gtag('consent', 'update', signals('denied'));
    }

    /**
     * The cookie notice answered: with consent for this website, update and
     * load at once; without it, withdraw a grant of this page view.
     */
    consentGiven() {
        if (!this.consentRequired) return;
        if (!this.hasConsent()) {
            this.withdraw();
            return;
        }
        this.grant();
        this.load();
    }

    /** Arm the loader of the load policy. */
    arm() {
        if (this.loaded) return;
        const token = ++this._arming;
        const fire = () => {
            if (token === this._arming) this.load();
        };
        const policy = this.policy;
        if (policy === 'immediate') {
            this.load();
            return;
        }
        if (policy === 'interaction') whenEngaged().then(fire);
        whenPageIdle(IDLE_DELAY).then(fire);
    }

    /** Release the loader: a pending wait no longer loads anything. */
    disarm() {
        this._arming++;
    }

    /** The script URL of the mode, or '' without an id to load. */
    scriptUrl() {
        if (this.containerMode) return this.origin + '/gtm.js?id=' + encodeURIComponent(this.containerId);
        const id = this.measurementId || this.adsId;
        return id ? DEFAULT_ORIGIN + '/gtag/js?id=' + encodeURIComponent(id) : '';
    }

    /** Inject Google's script once, when consent allows it. Returns whether the script is (now) present. */
    load() {
        if (this.loaded) return true;
        if (this.consent !== 'advanced' && !this.hasConsent()) return false;
        const src = this.scriptUrl();
        if (!src) return false;
        if (this.containerMode) window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
        const script = document.createElement('script');
        script.async = true;
        script.src = src;
        script.setAttribute('data-hyperion-gtag-script', '');
        // On a page whose policy uses a nonce (the checkout), the script carries it: Tag Manager
        // gives the nonce of its own script to the scripts its tags add.
        const stamped = document.querySelector('script[nonce]');
        const nonce = stamped ? stamped.nonce || stamped.getAttribute('nonce') : '';
        if (nonce) script.nonce = nonce;
        document.head.appendChild(script);
        this.loaded = true;
        this.disarm();
        return true;
    }

    /** Push every unprocessed event record of the page. */
    processEvents(root = document) {
        const blocks = root.querySelectorAll(EVENT_SELECTOR + ':not([' + PROCESSED + '])');
        let pushed = 0;
        for (const block of blocks) {
            block.setAttribute(PROCESSED, '');
            const name = block.getAttribute('data-hyperion-gtag-event');
            const raw = block.getAttribute('data-hyperion-gtag-payload');
            if (!raw) continue;
            let payload;
            try {
                payload = JSON.parse(raw);
            } catch {
                continue;
            }
            if (!name || !payload || typeof payload !== 'object') continue;
            this.send(name, payload);
            pushed++;
        }
        return pushed;
    }

    /** `select_item` for a click on a link of a product tile. */
    selectItem(event) {
        const target = event.target;
        const link = target instanceof Element ? target.closest('a[href]') : null;
        const tile = link?.closest('[' + META + ']');
        if (!tile || tile.hasAttribute('data-hyperion-product-view')) return;
        const meta = parseJson(tile.getAttribute(META));
        const sku = meta && typeof meta.sku === 'string' ? meta.sku : '';
        if (!sku) return;
        let item = { item_id: sku, item_name: String(meta.name ?? ''), quantity: 1 };
        if (typeof meta.price === 'number' && Number.isFinite(meta.price)) item.price = meta.price;
        let list = null;
        const grid = tile.closest('[data-hyperion-product-grid]');
        for (const record of grid ? grid.querySelectorAll(LIST_RECORD) : []) {
            const payload = parseJson(record.getAttribute('data-hyperion-gtag-payload'));
            if (!payload) continue;
            const entry = Array.isArray(payload.items)
                ? payload.items.find((candidate) => isPlainObject(candidate) && candidate.item_id === sku)
                : null;
            if (entry) {
                list = payload;
                item = { quantity: 1, ...entry };
                break;
            }
            list = list || payload;
        }
        const params = {};
        for (const key of ['item_list_id', 'item_list_name']) {
            if (list && list[key] !== undefined) params[key] = list[key];
        }
        this.send('select_item', { ...params, items: [item] });
    }

    send(name, payload) {
        if (this.containerMode) {
            if (FLAT_EVENTS.includes(name)) {
                window.dataLayer.push({ ...payload, event: name });
            } else {
                window.dataLayer.push({ ecommerce: null });
                window.dataLayer.push({ event: name, ecommerce: payload });
            }
            return;
        }
        window.gtag('event', name, payload);
        if (name === 'purchase' && this.adsId && this.adsLabel) {
            window.gtag('event', 'conversion', {
                send_to: this.adsId + '/' + this.adsLabel,
                value: payload.value,
                currency: payload.currency,
                transaction_id: payload.transaction_id,
            });
        }
    }
}
