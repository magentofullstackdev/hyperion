<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalogMode\Plugin\Api;

use Magento\Framework\GraphQl\Exception\GraphQlAuthorizationException;
use Magentofullstackdev\HyperionCatalogMode\Model\ApiRestriction;

/**
 * Refuses an API order for a user that may not purchase.
 *
 * Declared on `Magento\Quote\Api\CartManagementInterface` and
 * `Magento\Quote\Api\GuestCartManagementInterface` in `etc/webapi_rest/di.xml` and
 * `etc/graphql/di.xml` only.
 *
 * The subject is typed `object`: one class serves both types of the pair, and a
 * target of an optional module is never named in PHP.
 */
class PlaceOrderPlugin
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
     * @throws GraphQlAuthorizationException
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function beforePlaceOrder(object $subject): void
    {
        $this->apiRestriction->assertCanPurchase();
    }
}
