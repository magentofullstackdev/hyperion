// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-vault-add -- the account button that opens a provider's form to store a payment method.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import '../hyperion-vault-add.js';
import { VAULT_READY_TIMEOUT_MS } from '../vault-add.js';
import { resetExtensionLoader, setExtensionLoaderForTests } from '../../lib/extension-loader.js';

let tagCount = 0;

/** A tag no test used before, so each test defines its own element. */
function freshTag() {
    tagCount += 1;
    return `vendor-vault-${tagCount}`;
}

/** A vault element: records what it got, reports ready on connect unless told otherwise. */
function defineForm(tag, { ready = true, api = '1' } = {}) {
    const seen = [];
    class VaultForm extends HTMLElement {
        static hyperionApi = api;

        connectedCallback() {
            seen.push({ element: this, context: this.context, options: this.options });
            this.innerHTML = '<input type="text" name="holder"><button type="button" data-save>Save</button>';
            if (ready) {
                queueMicrotask(() => this.dispatchEvent(new CustomEvent('hyperion-vault:ready', { bubbles: true, composed: true })));
            }
        }
    }
    customElements.define(tag, VaultForm);
    return seen;
}

function entry(overrides = {}) {
    return {
        id: 'vendor_card',
        method: 'vendor_card',
        label: 'Add a card',
        url: null,
        tag: 'vendor-vault-0',
        moduleUrl: `${location.origin}/static/Vendor_Psp/js/vault.js`,
        builtin: null,
        apiVersion: '1.0-beta',
        sortOrder: 10,
        options: { brand: 'PSP' },
        phrases: { 'Card number': 'Numero della carta' },
        ...overrides,
    };
}

function mount(item) {
    const json = JSON.stringify(item).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    const holder = document.createElement('div');
    holder.innerHTML = `<hyperion-vault-add class="block" data-hyperion-vault="${json}" base-url="${location.origin}/"`
        + ' error-message="The form could not be loaded.">'
        + '<button type="button" data-hyperion-vault-open aria-expanded="false" aria-controls="form-1">Add a card</button>'
        + '<p data-hyperion-vault-error role="alert"></p>'
        + '<div id="form-1" data-hyperion-vault-mount hidden></div>'
        + '</hyperion-vault-add>';
    document.body.appendChild(holder);
    const host = holder.querySelector('hyperion-vault-add');
    return {
        host,
        button: host.querySelector('[data-hyperion-vault-open]'),
        error: host.querySelector('[data-hyperion-vault-error]'),
        box: host.querySelector('[data-hyperion-vault-mount]'),
    };
}

