// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev


import { nothing } from 'lit';
import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';
import { HyperionConfirm } from './confirm.js';
import { announce } from '../lib/announce.js';
import { restoreLostFocus } from '../lib/focus-trap.js';

const DEFAULT_EMAIL_SELECTOR = 'input#email, input[name="login[username]"]';
const ENROLLMENT_DISMISSED_AT_KEY = 'passkey_enrollment_dismissed_at';
const ENROLLMENT_DISMISS_COUNT_KEY = 'passkey_enrollment_dismiss_count';
const ENROLLMENT_COOLDOWN_MS = 30 * 86400000;
const ENROLLMENT_MAX_DISMISSALS = 3;
const CONDITIONAL_REFRESH_MS = 4 * 60000;
const CONDITIONAL_RESTARTS = 3;
const NAME_MAX_LENGTH = 255;
const REGISTERED_RELOAD_DELAY_MS = 1000;

/**
 * Page navigation, in one object so tests can replace it.
 */
export const passkeyNavigation = {
    assign(url) {
        window.location.assign(url);
    },
    reload() {
        window.location.reload();
    },
};

/** The customer section request, shared by every enroll element of the page. */
let sectionRequest = null;

/** Forget the shared section request (tests). */
export function resetPasskeySection() {
    sectionRequest = null;
}

/** An error whose message is customer-safe text: a server message or a translated one. */
class PasskeyError extends Error {
    constructor(message, status) {
        super(message);
        this.name = 'PasskeyError';
        this.status = status;
    }
}

/** WebAuthn is present and the page is a secure context. */
export function isPasskeyAvailable() {
    return Boolean(window.isSecureContext) && typeof window.PublicKeyCredential !== 'undefined';
}

function isConditionalMediationAvailable() {
    const api = window.PublicKeyCredential;
    if (!isPasskeyAvailable() || typeof api.isConditionalMediationAvailable !== 'function') {
        return Promise.resolve(false);
    }
    return Promise.resolve()
        .then(() => api.isConditionalMediationAvailable())
        .then((available) => available === true, () => false);
}

function isAbort(error) {
    return error?.name === 'AbortError';
}

function format(text, ...args) {
    return String(text ?? '').replace(/%(\d+)/g, (match, index) => (
        args[index - 1] !== undefined ? String(args[index - 1]) : match
    ));
}

export function base64urlToBuffer(value) {
    const base64 = String(value).replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
}

export function bufferToBase64url(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function withBufferIds(list) {
    return list.map((descriptor) => ({ ...descriptor, id: base64urlToBuffer(descriptor.id) }));
}

/** The options of `passkey/authentication/options` for `navigator.credentials.get()`. */
export function prepareRequestOptions(options) {
    const publicKey = {
        challenge: base64urlToBuffer(options.challenge),
        rpId: options.rpId,
        userVerification: options.userVerification,
        timeout: options.timeout,
    };
    if (Array.isArray(options.allowCredentials) && options.allowCredentials.length) {
        publicKey.allowCredentials = withBufferIds(options.allowCredentials);
    }
    return { publicKey };
}

/** The options of `passkey/registration/options` for `navigator.credentials.create()`. */
export function prepareCreationOptions(options) {
    const publicKey = {
        challenge: base64urlToBuffer(options.challenge),
        rp: options.rp,
        user: { ...options.user, id: base64urlToBuffer(options.user.id) },
        pubKeyCredParams: options.pubKeyCredParams,
        authenticatorSelection: options.authenticatorSelection,
        attestation: options.attestation,
        timeout: options.timeout,
    };
    if (Array.isArray(options.excludeCredentials) && options.excludeCredentials.length) {
        publicKey.excludeCredentials = withBufferIds(options.excludeCredentials);
    }
    return { publicKey };
}

export function serializeAssertion(credential) {
    const response = credential.response;
    return {
        id: credential.id,
        rawId: bufferToBase64url(credential.rawId),
        type: credential.type,
        response: {
            clientDataJSON: bufferToBase64url(response.clientDataJSON),
            authenticatorData: bufferToBase64url(response.authenticatorData),
            signature: bufferToBase64url(response.signature),
            userHandle: response.userHandle ? bufferToBase64url(response.userHandle) : null,
        },
    };
}

export function serializeAttestation(credential) {
    const response = credential.response;
    return {
        id: credential.id,
        rawId: bufferToBase64url(credential.rawId),
        type: credential.type,
        response: {
            clientDataJSON: bufferToBase64url(response.clientDataJSON),
            attestationObject: bufferToBase64url(response.attestationObject),
            transports: typeof response.getTransports === 'function' ? response.getTransports() : [],
        },
    };
}

/**
 * POST to a storefront endpoint and resolve with the JSON reply. Anything
 * but a JSON reply without `errors` rejects with a PasskeyError carrying
 * the server's message, or the fallback; an abort rejects as it came.
 *
 * @param {string} url
 * @param {object} body
 * @param {string} fallback
 * @param {{ signal?: AbortSignal, form?: boolean }} [options] `form` sends
 *     the body form encoded (the delete endpoint reads request parameters)
 */
async function postJson(url, body, fallback, { signal, form = false } = {}) {
    let response;
    try {
        response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
            },
            body: form ? new URLSearchParams(body).toString() : JSON.stringify(body),
            credentials: 'same-origin',
            signal,
        });
    } catch (error) {
        if (isAbort(error)) throw error;
        throw new PasskeyError(fallback);
    }
    let data;
    try {
        data = await response.json();
    } catch (error) {
        if (isAbort(error)) throw error;
        throw new PasskeyError(fallback, response.status);
    }
    if (!response.ok || !data || typeof data !== 'object' || data.errors) {
        const message = data && typeof data.message === 'string' && data.message !== '' ? data.message : fallback;
        throw new PasskeyError(message, response.status);
    }
    return data;
}

