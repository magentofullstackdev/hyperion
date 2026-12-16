<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalogMode\Plugin\Api;

use Magento\Framework\GraphQl\Exception\GraphQlAuthorizationException;
use Magentofullstackdev\HyperionCatalogMode\Model\ApiRestriction;

/**
 * Last line of the API checks: refuses the quote submission itself.
 *
 * Declared on `Magento\Quote\Model\QuoteManagement` in `etc/webapi_rest/di.xml` and
 * `etc/graphql/di.xml` only, so it covers any API route that converts a quote nobody
 * listed. Admin and integration users are never restricted (`ApiRestriction`), so an
 * order an admin token or an integration places is not refused.
 *
 * The subject is typed `object` like the other API guards of this directory.
 */
class QuoteSubmitPlugin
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
    public function beforeSubmit(object $subject): void
    {
        $this->apiRestriction->assertCanPurchase();
    }
}
