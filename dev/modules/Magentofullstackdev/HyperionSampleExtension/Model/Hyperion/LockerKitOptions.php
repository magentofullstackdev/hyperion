<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Model\Hyperion;

use Magento\Quote\Api\Data\CartInterface;
use Magentofullstackdev\HyperionCheckout\Api\ExtensionOptionsProviderInterface;
use Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException;
use Magentofullstackdev\HyperionSampleExtension\Model\Config;

/**
 * The switch of the `locker_kit` entry: it withdraws the entry while the
 * module or the kit method is off. Every option of the kit is static
 * (`etc/frontend/di.xml`), so it adds none.
 */
class LockerKitOptions implements ExtensionOptionsProviderInterface
{
    /**
     * @param Config $config
     */
    public function __construct(
        private readonly Config $config
    ) {
    }

    /**
     * @inheritDoc
     *
     * @throws SkipExtensionException while the module or the kit method is off
     */
    public function getOptions(CartInterface $quote): array
    {
        if (!$this->config->isLockerKitEnabled($quote->getStoreId())) {
            throw new SkipExtensionException('The kit method of the sample locker carrier is switched off.');
        }

        return [];
    }
}
