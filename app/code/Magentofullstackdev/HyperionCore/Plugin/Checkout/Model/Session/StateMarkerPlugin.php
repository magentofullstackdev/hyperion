<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Checkout\Model\Session;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magentofullstackdev\HyperionCore\Model\Session\StateMarker;

/**
 * The session marker cookie is set when a quote is assigned to the session.
 *
 * `setQuoteId()` with an id is how every path gives a visitor a cart: the
 * first add to cart (`Cart::save()`, whatever the form), a customer's quote
 * loaded at sign in, a replaced quote. Clearing the quote (an id of null) leaves
 * the marker. StateMarker writes nothing when the request already carries it.
 *
 * @internal
 */
class StateMarkerPlugin
{
    public function __construct(
        private readonly StateMarker $stateMarker
    ) {
    }

    /**
     * @param CheckoutSession $subject
     * @param mixed $result
     * @param mixed $quoteId
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterSetQuoteId(CheckoutSession $subject, $result, $quoteId)
    {
        if ((int) $quoteId > 0) {
            $this->stateMarker->mark();
        }
        return $result;
    }
}