async function settle(rounds = 6) {
    for (let i = 0; i < rounds; i++) await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('hyperion-vault-add', () => {
    let importer;

    beforeEach(() => {
        importer = vi.fn(async () => {});
        setExtensionLoaderForTests({ importer: (url) => importer(url), origins: [location.origin] });
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        resetExtensionLoader();
        document.body.innerHTML = '';
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    test('is defined and loads nothing before the button is pressed', async () => {
        const tag = freshTag();
        const { host } = mount(entry({ tag }));
        await settle();
        expect(customElements.get('hyperion-vault-add')).toBeDefined();
        expect(host.constructor.name).toBe('HyperionVaultAdd');
        expect(importer).not.toHaveBeenCalled();
    });

    test('a press marks the button busy with aria attributes, never disabled, and swallows presses while busy', async () => {
        const tag = freshTag();
        let finish;
        importer = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
        const { button } = mount(entry({ tag }));

        button.click();
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.getAttribute('aria-busy')).toBe('true');
        expect(button.disabled).toBe(false);
        button.click();
        button.click();
        await settle();
        expect(importer).toHaveBeenCalledTimes(1);

        defineForm(tag);
        finish();
        await settle();
        expect(button.hasAttribute('aria-busy')).toBe(false);
    });

    test('creates the element with a storefront context and frozen options, then opens the form on ready', async () => {
        const tag = freshTag();
        const seen = defineForm(tag);
        const { button, box } = mount(entry({ tag }));

        button.focus();
        button.click();
        await settle();

        expect(seen).toHaveLength(1);
        const { element, context, options } = seen[0];
        expect(element.parentElement).toBe(box);
        expect(Object.isFrozen(options)).toBe(true);
        expect(options).toEqual({ brand: 'PSP' });
        expect(Object.isFrozen(context)).toBe(true);
        expect(context.apiVersion).toBe('1.0-beta');
        expect(context.t('Card number')).toBe('Numero della carta');
        for (const name of ['storefront', 'notify', 'loadScript', 'redirect']) expect(typeof context[name]).toBe('function');
        expect('cspNonce' in context).toBe(true);
        expect('getCart' in context).toBe(false);
        expect('addCurrentProductToCart' in context).toBe(false);

        expect(box.hidden).toBe(false);
        expect(button.getAttribute('aria-expanded')).toBe('true');
        expect(button.hasAttribute('aria-disabled')).toBe(false);
        // The focus goes into the form, on a control that does not raise a phone keyboard.
        expect(document.activeElement).toBe(element.querySelector('[data-save]'));
    });

    test('a press on the open form closes it, and the next press starts a fresh element', async () => {
        const tag = freshTag();
        const seen = defineForm(tag);
        const { button, box } = mount(entry({ tag }));
        button.click();
        await settle();
        expect(box.hidden).toBe(false);
        const first = seen[0].element;

        button.click();
        expect(box.hidden).toBe(true);
        expect(button.getAttribute('aria-expanded')).toBe('false');
        expect(first.isConnected).toBe(false);

        button.click();
        await settle();
        expect(box.hidden).toBe(false);
        expect(button.getAttribute('aria-expanded')).toBe('true');
        expect(seen).toHaveLength(2);
        expect(seen[1].element).not.toBe(first);
    });

    test('Escape inside the open form closes it and gives the focus back to the button', async () => {
        const tag = freshTag();
        const seen = defineForm(tag);
        const { button, box } = mount(entry({ tag }));
        button.click();
        await settle();
        const save = seen[0].element.querySelector('[data-save]');
        expect(document.activeElement).toBe(save);
        const focus = vi.spyOn(button, 'focus');

        const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        save.dispatchEvent(escape);
        expect(escape.defaultPrevented).toBe(true);
        expect(box.hidden).toBe(true);
        expect(button.getAttribute('aria-expanded')).toBe('false');
        expect(seen[0].element.isConnected).toBe(false);
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(document.activeElement).toBe(button);
    });

    test('Escape outside the form, or one the form handled, leaves it open', async () => {
        const tag = freshTag();
        const seen = defineForm(tag);
        const { button, box } = mount(entry({ tag }));
        button.click();
        await settle();

        button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        expect(box.hidden).toBe(false);
        const handled = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        handled.preventDefault();
        seen[0].element.querySelector('[data-save]').dispatchEvent(handled);
        expect(box.hidden).toBe(false);
    });

    test('hyperion-vault:added reloads the page', async () => {
        const tag = freshTag();
        const seen = defineForm(tag);
        const reload = vi.fn();
        vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, reload });
        const { button } = mount(entry({ tag }));
        button.click();
        await settle();

        seen[0].element.dispatchEvent(new CustomEvent('hyperion-vault:added', { bubbles: true, composed: true }));
        expect(reload).toHaveBeenCalledTimes(1);
    });

    test('hyperion-vault:error writes its message as capped plain text and ends the busy state', async () => {
        const tag = freshTag();
        const seen = defineForm(tag, { ready: false });
        const { button, error } = mount(entry({ tag }));
        button.click();
        await settle();
        expect(button.getAttribute('aria-busy')).toBe('true');

        const message = `<b>Declined</b> ${'x'.repeat(600)}`;
        seen[0].element.dispatchEvent(new CustomEvent('hyperion-vault:error', {
            bubbles: true, composed: true, detail: { message },
        }));
        await settle();
        expect(error.querySelector('b')).toBeNull();
        expect(error.textContent.startsWith('Declined x')).toBe(true);
        expect(error.textContent.length).toBe(300);
        expect(button.hasAttribute('aria-busy')).toBe(false);
        expect(button.hasAttribute('aria-disabled')).toBe(false);
    });

    test('an error of an open form is shown and the form stays open', async () => {
        const tag = freshTag();
        const seen = defineForm(tag);
        const { button, error, box } = mount(entry({ tag }));
        button.click();
        await settle();

        seen[0].element.dispatchEvent(new CustomEvent('hyperion-vault:error', {
            bubbles: true, composed: true, detail: { message: 'Your card was declined.' },
        }));
        await settle();
        expect(error.textContent).toBe('Your card was declined.');
        expect(box.hidden).toBe(false);
    });

    test('a module that fails to load writes the error phrase and lets the next press try again', async () => {
        const tag = freshTag();
        importer = vi.fn().mockRejectedValueOnce(new Error('404')).mockImplementation(async () => { defineForm(tag); });
        const { button, error, box } = mount(entry({ tag }));

        button.click();
        await settle();
        expect(error.textContent).toBe('The form could not be loaded.');
        expect(box.hidden).toBe(true);
        expect(button.hasAttribute('aria-busy')).toBe(false);

        button.click();
        await settle();
        expect(importer).toHaveBeenCalledTimes(2);
        expect(box.hidden).toBe(false);
        expect(error.textContent).toBe('');
    });

    test('an element that never reports ready gives up after the limit, removed, and a press tries again', async () => {
        vi.useFakeTimers();
        const tag = freshTag();
        const seen = defineForm(tag, { ready: false });
        const { button, error, box } = mount(entry({ tag }));

        button.click();
        await vi.advanceTimersByTimeAsync(0);
        expect(seen).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(VAULT_READY_TIMEOUT_MS);
        await vi.advanceTimersByTimeAsync(20);
        expect(error.textContent).toBe('The form could not be loaded.');
        expect(seen[0].element.isConnected).toBe(false);
        expect(box.hidden).toBe(true);
        expect(button.hasAttribute('aria-busy')).toBe(false);

        // A ready of the abandoned element changes nothing.
        seen[0].element.dispatchEvent(new CustomEvent('hyperion-vault:ready', { bubbles: true, composed: true }));
        expect(box.hidden).toBe(true);

        button.click();
        await vi.advanceTimersByTimeAsync(0);
        expect(seen).toHaveLength(2);
        expect(button.getAttribute('aria-busy')).toBe('true');
    });

    test('an element written for another API version is refused with the error phrase', async () => {
        const tag = freshTag();
        defineForm(tag, { api: '2' });
        const { button, error, box } = mount(entry({ tag }));
        button.click();
        await settle();
        expect(error.textContent).toBe('The form could not be loaded.');
        expect(box.childElementCount).toBe(0);
    });
});