function loadPasskeySection(url) {
    if (sectionRequest) return sectionRequest;
    let target;
    try {
        target = new URL(url, window.location.href);
    } catch {
        return Promise.resolve(null);
    }
    target.searchParams.set('sections', 'passkey');
    sectionRequest = fetch(target.href, {
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'same-origin',
    })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => (data && typeof data.passkey === 'object' ? data.passkey : null))
        .catch(() => null);
    return sectionRequest;
}

function isEnrollmentSnoozed() {
    let dismissedAt;
    let count;
    try {
        dismissedAt = parseInt(window.localStorage.getItem(ENROLLMENT_DISMISSED_AT_KEY), 10);
        count = parseInt(window.localStorage.getItem(ENROLLMENT_DISMISS_COUNT_KEY), 10) || 0;
    } catch {
        return false;
    }
    if (count >= ENROLLMENT_MAX_DISMISSALS) return true;
    return Boolean(dismissedAt) && (Date.now() - dismissedAt) < ENROLLMENT_COOLDOWN_MS;
}

function recordEnrollmentDismissal() {
    try {
        const count = parseInt(window.localStorage.getItem(ENROLLMENT_DISMISS_COUNT_KEY), 10) || 0;
        window.localStorage.setItem(ENROLLMENT_DISMISSED_AT_KEY, String(Date.now()));
        window.localStorage.setItem(ENROLLMENT_DISMISS_COUNT_KEY, String(count + 1));
    } catch {
        // No storage (private mode): dismissed for this page only.
    }
}

/**
 * Add the `webauthn` autofill token to a field. It follows the field's own
 * autofill name (`username`, `email`); `on` and `off` are no name and give
 * way to `username`.
 */
function markWebauthnField(field) {
    const tokens = (field.getAttribute('autocomplete') || '')
        .split(/\s+/)
        .filter((token) => token && token !== 'on' && token !== 'off' && token !== 'webauthn');
    if (!tokens.length) tokens.push('username');
    const value = [...tokens, 'webauthn'].join(' ');
    if (field.getAttribute('autocomplete') !== value) field.setAttribute('autocomplete', value);
}

/** A navigation target for the verify reply's `redirect_url`: same origin, http(s), another page. */
function signInTarget(url) {
    if (typeof url !== 'string' || url === '') return null;
    let target;
    try {
        target = new URL(url, window.location.href);
    } catch {
        return null;
    }
    if (target.protocol !== 'https:' && target.protocol !== 'http:') return null;
    if (target.origin !== window.location.origin) return null;
    if (target.href.split('#')[0] === window.location.href.split('#')[0]) return null;
    return target.href;
}

