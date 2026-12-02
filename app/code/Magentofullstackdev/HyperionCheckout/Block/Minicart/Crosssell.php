<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Block\Minicart;

use Magento\Checkout\Block\Cart\Crosssell as CartCrosssell;

/**
 * Cross-sell row of the mini-cart drawer: core's cart cross-sell selection
 * (the last added product's cross-sells first), except that it only READS
 * the checkout session's last added product id. Core's block clears that
 * value when it reads it, so a drawer opened after an add would take it from
 * the cart page, which renders core's block and expects to find it there.
 */
class Crosssell extends CartCrosssell
{
    /**
     * The id of the product last added to the cart, left in the session.
     *
     * @return int|null
     */
    protected function _getLastAddedProductId()
    {
        // The second argument of getData() (clear) stays false.
        $productId = $this->_checkoutSession->getData('last_added_product_id');

        return $productId === null || $productId === '' ? null : (int) $productId;
    }
}
