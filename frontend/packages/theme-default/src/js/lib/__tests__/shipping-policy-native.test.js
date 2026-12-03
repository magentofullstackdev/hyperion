// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The shipping policy fallback stays out of a browser that runs Invoker
// Commands itself: the buttons are left to the browser and act once. Kept
// in its own file because the fallback listener, once installed on a
// document, stays for the life of that document.

import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { hasInvokerCommands, installShippingPolicy } from '../shipping-policy.js';
import { installEstimateMemory } from '../estimate-memory.js';

beforeAll(() => {
    Object.defineProperty(HTMLButtonElement.prototype, 'command', { configurable: true, get() { return this.getAttribute('command') ?? ''; } });
});

afterAll(() => {
    delete HTMLButtonElement.prototype.command;
});

describe('shipping policy dialog with Invoker Commands', () => {
    test('installs nothing, so a click never opens the dialog a second time', () => {
        expect(hasInvokerCommands(document)).toBe(true);
        installShippingPolicy(document);
        installEstimateMemory(document);
        document.body.innerHTML = `
            <button type="button" commandfor="hyperion-shipping-policy" command="show-modal" data-hyperion-shipping-policy-open>See our Shipping Policy</button>
            <dialog id="hyperion-shipping-policy"><button type="button" commandfor="hyperion-shipping-policy" command="close" data-hyperion-shipping-policy-close>Close</button></dialog>`;
        const dialog = document.querySelector('dialog');
        const showModal = vi.spyOn(dialog, 'showModal');
        const close = vi.spyOn(dialog, 'close');
        document.querySelector('[data-hyperion-shipping-policy-open]').click();
        expect(showModal).not.toHaveBeenCalled();
        dialog.showModal();
        showModal.mockClear();
        document.querySelector('[data-hyperion-shipping-policy-close]').click();
        expect(close).not.toHaveBeenCalled();
        expect(dialog.open).toBe(true);
    });
});