/**
 * Passkey (WebAuthn) sign-in, enrollment prompt and
 * passkey management of the optional MageOS_PasskeyAuth module, without
 * RequireJS, jQuery or Alpine. The theme templates of that module print the
 * element; it only exists where the module is installed and enabled.
 *
 * Light DOM: the markup is server rendered by the templates (Tailwind
 * utilities, the semantic tokens) and the element enhances it. It renders
 * nothing of its own.
 *
 * Modes (`mode` attribute):
 *   login        the passkey sign-in button of the login form. Its
 *                panel (`[data-hyperion-passkey-panel]`) keeps its room
 *                while invisible, is shown once WebAuthn is known to be
 *                available and removed (`hidden`) when it is not. With the
 *                boolean `conditional` attribute it also arms passkey
 *                autofill on the email field.
 *   conditional  passkey autofill only (the checkout email field): an
 *                element without content, kept `hidden`.
 *   enroll       the account banner that invites a customer without a
 *                passkey to add one. `hidden` until the `passkey` customer
 *                section says so; dismissing it snoozes it in the browser's
 *                local storage under the module's own keys.
 *   manage       the passkey list of the account page: add, rename, delete.
 *
 * Light DOM contract, the markup hooks (`data-hyperion-passkey-*`): `panel`, `signin`, `alert` (an
 * empty `role="alert"` line from the first render), `label` / `busy` (the
 * two texts of a busy button, stacked in one grid cell), `add-form`,
 * `new-name`, `add`, `list`, `empty`, `row` (with `data-entity-id`), `name`,
 * `row-name` (the visually hidden name in the row's buttons), `rename`,
 * `rename-form`, `rename-field`, `rename-save`, `rename-cancel`, `delete`,
 * `prompt-dismiss`.
 *
 * Every request is a same-origin POST (the section load a GET) with
 * `X-Requested-With: XMLHttpRequest`: the module's registration and account
 * controllers accept a request without a form key only with that header.
 * A reply with `errors` is an error with the server's message.
 *
 * Only one WebAuthn request may be pending: the button aborts the autofill
 * request first and arms it again after a failure. A failed autofill request
 * is armed again at most three times; a fresh challenge replaces it every
 * four minutes (the server keeps one for five), once the tab is visible.
 *
 * @summary Passkey sign-in, enrollment prompt and passkey management.
 *
 * @attr mode - `login`, `conditional`, `enroll` or `manage` (see above).
 * @attr options-url - Login and conditional: `passkey/authentication/options`; manage: `passkey/registration/options`.
 * @attr verify-url - Login and conditional: `passkey/authentication/verify`; manage: `passkey/registration/verify`.
 * @attr rename-url - Manage: `passkey/account/rename`.
 * @attr delete-url - Manage: `passkey/account/delete`.
 * @attr section-url - Enroll: `customer/section/load` (the `sections` query parameter is added by the element).
 * @attr email-selector - Login and conditional: the email field or fields to mark with the `webauthn` autofill token and, for the button, to read the email from (default: the login form's field).
 * @attr conditional - Login: also arm passkey autofill on the email field.
 * @attr labels - JSON object of the translated texts, filled by the templates: `cancelled`, `optionsError`, `verifyError`, `failed`, `conditionalError`, `signedIn` (sign-in); `unsupported`, `insecure`, `nameTooLong`, `nameInvalid`, `nameEmpty`, `registrationFailed`, `registered`, `registrationCancelled`, `alreadyRegistered`, `renamed`, `renameFailed`, `deleteQuestion` (with `%1`), `deleteConfirm`, `unnamed`, `deleted`, `deleteFailed`, `browser`, `namePattern` (with `%1` and `%2`) (manage).
 *
 * @fires hyperion-passkey-signed-in - Bubbles and is composed; no detail. Sent right before the page navigates after a passkey sign-in.
 * @fires hyperion:notify - Dispatched on the document with `detail: { tone: 'error', text }` when an element without its own alert line (the checkout's) has an error to show.
 *
 * @example
 * <hyperion-passkey mode="login" conditional options-url="/passkey/authentication/options/"
 *                   verify-url="/passkey/authentication/verify/" labels='{"failed":"Passkey sign-in failed."}'>
 *     <div class="invisible mt-5" data-hyperion-passkey-panel>
 *         <button type="button" data-hyperion-passkey-signin>Sign in with a passkey</button>
 *         <p role="alert" data-hyperion-passkey-alert></p>
 *     </div>
 * </hyperion-passkey>
 */
