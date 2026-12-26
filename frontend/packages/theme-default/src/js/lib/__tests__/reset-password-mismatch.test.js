// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The two passwords of the reset form. The script of the template is run as
// the page prints it: the strings of its `implode()` joined, on the fields as
// the template and the password field name them.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const TEMPLATES = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../../../app/design/frontend/Magentofullstackdev/hyperion/Magento_Customer/templates');
const form = readFileSync(resolve(TEMPLATES, 'form/resetpassword.phtml'), 'utf8');
const field = readFileSync(resolve(TEMPLATES, 'widget/password.phtml'), 'utf8');

const MESSAGE = 'The passwords are not the same.';
const LINE_TAG = form.match(/<p id="password-confirmation-error"[^>]*><\/p>/)?.[0] ?? '';

/** The script as the browser gets it. */
function script() {
    const list = form.match(/\$matchScript = implode\("\\n", \[([\s\S]*?)\n\]\);/)[1];
    return [...list.matchAll(/^\s*'((?:[^'\\]|\\.)*)',$/gm)].map(([, line]) => line.replace(/\\(['\\])/g, '$1')).join('\n');
}

const el = (id) => document.getElementById(id);
const type = (id, value) => {
    el(id).value = value;
    el(id).dispatchEvent(new Event('input', { bubbles: true }));
};
const leave = (id) => el(id).dispatchEvent(new Event('change', { bubbles: true }));
const line = () => el('password-confirmation-error');
/** What the browser does with each field when the form is submitted; true when the form may go. */
const submit = () => [el('password').checkValidity(), el('password-confirmation').checkValidity()].every(Boolean);

describe('the reset password form with two different passwords', () => {
    beforeEach(() => {
        vi.stubGlobal('requestAnimationFrame', (callback) => { callback(0); return 0; });
        document.body.innerHTML = `<form>
            <input type="password" id="password" minlength="8" required>
            <input type="password" id="password-confirmation" required aria-describedby="password-confirmation-error"
                   data-hyperion-mismatch-message="${MESSAGE}">${LINE_TAG}
            <button>Set a New Password</button></form>`;
        new Function(script())();
    });
    afterEach(() => {
        document.body.innerHTML = '';
        vi.unstubAllGlobals();
    });

    test('the message line is in the page from the start, empty, an alert tied to the confirmation field', () => {
        expect(LINE_TAG).toContain('role="alert"');
        expect(LINE_TAG).toMatch(/\bmin-h-5\b/);
        expect(LINE_TAG).toMatch(/\btext-error-strong\b/);
        const confirmation = form.slice(form.indexOf("'field_id' => 'password-confirmation'"));
        expect(confirmation).toContain("'described_by' => 'password-confirmation-error'");
        expect(field).toContain('aria-describedby="<?= $escaper->escapeHtmlAttr($describedBy) ?>"');
        expect(field).toContain('aria-[invalid=true]:border-error');
    });

    test('shows the message and marks the field once the confirmation is left, not while it is typed', () => {
        type('password', 'longenough1');
        type('password-confirmation', 'long');
        expect(line().textContent).toBe('');
        expect(el('password-confirmation').hasAttribute('aria-invalid')).toBe(false);
        leave('password-confirmation');
        expect(line().textContent).toBe(MESSAGE);
        expect(el('password-confirmation').getAttribute('aria-invalid')).toBe('true');
    });

    test.each([['password-confirmation', 'longenough1'], ['password', 'longenough2']])('clears it as soon as the two match, changed in #%s', (id, value) => {
        type('password', 'longenough1');
        type('password-confirmation', 'longenough2');
        leave('password-confirmation');
        type(id, `${value}x`);
        expect(line().textContent).toBe(MESSAGE);
        type(id, value);
        expect(line().textContent).toBe('');
        expect(el('password-confirmation').hasAttribute('aria-invalid')).toBe(false);
        expect(submit()).toBe(true);
    });

    test('a submit is held with the message and the focus on the field, without the bubble of the browser', () => {
        type('password', 'longenough1');
        type('password-confirmation', 'longenough2');
        let shown = true;
        el('password-confirmation').addEventListener('invalid', (event) => { shown = !event.defaultPrevented; });
        expect(submit()).toBe(false);
        expect(shown).toBe(false);
        expect(line().textContent).toBe(MESSAGE);
        expect(el('password-confirmation').getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement).toBe(el('password-confirmation'));
    });

    test('a new password the browser refuses keeps the focus of the browser', () => {
        type('password', '');
        type('password-confirmation', 'longenough2');
        el('password').focus();
        expect(submit()).toBe(false);
        expect(document.activeElement).toBe(el('password'));
        expect(line().textContent).toBe(MESSAGE);
    });

    test('an empty confirmation is left to the browser', () => {
        type('password', 'longenough1');
        leave('password-confirmation');
        const refused = vi.fn();
        el('password-confirmation').addEventListener('invalid', (event) => refused(event.defaultPrevented));
        expect(submit()).toBe(false);
        expect(refused).toHaveBeenCalledWith(false);
        expect(line().textContent).toBe('');
    });
});
