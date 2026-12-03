<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Cart;

use Magento\Quote\Model\Quote\Address\Rate;

/**
 * Which stored shipping rates the cart offers as a choice.
 *
 * The in-store pickup rate (carrier `instore`, method `pickup`) is never
 * one: core offers it for any address once its carrier is active, and a
 * quote that carries it without a pickup location chosen in the checkout
 * is refused when the order is placed. The checkout filters it the same way
 * from its list of methods. A rate the carrier answered with an error (a
 * message instead of a method) is information, not a choice.
 */
class ShippingRateRules
{
    public const PICKUP_CARRIER = 'instore';
    public const PICKUP_METHOD = 'pickup';

    /**
     * Whether the rate is the in-store pickup rate.
     *
     * @param Rate $rate
     * @return bool
     */
    public static function isPickup(Rate $rate): bool
    {
        return (string) $rate->getCarrier() === self::PICKUP_CARRIER
            && (string) $rate->getMethod() === self::PICKUP_METHOD;
    }

    /**
     * Whether the shopper may choose the rate in the cart.
     *
     * @param Rate $rate
     * @return bool
     */
    public static function isChoosable(Rate $rate): bool
    {
        return (string) $rate->getErrorMessage() === ''
            && (string) $rate->getMethod() !== ''
            && !self::isPickup($rate);
    }
}
