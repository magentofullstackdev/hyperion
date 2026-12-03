// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The map adapter interface: a module that draws pickup points on a map of
 * its choice. The published shapes live in `extension-api.d.ts`; this
 * module adds the factory the adapter module exports.
 */
import type { PickupMapAdapter, PickupMapConfig, PickupMapPoint } from '../../extension-api.js';

export type { PickupMapAdapter, PickupMapConfig, PickupMapPoint };

/** The default export of an adapter module. */
export type PickupMapAdapterFactory = () => PickupMapAdapter;
