<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Plugin;

use Magento\Framework\DataObject;
use Magento\InventoryInStorePickup\Model\SearchRequest\Area\SearchTerm\PostcodeParser;
use Psr\Log\LoggerInterface;

/**
 * A store search in a country without a postcode pattern (Ireland, the United
 * Arab Emirates, Hong Kong, every country missing from `zip_codes.xml`).
 *
 * Core asks its postcode validator whether the search term is a postcode, and
 * the validator throws for such a country. The parser of Magento 2.4.9 takes
 * that as "not a postcode" and searches by city; the one of 2.4.8 lets the
 * exception end the request with a server error. This plugin gives the older
 * parser the newer answer; on 2.4.9 it has nothing to catch.
 */
class SearchCountriesWithoutPostcodePattern
{
    /**
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Reads the term as "not a postcode" when the country has no pattern to compare it with.
     *
     * @param PostcodeParser $subject
     * @param callable $proceed
     * @param string $searchTerm
     * @param DataObject $dataObject
     * @return void
     *
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function aroundExecute(
        PostcodeParser $subject,
        callable $proceed,
        string $searchTerm,
        DataObject $dataObject
    ): void {
        try {
            $proceed($searchTerm, $dataObject);
        } catch (\InvalidArgumentException $e) {
            $dataObject->setData('postcode', '');
            $this->logger->debug(
                self::class . ': the search term is not read as a postcode -- ' . $e->getMessage(),
                ['country' => $dataObject->getData('country')]
            );
        }
    }
}
