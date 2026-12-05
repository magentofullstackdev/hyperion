<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSearch\Plugin\Elasticsearch;

use Magento\Elasticsearch\ElasticAdapter\SearchAdapter\Mapper;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\Search\RequestInterface;
use Magentofullstackdev\HyperionSearch\Model\Config;
use Magentofullstackdev\HyperionSearch\Model\PromotedProductIds;
use Psr\Log\LoggerInterface;

/**
 * Promoted SKUs: the assembled search query is wrapped in a `function_score`
 * whose single function multiplies the score of the promoted products. The
 * products are selected by document id (the product id, resolved from the
 * configured SKUs through the configuration cache, `PromotedProductIds`, and
 * remembered for the request), so the analyzer of the `sku` field plays no
 * part. A promoted product still has to match the query (the function
 * filters the matches, it never adds documents), it only moves to the top.
 * Applied to the storefront search requests only, never to the category
 * listing. Every promoted id travels in every search query: keep the list
 * to a few hundred SKUs.
 */
class MapperPlugin implements ResetAfterRequestInterface
{
    private const REQUESTS = ['quick_search_container', 'advanced_search_container'];

    /** @var array<string, int[]> */
    private array $resolved = [];

    public function __construct(
        private readonly Config $config,
        private readonly PromotedProductIds $promotedIds,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Forgets the ids resolved for the previous request.
     *
     * @return void
     */
    public function _resetState(): void
    {
        $this->resolved = [];
    }

    /**
     * @param Mapper $subject
     * @param array<string, mixed> $result
     * @param RequestInterface $request
     * @return array<string, mixed>
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterBuildQuery(Mapper $subject, array $result, RequestInterface $request): array
    {
        try {
            if (!in_array((string) $request->getName(), self::REQUESTS, true) || !isset($result['body']['query'])) {
                return $result;
            }
            $skus = $this->config->getPromotedSkus();
            $boost = $this->config->getPromotedBoost();
            if ($skus === [] || $boost === 1.0) {
                return $result;
            }
            $ids = $this->productIds($skus);
            if ($ids === []) {
                return $result;
            }
            $result['body']['query'] = [
                'function_score' => [
                    'query' => $result['body']['query'],
                    'functions' => [
                        ['filter' => ['ids' => ['values' => $ids]], 'weight' => $boost],
                    ],
                    'score_mode' => 'max',
                    'boost_mode' => 'multiply',
                ],
            ];
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion search: promoted SKU boost skipped: ' . $e->getMessage());
        }

        return $result;
    }

    /**
     * @param string[] $skus
     * @return int[]
     */
    private function productIds(array $skus): array
    {
        $key = implode("\0", $skus);
        if (!isset($this->resolved[$key])) {
            $this->resolved[$key] = $this->promotedIds->resolve($skus);
        }

        return $this->resolved[$key];
    }
}
