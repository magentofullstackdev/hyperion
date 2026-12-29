<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSearch\ViewModel;

use Magento\AdvancedSearch\Model\SuggestedQueries;
use Magento\Catalog\Model\Category;
use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory as CategoryCollectionFactory;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Search\Model\QueryFactory;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionSearch\Model\Config;
use Magentofullstackdev\HyperionSearch\Model\QueryText;
use Magentofullstackdev\HyperionSearch\Model\Suggest\CategoryProvider;
use Magentofullstackdev\HyperionSearch\Model\Suggest\ProductProvider;
use Magentofullstackdev\HyperionSearch\Model\ZeroResults\FallbackCache;
use Psr\Log\LoggerInterface;

/**
 * What the search results page shows instead of a dead end when the current
 * search query (Magento's search term model) has no result: the products of
 * the first candidate term that matches, the categories whose name contains
 * a word of the query, and the top-level categories of the store. Computed
 * only when the template asks, on the zero results branch.
 *
 * The cost is bounded: at most `hyperion_search/zero_results/max_candidates`
 * engine requests (the spelling suggestions of the engine first, then the
 * longest words of a multi-word query, without duplicates) and ONE category
 * query for all the words. The result is kept in the application cache per
 * store, page cache context and normalized query (`FallbackCache`), so a
 * repeated query costs no engine request and no category query; a result
 * computed while something failed is shown once and never stored.
 *
 * @api
 */
class ZeroResults implements ArgumentInterface, ResetAfterRequestInterface
{
    private const PRODUCT_LIMIT = 8;
    private const CATEGORY_LIMIT = 4;
    private const POPULAR_LIMIT = 6;
    private const MIN_WORD_LENGTH = 3;
    private const SPELLING_SUGGESTIONS = 2;

    /** @var array{similar: array{term: string, products: array<int, array<string, mixed>>}|null, categories: array<int, array{id: int, name: string, path: string, url: string}>}|null */
    private ?array $fallback = null;

    /** The spelling suggestions could not be read: the result is incomplete and not stored. */
    private bool $incomplete = false;

    public function __construct(
        private readonly Config $config,
        private readonly QueryText $queryText,
        private readonly ProductProvider $products,
        private readonly CategoryProvider $categories,
        private readonly CategoryCollectionFactory $categoryCollectionFactory,
        private readonly StoreManagerInterface $storeManager,
        private readonly UrlInterface $urlBuilder,
        private readonly QueryFactory $queryFactory,
        // The concrete class: core declares no preference for its interface, it configures the class per engine.
        private readonly SuggestedQueries $suggestedQueries,
        private readonly LoggerInterface $logger,
        private readonly FallbackCache $cache,
        private readonly HttpContext $httpContext,
        private readonly DegradedResponse $degradedResponse
    ) {
    }

    /**
     * Forgets the fallback computed for the previous request's query.
     *
     * @return void
     */
    public function _resetState(): void
    {
        $this->fallback = null;
        $this->incomplete = false;
    }

    public function isEnabled(): bool
    {
        return $this->config->isZeroResultsFallbackEnabled();
    }

    /**
     * @return array{term: string, products: array<int, array<string, mixed>>}|null the word that matched and its products
     */
    public function getSimilar(): ?array
    {
        return $this->fallback()['similar'];
    }

    /**
     * @return array<int, array{id: int, name: string, path: string, url: string}>
     */
    public function getCategories(): array
    {
        return $this->fallback()['categories'];
    }

    /**
     * The top-level menu categories of the store; a failure is logged and
     * marks the response degraded.
     *
     * @return array<int, array{name: string, url: string}>
     */
    public function getPopularCategories(): array
    {
        try {
            $store = $this->storeManager->getStore();
            $rootId = $store instanceof Store ? (int) $store->getRootCategoryId() : 0;
            if ($rootId < 1) {
                return [];
            }
            $collection = $this->categoryCollectionFactory->create();
            $collection->setStoreId((int) $store->getId())
                ->addAttributeToSelect(['name', 'url_key', 'url_path', 'include_in_menu'])
                ->addAttributeToFilter('include_in_menu', ['eq' => 1])
                ->addIsActiveFilter()
                ->addFieldToFilter('parent_id', $rootId)
                ->setOrder('position', 'ASC')
                ->setPageSize(self::POPULAR_LIMIT);
            $result = [];
            foreach ($collection as $category) {
                /** @var Category $category */
                $result[] = ['name' => (string) $category->getName(), 'url' => (string) $category->getUrl()];
            }

            return $result;
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion search: popular categories failed: ' . $e->getMessage());
            // The page would be stored without its categories: keep it out of the caches.
            $this->degradedResponse->mark();
            return [];
        }
    }

