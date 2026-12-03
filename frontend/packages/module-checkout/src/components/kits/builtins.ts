// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The shipping kits: first-party shipping extension elements that any
 * module registers by name (`kit` in `Shipping\ExtensionPool`) instead of a
 * module URL and a tag. Each kit is a chunk of its own, resolved through the
 * loader's built-in ids (`kit-<name>`), so a store that registers no kit
 * downloads none. Imported by the shipping extension host, which itself
 * loads only when the store has shipping extensions.
 */
import type { ShippingExtensionConfig } from '../../../extension-api.js';
import { registerBuiltinModule } from '../../extension/loader.js';

export type ShippingKit = NonNullable<ShippingExtensionConfig['kit']>;

/** The element of each kit. The tags keep the checkout's own prefix: they are not public surface. */
export const KIT_TAGS: Readonly<Record<ShippingKit, string>> = Object.freeze({
    'pickup-points': 'hc-pickup-points',
    'delivery-date': 'hc-delivery-date',
    'delivery-note': 'hc-delivery-note',
    'store-pickup': 'hc-store-pickup',
});

/** The tag of a kit id; null for an id the checkout does not know (the id is server data). */
export function kitTag(kit: unknown): string | null {
    return typeof kit === 'string' && Object.prototype.hasOwnProperty.call(KIT_TAGS, kit)
        ? KIT_TAGS[kit as ShippingKit]
        : null;
}

/** The built-in id the loader resolves a kit's module by. */
export function kitBuiltin(kit: ShippingKit): string {
    return `kit-${kit}`;
}

export function registerKitBuiltins(): void {
    registerBuiltinModule('kit-pickup-points', () => import('./pickup-points.js'));
    registerBuiltinModule('kit-delivery-date', () => import('./delivery-date.js'));
    registerBuiltinModule('kit-delivery-note', () => import('./delivery-note.js'));
    registerBuiltinModule('kit-store-pickup', () => import('./store-pickup.js'));
}

registerKitBuiltins();
