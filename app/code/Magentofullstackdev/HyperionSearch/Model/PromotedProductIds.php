<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSearch\Model;

use Magento\Catalog\Model\ResourceModel\Product as ProductResource;
use Magento\Framework\App\Cache\Type\Config as ConfigCache;
use Magento\Framework\Serialize\SerializerInterface;
use Psr\Log\LoggerInterface;

/**
 * The product ids of the promoted SKUs, kept in the configuration cache
 * type under a hash of the SKU list, so a search request reads one cache
 * entry instead of querying the product table. A changed list is a new
 * entry; `flush()` drops them all and runs on a save of the Hyperion Search
 * configuration, a category save or delete (`Observer\FlushSuggestCache`)
 * and every fulltext index run (`Plugin\CatalogSearch\FulltextIndexerPlugin`:
 * a product created after the list was saved is promoted as soon as it is
 * searchable). Cleaning the configuration cache drops them as well.
 */
class PromotedProductIds
{
    public const CACHE_TAG = 'HYPERION_SEARCH_PROMOTED';
    private const PREFIX = 'hyperion_search_promoted_ids_';
    // The value of the "matching any tag" cleaning mode in every supported framework version.
    private const CLEANING_MODE_MATCHING_ANY_TAG = 'matchingAnyTag';

    public function __construct(
        private readonly ConfigCache $cache,
        private readonly ProductResource $productResource,
        private readonly SerializerInterface $serializer,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The ids of the products whose SKU is in the list (unknown SKUs have none).
     *
     * @param string[] $skus
     * @return int[]
     */
    public function resolve(array $skus): array
    {
        if ($skus === []) {
            return [];
        }
        $key = self::PREFIX . hash('xxh3', implode("\0", $skus));
        $cached = $this->load($key);
        if ($cached !== null) {
            return $cached;
        }
        $ids = array_values(array_map('intval', $this->productResource->getProductsIdsBySkus($skus)));
        try {
            $this->cache->save((string) $this->serializer->serialize($ids), $key, [self::CACHE_TAG]);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion search: promoted SKU ids not cached: ' . $e->getMessage());
        }

        return $ids;
    }

    /**
     * Drops every stored id list. Never throws: a failure is logged.
     *
     * @return void
     */
    public function flush(): void
    {
        try {
            $this->cache->clean(self::CLEANING_MODE_MATCHING_ANY_TAG, [self::CACHE_TAG]);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion search: promoted SKU ids flush failed: ' . $e->getMessage());
        }
    }

    /**
     * @return int[]|null null on a miss or an entry that cannot be read
     */
    private function load(string $key): ?array
    {
        $raw = $this->cache->load($key);
        if (!is_string($raw) || $raw === '') {
            return null;
        }
        try {
            $ids = $this->serializer->unserialize($raw);
        } catch (\Throwable $e) {
            $this->logger->warning('Hyperion search: unreadable promoted SKU ids entry: ' . $e->getMessage());
            return null;
        }

        return is_array($ids) ? array_values(array_map('intval', $ids)) : null;
    }
}
