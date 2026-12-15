<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\ViewModel;

use Magentofullstackdev\HyperionCheckout\ViewModel\CheckoutSkeleton;
use PHPUnit\Framework\TestCase;

/**
 * The skeleton draws the time slots of a delivery day as radio rows up to
 * the same count as the delivery date kit, a select above it: the PHP
 * constant and the kit's `SLOT_RADIO_LIMIT` must agree, or the skeleton
 * reserves the wrong control and the page moves when the kit renders.
 *
 * The kit's source sits next to the module in the repository only; an
 * install from the Composer packages has no frontend sources and skips.
 *
 * @coversNothing
 */
class DeliverySlotLimitParityTest extends TestCase
{
    private const KIT = '/frontend/packages/module-checkout/src/components/kits/delivery-date.ts';

    public function testTheSkeletonAndTheDeliveryDateKitSwitchToASelectAtTheSameSlotCount(): void
    {
        $file = dirname(__DIR__, 7) . self::KIT;
        if (!is_file($file)) {
            self::markTestSkipped('The frontend sources are not next to the module (' . $file . ').');
        }
        $source = (string) file_get_contents($file);

        self::assertSame(
            1,
            preg_match('/^export const SLOT_RADIO_LIMIT\s*=\s*(\d+)\s*;/m', $source, $match),
            'delivery-date.ts no longer exports SLOT_RADIO_LIMIT as a number'
        );
        self::assertSame((int) $match[1], CheckoutSkeleton::DELIVERY_SLOT_RADIO_LIMIT);
    }
}
