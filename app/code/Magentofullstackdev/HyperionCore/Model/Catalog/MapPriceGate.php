<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Catalog;

use Magento\Catalog\Model\Product;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManagerInterface;
use Psr\Log\LoggerInterface;

/**
 * Whether the storefront hides a product's real price behind its MSRP
 * (minimum advertised price): the same test as the MAP state of the swatch
 * configuration (`ViewModel\SwatchConfig`), MAP applies to the product and
 * its price is below the MSRP. Machine readable copies of the page (JSON-LD,
 * Open Graph, the client side product records) must not publish a price the
 * page itself does not show.
 *
 * Magento_Msrp is optional: its helper is resolved by class name, and a
 * store without the module hides no price.
 */
class MapPriceGate
{
    private const MODULE_NAME = 'Magento_Msrp';
    private const HELPER_CLASS = 'Magento\Msrp\Helper\Data';

    /**
     * @param ModuleManager $moduleManager
     * @param ObjectManagerInterface $objectManager
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ModuleManager $moduleManager,
        private readonly ObjectManagerInterface $objectManager,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * True when the page shows the MSRP instead of the product's price. A
     * failure of the MSRP helper counts as hidden: publishing an advertised
     * price by mistake is worse than leaving it out.
     *
     * @param Product $product
     * @return bool
     */
    public function isPriceHidden(Product $product): bool
    {
        if (!$this->moduleManager->isEnabled(self::MODULE_NAME) || !class_exists(self::HELPER_CLASS)) {
            return false;
        }
        try {
            $helper = $this->objectManager->get(self::HELPER_CLASS);

            return (bool) $helper->canApplyMsrp($product) && (bool) $helper->isMinimalPriceLessMsrp($product);
        } catch (\Throwable $e) {
            $this->logger->error(
                'Hyperion MapPriceGate: MSRP state of product ' . (string) $product->getSku()
                . ' failed, its price is left out -- ' . $e->getMessage()
            );

            return true;
        }
    }
}
