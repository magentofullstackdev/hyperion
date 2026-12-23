// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-passkey: passkey sign-in (button and autofill), the enrollment
// banner and the passkey list, against a mocked WebAuthn API and fetch.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import '../hyperion-passkey.js';
import { passkeyNavigation, resetPasskeySection, bufferToBase64url } from '../passkey.js';
import { HyperionConfirm } from '../confirm.js';
import { FORBIDDEN_PALETTE_REGEX, HEX_COLOR_REGEX } from './helpers.js';

const SOURCE = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '..', 'passkey.js'), 'utf8');

const LABELS = {
    canceled: 'Canceled or no passkey here.',
    optionsError: 'Unable to sign in with passkey.',
    verifyError: 'Verification failed.',
    failed: 'Sign-in failed.',
    conditionalError: 'Sign-in did not complete.',
    signedIn: 'Signed in.',
    unsupported: 'Unsupported.',
    insecure: 'Insecure.',
    nameTooLong: 'Too long.',
    nameInvalid: 'Invalid name.',
    nameEmpty: 'Empty name.',
    registrationFailed: 'Registration failed.',
    registered: 'Registered.',
    registrationCanceled: 'Registration canceled.',
    alreadyRegistered: 'Already registered.',
    renamed: 'Renamed.',
    renameFailed: 'Rename failed.',
    deleteQuestion: 'Delete "%1"?',
    deleteConfirm: 'Delete',
    unnamed: 'this passkey',
    deleted: 'Deleted.',
    deleteFailed: 'Delete failed.',
    browser: 'Browser',
    namePattern: '%1 on %2',
};

