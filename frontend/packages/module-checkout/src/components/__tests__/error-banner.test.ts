// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../i18n/en_US.json' with { type: 'json' };
import { createStore, setStoreForTests, type Store } from '../../store/index.js';
import { reportFailure } from '../../store/section-status.js';
import { setActiveCatalogForTests } from '../../utils/i18n.js';
import '../error-banner.js';
import type { ErrorBanner } from '../error-banner.js';

describe('<error-banner>', () => {
    let store: Store;
    let el: ErrorBanner;
    let input: HTMLInputElement;

    async function rendered(): Promise<void> {
        await new Promise((resolve) => { setTimeout(resolve, 0); });
        await el.updateComplete;
    }

    const banner = (): HTMLElement | null => el.querySelector<HTMLElement>('[data-error-banner]');

    beforeEach(async () => {
        setActiveCatalogForTests(enUS as Record<string, string>, 'en_US');
        store = createStore();
        setStoreForTests(store);
        input = document.createElement('input');
        document.body.appendChild(input);
        el = document.createElement('error-banner');
        document.body.appendChild(el);
        await el.updateComplete;
    });

    afterEach(() => {
        document.body.innerHTML = '';
        setStoreForTests(null);
    });

    it('renders nothing while there is no message', () => {
        expect(banner()).toBeNull();
    });

    it('announces the message as an alert and leaves the focus in the field the shopper is typing in', async () => {
        input.focus();

        store.globalError.set('The payment was declined.');
        await rendered();

        expect(banner()?.getAttribute('role')).toBe('alert');
        expect(banner()?.textContent).toContain('The payment was declined.');
        expect(document.activeElement).toBe(input);
        // One way of being announced: an alert that cannot be focused.
        expect(banner()?.hasAttribute('tabindex')).toBe(false);
        expect(banner()?.hasAttribute('aria-live')).toBe(false);
    });

    it('a second message does not take the focus either', async () => {
        store.globalError.set('First');
        await rendered();
        input.focus();

        store.globalError.set('Second');
        await rendered();

        expect(banner()?.textContent).toContain('Second');
        expect(document.activeElement).toBe(input);
    });

    it('Dismiss removes the message', async () => {
        store.globalError.set('The payment was declined.');
        await rendered();

        banner()?.querySelector('button')?.click();
        await rendered();

        expect(store.globalError.get()).toBeNull();
        expect(banner()).toBeNull();
    });

    it('Dismiss is a target of 24px that takes the room of its text, so the banner keeps its height', async () => {
        store.globalError.set('The payment was declined.');
        await rendered();

        // The 16px line of the text and 4px on every side, given back by the margin.
        const classes = banner()!.querySelector('button')!.classList;
        for (const name of ['text-xs', 'p-1', '-m-1']) expect(classes.contains(name), name).toBe(true);
        expect(banner()!.classList.contains('items-start')).toBe(true);
        expect(banner()!.querySelector('p')!.classList.contains('text-sm')).toBe(true);
    });

    it('shows the minimum order notice by itself, with nothing to dismiss', async () => {
        store.minimumOrderError.set('Minimum order amount is 50.');
        await rendered();

        expect(banner()?.textContent).toContain('Minimum order amount is 50.');
        expect(banner()?.querySelector('button')).toBeNull();
    });

    describe('a message that arrives off the screen', () => {
        const scrollIntoView = vi.fn();
        let top = 0;

        beforeEach(() => {
            scrollIntoView.mockClear();
            top = 0;
            // jsdom lays nothing out: the banner's box is what the test says it is.
            vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
                const y = this.hasAttribute('data-error-banner') ? top : 0;
                return { top: y, bottom: y + 60, left: 0, right: 300, width: 300, height: 60, x: 0, y, toJSON: () => ({}) } as DOMRect;
            });
            (HTMLElement.prototype as unknown as { scrollIntoView: unknown }).scrollIntoView = scrollIntoView;
        });

        afterEach(() => {
            vi.restoreAllMocks();
            delete (HTMLElement.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView;
        });

        it('is brought into view, and the focus stays where it was', async () => {
            top = -900;
            input.focus();

            store.globalError.set('PayPal gateway has rejected request.');
            await rendered();

            expect(scrollIntoView).toHaveBeenCalledTimes(1);
            expect(scrollIntoView.mock.contexts[0]).toBe(banner());
            expect(scrollIntoView.mock.calls[0][0]).toMatchObject({ block: 'center' });
            expect(document.activeElement).toBe(input);
        });

        it('moves at once for a shopper who asked for reduced motion', async () => {
            vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('prefers-reduced-motion'), media: query }));
            top = -900;
            store.globalError.set('The payment was declined.');
            await rendered();
            vi.unstubAllGlobals();

            expect(scrollIntoView.mock.calls[0][0]).toMatchObject({ behavior: 'auto' });
        });

        it('glides otherwise', async () => {
            top = -900;
            store.globalError.set('The payment was declined.');
            await rendered();

            expect(scrollIntoView.mock.calls[0][0]).toMatchObject({ behavior: 'smooth' });
        });

        it('is brought into view from under the page header and from below the screen too', async () => {
            top = 20;
            store.globalError.set('First');
            await rendered();
            top = window.innerHeight + 200;
            store.globalError.set('Second');
            await rendered();

            expect(scrollIntoView).toHaveBeenCalledTimes(2);
        });

        it('scrolls nothing for a message the shopper can see, nor again for the same message', async () => {
            top = 300;
            store.globalError.set('The payment was declined.');
            await rendered();
            top = -900;
            el.requestUpdate();
            await rendered();

            expect(scrollIntoView).not.toHaveBeenCalled();
        });

        it('scrolls nothing for the minimum order notice, which shows by itself', async () => {
            top = -900;
            store.minimumOrderError.set('Minimum order amount is 50.');
            await rendered();

            expect(scrollIntoView).not.toHaveBeenCalled();
        });
    });

    it('does not repeat the failure of a section', async () => {
        reportFailure('shipping-methods', { kind: 'network', message: 'We could not reach the store. Please try again.' }, { source: 'background' });
        await rendered();

        expect(banner()).toBeNull();
    });
});
