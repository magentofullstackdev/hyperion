<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalogMode\Plugin\Api;

use Magento\Framework\GraphQl\Exception\GraphQlAuthorizationException;
use Magentofullstackdev\HyperionCatalogMode\Model\ApiRestriction;

/**
 * Refuses a GraphQL cart addition for a user that may not purchase.
 *
 * Declared in `etc/graphql/di.xml` only, on `Magento\Quote\Model\Cart\AddProductsToCart`
 * (`addProductsToCart`) and, by class name since the module is optional,
 * `Magento\QuoteGraphQl\Model\Cart\AddProductsToCart` (the per type mutations such as
 * `addSimpleProductsToCart`).
 *
 * The subject is typed `object`: one class serves both types of the pair, and a
 * target of an optional module is never named in PHP.
 */
class AddProductsToCartPlugin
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
    public function beforeExecute(object $subject): void
    {
        $this->apiRestriction->assertCanPurchase();
    }
}
