// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The shipping policy dialog of the cart estimator opens and closes from its
// buttons in a browser without Invoker Commands (the test DOM has none), and
// the focus goes back to the opener when it closes.

import { beforeAll, describe, expect, test, vi } from 'vitest';
import { hasInvokerCommands, installShippingPolicy } from '../shipping-policy.js';
import { installEstimateMemory } from '../estimate-memory.js';

function estimator() {
    const wrapper = document.createElement('div');
    wrapper.id = 'hyperion-cart-items';
    wrapper.innerHTML = `
        <details open data-hyperion-cart-estimate data-hyperion-estimate-key="default" data-hyperion-estimate-outcome="none">
            <summary>Estimate Shipping and Tax</summary>
            <div><button type="button" commandfor="hyperion-shipping-policy" command="show-modal" data-hyperion-shipping-policy-open>See our Shipping Policy</button></div>
            <dialog id="hyperion-shipping-policy" aria-labelledby="hyperion-shipping-policy-title" data-hyperion-shipping-policy>
                <h2 id="hyperion-shipping-policy-title">Shipping Policy</h2>
                <button type="button" commandfor="hyperion-shipping-policy" command="close" aria-label="Close" data-hyperion-shipping-policy-close><svg aria-hidden="true"><path d="M6 18L18 6"></path></svg></button>
                <div tabindex="0">Orders ship within two days.</div>
            </dialog>
        </details>`;
    document.body.appendChild(wrapper);
    return {
        opener: wrapper.querySelector('[data-hyperion-shipping-policy-open]'),
        closer: wrapper.querySelector('[data-hyperion-shipping-policy-close]'),
        dialog: wrapper.querySelector('dialog'),
    };
}

const click = (element) => element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

beforeAll(() => {
    installEstimateMemory(document);
});

describe('shipping policy dialog without Invoker Commands', () => {
    test('the test document lacks the feature', () => {
        expect(hasInvokerCommands(document)).toBe(false);
    });

    test('the opener shows the dialog as a modal and the close button closes it', () => {
        const { opener, closer, dialog } = estimator();
        const showModal = vi.spyOn(dialog, 'showModal');
        click(opener);
        expect(showModal).toHaveBeenCalledTimes(1);
        expect(dialog.open).toBe(true);
        // A click on the icon inside the close button.
        click(closer.querySelector('path'));
        expect(dialog.open).toBe(false);
    });

    test('a second click on the opener of an open dialog does nothing', () => {
        const { opener, dialog } = estimator();
        click(opener);
        const showModal = vi.spyOn(dialog, 'showModal');
        click(opener);
        expect(showModal).not.toHaveBeenCalled();
        expect(dialog.open).toBe(true);
    });

    test('closing gives the focus back to the opener', () => {
        const { opener, closer, dialog } = estimator();
        click(opener);
        closer.focus();
        const focus = vi.spyOn(opener, 'focus');
        click(closer);
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(document.activeElement).toBe(opener);
        expect(dialog.open).toBe(false);
    });

    test('a close of the dialog itself (Escape) gives the focus back as well', () => {
        const { opener, dialog } = estimator();
        click(opener);
        dialog.querySelector('[tabindex="0"]').focus();
        // Escape on a modal dialog closes it through the same close steps.
        dialog.close();
        expect(document.activeElement).toBe(opener);
    });

    test('the focus is not taken back when it already went elsewhere or the opener is gone', () => {
        const { opener, closer, dialog } = estimator();
        const outside = document.createElement('button');
        document.body.appendChild(outside);
        click(opener);
        outside.focus();
        dialog.close();
        expect(document.activeElement).toBe(outside);

        click(opener);
        closer.focus();
        opener.remove();
        const focus = vi.spyOn(opener, 'focus');
        dialog.close();
        expect(focus).not.toHaveBeenCalled();
    });

    test('an estimator swapped in later is served by the same listener', () => {
        estimator().opener.closest('#hyperion-cart-items').remove();
        const { opener, dialog } = estimator();
        click(opener);
        expect(dialog.open).toBe(true);
    });

    test('a canceled click and a button naming no dialog are left alone', () => {
        const { opener, dialog } = estimator();
        opener.addEventListener('click', (event) => event.preventDefault(), { once: true });
        click(opener);
        expect(dialog.open).toBe(false);

        opener.setAttribute('commandfor', 'missing');
        click(opener);
        expect(dialog.open).toBe(false);
    });

    test('installing again adds no second listener', () => {
        installShippingPolicy(document);
        installEstimateMemory(document);
        const { opener, dialog } = estimator();
        const showModal = vi.spyOn(dialog, 'showModal');
        click(opener);
        expect(showModal).toHaveBeenCalledTimes(1);
    });
});
