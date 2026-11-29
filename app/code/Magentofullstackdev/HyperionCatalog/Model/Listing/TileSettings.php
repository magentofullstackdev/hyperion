<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Model\Listing;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\StoreManagerInterface;
use Psr\Log\LoggerInterface;

/**
 * The block cache key entry of the store settings that product tiles
 * (`Magento_Catalog::product/list/tile.phtml`) depend on, shared by every
 * cached block that prints tiles: the category list block and core's
 * catalog products list widget.
 *
 * A config save does not clean the block cache, so a cached grid would keep
 * the tiles of the old value; with the entry in its key, a changed value
 * renders a new grid instead.
 */
class TileSettings
{
    /**
     * The settings read by `tile.phtml` and its view models: ProductList,
     * SwatchConfig, TileBadges and Stock, the review summary, HyperionImage's
     * ImageConfig and the catalog mode rule behind Availability (the customer
     * group itself is in the vary string). A path of a module that is not
     * installed reads as null and changes nothing.
     */
    public const CONFIG_PATHS = [
        'hyperion/catalog/add_to_cart_from_listing',
        'hyperion/catalog/quick_add',
        'hyperion/catalog/tile_badges',
        'hyperion/catalog/tile_hide_rating_mobile',
        'catalog/frontend/show_swatches_in_product_list',
        'catalog/frontend/swatches_per_product',
        'catalog/review/active',
        'cataloginventory/options/stock_threshold_qty',
        'wishlist/general/active',
        'hyperion_catalog_mode/general/enabled',
        'hyperion_catalog_mode/general/allowed_customer_groups',
        'hyperion_image/general/enabled',
        'hyperion_image/webp/enabled',
        'hyperion_image/avif/enabled',
    ];

    public function __construct(
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly StoreManagerInterface $storeManager,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * `tiles=<hash>`: a short hash of CONFIG_PATHS (in that order) at the
     * current store view, the store the rendering block belongs to. Null
     * when the settings cannot be read (logged): the caller keeps its key
     * without the entry.
     */
    public function getCacheKeyEntry(): ?string
    {
        try {
            $storeId = $this->storeManager->getStore()->getId();
            $values = [];
            foreach (self::CONFIG_PATHS as $path) {
                $value = $this->scopeConfig->getValue($path, ScopeInterface::SCOPE_STORE, $storeId);
                $values[] = is_scalar($value) || $value === null ? $value : json_encode($value);
            }

            return 'tiles=' . hash('xxh3', (string) json_encode($values));
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog TileSettings: cache key entry failed -- ' . $e->getMessage());

            return null;
        }
    }
}