const ORIGIN = window.location.origin;
const bytes = (...values) => new Uint8Array(values).buffer;
const OPTIONS = { challenge: 'AQID', rpId: 'shop.test', userVerification: 'preferred', timeout: 60000, challengeToken: 'token-1', allowCredentials: [{ type: 'public-key', id: 'BAU' }] };
const ASSERTION = {
    id: 'cred-1',
    rawId: bytes(9, 9),
    type: 'public-key',
    response: { clientDataJSON: bytes(1), authenticatorData: bytes(2), signature: bytes(3), userHandle: bytes(4) },
};
const CREATION_OPTIONS = {
    challenge: 'AQID',
    rp: { name: 'Shop', id: 'shop.test' },
    user: { id: 'BwgJ', name: 'roni_cost@example.com', displayName: 'Veronica' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
    authenticatorSelection: { residentKey: 'required' },
    attestation: 'none',
    timeout: 60000,
    challengeToken: 'reg-token',
};
const ATTESTATION = {
    id: 'cred-new',
    rawId: bytes(7),
    type: 'public-key',
    response: { clientDataJSON: bytes(1), attestationObject: bytes(5), getTransports: () => ['internal'] },
};

let routes;
let fetchMock;
let credentials;

function json(body, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function route(path, reply) {
    routes.set(path, reply);
}

function callsTo(path) {
    return fetchMock.mock.calls.filter(([url]) => String(url).includes(path));
}

function bodyOf(call) {
    return JSON.parse(call[1].body);
}

function setAvailable(available, { conditional = false } = {}) {
    Object.defineProperty(window, 'isSecureContext', { value: available, configurable: true });
    if (available) {
        window.PublicKeyCredential = function PublicKeyCredential() {};
        window.PublicKeyCredential.isConditionalMediationAvailable = () => Promise.resolve(conditional);
    } else {
        delete window.PublicKeyCredential;
    }
}

/** A conditional get that stays pending until its signal aborts. */
function pendingUntilAborted(request) {
    return new Promise((_resolve, reject) => {
        request.signal?.addEventListener('abort', () => {
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        });
    });
}

async function flush(times = 6) {
    for (let i = 0; i < times; i += 1) await new Promise((r) => setTimeout(r, 0));
}

function loginMarkup({ conditional = false } = {}) {
    return `
        <form id="login-form">
            <input type="email" id="email" name="login[username]" autocomplete="username" value="roni_cost@example.com">
            <hyperion-passkey mode="login" ${conditional ? 'conditional' : ''}
                options-url="${ORIGIN}/passkey/authentication/options/"
                verify-url="${ORIGIN}/passkey/authentication/verify/"
                labels='${JSON.stringify(LABELS)}'>
                <div class="invisible" data-hyperion-passkey-panel>
                    <button type="button" data-hyperion-passkey-signin>
                        <span data-hyperion-passkey-label>Sign in with Passkey</span>
                        <span class="invisible" data-hyperion-passkey-busy>Waiting</span>
                    </button>
                    <p role="alert" data-hyperion-passkey-alert></p>
                </div>
            </hyperion-passkey>
        </form>`;
}

async function mountLogin(options) {
    document.body.innerHTML = loginMarkup(options);
    const el = document.querySelector('hyperion-passkey');
    await el.updateComplete;
    await flush();
    return el;
}

function manageMarkup(rows = [{ id: 11, name: 'Chrome on Linux' }, { id: 12, name: 'Phone' }]) {
    const rowHtml = rows.map((row) => `
        <tr data-hyperion-passkey-row data-entity-id="${row.id}">
            <td>
                <span data-hyperion-passkey-name>${row.name}</span>
                <form hidden data-hyperion-passkey-rename-form>
                    <label>Passkey name <input type="text" value="${row.name}" data-hyperion-passkey-rename-field></label>
                    <button type="submit" data-hyperion-passkey-rename-save>Save</button>
                    <button type="button" data-hyperion-passkey-rename-cancel>Cancel</button>
                </form>
            </td>
            <td>
                <button type="button" data-hyperion-passkey-rename>Rename <span data-hyperion-passkey-row-name>${row.name}</span></button>
                <button type="button" data-hyperion-passkey-delete>Delete <span data-hyperion-passkey-row-name>${row.name}</span></button>
            </td>
        </tr>`).join('');
    return `
        <hyperion-passkey mode="manage"
            options-url="${ORIGIN}/passkey/registration/options/"
            verify-url="${ORIGIN}/passkey/registration/verify/"
            rename-url="${ORIGIN}/passkey/account/rename/"
            delete-url="${ORIGIN}/passkey/account/delete/"
            labels='${JSON.stringify(LABELS)}'>
            <p hidden data-hyperion-passkey-empty>No passkeys.</p>
            <div data-hyperion-passkey-list><table><tbody>${rowHtml}</tbody></table></div>
            <form data-hyperion-passkey-add-form>
                <label for="new-name">Name it</label>
                <input id="new-name" type="text" data-hyperion-passkey-new-name>
                <button type="submit" data-hyperion-passkey-add>Add a Passkey</button>
            </form>
            <p id="hyperion-passkey-alert" role="alert" data-hyperion-passkey-alert></p>
        </hyperion-passkey>`;
}

async function mountManage(rows) {
    document.body.innerHTML = manageMarkup(rows);
    const el = document.querySelector('hyperion-passkey');
    await el.updateComplete;
    return el;
}

beforeEach(() => {
    routes = new Map();
    fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
        for (const [path, reply] of routes) {
            if (String(url).includes(path)) return typeof reply === 'function' ? reply() : json(reply);
        }
        return json({ errors: true, message: 'not routed' }, 404);
    });
    credentials = { get: vi.fn(), create: vi.fn() };
    Object.defineProperty(navigator, 'credentials', { value: credentials, configurable: true });
    vi.spyOn(passkeyNavigation, 'assign').mockImplementation(() => {});
    vi.spyOn(passkeyNavigation, 'reload').mockImplementation(() => {});
    resetPasskeySection();
    window.localStorage.clear();
    setAvailable(true);
});

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
    delete window.PublicKeyCredential;
});

