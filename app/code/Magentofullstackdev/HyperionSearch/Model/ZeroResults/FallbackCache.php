<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSearch\Model\ZeroResults;

use Magento\Framework\App\CacheInterface;
use Magento\Framework\Serialize\SerializerInterface;
use Magentofullstackdev\HyperionSearch\Model\Suggest\Cache as SuggestCache;
use Psr\Log\LoggerInterface;

/**
 * The zero results fallback of a query in the application cache: the term
 * whose products are shown, their ids (hydrated again on every hit, so the
 * prices and the stock stay current) and the matching category records.
 * Keyed by store, page cache context (the X-Magento-Vary inputs) and the
 * normalized query; tagged and timed like the autocomplete answers, so the
 * fulltext index, a category change or a save of the Hyperion Search
 * configuration drop it together with them (`SuggestCache::flush()`).
 * A fallback that found nothing is an answer too: a query of nonsense words
 * is exactly the one that costs the most engine requests.
 */
class FallbackCache
{
    private const PREFIX = 'hyperion_search_zero_results_';

    public function __construct(
        private readonly CacheInterface $cache,
        private readonly SerializerInterface $serializer,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The cache id of a query's fallback.
     */
    public function key(int $storeId, string $varyString, string $query): string
    {
        return self::PREFIX . hash('xxh3', $storeId . '|' . $varyString . '|' . $query);
    }

    /**
     * The stored fallback, null on a miss or an entry that cannot be read.
     *
     * @return array{term: string, product_ids: int[], categories: array<int, array{id: int, name: string, path: string, url: string}>}|null
     */
    public function load(string $key): ?array
    {
        $raw = $this->cache->load($key);
        if (!is_string($raw) || $raw === '') {
            return null;
        }
        try {
            $data = $this->serializer->unserialize($raw);
        } catch (\Throwable $e) {
            $this->logger->warning('Hyperion search: unreadable zero results cache entry: ' . $e->getMessage());
            return null;
        }
        if (!is_array($data)
            || !is_string($data['term'] ?? null)
            || !is_array($data['product_ids'] ?? null)
            || !is_array($data['categories'] ?? null)
        ) {
            return null;
        }

        $categories = [];
        foreach ($data['categories'] as $category) {
            if (is_array($category)
                && isset($category['id'], $category['name'], $category['path'], $category['url'])
            ) {
                $categories[] = [
                    'id' => (int) $category['id'],
                    'name' => (string) $category['name'],
                    'path' => (string) $category['path'],
                    'url' => (string) $category['url'],
                ];
            }
        }

        return [
            'term' => $data['term'],
            'product_ids' => array_values(array_map('intval', $data['product_ids'])),
            'categories' => $categories,
        ];
    }

    /**
     * Stores a fallback for the lifetime of the autocomplete answers. Never
     * throws: a failed write is logged and the next request computes again.
     *
     * @param string $key
     * @param array{term: string, product_ids: int[], categories: array<int, array{id: int, name: string, path: string, url: string}>} $result
     * @return void
     */
    public function save(string $key, array $result): void
    {
        try {
            $this->cache->save(
                (string) $this->serializer->serialize([
                    'term' => $result['term'],
                    'product_ids' => array_values($result['product_ids']),
                    'categories' => array_values($result['categories']),
                ]),
                $key,
                [SuggestCache::TAG],
                SuggestCache::LIFETIME
            );
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion search: zero results cache write failed: ' . $e->getMessage());
        }
    }
}