export class HyperionPasskey extends HyperionLightElement {
    static properties = {
        mode: { type: String },
        optionsUrl: { type: String, attribute: 'options-url' },
        verifyUrl: { type: String, attribute: 'verify-url' },
        renameUrl: { type: String, attribute: 'rename-url' },
        deleteUrl: { type: String, attribute: 'delete-url' },
        sectionUrl: { type: String, attribute: 'section-url' },
        emailSelector: { type: String, attribute: 'email-selector' },
        conditional: { type: Boolean },
        labels: { type: Object },
    };

    constructor() {
        super();
        this.mode = '';
        this.optionsUrl = '';
        this.verifyUrl = '';
        this.renameUrl = '';
        this.deleteUrl = '';
        this.sectionUrl = '';
        this.emailSelector = '';
        this.conditional = false;
        this.labels = {};
        this._busy = false;
        this._wired = false;
        this._started = false;
        this._autofill = null;
        this._fieldObserver = null;
        this._onVisible = null;
        this._reloadTimer = 0;
    }

    render() {
        return nothing;
    }

    connectedCallback() {
        super.connectedCallback();
        if (this._wired) return;
        this._wired = true;
        this.addEventListener('click', this._onClick);
        this.addEventListener('submit', this._onSubmit);
        this.addEventListener('keydown', this._onKeydown);
        // Started after the first update: every attribute is a property by then.
        this.updateComplete.then(() => {
            if (!this._wired || this._started) return;
            this._started = true;
            switch (this.mode) {
                case 'login': this._startLogin(); break;
                case 'conditional': this._startAutofill(); break;
                case 'enroll': this._startEnroll(); break;
                case 'manage': this._startManage(); break;
                default: break;
            }
        });
    }

    disconnectedCallback() {
        this._wired = false;
        this._started = false;
        this.removeEventListener('click', this._onClick);
        this.removeEventListener('submit', this._onSubmit);
        this.removeEventListener('keydown', this._onKeydown);
        this._stopAutofill();
        this._autofill = null;
        document.removeEventListener('focusin', this._onFocusIn);
        this._fieldObserver?.disconnect();
        this._fieldObserver = null;
        clearTimeout(this._reloadTimer);
        super.disconnectedCallback();
    }

    _t(key, ...args) {
        const labels = this.labels && typeof this.labels === 'object' ? this.labels : {};
        return format(labels[key], ...args);
    }

    // ------------------------------------------------------------ shared UI

    get _alert() {
        return this.querySelector('[data-hyperion-passkey-alert]');
    }

    /**
     * Write an error into the element's alert line: emptied first, written
     * on the next frame, so the same sentence twice is announced twice. An
     * element without the line (the checkout's) raises the page's toast.
     */
    _showError(text) {
        const region = this._alert;
        if (!region) {
            if (text) document.dispatchEvent(new CustomEvent('hyperion:notify', { detail: { tone: 'error', text } }));
            return;
        }
        region.textContent = '';
        if (!text) return;
        requestAnimationFrame(() => {
            if (region.isConnected) region.textContent = text;
        });
    }

    _clearError() {
        const region = this._alert;
        if (region) region.textContent = '';
    }

    /** Busy button: still focusable, `aria-disabled` + `aria-busy`, its busy text in place of the label. */
    _setBusy(button, busy) {
        this._busy = busy;
        if (!button) return;
        if (busy) {
            button.setAttribute('aria-disabled', 'true');
            button.setAttribute('aria-busy', 'true');
        } else {
            button.removeAttribute('aria-disabled');
            button.removeAttribute('aria-busy');
        }
        const label = button.querySelector('[data-hyperion-passkey-label]');
        const busyText = button.querySelector('[data-hyperion-passkey-busy]');
        if (label && busyText) {
            label.classList.toggle('invisible', busy);
            busyText.classList.toggle('invisible', !busy);
        }
    }

