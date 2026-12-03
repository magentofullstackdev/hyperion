// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/** Plain text pieces of a pickup point, shared by the point components and the kits. */
import type { PickupPoint } from '../../types/pickup-point.js';

/** `Corso Buenos Aires 1, 20124 Milano`; the parts the point has. */
export function addressLine(point: PickupPoint): string {
    const street = point.address.street.filter((line) => line.trim() !== '').join(' ');
    const place = [point.address.postcode, point.address.city].filter((part) => part !== '').join(' ');
    return [street, place].filter((part) => part !== '').join(', ');
}