describe('hyperion-passkey -- sign-in button', () => {
    test('a browser without WebAuthn removes the panel and sends nothing', async () => {
        setAvailable(false);
        const el = await mountLogin({ conditional: true });
        const panel = el.querySelector('[data-hyperion-passkey-panel]');
        expect(panel.hidden).toBe(true);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    test('a browser with WebAuthn shows the panel in the room it kept', async () => {
        const el = await mountLogin();
        const panel = el.querySelector('[data-hyperion-passkey-panel]');
        expect(panel.hidden).toBe(false);
        expect(panel.classList.contains('invisible')).toBe(false);
    });

    test('signs in with the passkey and follows the same-origin redirect of the verify reply', async () => {
        route('/authentication/options', OPTIONS);
        route('/authentication/verify', { errors: false, redirect_url: `${ORIGIN}/customer/account/` });
        credentials.get.mockResolvedValue(ASSERTION);
        const el = await mountLogin();
        el.querySelector('[data-hyperion-passkey-signin]').click();
        await vi.waitFor(() => expect(passkeyNavigation.assign).toHaveBeenCalledWith(`${ORIGIN}/customer/account/`));

        expect(bodyOf(callsTo('/authentication/options')[0])).toEqual({ email: 'roni_cost@example.com' });
        const request = credentials.get.mock.calls[0][0];
        expect(new Uint8Array(request.publicKey.challenge)).toEqual(new Uint8Array([1, 2, 3]));
        expect(new Uint8Array(request.publicKey.allowCredentials[0].id)).toEqual(new Uint8Array([4, 5]));
        expect(bodyOf(callsTo('/authentication/verify')[0])).toEqual({
            challengeToken: 'token-1',
            credential: {
                id: 'cred-1',
                rawId: bufferToBase64url(bytes(9, 9)),
                type: 'public-key',
                response: {
                    clientDataJSON: bufferToBase64url(bytes(1)),
                    authenticatorData: bufferToBase64url(bytes(2)),
                    signature: bufferToBase64url(bytes(3)),
                    userHandle: bufferToBase64url(bytes(4)),
                },
            },
        });
    });

    test('a redirect to another origin reloads the page instead', async () => {
        route('/authentication/options', OPTIONS);
        route('/authentication/verify', { errors: false, redirect_url: 'https://elsewhere.example/account/' });
        credentials.get.mockResolvedValue(ASSERTION);
        const el = await mountLogin();
        el.querySelector('[data-hyperion-passkey-signin]').click();
        await vi.waitFor(() => expect(passkeyNavigation.reload).toHaveBeenCalled());
        expect(passkeyNavigation.assign).not.toHaveBeenCalled();
    });

    test('shows the server message of a refused sign-in in the alert line', async () => {
        route('/authentication/options', OPTIONS);
        route('/authentication/verify', () => json({ errors: true, message: 'Too many failed passkey attempts.' }, 429));
        credentials.get.mockResolvedValue(ASSERTION);
        const el = await mountLogin();
        el.querySelector('[data-hyperion-passkey-signin]').click();
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-passkey-alert]').textContent).toBe('Too many failed passkey attempts.'));
        expect(passkeyNavigation.assign).not.toHaveBeenCalled();
    });

    test('a canceled ceremony shows the canceled text, ends the busy state and gives the focus back to the button', async () => {
        route('/authentication/options', OPTIONS);
        credentials.get.mockRejectedValue(Object.assign(new Error('The operation either timed out or was not allowed.'), { name: 'NotAllowedError' }));
        const el = await mountLogin();
        const button = el.querySelector('[data-hyperion-passkey-signin]');
        button.click();
        expect(button.getAttribute('aria-busy')).toBe('true');
        expect(button.hasAttribute('aria-disabled')).toBe(false);
        expect(button.disabled).toBe(false);
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-passkey-alert]').textContent).toBe(LABELS.canceled));
        expect(button.hasAttribute('aria-busy')).toBe(false);
        expect(button.hasAttribute('aria-disabled')).toBe(false);
        expect(document.activeElement).toBe(button);
    });

    test('a second press while busy sends nothing more', async () => {
        let release;
        route('/authentication/options', () => new Promise((r) => { release = () => r(json(OPTIONS)); }));
        credentials.get.mockResolvedValue(null);
        const el = await mountLogin();
        const button = el.querySelector('[data-hyperion-passkey-signin]');
        button.click();
        button.click();
        expect(callsTo('/authentication/options')).toHaveLength(1);
        release();
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-passkey-alert]').textContent).toBe(LABELS.canceled));
    });

    test('a network failure shows a translated text, never the browser error', async () => {
        route('/authentication/options', () => Promise.reject(new TypeError('Failed to fetch')));
        const el = await mountLogin();
        el.querySelector('[data-hyperion-passkey-signin]').click();
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-passkey-alert]').textContent).toBe(LABELS.optionsError));
    });
});

