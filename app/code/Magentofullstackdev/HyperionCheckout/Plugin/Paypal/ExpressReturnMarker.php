<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Plugin\Paypal;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magentofullstackdev\HyperionCheckout\Model\Cart\PaymentReturnMarker;

/**
 * Records that this session's return from PayPal filled the cart, so the
 * PayPal Express review pages may show it (`ExpressReviewGuard`).
 *
 * Around `Magento\Paypal\Model\Express\Checkout::returnFromPaypal()`, the step
 * behind both return actions (`ReturnAction` and `OnAuthorization`, the one
 * the smart buttons call), which writes the buyer's payer id, token and
 * addresses on the quote and saves it. The marker is cleared before and
 * written only after the method returned: a return that throws (a token PayPal
 * refuses) leaves no marker, also when an earlier return of the session had
 * left one. The quote is the checkout session's, the one core's actions hand
 * to the checkout model (`AbstractExpress::_getQuote()` replaces the session's
 * quote when it loads another one). Only a remembered cart is marked
 * (`PaymentReturnMarker::remember()`).
 *
 * Declared in `etc/frontend/di.xml`, by name (Magento_Paypal is optional); the
 * Payflow Express checkout model extends the class and inherits the plugin.
 */
class ExpressReturnMarker
{
    /**
     * @param CheckoutSession $checkoutSession
     * @param PaymentReturnMarker $marker
     */
    public function __construct(
        private readonly CheckoutSession $checkoutSession,
        private readonly PaymentReturnMarker $marker
    ) {
    }

    /**
     * Clears the marker, runs the return, then marks the cart.
     *
     * @param object $subject
     * @param callable $proceed
     * @param mixed $arguments the token, the payer id
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function aroundReturnFromPaypal(object $subject, callable $proceed, mixed ...$arguments)
    {
        $this->marker->forget(PaymentReturnMarker::PAYPAL_EXPRESS);
        $result = $proceed(...$arguments);
        $this->marker->remember(PaymentReturnMarker::PAYPAL_EXPRESS, $this->checkoutSession->getQuote());

        return $result;
    }
}
