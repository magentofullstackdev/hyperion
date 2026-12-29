<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSearch\ViewModel;

use Magento\Catalog\Model\Category;
use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory as CategoryCollectionFactory;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Escaper;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Search\Model\QueryFactory;
use Magento\Search\Model\ResourceModel\Query\CollectionFactory as QueryCollectionFactory;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionSearch\Model\Config;
use Magentofullstackdev\HyperionSearch\Model\QueryText;
use Magentofullstackdev\HyperionSearch\Model\Suggest\CategoryProvider;
use Magentofullstackdev\HyperionSearch\Model\Suggest\ProductProvider;
use Magentofullstackdev\HyperionSearch\Model\Suggest\TermProvider;
use Psr\Log\LoggerInterface;

/**
 * The three sections of the autocomplete dropdown for the current request's
 * query, computed once per request; the controller reads the cache tags of
 * what was rendered. The product section also knows the engine's total, so
 * the template can show "Products (10)" and "View All (+6)".
 *
 * An empty query is the instant panel the search field shows on focus: the
 * most popular terms of the store (the ones with results) and its top
 * categories (the root's children shown in the menu), no product search.
 * A section of the panel that fails marks the request degraded: the panel
 * is shown once, neither kept in the application cache nor sent public.
 *
 * @internal Mirrors the search suggestions fragment.
 */
class Suggest implements ArgumentInterface, ResetAfterRequestInterface
{
    public const MIN_QUERY_LENGTH = 2;
    public const HIGHLIGHT_OPEN = '<strong class="font-bold text-primary">';
    public const HIGHLIGHT_CLOSE = '</strong>';

    /** @var array<string, mixed>|null */
    private ?array $sections = null;

    /** The request parameter `$query` was computed from. */
    private ?string $rawQuery = null;

    private string $query = '';

    public function __construct(
        private readonly RequestInterface $request,
        private readonly StoreManagerInterface $storeManager,
        private readonly UrlInterface $urlBuilder,
        private readonly Escaper $escaper,
        private readonly Config $config,
        private readonly QueryText $queryText,
        private readonly ProductProvider $products,
        private readonly CategoryProvider $categories,
        private readonly TermProvider $terms,
        private readonly CategoryCollectionFactory $categoryCollectionFactory,
        private readonly QueryCollectionFactory $queryCollectionFactory,
        private readonly LoggerInterface $logger,
        private readonly DegradedResponse $degradedResponse
    ) {
    }

    /**
     * Forgets the query and the sections computed for the previous request.
     *
     * @return void
     */
    public function _resetState(): void
    {
        $this->sections = null;
        $this->rawQuery = null;
        $this->query = '';
    }

    /**
     * The one query of the dropdown: the request's `q` without the store's
     * stop words, normalized. The cache key, the engine query, the highlight
     * and the "View All" link all use it, so "the red jacket" and "red jacket"
     * share one answer (the search results page strips the same words).
     */
    public function getQuery(): string
    {
        $raw = $this->request->getParam(QueryFactory::QUERY_VAR_NAME, '');
        $raw = is_string($raw) ? $raw : '';
        if ($raw !== $this->rawQuery) {
            $this->rawQuery = $raw;
            $this->query = $this->queryText->normalize($this->queryText->stripStopWords($raw));
        }

        return $this->query;
    }

    public function isQueryLongEnough(): bool
    {
        return mb_strlen($this->getQuery()) >= self::MIN_QUERY_LENGTH;
    }

    /**
     * The request has no query: the fragment is the instant panel (popular terms
     * and top categories, no products).
     */
    public function isInstantPanel(): bool
    {
        return $this->getQuery() === '';
    }

    /**
     * @return array<int, array{title: string, num_results: int, url: string}>
     */
    public function getTerms(): array
    {
        return $this->sections()['terms'];
    }

    /**
     * @return array<int, array{id: int, name: string, path: string, url: string}>
     */
    public function getCategories(): array
    {
        return $this->sections()['categories'];
    }

    /**
     * @return array<int, array<string, mixed>> ProductSummary records
     */
    public function getProducts(): array
    {
        return $this->sections()['products'];
    }

    /**
     * Products matching the query in the search engine (the dropdown shows a slice).
     */
    public function getTotalProductCount(): int
    {
        return $this->sections()['total'];
    }

    /**
     * Matching products the dropdown does not show: the "+N" of "View All (+N)".
     */
    public function getRemainingProductCount(): int
    {
        return max(0, $this->getTotalProductCount() - count($this->getProducts()));
    }

    public function hasResults(): bool
    {
        return $this->getTerms() !== [] || $this->getCategories() !== [] || $this->getProducts() !== [];
    }

    /**
     * The product's SKU contains the query: the dropdown shows the SKU badge.
     *
     * @param array<string, mixed> $product
     */
    public function isSkuMatch(array $product): bool
    {
        $sku = mb_strtolower((string) ($product['sku'] ?? ''));

        return $sku !== '' && $this->getQuery() !== '' && str_contains($sku, $this->getQuery());
    }

    public function getSearchResultUrl(): string
    {
        return $this->urlBuilder->getUrl('catalogsearch/result', ['_query' => ['q' => $this->getQuery()]]);
    }

