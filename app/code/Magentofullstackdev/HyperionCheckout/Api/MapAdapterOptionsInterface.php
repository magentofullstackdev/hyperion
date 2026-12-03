<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Api;

/**
 * The options a pickup map adapter receives in the browser (`init.options`
 * of its `mount()` call): a tile URL, an attribution, a script URL, a key
 * meant for the browser.
 *
 * Named by the `options` item of an entry of
 * `Model\Shipping\MapAdapterPool` (`xsi:type="object"`). A provider that
 * throws leaves the checkout without a map for that page.
 *
 * @api
 * @since 0.9.0
 */
interface MapAdapterOptionsInterface
{
    /**
     * Options of the adapter, JSON serializable.
     *
     * They are printed into the page: never a server secret.
     *
     * @return array<string, mixed>
     */
    public function getOptions(): array;
}
