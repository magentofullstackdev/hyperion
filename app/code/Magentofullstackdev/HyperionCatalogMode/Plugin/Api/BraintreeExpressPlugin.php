<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalogMode\Plugin\Api;

use Magentofullstackdev\HyperionCatalogMode\Model\ApiRestriction;

/**
 * Refuses the express checkout endpoints of the Braintree module to a user
 * that may not purchase: `POST /V1/paypal/oneClick` builds a new cart with
 * the product of the page without the cart item repository the other guards
 * watch, and `POST /V1/paypal/lineItems` prepares the amounts a wallet
 * payment is authorized for.
 *
 * Declared in `etc/webapi_rest/di.xml` only, by name, on
 * `PayPal\Braintree\Api\PayPalOneClickInterface` and
 * `PayPal\Braintree\Api\GetLineItemsAndAmountBreakDownInterface` (both
 * `execute()`): the module is optional, so its types are never named in PHP.
 * The shipping callback the wallet's servers call has no user and stays open.
 */
class BraintreeExpressPlugin
{
    /**
     * @param ApiRestriction $apiRestriction
     */
    public function __construct(
        private readonly ApiRestriction $apiRestriction
    ) {
    }

    /**
     * @param object $subject
     * @return void
     * @throws \Magento\Framework\GraphQl\Exception\GraphQlAuthorizationException
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function beforeExecute(object $subject): void
    {
        $this->apiRestriction->assertCanPurchase();
    }
}
