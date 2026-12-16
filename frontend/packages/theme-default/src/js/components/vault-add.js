// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';
import { createStorefrontContext, plainMessage } from '../lib/express-context.js';
import { loadExtensionElement, registerBuiltinModule } from '../lib/extension-loader.js';
import { focusFirst } from '../lib/focus-trap.js';

const OPEN_SELECTOR = '[data-hyperion-vault-open]';
const ERROR_SELECTOR = '[data-hyperion-vault-error]';
const MOUNT_SELECTOR = '[data-hyperion-vault-mount]';

/** How long a loaded element may take to say it is ready, in milliseconds. */
export const VAULT_READY_TIMEOUT_MS = 15000;

const MAX_ERROR_LENGTH = 300;

function parseEntry(raw) {
    if (!raw) return null;
    let entry;
    try {
        entry = JSON.parse(raw);
    } catch {
        console.error('[hyperion-vault-add] the entry is not valid JSON');
        return null;
    }
    if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' || entry.id === ''
        || typeof entry.tag !== 'string' || entry.tag === '') {
        console.error('[hyperion-vault-add] the entry names no id or tag');
        return null;
    }
    return entry;
}

/**
 * The button that adds a stored payment method from the account's "Stored
 * Payment Methods" page, for a provider whose form is an extension element.
 *
 * Light DOM contract, the server markup
 * (`Magento_Vault::cards_list.phtml`, one host per entry of the vault
 * management pool that names an element): the host with the entry as JSON,
 * the store base URL and the generic error phrase; inside it the open button
 * (`data-hyperion-vault-open`, `aria-expanded="false"`, `aria-controls`
 * naming the mount), the error paragraph (`data-hyperion-vault-error`,
 * `role="alert"`, empty) and the mount box (`data-hyperion-vault-mount`,
 * `hidden`). Nothing loads before the shopper presses the button.
 *
 * A press marks the button busy (`aria-disabled="true"`, `aria-busy="true"`,
 * never `disabled`: the button keeps the focus) and swallows later presses
 * until the attempt ends. The host loads the module (a first-party `builtin`
 * chunk, or the entry's module URL from an allowed origin), creates the
 * element, gives it `context` (a storefront context: `apiVersion`, `t`,
 * `storefront`, `notify`, `loadScript`, `cspNonce`, `redirect`, no cart
 * members) and the frozen `options` before connecting it, and appends it to
 * the mount box. It listens to these events of that element (bubbling,
 * composed):
 *
 *   hyperion-vault:ready   ends the busy state, shows the mount box, sets
 *                          `aria-expanded="true"` and moves the focus to
 *                          the first control of the form (a control that
 *                          is not a text field when there is one)
 *   hyperion-vault:added   the method is stored: the page reloads, so the
 *                          list shows it
 *   hyperion-vault:error   writes `detail.message` (plain text, capped) in
 *                          the error paragraph and ends the busy state
 *
 * A module that fails to load, an element that cannot be created, or no
 * `ready` within `VAULT_READY_TIMEOUT_MS` writes the `error-message` phrase
 * and removes the element: the next press tries again. A press on the open
 * form closes it, and so does Escape inside it (the focus then goes back to
 * the button): the element is removed, so whatever it loaded is torn down
 * with it, and the next press starts a fresh one.
 *
 * First-party forms (`builtin` ids): `hyperion-vault-add-braintree`, the
 * Braintree card and PayPal account form.
 *
 * @summary Opens the form a payment provider renders to store a new payment method in the account.
 *
 * @attr data-hyperion-vault - JSON entry of the vault management pool: `id`, `method`, `label`, `url`, `tag`, `moduleUrl`, `builtin`, `apiVersion`, `sortOrder`, `options`, `phrases`.
 * @attr base-url - Store base URL of the storefront requests the element makes.
 * @attr error-message - Translated message shown when the form cannot be loaded.
 *
 * @example
 * <hyperion-vault-add class="block"
 *     data-hyperion-vault='{"id":"vendor_card","method":"vendor_card","label":"Add a card","url":null,"tag":"vendor-vault-card","moduleUrl":"https://example.com/static/vendor/vault.js","builtin":null,"apiVersion":"1.0-beta","sortOrder":10,"options":{},"phrases":{}}'
 *     base-url="https://example.com/"
 *     error-message="Something went wrong with your request. Please try again later.">
 *     <button type="button" data-hyperion-vault-open aria-expanded="false" aria-controls="hyperion-vault-form-vendor_card">Add a card</button>
 *     <p data-hyperion-vault-error role="alert"></p>
 *     <div id="hyperion-vault-form-vendor_card" data-hyperion-vault-mount hidden></div>
 * </hyperion-vault-add>
 */
export class HyperionVaultAdd extends HyperionLightElement {
    constructor() {
        super();
        /** `idle`, `loading` or `open`. */
        this._state = 'idle';
        this._element = null;
        this._attempt = 0;
        this._timer = 0;
        this._cleanups = [];
        this._onClick = this._onClick.bind(this);
        this._onKeydown = this._onKeydown.bind(this);
    }

    /** The server markup is the content: Lit renders nothing here. */
    createRenderRoot() {
        return document.createDocumentFragment();
    }

