// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// The page of an install without a declared child theme, while the deferred
// scripts are still running: nothing waits for DOMContentLoaded.
beforeAll(() => {
    Object.defineProperty(document, 'readyState', { configurable: true, get: () => 'interactive' });
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ domContentLoadedEventStart: 0 }]);
});

afterAll(() => {
    delete document.readyState;
    vi.restoreAllMocks();
});

describe('entry without a declared child theme', () => {
    it('registers the dialog while it loads and requests chunks without waiting for the deferred scripts', async () => {
        await import('../../entry.js');
        expect(customElements.get('hyperion-confirm')).toBeDefined();
        // The registration modules ask the same registry before they define.
        expect(window.hyperion.isClaimed('hyperion-confirm')).toBe(true);
        await vi.waitFor(() => expect(customElements.get('hyperion-dropdown')).toBeDefined(), { timeout: 5000 });
    });

    it('ignores a late replacement of the dialog with one warning', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const Parent = customElements.get('hyperion-confirm');
        expect(window.hyperion.define('hyperion-confirm', class extends HTMLElement {})).toBe(false);
        expect(customElements.get('hyperion-confirm')).toBe(Parent);
        expect(warn).toHaveBeenCalledTimes(1);
    });
});
