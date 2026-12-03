// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setCheckoutConfig } from '../../../bootstrap-config.js';
import {
    loadExtensionElement,
    resetExtensionLoaderForTests,
    setModuleImporterForTests,
} from '../../../extension/loader.js';
import type { CheckoutConfig } from '../../../types/config.js';
import { KIT_TAGS, kitBuiltin, kitTag, registerKitBuiltins } from '../builtins.js';

describe('shipping kit registration', () => {
    const importer = vi.fn(() => Promise.resolve({}));

    beforeEach(() => {
        setCheckoutConfig({ hyperion: { extensionApi: '1.0-beta', staticOrigins: [] } } as unknown as CheckoutConfig);
        resetExtensionLoaderForTests(() => 'https://shop.example');
        setModuleImporterForTests(importer);
        importer.mockClear();
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        setModuleImporterForTests(null);
        vi.restoreAllMocks();
    });

    it('maps the four kit ids to their internal tags and built-in ids', () => {
        expect(KIT_TAGS).toEqual({
            'pickup-points': 'hc-pickup-points',
            'delivery-date': 'hc-delivery-date',
            'delivery-note': 'hc-delivery-note',
            'store-pickup': 'hc-store-pickup',
        });
        expect(Object.isFrozen(KIT_TAGS)).toBe(true);
        expect(kitBuiltin('delivery-date')).toBe('kit-delivery-date');
    });

    it('knows no other kit id, also none an object inherits', () => {
        for (const id of ['lockers', '', 'toString', '__proto__', 'constructor', null, 7]) {
            expect(kitTag(id)).toBeNull();
        }
        expect(kitTag('delivery-note')).toBe('hc-delivery-note');
    });

    it.each([
        ['pickup-points', 'hc-pickup-points'],
        ['delivery-date', 'hc-delivery-date'],
        ['delivery-note', 'hc-delivery-note'],
        ['store-pickup', 'hc-store-pickup'],
    ] as const)('loads the %s kit through its built-in id, without a module URL', async (kit, tag) => {
        registerKitBuiltins();
        const result = await loadExtensionElement({ id: `entry_${kit}`, tag, moduleUrl: null, builtin: kitBuiltin(kit), internal: true });
        expect(result.state).toBe('ready');
        expect(result.elementClass).toBe(customElements.get(tag));
        expect((result.elementClass as unknown as { hyperionApi: string }).hyperionApi).toBe('1');
        expect(importer).not.toHaveBeenCalled();
    });

    it('fails a kit id the loader has no module for', async () => {
        registerKitBuiltins();
        const result = await loadExtensionElement({ id: 'entry', tag: 'hc-lockers', moduleUrl: null, builtin: 'kit-lockers', internal: true });
        expect(result.state).toBe('load-failed');
    });
});