    /**
     * HTML of a text with every occurrence of the query (the whole phrase and
     * each of its words, case-insensitive) wrapped in a bold `<strong>`. Every
     * segment of the text is escaped: the result is safe to print as is.
     *
     * @param string|null $query defaults to the request's query
     */
    public function highlight(string $text, ?string $query = null): string
    {
        $query = $query === null ? $this->getQuery() : $this->queryText->normalize($query);
        $needles = $this->highlightNeedles($query);
        if ($text === '' || $needles === []) {
            return $this->escaper->escapeHtml($text);
        }
        $alternatives = implode('|', array_map(static fn (string $needle): string => preg_quote($needle, '/'), $needles));
        $parts = preg_split('/(' . $alternatives . ')/iu', $text, -1, PREG_SPLIT_DELIM_CAPTURE);
        if ($parts === false) {
            return $this->escaper->escapeHtml($text);
        }
        $html = '';
        foreach ($parts as $index => $part) {
            if ($part === '') {
                continue;
            }
            $escaped = $this->escaper->escapeHtml($part);
            // Odd indexes are the captured delimiters, the matches.
            $html .= $index % 2 === 1 ? self::HIGHLIGHT_OPEN . $escaped . self::HIGHLIGHT_CLOSE : $escaped;
        }

        return $html;
    }

    /**
     * @return string[] page cache tags of the rendered suggestions
     */
    public function getCacheTags(): array
    {
        $tags = [];
        foreach ($this->getProducts() as $product) {
            $tags[] = 'cat_p_' . (int) ($product['id'] ?? 0);
        }
        foreach ($this->getCategories() as $category) {
            $tags[] = 'cat_c_' . (int) $category['id'];
        }

        return $tags;
    }

    /**
     * The phrase and its words of at least two characters, longest first (the
     * regex alternation then prefers the longest match), without duplicates.
     *
     * @return string[]
     */
    private function highlightNeedles(string $query): array
    {
        $needles = $query === '' ? [] : [$query];
        foreach (preg_split('/\s+/u', $query) ?: [] as $word) {
            if (mb_strlen($word) >= self::MIN_QUERY_LENGTH) {
                $needles[] = $word;
            }
        }
        $needles = array_values(array_unique($needles));
        usort($needles, static fn (string $a, string $b): int => mb_strlen($b) <=> mb_strlen($a));

        return $needles;
    }

    /**
     * @return array{terms: array<int, array<string, mixed>>, categories: array<int, array<string, mixed>>, products: array<int, array<string, mixed>>, total: int}
     */
    private function sections(): array
    {
        if ($this->sections !== null) {
            return $this->sections;
        }
        $query = $this->getQuery();
        if ($query === '') {
            $storeId = (int) $this->storeManager->getStore()->getId();

            return $this->sections = [
                'terms' => $this->popularTerms($this->config->getSuggestTerms($storeId), $storeId),
                'categories' => $this->topCategories($this->config->getSuggestCategories($storeId)),
                'products' => [],
                'total' => 0,
            ];
        }
        if (!$this->isQueryLongEnough()) {
            return $this->sections = ['terms' => [], 'categories' => [], 'products' => [], 'total' => 0];
        }
        $storeId = (int) $this->storeManager->getStore()->getId();
        $products = $this->products->searchWithTotal($query, $this->config->getSuggestProducts($storeId), $storeId);

        return $this->sections = [
            'terms' => $this->terms->get($this->config->getSuggestTerms($storeId)),
            'categories' => $this->categories->search($query, $this->config->getSuggestCategories($storeId)),
            'products' => $products['products'],
            'total' => $products['total'],
        ];
    }

    /**
     * The most popular search terms of the store that found results, most
     * popular first (core's popular terms, as on the search terms page).
     *
     * @param int $limit
     * @param int $storeId
     * @return array<int, array{title: string, num_results: int, url: string}>
     */
    private function popularTerms(int $limit, int $storeId): array
    {
        if ($limit < 1) {
            return [];
        }
        try {
            $collection = $this->queryCollectionFactory->create();
            $collection->setPopularQueryFilter($storeId);
            $collection->setPageSize($limit);
            $terms = [];
            foreach ($collection as $item) {
                $title = trim((string) $item->getQueryText());
                if ($title === '') {
                    continue;
                }
                $terms[] = [
                    'title' => $title,
                    'num_results' => (int) $item->getNumResults(),
                    'url' => $this->urlBuilder->getUrl('catalogsearch/result', ['_query' => ['q' => $title]]),
                ];
            }

            return $terms;
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion search: popular terms of the instant panel failed: ' . $e->getMessage());
            $this->degradedResponse->mark();

            return [];
        }
    }

    /**
     * The first active children of the store root that the menu shows, in menu
     * order, as category suggestions (the path is the name: they have no parent
     * to show).
     *
     * @param int $limit
     * @return array<int, array{id: int, name: string, path: string, url: string}>
     */
    private function topCategories(int $limit): array
    {
        if ($limit < 1) {
            return [];
        }
        try {
            $store = $this->storeManager->getStore();
            $rootId = $store instanceof Store ? (int) $store->getRootCategoryId() : 0;
            if ($rootId < 1) {
                return [];
            }
            $collection = $this->categoryCollectionFactory->create();
            $collection->setStoreId((int) $store->getId())
                ->addAttributeToSelect(['name', 'url_key', 'url_path'])
                ->addAttributeToFilter('include_in_menu', ['eq' => 1])
                ->addIsActiveFilter()
                ->addFieldToFilter('parent_id', $rootId)
                ->setOrder('position', 'ASC')
                ->setPageSize($limit);
            $result = [];
            foreach ($collection as $category) {
                /** @var Category $category */
                $name = (string) $category->getName();
                $result[] = [
                    'id' => (int) $category->getId(),
                    'name' => $name,
                    'path' => $name,
                    'url' => (string) $category->getUrl(),
                ];
            }

            return $result;
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion search: top categories of the instant panel failed: ' . $e->getMessage());
            $this->degradedResponse->mark();

            return [];
        }
    }
}
