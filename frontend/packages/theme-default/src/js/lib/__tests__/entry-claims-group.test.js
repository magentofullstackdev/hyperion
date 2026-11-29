// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { define, isClaimed } from '../registry.js';

// A chunk that groups several components evaluates all their registration
// modules, whichever element made the loader request it. The page has the
// hook of the entry (`window.hyperion`), as after `entry.js` ran.
let warn;
let error;
/** The console calls of the theme, without Lit's notice of its development build. */
const theme = (spy) => spy.mock.calls.filter((call) => !String(call[0]).startsWith('Lit is in dev mode'));
beforeEach(() => {
    window.hyperion = { define, isClaimed };
    warn = vi.spyOn(console, 'warn');
    error = vi.spyOn(console, 'error');
});

afterEach(() => {
    delete window.hyperion;
    vi.restoreAllMocks();
});

describe('registration modules inside a loaded group', () => {
    it('leave a claimed tag undefined and log nothing, while the other members define their tags', async () => {
        define('hyperion-messages', null);
        class ChildNotification extends HTMLElement {}
        define('hyperion-notification', ChildNotification);

        await import('../../components/hyperion-dropdown.js');
        await import('../../components/hyperion-notification.js');
        await import('../../components/hyperion-messages.js');

        const { HyperionDropdown } = await import('../../components/dropdown.js');
        expect(customElements.get('hyperion-dropdown')).toBe(HyperionDropdown);
        expect(customElements.get('hyperion-notification')).toBe(ChildNotification);
        expect(customElements.get('hyperion-messages')).toBeUndefined();
        expect(theme(warn)).toEqual([]);
        expect(theme(error)).toEqual([]);
    });

    it('define an unclaimed tag with the theme class', async () => {
        await import('../../components/hyperion-list-toggle.js');
        const { HyperionListToggle } = await import('../../components/list-toggle.js');
        expect(customElements.get('hyperion-list-toggle')).toBe(HyperionListToggle);
        expect(isClaimed('hyperion-list-toggle')).toBe(true);
        expect(theme(warn)).toEqual([]);
    });

    it('queue the definition when the module runs before the entry', async () => {
        delete window.hyperion;
        window.hyperionQueue = [];
        await import('../../components/hyperion-order-cancel.js');
        expect(window.hyperionQueue).toHaveLength(1);
        expect(window.hyperionQueue[0][0]).toBe('hyperion-order-cancel');
        expect(customElements.get('hyperion-order-cancel')).toBeUndefined();

        vi.resetModules();
        await import('../registry.js');
        const { HyperionOrderCancel } = await import('../../components/order-cancel.js');
        expect(customElements.get('hyperion-order-cancel')?.name).toBe(HyperionOrderCancel.name);
    });
});
