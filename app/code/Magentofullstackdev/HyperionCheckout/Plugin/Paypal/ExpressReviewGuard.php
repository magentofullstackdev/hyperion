<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Plugin\Paypal;

use Magentofullstackdev\HyperionCheckout\Model\Cart\PaymentReturnMarker;
use Magentofullstackdev\HyperionCheckout\Model\Cart\ReviewAccess;

/**
 * Sends a visitor who is not signed in back to the cart when the PayPal
 * Express review page would show, or place an order with, what a remembered
 * customer left on the cart.
 *
 * Core's review, place order and shipping method actions of PayPal Express
 * work on the session's quote as soon as its payment holds a PayPal payer id
 * (`Magento\Paypal\Model\Express\Checkout::prepareOrderReview()`), without the
 * token of the session. On a cart Persistent Shopping Cart restored, payer id,
 * token and addresses can be those of a payment the customer started on the
 * same device: paypal/express/review would print the customer's PayPal
 * address and email, paypal/express/placeOrder would place the order on them.
 * Such a cart passes only when this session's own return from PayPal filled it
 * (`PaymentReturnMarker::PAYPAL_EXPRESS`, written by `ExpressReturnMarker`);
 * anything else is refused (`ReviewAccess`). A signed-in customer and a guest
 * with a cart of their own keep core's flow.
 *
 * Declared in `etc/frontend/di.xml`, by name, on the abstract actions
 * `Magento\Paypal\Controller\Express\AbstractExpress\Review`, `PlaceOrder`,
 * `SaveShippingMethod` and `UpdateShippingMethods`, which the routes of
 * `paypal/express/*` and `paypal/payflowexpress/*` extend. The return actions
 * (`ReturnAction`, `OnAuthorization`), the start, the token request, the
 * sessionless shipping options callback and the notifications of PayPal are
 * not guarded. The decision fails closed; the action runs once, outside it.
 */
class ExpressReviewGuard
{
    /**
     * @param ReviewAccess $reviewAccess
     */
    public function __construct(private readonly ReviewAccess $reviewAccess)
    {
    }

    /**
     * Runs the action, or answers the cart page when it would show another payment's data.
     *
     * @param object $subject
     * @param callable $proceed
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function aroundExecute(object $subject, callable $proceed)
    {
        return $this->reviewAccess->allows(PaymentReturnMarker::PAYPAL_EXPRESS)
            ? $proceed()
            : $this->reviewAccess->refuse();
    }
}
