// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * A pickup point (a locker, a shop that holds parcels, a store) as the
 * point components draw it, and the options of the `pickup-points` kit.
 * The published shapes live in `extension-api.d.ts`; this module adds the
 * parts the components and the kit name on their own.
 */
import type { PickupPoint, PickupPointsKitOptions, PickupSearchBy } from '../../extension-api.js';

export type { PickupPoint, PickupPointsKitOptions, PickupSearchBy };

/** The postal address of a point. */
export type PickupPointAddress = PickupPoint['address'];

/** One opening interval of a week day (1 = Monday ... 7 = Sunday), local time of the point. */
export type PickupOpeningHours = NonNullable<PickupPoint['openingHours']>[number];

/** The ISO week day of an opening interval. */
export type PickupWeekDay = PickupOpeningHours['day'];

/** A point type the search may filter on, with the text of its button. */
export interface PickupPointType {
    readonly code: string;
    readonly label: string;
}

/** The state of a result list. */
export type PickupListStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

/** How a distance is written. */
export type DistanceUnit = 'km' | 'mi';