    public function getSearchUrl(string $term): string
    {
        return $this->urlBuilder->getUrl('catalogsearch/result', ['_query' => ['q' => $term]]);
    }

    /**
     * @return array{similar: array{term: string, products: array<int, array<string, mixed>>}|null, categories: array<int, array{id: int, name: string, path: string, url: string}>}
     */
    private function fallback(): array
    {
        if ($this->fallback !== null) {
            return $this->fallback;
        }
        $this->fallback = ['similar' => null, 'categories' => []];
        if (!$this->isEnabled()) {
            return $this->fallback;
        }
        try {
            $storeId = (int) $this->storeManager->getStore()->getId();
            $queryText = (string) $this->queryFactory->get()->getQueryText();
            $key = $this->cache->key(
                $storeId,
                (string) $this->httpContext->getVaryString(),
                $this->queryText->normalize($queryText)
            );
            $cached = $this->cache->load($key);
            if ($cached !== null) {
                return $this->fallback = $this->fromCache($cached, $storeId);
            }

            $maxCandidates = $this->config->getZeroResultsMaxCandidates($storeId);
            $allWords = $this->queryText->words($queryText, $storeId);
            $words = array_values(array_filter(
                $allWords,
                static fn (string $word): bool => mb_strlen($word) >= self::MIN_WORD_LENGTH
            ));
            $candidates = $this->spellingSuggestions();
            if (count($allWords) >= 2) {
                // One word is the query itself, which already found nothing.
                $candidates = array_merge($candidates, $words);
            }
            $candidates = array_slice(array_values(array_unique($candidates)), 0, $maxCandidates);

            $productIds = [];
            foreach ($candidates as $candidate) {
                $ids = $this->products->searchIds($candidate, self::PRODUCT_LIMIT);
                $products = $ids === [] ? [] : $this->products->load($ids, $storeId);
                if ($products !== []) {
                    $this->fallback['similar'] = ['term' => $candidate, 'products' => $products];
                    $productIds = $ids;
                    break;
                }
            }
            $this->fallback['categories'] = $this->categories->searchAny(
                array_slice($words, 0, $maxCandidates),
                self::CATEGORY_LIMIT
            );

            if (!$this->incomplete && !$this->degradedResponse->isDegraded()) {
                $this->cache->save($key, [
                    'term' => $this->fallback['similar']['term'] ?? '',
                    'product_ids' => $productIds,
                    'categories' => $this->fallback['categories'],
                ]);
            }
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion search: zero results fallback failed: ' . $e->getMessage());
            $this->degradedResponse->mark();
        }

        return $this->fallback;
    }

    /**
     * A stored fallback: the products are hydrated again from their ids (one
     * collection load, no engine request), the categories are used as stored.
     *
     * @param array{term: string, product_ids: int[], categories: array<int, array{id: int, name: string, path: string, url: string}>} $cached
     * @param int $storeId
     * @return array{similar: array{term: string, products: array<int, array<string, mixed>>}|null, categories: array<int, array{id: int, name: string, path: string, url: string}>}
     */
    private function fromCache(array $cached, int $storeId): array
    {
        $products = $cached['term'] === '' ? [] : $this->products->load($cached['product_ids'], $storeId);

        return [
            'similar' => $products === [] ? null : ['term' => $cached['term'], 'products' => $products],
            'categories' => $cached['categories'],
        ];
    }

    /**
     * The engine's "did you mean" terms for the current query, best first.
     *
     * @return string[]
     */
    private function spellingSuggestions(): array
    {
        try {
            $terms = [];
            foreach ($this->suggestedQueries->getItems($this->queryFactory->get()) as $item) {
                $term = $this->queryText->normalize((string) $item->getQueryText());
                if ($term !== '' && $term !== $this->queryText->normalize((string) $this->queryFactory->get()->getQueryText())) {
                    $terms[] = $term;
                }
            }

            return array_slice($terms, 0, self::SPELLING_SUGGESTIONS);
        } catch (\Throwable $e) {
            // Not a reason to keep the page out of the page cache (the query may
            // simply have no suggester), but the result is not stored either.
            $this->logger->warning('Hyperion search: engine suggestions unavailable: ' . $e->getMessage());
            $this->incomplete = true;
            return [];
        }
    }
}
