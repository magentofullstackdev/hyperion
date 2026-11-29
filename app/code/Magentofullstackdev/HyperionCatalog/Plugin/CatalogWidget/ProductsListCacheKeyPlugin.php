<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Plugin\CatalogWidget;

use Magento\CatalogWidget\Block\Product\ProductsList;
use Magentofullstackdev\HyperionCatalog\Model\Listing\TileSettings;
use Psr\Log\LoggerInterface;

/**
 * Core's catalog products list widget prints the theme's product tiles
 * (`Magento_CatalogWidget::product/widget/content/grid.phtml` renders
 * `product/list/tile.phtml`) and keeps them in the block cache for a day
 * under a key that knows none of the tile settings. This appends the tile
 * settings entry (Model\Listing\TileSettings) after core's entries, so a
 * changed setting renders new widget tiles; core's entries keep their order.
 */
class ProductsListCacheKeyPlugin
{
    public function __construct(
        private readonly TileSettings $tileSettings,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Core's key plus the tile settings entry; core's key alone when the entry cannot be built.
     *
     * @param ProductsList $subject
     * @param mixed $result
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterGetCacheKeyInfo(ProductsList $subject, $result)
    {
        if (!is_array($result)) {
            return $result;
        }
        try {
            $entry = $this->tileSettings->getCacheKeyEntry();
            if ($entry !== null) {
                $result[] = $entry;
            }
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ProductsListCacheKeyPlugin: ' . $e->getMessage());
        }

        return $result;
    }
}