describe('hyperion-passkey -- passkey autofill', () => {
    test('marks the email field with the webauthn token and keeps a conditional request pending', async () => {
        setAvailable(true, { conditional: true });
        route('/authentication/options', OPTIONS);
        credentials.get.mockImplementation(pendingUntilAborted);
        await mountLogin({ conditional: true });
        await vi.waitFor(() => expect(credentials.get).toHaveBeenCalledTimes(1));
        expect(document.getElementById('email').getAttribute('autocomplete')).toBe('username webauthn');
        expect(bodyOf(callsTo('/authentication/options')[0])).toEqual({});
        const request = credentials.get.mock.calls[0][0];
        expect(request.mediation).toBe('conditional');
        expect(request.publicKey.timeout).toBeUndefined();
    });

    test('the button aborts the pending autofill request before its own ceremony and arms it again after a failure', async () => {
        setAvailable(true, { conditional: true });
        route('/authentication/options', OPTIONS);
        credentials.get.mockImplementation((request) => (request.mediation === 'conditional'
            ? pendingUntilAborted(request)
            : Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' }))));
        const el = await mountLogin({ conditional: true });
        await vi.waitFor(() => expect(credentials.get).toHaveBeenCalledTimes(1));
        const conditionalSignal = credentials.get.mock.calls[0][0].signal;

        el.querySelector('[data-hyperion-passkey-signin]').click();
        expect(conditionalSignal.aborted).toBe(true);
        await vi.waitFor(() => expect(credentials.get).toHaveBeenCalledTimes(3));
        expect(credentials.get.mock.calls[1][0].mediation).toBeUndefined();
        expect(credentials.get.mock.calls[2][0].mediation).toBe('conditional');
    });

    test('a failing autofill request is armed again at most three times', async () => {
        setAvailable(true, { conditional: true });
        route('/authentication/options', OPTIONS);
        credentials.get.mockRejectedValue(Object.assign(new Error('ended'), { name: 'NotAllowedError' }));
        const el = await mountLogin({ conditional: true });
        await flush(30);
        expect(credentials.get).toHaveBeenCalledTimes(4);
        // The browser ended the request on its own: nothing for the shopper to read.
        expect(el.querySelector('[data-hyperion-passkey-alert]').textContent).toBe('');
    });

    test('the checkout element marks a field rendered after it and reloads after a passkey sign-in', async () => {
        setAvailable(true, { conditional: true });
        route('/authentication/options', OPTIONS);
        route('/authentication/verify', { errors: false, redirect_url: `${ORIGIN}/customer/account/` });
        credentials.get.mockResolvedValue(ASSERTION);
        document.body.innerHTML = `<div id="app"></div>
            <hyperion-passkey mode="conditional" hidden
                options-url="${ORIGIN}/passkey/authentication/options/"
                verify-url="${ORIGIN}/passkey/authentication/verify/"
                email-selector="checkout-email input[type=email]"
                labels='${JSON.stringify(LABELS)}'></hyperion-passkey>`;
        const el = document.querySelector('hyperion-passkey');
        const signedIn = vi.fn();
        document.addEventListener('hyperion-passkey-signed-in', signedIn);
        await el.updateComplete;
        await flush();
        document.getElementById('app').innerHTML = '<checkout-email><input type="email" name="email" autocomplete="email"></checkout-email>';
        await vi.waitFor(() => expect(document.querySelector('checkout-email input').getAttribute('autocomplete')).toBe('email webauthn'));
        await vi.waitFor(() => expect(passkeyNavigation.reload).toHaveBeenCalled());
        expect(passkeyNavigation.assign).not.toHaveBeenCalled();
        expect(signedIn).toHaveBeenCalledTimes(1);
        document.removeEventListener('hyperion-passkey-signed-in', signedIn);
    });

    test('a field rendered again is marked when it takes the focus', async () => {
        setAvailable(true, { conditional: true });
        route('/authentication/options', OPTIONS);
        credentials.get.mockImplementation(pendingUntilAborted);
        await mountLogin({ conditional: true });
        await vi.waitFor(() => expect(credentials.get).toHaveBeenCalled());
        const field = document.getElementById('email');
        field.setAttribute('autocomplete', 'off');
        field.focus();
        expect(field.getAttribute('autocomplete')).toBe('username webauthn');
    });
});

describe('hyperion-passkey -- enrollment banner', () => {
    function promptMarkup() {
        return `<h1 id="hyperion-account-heading">My Account</h1>
            <hyperion-passkey mode="enroll" hidden section-url="${ORIGIN}/customer/section/load/">
                <section><a href="/passkey/account/">Set up a Passkey</a>
                <button type="button" data-hyperion-passkey-prompt-dismiss>Not now</button></section>
            </hyperion-passkey>`;
    }

    test('reads the passkey section once for the page and shows the banner when it asks for it', async () => {
        route('/customer/section/load', { passkey: { show_enrollment_prompt: true } });
        document.body.innerHTML = promptMarkup() + promptMarkup().replace('<h1 id="hyperion-account-heading">My Account</h1>', '');
        const [first, second] = document.querySelectorAll('hyperion-passkey');
        await vi.waitFor(() => expect(first.hidden).toBe(false));
        await vi.waitFor(() => expect(second.hidden).toBe(false));
        const calls = callsTo('/customer/section/load');
        expect(calls).toHaveLength(1);
        expect(new URL(calls[0][0]).searchParams.get('sections')).toBe('passkey');
        expect(calls[0][1].headers['X-Requested-With']).toBe('XMLHttpRequest');
    });

    test('stays hidden for a customer who already has a passkey', async () => {
        route('/customer/section/load', { passkey: { show_enrollment_prompt: false } });
        document.body.innerHTML = promptMarkup();
        await flush();
        expect(callsTo('/customer/section/load')).toHaveLength(1);
        expect(document.querySelector('hyperion-passkey').hidden).toBe(true);
    });

    test('"Not now" hides the banner, snoozes it and moves the focus to the page heading', async () => {
        route('/customer/section/load', { passkey: { show_enrollment_prompt: true } });
        document.body.innerHTML = promptMarkup();
        const el = document.querySelector('hyperion-passkey');
        await vi.waitFor(() => expect(el.hidden).toBe(false));
        const dismiss = el.querySelector('[data-hyperion-passkey-prompt-dismiss]');
        dismiss.focus();
        dismiss.click();
        expect(el.hidden).toBe(true);
        expect(window.localStorage.getItem('passkey_enrollment_dismiss_count')).toBe('1');
        expect(Number(window.localStorage.getItem('passkey_enrollment_dismissed_at'))).toBeGreaterThan(0);
        expect(document.activeElement).toBe(document.getElementById('hyperion-account-heading'));

        resetPasskeySection();
        document.body.innerHTML = promptMarkup();
        await flush();
        expect(callsTo('/customer/section/load')).toHaveLength(1);
        expect(document.querySelector('hyperion-passkey').hidden).toBe(true);
    });

    test('a browser without WebAuthn never asks', async () => {
        setAvailable(false);
        document.body.innerHTML = promptMarkup();
        await flush();
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe('hyperion-passkey -- passkey list', () => {
    test('fills the name field with a suggestion from the browser and the platform', async () => {
        vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36');
        const el = await mountManage();
        expect(el.querySelector('[data-hyperion-passkey-new-name]').value).toBe('Chrome on Linux');
    });

    test('adds a passkey with its name, announces it and reloads the list', async () => {
        route('/registration/options', CREATION_OPTIONS);
        route('/registration/verify', { errors: false, message: 'ok' });
        credentials.create.mockResolvedValue(ATTESTATION);
        const el = await mountManage();
        el.querySelector('[data-hyperion-passkey-new-name]').value = '  Work laptop ';
        el.querySelector('[data-hyperion-passkey-add]').click();
        await vi.waitFor(() => expect(callsTo('/registration/verify')).toHaveLength(1));

        const created = credentials.create.mock.calls[0][0].publicKey;
        expect(new Uint8Array(created.user.id)).toEqual(new Uint8Array([7, 8, 9]));
        expect(bodyOf(callsTo('/registration/options')[0])).toEqual({});
        const body = bodyOf(callsTo('/registration/verify')[0]);
        expect(body.challengeToken).toBe('reg-token');
        expect(body.friendlyName).toBe('Work laptop');
        expect(body.credential.response.transports).toEqual(['internal']);
        expect(body.credential.response.attestationObject).toBe(bufferToBase64url(bytes(5)));
        await vi.waitFor(() => expect(document.getElementById('hyperion-announce-polite').textContent).toBe(LABELS.registered));
        await vi.waitFor(() => expect(passkeyNavigation.reload).toHaveBeenCalled(), { timeout: 3000 });
    });

    test('a name with markup characters is refused before any ceremony', async () => {
        const el = await mountManage();
        const field = el.querySelector('[data-hyperion-passkey-new-name]');
        field.value = '<b>';
        el.querySelector('[data-hyperion-passkey-add]').click();
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-passkey-alert]').textContent).toBe(LABELS.nameInvalid));
        expect(field.getAttribute('aria-invalid')).toBe('true');
        expect(field.getAttribute('aria-describedby')).toBe('hyperion-passkey-alert');
        expect(fetchMock).not.toHaveBeenCalled();
    });

    test('a device that already holds a passkey for the account says so', async () => {
        route('/registration/options', CREATION_OPTIONS);
        credentials.create.mockRejectedValue(Object.assign(new Error('x'), { name: 'InvalidStateError' }));
        const el = await mountManage();
        el.querySelector('[data-hyperion-passkey-add]').click();
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-passkey-alert]').textContent).toBe(LABELS.alreadyRegistered));
        expect(document.activeElement).toBe(el.querySelector('[data-hyperion-passkey-add]'));
    });

    test('an insecure page says that passkeys need HTTPS', async () => {
        setAvailable(false);
        const el = await mountManage();
        el.querySelector('[data-hyperion-passkey-add]').click();
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-passkey-alert]').textContent).toBe(LABELS.insecure));
    });

    test('renames a passkey in its row and gives the focus back to Rename', async () => {
        route('/account/rename', { errors: false, friendly_name: 'Office' });
        const el = await mountManage();
        const row = el.querySelector('[data-hyperion-passkey-row]');
        row.querySelector('[data-hyperion-passkey-rename]').click();
        const field = row.querySelector('[data-hyperion-passkey-rename-field]');
        expect(row.querySelector('[data-hyperion-passkey-rename-form]').hidden).toBe(false);
        expect(document.activeElement).toBe(field);
        field.value = 'Office ';
        row.querySelector('[data-hyperion-passkey-rename-save]').click();
        await vi.waitFor(() => expect(row.querySelector('[data-hyperion-passkey-name]').textContent).toBe('Office'));
        expect(bodyOf(callsTo('/account/rename')[0])).toEqual({ entity_id: 11, friendly_name: 'Office' });
        expect(callsTo('/account/rename')[0][1].headers['Content-Type']).toBe('application/json');
        expect([...row.querySelectorAll('[data-hyperion-passkey-row-name]')].map((n) => n.textContent)).toEqual(['Office', 'Office']);
        expect(row.querySelector('[data-hyperion-passkey-rename-form]').hidden).toBe(true);
        expect(document.activeElement).toBe(row.querySelector('[data-hyperion-passkey-rename]'));
    });

    test('Escape leaves the rename field with the saved name', async () => {
        const el = await mountManage();
        const row = el.querySelector('[data-hyperion-passkey-row]');
        row.querySelector('[data-hyperion-passkey-rename]').click();
        const field = row.querySelector('[data-hyperion-passkey-rename-field]');
        field.value = 'Something else';
        field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(field.value).toBe('Chrome on Linux');
        expect(row.querySelector('[data-hyperion-passkey-rename-form]').hidden).toBe(true);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    test('an empty name is refused without a request', async () => {
        const el = await mountManage();
        const row = el.querySelector('[data-hyperion-passkey-row]');
        row.querySelector('[data-hyperion-passkey-rename]').click();
        row.querySelector('[data-hyperion-passkey-rename-field]').value = '   ';
        row.querySelector('[data-hyperion-passkey-rename-save]').click();
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-passkey-alert]').textContent).toBe(LABELS.nameEmpty));
        expect(fetchMock).not.toHaveBeenCalled();
    });

    test('deletes a passkey after the confirmation dialog and moves the focus to the next row', async () => {
        route('/account/delete', { errors: false, message: 'Passkey deleted.' });
        const ask = vi.spyOn(HyperionConfirm, 'ask').mockResolvedValue(true);
        const el = await mountManage();
        const [first, second] = el.querySelectorAll('[data-hyperion-passkey-row]');
        const button = first.querySelector('[data-hyperion-passkey-delete]');
        button.focus();
        button.click();
        await vi.waitFor(() => expect(first.isConnected).toBe(false));
        expect(ask).toHaveBeenCalledWith('Delete "Chrome on Linux"?', { confirmLabel: 'Delete' });
        const call = callsTo('/account/delete')[0];
        expect(call[1].body).toBe('entity_id=11');
        expect(call[1].headers['Content-Type']).toBe('application/x-www-form-urlencoded');
        expect(call[1].headers['X-Requested-With']).toBe('XMLHttpRequest');
        expect(document.activeElement).toBe(second.querySelector('[data-hyperion-passkey-delete]'));
        await vi.waitFor(() => expect(document.getElementById('hyperion-announce-polite').textContent).toBe(LABELS.deleted));
    });

    test('deleting the last passkey shows the empty state', async () => {
        route('/account/delete', { errors: false });
        vi.spyOn(HyperionConfirm, 'ask').mockResolvedValue(true);
        const el = await mountManage([{ id: 5, name: 'Only one' }]);
        el.querySelector('[data-hyperion-passkey-delete]').click();
        await vi.waitFor(() => expect(el.querySelector('[data-hyperion-passkey-list]')).toBeNull());
        expect(el.querySelector('[data-hyperion-passkey-empty]').hidden).toBe(false);
        expect(document.activeElement).toBe(el.querySelector('[data-hyperion-passkey-add]'));
    });

    test('a declined confirmation deletes nothing', async () => {
        vi.spyOn(HyperionConfirm, 'ask').mockResolvedValue(false);
        const el = await mountManage();
        el.querySelector('[data-hyperion-passkey-delete]').click();
        await flush();
        expect(fetchMock).not.toHaveBeenCalled();
        expect(el.querySelectorAll('[data-hyperion-passkey-row]')).toHaveLength(2);
    });
});

describe('hyperion-passkey -- requests and theming', () => {
    test('every request carries X-Requested-With and stays on the same origin', async () => {
        route('/authentication/options', OPTIONS);
        route('/authentication/verify', { errors: false, redirect_url: `${ORIGIN}/customer/account/` });
        credentials.get.mockResolvedValue(ASSERTION);
        const el = await mountLogin();
        el.querySelector('[data-hyperion-passkey-signin]').click();
        await vi.waitFor(() => expect(passkeyNavigation.assign).toHaveBeenCalled());
        expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
        for (const [, init] of fetchMock.mock.calls) {
            expect(init.headers['X-Requested-With']).toBe('XMLHttpRequest');
            expect(init.credentials).toBe('same-origin');
            expect(init.method).toBe('POST');
        }
    });

    test('carries no English text, no palette class and no hex color', () => {
        expect(SOURCE).not.toMatch(FORBIDDEN_PALETTE_REGEX);
        expect(SOURCE).not.toMatch(HEX_COLOR_REGEX);
        expect(SOURCE).not.toMatch(/Sign in with Passkey|Passkey deleted|Delete "/);
    });

    test('every label the element reads is printed by a template, and every printed label is read', () => {
        const templates = resolve(dirname(fileURLToPath(import.meta.url)),
            '../../../../../../../app/design/frontend/Magentofullstackdev/hyperion/MageOS_PasskeyAuth/templates');
        const printed = new Set();
        for (const file of ['login/passkey-buttons.phtml', 'login/passkey-conditional.phtml', 'account/passkeys.phtml']) {
            const source = readFileSync(resolve(templates, file), 'utf8');
            for (const [, key] of source.matchAll(/^\s*'([A-Za-z]+)' => \(string\) __\(/gm)) printed.add(key);
        }
        const read = new Set();
        for (const [, args] of SOURCE.matchAll(/this\._t\(([^)]*)\)/g)) {
            for (const [, key] of args.matchAll(/'([a-z][A-Za-z]*)'/g)) read.add(key);
        }
        expect(read.size).toBeGreaterThan(20);
        expect([...read].filter((key) => !printed.has(key))).toEqual([]);
        expect([...printed].filter((key) => !read.has(key))).toEqual([]);
        expect(Object.keys(LABELS).sort()).toEqual([...read].sort());
    });

    test('renders in light DOM', async () => {
        const el = await mountLogin();
        expect(el.shadowRoot).toBeNull();
    });
});