    _onClick = (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) return;
        if (target.closest('[data-hyperion-passkey-signin]')) {
            event.preventDefault();
            this._signIn(target.closest('[data-hyperion-passkey-signin]'));
            return;
        }
        if (target.closest('[data-hyperion-passkey-prompt-dismiss]')) {
            this._dismissPrompt();
            return;
        }
        const row = target.closest('[data-hyperion-passkey-row]');
        if (!row || !this.contains(row)) return;
        if (target.closest('[data-hyperion-passkey-rename]')) this._openRename(row);
        else if (target.closest('[data-hyperion-passkey-rename-cancel]')) this._closeRename(row, true);
        else if (target.closest('[data-hyperion-passkey-delete]')) this._delete(row, target.closest('[data-hyperion-passkey-delete]'));
    };

    _onSubmit = (event) => {
        const form = event.target;
        if (!(form instanceof HTMLFormElement)) return;
        if (form.matches('[data-hyperion-passkey-add-form]')) {
            event.preventDefault();
            this._register(form);
        } else if (form.matches('[data-hyperion-passkey-rename-form]')) {
            event.preventDefault();
            const row = form.closest('[data-hyperion-passkey-row]');
            if (row) this._saveRename(row);
        }
    };

    _onKeydown = (event) => {
        if (event.key !== 'Escape') return;
        const field = event.target instanceof Element ? event.target.closest('[data-hyperion-passkey-rename-field]') : null;
        const row = field?.closest('[data-hyperion-passkey-row]');
        if (!row) return;
        event.preventDefault();
        event.stopPropagation();
        this._closeRename(row, true);
    };

    _signedIn(reply, follow) {
        this.dispatchEvent(new CustomEvent('hyperion-passkey-signed-in', { bubbles: true, composed: true }));
        announce(this._t('signedIn'));
        const target = follow ? signInTarget(reply?.redirect_url) : null;
        if (target) passkeyNavigation.assign(target);
        else passkeyNavigation.reload();
    }

    // ------------------------------------------------------------ login

    _startLogin() {
        const panel = this.querySelector('[data-hyperion-passkey-panel]');
        if (!isPasskeyAvailable()) {
            if (panel) {
                panel.hidden = true;
                panel.classList.remove('invisible');
            }
            return;
        }
        panel?.classList.remove('invisible');
        if (this.conditional) this._startAutofill();
    }

    _email() {
        const field = document.querySelector(this.emailSelector || DEFAULT_EMAIL_SELECTOR);
        return field && 'value' in field ? String(field.value) : '';
    }

    async _signIn(button) {
        if (this._busy || !isPasskeyAvailable()) return;
        this._setBusy(button, true);
        this._clearError();
        // One WebAuthn request at a time: the autofill request gives way.
        this._stopAutofill();
        try {
            const options = await postJson(this.optionsUrl, { email: this._email() }, this._t('optionsError'));
            let credential;
            try {
                credential = await navigator.credentials.get(prepareRequestOptions(options));
            } catch (error) {
                throw new PasskeyError(this._t(error?.name === 'NotAllowedError' ? 'cancelled' : 'optionsError'));
            }
            if (!credential) throw new PasskeyError(this._t('cancelled'));
            const reply = await postJson(this.verifyUrl, {
                challengeToken: options.challengeToken,
                credential: serializeAssertion(credential),
            }, this._t('verifyError'));
            this._signedIn(reply, true);
        } catch (error) {
            this._setBusy(button, false);
            this._showError(error instanceof PasskeyError && error.message ? error.message : this._t('failed'));
            if (button?.isConnected) button.focus({ preventScroll: true });
            this._restartAutofill();
        }
    }

    // ------------------------------------------------------------ autofill

    _startAutofill() {
        if (!this.optionsUrl || !this.verifyUrl) return;
        isConditionalMediationAvailable().then((available) => {
            if (!available || !this.isConnected || this._autofill) return;
            this._autofill = { restartsLeft: CONDITIONAL_RESTARTS, controller: null, timer: 0 };
            this._markFields();
            this._restartAutofill();
        });
    }

    get _fieldSelector() {
        return this.emailSelector || DEFAULT_EMAIL_SELECTOR;
    }

    /**
     * Mark the email fields now, the first one that appears later (the
     * checkout renders its field after this element), and any field that
     * takes the focus (a field rendered again).
     */
    _markFields() {
        const selector = this._fieldSelector;
        const fields = document.querySelectorAll(selector);
        fields.forEach(markWebauthnField);
        document.addEventListener('focusin', this._onFocusIn);
        if (fields.length || typeof MutationObserver !== 'function' || !document.body) return;
        this._fieldObserver = new MutationObserver(() => {
            const found = document.querySelectorAll(selector);
            if (!found.length) return;
            found.forEach(markWebauthnField);
            this._fieldObserver?.disconnect();
            this._fieldObserver = null;
        });
        this._fieldObserver.observe(document.body, { childList: true, subtree: true });
    }

    _onFocusIn = (event) => {
        const target = event.target;
        if (target instanceof Element && target.matches(this._fieldSelector)) markWebauthnField(target);
    };

    _stopAutofill() {
        const state = this._autofill;
        if (!state) return;
        clearTimeout(state.timer);
        state.timer = 0;
        if (this._onVisible) {
            document.removeEventListener('visibilitychange', this._onVisible);
            this._onVisible = null;
        }
        if (state.controller) {
            state.controller.abort();
            state.controller = null;
        }
    }

    /** Arm the pending autofill request again (no-op unless autofill was started). */
    _restartAutofill() {
        const state = this._autofill;
        if (!state || !this.isConnected) return;
        this._stopAutofill();
        const controller = new AbortController();
        state.controller = controller;
        let picked = false;
        let challengeToken = '';
        postJson(this.optionsUrl, {}, this._t('optionsError'), { signal: controller.signal })
            .then((options) => {
                if (controller !== state.controller) throw new DOMException('superseded', 'AbortError');
                challengeToken = options.challengeToken;
                const request = prepareRequestOptions(options);
                // The request stays open as long as the page: a fresh
                // challenge replaces it before the server's expires.
                delete request.publicKey.timeout;
                state.timer = setTimeout(() => this._refreshAutofill(controller), CONDITIONAL_REFRESH_MS);
                return navigator.credentials.get({ ...request, mediation: 'conditional', signal: controller.signal });
            })
            .then((credential) => {
                if (!credential) throw new Error('cancelled');
                picked = true;
                return postJson(this.verifyUrl, {
                    challengeToken,
                    credential: serializeAssertion(credential),
                }, this._t('verifyError'));
            })
            .then((reply) => {
                // The login page follows the reply like the button; the
                // checkout reloads itself with the customer's quote.
                this._signedIn(reply, this.mode === 'login');
            })
            .catch((error) => {
                // Aborted (the button took over, the page left), or
                // superseded by a newer request this failure must not cancel.
                if (isAbort(error) || controller !== state.controller || this._autofill !== state) return;
                // Only a failure after the shopper picked a passkey is theirs
                // to see; the browser ending the request is not.
                if (picked) this._showError(this._t('conditionalError'));
                if (state.restartsLeft > 0) {
                    state.restartsLeft -= 1;
                    this._restartAutofill();
                }
            });
    }

    /** Timer: a fresh challenge, not counted as a restart; a hidden tab waits until it is shown. */
    _refreshAutofill(controller) {
        const state = this._autofill;
        if (!state || controller !== state.controller) return;
        if (document.hidden) {
            if (this._onVisible) return;
            this._onVisible = () => {
                if (document.hidden) return;
                document.removeEventListener('visibilitychange', this._onVisible);
                this._onVisible = null;
                this._refreshAutofill(controller);
            };
            document.addEventListener('visibilitychange', this._onVisible);
            return;
        }
        this._restartAutofill();
    }

    // ------------------------------------------------------------ enroll

    _startEnroll() {
        if (!this.sectionUrl || !isPasskeyAvailable() || isEnrollmentSnoozed()) return;
        loadPasskeySection(this.sectionUrl).then((section) => {
            if (!this.isConnected || !section || section.show_enrollment_prompt !== true) return;
            if (isEnrollmentSnoozed()) return;
            this.hidden = false;
        });
    }

    _dismissPrompt() {
        recordEnrollmentDismissal();
        const hadFocus = this.contains(document.activeElement);
        this.hidden = true;
        if (!hadFocus) return;
        // The banner took the focused control with it: the page heading gets the focus.
        const heading = document.getElementById('hyperion-account-heading') ?? document.querySelector('main h1, h1');
        if (!heading) return;
        if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
    }

    // ------------------------------------------------------------ manage

    _startManage() {
        const field = this.querySelector('[data-hyperion-passkey-new-name]');
        if (field && field.value === '') field.value = this._suggestName();
    }

    /** A name for a new passkey from the browser and the platform, "Chrome on Windows". */
    _suggestName() {
        const ua = navigator.userAgent || '';
        let browser = this._t('browser');
        let platform = '';
        if (/edg\//i.test(ua)) browser = 'Edge';
        else if (/opr\//i.test(ua)) browser = 'Opera';
        else if (/samsungbrowser/i.test(ua)) browser = 'Samsung Internet';
        else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
        else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
        else if (/safari/i.test(ua)) browser = 'Safari';
        if (/windows/i.test(ua)) platform = 'Windows';
        else if (/iphone|ipad|ipod/i.test(ua)) platform = 'iOS';
        else if (/android/i.test(ua)) platform = 'Android';
        else if (/macintosh|mac os/i.test(ua)) platform = 'macOS';
        else if (/linux/i.test(ua)) platform = 'Linux';
        return platform ? this._t('namePattern', browser, platform) : browser;
    }

    /** The server's own rule, checked first: an invalid name would be refused after the passkey exists. */
    _nameError(name) {
        if (name.length > NAME_MAX_LENGTH) return this._t('nameTooLong');
        if (/[<>&]/.test(name)) return this._t('nameInvalid');
        return '';
    }

    _flagField(field, message) {
        if (!field) return;
        if (message) {
            field.setAttribute('aria-invalid', 'true');
            const region = this._alert;
            if (region?.id) field.setAttribute('aria-describedby', region.id);
        } else {
            field.removeAttribute('aria-invalid');
            field.removeAttribute('aria-describedby');
        }
    }

    async _register(form) {
        const button = form.querySelector('[data-hyperion-passkey-add]');
        if (this._busy) return;
        const field = form.querySelector('[data-hyperion-passkey-new-name]');
        if (!isPasskeyAvailable()) {
            this._showError(this._t(window.isSecureContext ? 'unsupported' : 'insecure'));
            return;
        }
        const name = field ? field.value.trim() : '';
        const invalid = this._nameError(name);
        this._flagField(field, invalid);
        if (invalid) {
            this._showError(invalid);
            field?.focus({ preventScroll: true });
            return;
        }
        this._clearError();
        this._setBusy(button, true);
        try {
            const fallback = this._t('registrationFailed');
            const options = await postJson(this.optionsUrl, {}, fallback);
            let credential;
            try {
                credential = await navigator.credentials.create(prepareCreationOptions(options));
            } catch (error) {
                if (error?.name === 'NotAllowedError') throw new PasskeyError(this._t('registrationCancelled'));
                if (error?.name === 'InvalidStateError') throw new PasskeyError(this._t('alreadyRegistered'));
                throw new PasskeyError(fallback);
            }
            if (!credential) throw new PasskeyError(this._t('registrationCancelled'));
            await postJson(this.verifyUrl, {
                challengeToken: options.challengeToken,
                credential: serializeAttestation(credential),
                friendlyName: name === '' ? null : name,
            }, fallback);
            announce(this._t('registered'));
            // The list is server rendered: the page comes again with the new row.
            this._reloadTimer = setTimeout(() => passkeyNavigation.reload(), REGISTERED_RELOAD_DELAY_MS);
        } catch (error) {
            this._setBusy(button, false);
            this._showError(error instanceof PasskeyError && error.message ? error.message : this._t('registrationFailed'));
            if (button?.isConnected) button.focus({ preventScroll: true });
        }
    }

    _rowName(row) {
        return row.querySelector('[data-hyperion-passkey-name]')?.textContent.trim() || '';
    }

    _openRename(row) {
        const form = row.querySelector('[data-hyperion-passkey-rename-form]');
        const field = row.querySelector('[data-hyperion-passkey-rename-field]');
        if (!form || !field) return;
        this._clearError();
        row.querySelector('[data-hyperion-passkey-name]')?.setAttribute('hidden', '');
        row.querySelector('[data-hyperion-passkey-rename]')?.setAttribute('hidden', '');
        form.hidden = false;
        field.focus({ preventScroll: true });
        if (typeof field.select === 'function') field.select();
    }

    _closeRename(row, restore) {
        const form = row.querySelector('[data-hyperion-passkey-rename-form]');
        const field = row.querySelector('[data-hyperion-passkey-rename-field]');
        const rename = row.querySelector('[data-hyperion-passkey-rename]');
        if (form) form.hidden = true;
        if (field) {
            if (restore) field.value = field.defaultValue;
            this._flagField(field, '');
        }
        row.querySelector('[data-hyperion-passkey-name]')?.removeAttribute('hidden');
        if (rename) {
            rename.removeAttribute('hidden');
            rename.focus({ preventScroll: true });
        }
    }

    async _saveRename(row) {
        if (this._busy) return;
        const field = row.querySelector('[data-hyperion-passkey-rename-field]');
        const save = row.querySelector('[data-hyperion-passkey-rename-save]');
        if (!field) return;
        const name = field.value.trim();
        const invalid = name === '' ? this._t('nameEmpty') : this._nameError(name);
        this._flagField(field, invalid);
        if (invalid) {
            this._showError(invalid);
            field.focus({ preventScroll: true });
            return;
        }
        this._clearError();
        this._setBusy(save, true);
        try {
            const reply = await postJson(this.renameUrl, {
                entity_id: Number(row.dataset.entityId),
                friendly_name: name,
            }, this._t('renameFailed'));
            const saved = typeof reply.friendly_name === 'string' && reply.friendly_name !== '' ? reply.friendly_name : name;
            row.querySelectorAll('[data-hyperion-passkey-name], [data-hyperion-passkey-row-name]').forEach((el) => {
                el.textContent = saved;
            });
            field.defaultValue = saved;
            field.value = saved;
            this._setBusy(save, false);
            this._closeRename(row, false);
            announce(this._t('renamed'));
        } catch (error) {
            this._setBusy(save, false);
            this._showError(error instanceof PasskeyError && error.message ? error.message : this._t('renameFailed'));
            field.focus({ preventScroll: true });
        }
    }

    async _delete(row, button) {
        if (this._busy) return;
        const name = this._rowName(row) || this._t('unnamed');
        const ok = await HyperionConfirm.ask(this._t('deleteQuestion', name), { confirmLabel: this._t('deleteConfirm') });
        if (!ok || !row.isConnected) return;
        this._clearError();
        this._setBusy(button, true);
        try {
            await postJson(this.deleteUrl, { entity_id: String(row.dataset.entityId ?? '') }, this._t('deleteFailed'), { form: true });
        } catch (error) {
            this._setBusy(button, false);
            this._showError(error instanceof PasskeyError && error.message ? error.message : this._t('deleteFailed'));
            if (button.isConnected) button.focus({ preventScroll: true });
            return;
        }
        this._setBusy(button, false);
        const rows = [...this.querySelectorAll('[data-hyperion-passkey-row]')];
        const index = rows.indexOf(row);
        const next = rows[index + 1] ?? rows[index - 1] ?? null;
        row.remove();
        if (!this.querySelector('[data-hyperion-passkey-row]')) {
            this.querySelector('[data-hyperion-passkey-list]')?.remove();
            this.querySelector('[data-hyperion-passkey-empty]')?.removeAttribute('hidden');
        }
        restoreLostFocus([
            () => next?.querySelector('[data-hyperion-passkey-delete]'),
            () => this.querySelector('[data-hyperion-passkey-add]'),
        ]);
        announce(this._t('deleted'));
    }
}
