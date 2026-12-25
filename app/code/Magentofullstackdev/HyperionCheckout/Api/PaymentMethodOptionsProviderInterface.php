<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Api;

use Magento\Quote\Api\Data\CartInterface;

/**
 * Describes each payment method a payment renderer entry serves: the title,
 * description and logo of its row and options of its own, on top of what the
 * entry says for all of them. Made for an entry whose `pattern` serves a
 * family of method codes; an entry with a `method` is asked for that code.
 *
 * Named by the `options_provider` item of the entry (a class name string,
 * resolved when the checkout configuration is built). The class may
 * implement `ExtensionOptionsProviderInterface` too, whose `getOptions()`
 * keeps its meaning: the options of the whole entry.
 *
 * A provider that throws for a code withholds that code only: it has no row
 * in the checkout, the other codes of the entry are not affected.
 *
 * @api
 * @since 0.9.0
 */
interface PaymentMethodOptionsProviderInterface
{
    /**
     * The row and the options of one payment method; every key is optional.
     *
     * Asked once per page for every code the entry serves among the methods
     * active on the store view. `title` and `description` are plain text,
     * printed as given: translate them here. `logo` is a view file id of an
     * image (`Vendor_Module::images/name.svg`). An entry of type `element`
     * draws its own row, its `description` and `logo` are ignored. `options`
     * are JSON serializable. Everything is printed into the page: never a
     * secret.
     *
     * @param CartInterface $quote
     * @param string $methodCode
     * @return array{title?: string, description?: string, logo?: string, options?: array<string, mixed>}
     * @throws SkipExtensionException to withhold the method from this page, without a log line
     */
    public function getMethodOptions(CartInterface $quote, string $methodCode): array;
}