    connectedCallback() {
        super.connectedCallback();
        // Registered on connect rather than at import, so the module stays free of side effects.
        registerBuiltinModule('hyperion-vault-add-braintree', () => import('./hyperion-vault-add-braintree.js'));
        this.addEventListener('click', this._onClick);
        this.addEventListener('keydown', this._onKeydown);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.removeEventListener('click', this._onClick);
        this.removeEventListener('keydown', this._onKeydown);
        this._discard();
    }

    get _button() {
        return this.querySelector(OPEN_SELECTOR);
    }

    get _mount() {
        return this.querySelector(MOUNT_SELECTOR);
    }

    _onClick(event) {
        const button = this._button;
        if (!button || !(event.target instanceof Element) || event.target.closest(OPEN_SELECTOR) !== button) return;
        event.preventDefault();
        if (this._state === 'loading') return;
        if (this._state === 'open') {
            this._discard();
            return;
        }
        void this._load();
    }

    /** Escape inside the open form closes it and gives the focus back to the button. */
    _onKeydown(event) {
        if (event.key !== 'Escape' || event.defaultPrevented || this._state !== 'open') return;
        const mount = this._mount;
        if (!mount || !(event.target instanceof Node) || !mount.contains(event.target)) return;
        event.preventDefault();
        this._discard();
        this._button?.focus({ preventScroll: true });
    }

    _setBusy(busy) {
        const button = this._button;
        if (!button) return;
        if (busy) {
            button.setAttribute('aria-disabled', 'true');
            button.setAttribute('aria-busy', 'true');
        } else {
            button.removeAttribute('aria-disabled');
            button.removeAttribute('aria-busy');
        }
    }

    /** Write a message in the alert paragraph: emptied first, so the same sentence twice is announced again. */
    _showError(message) {
        const paragraph = this.querySelector(ERROR_SELECTOR);
        if (!paragraph) return;
        paragraph.textContent = '';
        const text = plainMessage(message).slice(0, MAX_ERROR_LENGTH);
        if (text === '') return;
        requestAnimationFrame(() => {
            if (this.isConnected) paragraph.textContent = text;
        });
    }

    _genericError() {
        return this.getAttribute('error-message') || 'Something went wrong with your request. Please try again later.';
    }

    async _load() {
        const entry = parseEntry(this.getAttribute('data-hyperion-vault'));
        const mount = this._mount;
        if (!entry || !mount) {
            this._showError(this._genericError());
            return;
        }
        const attempt = ++this._attempt;
        this._state = 'loading';
        this._setBusy(true);
        this._showError('');
        let result;
        try {
            result = await loadExtensionElement(entry);
        } catch (error) {
            console.error(`[hyperion-vault-add] the form "${entry.id}" failed to load`, error);
            result = null;
        }
        if (attempt !== this._attempt || !this.isConnected) return;
        if (result?.state !== 'ready') {
            this._fail();
            return;
        }
        this._mountElement(entry, mount, attempt);
    }

    _mountElement(entry, mount, attempt) {
        let element;
        try {
            element = document.createElement(entry.tag);
            element.context = createStorefrontContext(this, entry);
            element.options = Object.freeze({ ...(entry.options && typeof entry.options === 'object' ? entry.options : {}) });
        } catch (error) {
            console.error(`[hyperion-vault-add] the form "${entry.id}" could not be created`, error);
            this._fail();
            return;
        }
        const own = (event) => event.target === element && attempt === this._attempt;
        const onReady = (event) => {
            if (!own(event) || this._state !== 'loading') return;
            clearTimeout(this._timer);
            this._state = 'open';
            this._setBusy(false);
            mount.hidden = false;
            this._button?.setAttribute('aria-expanded', 'true');
            focusFirst(mount, { avoidTextEntry: true });
        };
        const onAdded = (event) => {
            if (!own(event)) return;
            window.location.reload();
        };
        const onError = (event) => {
            if (!own(event)) return;
            if (this._state === 'loading') {
                // The form could not start: the next press tries again.
                this._fail(event.detail?.message);
                return;
            }
            this._showError(event.detail?.message || this._genericError());
        };
        mount.addEventListener('hyperion-vault:ready', onReady);
        mount.addEventListener('hyperion-vault:added', onAdded);
        mount.addEventListener('hyperion-vault:error', onError);
        this._cleanups.push(() => {
            mount.removeEventListener('hyperion-vault:ready', onReady);
            mount.removeEventListener('hyperion-vault:added', onAdded);
            mount.removeEventListener('hyperion-vault:error', onError);
        });
        this._element = element;
        this._timer = setTimeout(() => {
            if (attempt !== this._attempt || this._state !== 'loading') return;
            console.error(`[hyperion-vault-add] the form "${entry.id}" did not report ready in time`);
            this._fail();
        }, VAULT_READY_TIMEOUT_MS);
        try {
            mount.appendChild(element);
        } catch (error) {
            console.error(`[hyperion-vault-add] the form "${entry.id}" could not be connected`, error);
            this._fail();
        }
    }

    /** The attempt failed: say so, drop the element, and let the next press try again. */
    _fail(message) {
        this._discard();
        this._showError(message || this._genericError());
    }

    _discard() {
        this._attempt++;
        clearTimeout(this._timer);
        const cleanups = this._cleanups;
        this._cleanups = [];
        cleanups.forEach((cleanup) => cleanup());
        this._element?.remove();
        this._element = null;
        this._state = 'idle';
        this._setBusy(false);
        const mount = this._mount;
        if (mount) mount.hidden = true;
        this._button?.setAttribute('aria-expanded', 'false');
    }
}
