// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { HyperionConfirm } from '../../components/confirm.js';

// The page as the parent entry sees it when a child theme declared that its
// entry claims components: the child's script tag is parsed, the deferred
// scripts have not all run yet (DOMContentLoaded is still to come).
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

let warn;
beforeAll(() => {
    document.head.insertAdjacentHTML('beforeend', '<script type="module" data-hyperion-claims></script>');
    Object.defineProperty(document, 'readyState', { configurable: true, get: () => 'interactive' });
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ domContentLoadedEventStart: 0 }]);
    warn = vi.spyOn(console, 'warn');
});

afterAll(() => {
    delete document.readyState;
    vi.restoreAllMocks();
});

describe('entry with a child theme that declares its claims', () => {
    it('waits for the deferred scripts before it registers the dialog and requests chunks, so the child replaces both', async () => {
        await import('../../entry.js');
        await flush();
        expect(customElements.get('hyperion-confirm')).toBeUndefined();
        expect(customElements.get('hyperion-dropdown')).toBeUndefined();

        // The child entry runs now.
        class ChildConfirm extends HyperionConfirm {}
        window.hyperion.define('hyperion-confirm', ChildConfirm);
        window.hyperion.define('hyperion-mini-cart', null);

        document.dispatchEvent(new Event('DOMContentLoaded'));
        await vi.waitFor(() => expect(customElements.get('hyperion-dropdown')).toBeDefined(), { timeout: 5000 });
        await vi.waitFor(() => expect(customElements.get('hyperion-notification')).toBeDefined(), { timeout: 5000 });
        await flush();
        expect(customElements.get('hyperion-confirm')).toBe(ChildConfirm);
        expect(customElements.get('hyperion-mini-cart')).toBeUndefined();
        // Neither the dialog nor the mini-cart chunk tried to register over the claims.
        expect(warn).not.toHaveBeenCalled();
    });
});
