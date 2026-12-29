<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSearch\ViewModel;

use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Search\Model\PopularSearchTerms;
use Magento\Search\Model\QueryFactory;
use Magento\Store\Model\StoreManagerInterface;
use Psr\Log\LoggerInterface;

/**
 * The popularity request of a search results page.
 *
 * Core's search results action counts a term on the server only on its
 * uncacheable path (extra request parameters, or a term outside the
 * `catalog/search/max_count_cacheable_search_terms` most popular ones). On
 * the cacheable path the page may come from the full page cache, so core
 * leaves the count to a browser request, which the theme replaces with
 * `hyperion/search/log` (Controller\Search\Log): the results template prints
 * a hidden marker with the endpoint and the query, and the theme script
 * sends it once per page view.
 *
 * `isNeeded()` is core's predicate of the cacheable path, evaluated for the
 * results page action only (never for a listing fragment). The marker holds
 * the endpoint and the query text, nothing of the visitor, so the cached page
 * stays the same for everyone.
 *
 * @api
 */
class SearchBeacon implements ArgumentInterface
{
    public const ROUTE = 'hyperion/search/log';

    /** The action whose cacheable path the request completes. */
    private const RESULT_ACTION = 'catalogsearch_result_index';

    /**
     * @param HttpRequest $request
     * @param QueryFactory $queryFactory
     * @param PopularSearchTerms $popularSearchTerms
     * @param StoreManagerInterface $storeManager
     * @param UrlInterface $url
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly HttpRequest $request,
        private readonly QueryFactory $queryFactory,
        private readonly PopularSearchTerms $popularSearchTerms,
        private readonly StoreManagerInterface $storeManager,
        private readonly UrlInterface $url,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Whether the page needs the browser to count its term: the search
     * results page on core's cacheable path (no request parameter besides
     * the query, a term among the cacheable popular ones).
     *
     * @return bool
     */
    public function isNeeded(): bool
    {
        try {
            if ((string) $this->request->getFullActionName() !== self::RESULT_ACTION) {
                return false;
            }
            $queryText = $this->getQuery();
            if ($queryText === '') {
                return false;
            }
            $additional = $this->request->getParams();
            unset($additional[QueryFactory::QUERY_VAR_NAME]);
            if (!empty($additional)) {
                return false;
            }

            return (bool) $this->popularSearchTerms->isCacheable(
                $queryText,
                (int) $this->storeManager->getStore()->getId()
            );
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion search popularity marker skipped: ' . $e->getMessage());
            return false;
        }
    }

    /**
     * The absolute URL of the popularity endpoint.
     *
     * @return string
     */
    public function getUrl(): string
    {
        return (string) $this->url->getUrl(self::ROUTE, ['_nosid' => true]);
    }

    /**
     * The query text of the page, as core records it.
     *
     * Trimmed, cut to the maximum query length, without the configured stop words.
     *
     * @return string
     */
    public function getQuery(): string
    {
        return (string) $this->queryFactory->get()->getQueryText();
    }
}
