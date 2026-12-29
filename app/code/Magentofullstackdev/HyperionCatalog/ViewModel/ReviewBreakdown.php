<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\ViewModel;

use Magento\Catalog\Model\Product;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Framework\DB\Adapter\AdapterInterface;
use Magento\Framework\DB\Select;
use Magento\Review\Model\ResourceModel\Review as ReviewResource;
use Magento\Review\Model\Review;
use Magento\Store\Model\StoreManagerInterface;
use Psr\Log\LoggerInterface;

/**
 * Star distribution of a product's approved reviews (5 stars: n, 4 stars: n, ...).
 *
 * Core keeps only the average (`rating_summary`); the distribution comes
 * from the votes table, averaged per review (a review with several ratings,
 * Quality / Value / Price, counts once with its mean rounded to a star) and
 * filtered to the approved reviews of the current store.
 *
 * The query starts from the product's reviews (`review` by `entity_pk_value`
 * and the product entity type, the index core keeps for that pair) and joins
 * the votes and the store links by `review_id`, so it never scans the votes
 * of other products.
 *
 * @api
 */
class ReviewBreakdown implements ArgumentInterface
{
    /** @var int|null id of the product entity type in `review_entity` */
    private ?int $productEntityId = null;

    /**
     * @param ReviewResource $reviewResource
     * @param StoreManagerInterface $storeManager
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ReviewResource $reviewResource,
        private readonly StoreManagerInterface $storeManager,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @param Product $product
     * @return array{total: int, average: float, stars: array<int, array{count: int, percent: int}>} stars keyed 5..1
     */
    public function getDistribution(Product $product): array
    {
        $stars = [];
        for ($star = 5; $star >= 1; $star--) {
            $stars[$star] = ['count' => 0, 'percent' => 0];
        }
        $total = 0;
        $sum = 0.0;
        try {
            $connection = $this->reviewResource->getConnection();
            if (!$connection instanceof AdapterInterface) {
                throw new \RuntimeException('no database connection for the reviews');
            }
            $select = $this->buildSelect(
                $connection,
                (int) $product->getId(),
                (int) $this->storeManager->getStore()->getId()
            );
            foreach ($connection->fetchAll($select) as $row) {
                $value = (float) $row['avg_value'];
                $star = (int) min(5, max(1, round($value)));
                $stars[$star]['count']++;
                $total++;
                $sum += $value;
            }
            if ($total > 0) {
                foreach ($stars as $star => $data) {
                    $stars[$star]['percent'] = (int) round($data['count'] / $total * 100);
                }
            }
        } catch (\Throwable $e) {
            $this->logger->error('ReviewBreakdown::getDistribution -- ' . $e->getMessage());
        }

        return ['total' => $total, 'average' => $total > 0 ? round($sum / $total, 1) : 0.0, 'stars' => $stars];
    }

    /**
     * Per review average of the approved reviews of one product in one store.
     *
     * @param AdapterInterface $connection
     * @param int $productId
     * @param int $storeId
     * @return Select
     */
    private function buildSelect(AdapterInterface $connection, int $productId, int $storeId): Select
    {
        return $connection->select()
            ->from(['r' => $this->reviewResource->getTable('review')], ['review_id' => 'r.review_id'])
            ->join(
                ['v' => $this->reviewResource->getTable('rating_option_vote')],
                'v.review_id = r.review_id',
                ['avg_value' => new \Zend_Db_Expr('AVG(v.value)')]
            )
            ->join(['rs' => $this->reviewResource->getTable('review_store')], 'rs.review_id = r.review_id', [])
            ->where('r.entity_pk_value = ?', $productId)
            ->where('r.entity_id = ?', $this->getProductEntityId())
            ->where('r.status_id = ?', Review::STATUS_APPROVED)
            ->where('rs.store_id = ?', $storeId)
            ->group('r.review_id');
    }

    /**
     * The id of the product entity type of the reviews, read once per request.
     *
     * @return int
     */
    private function getProductEntityId(): int
    {
        if ($this->productEntityId === null) {
            $this->productEntityId = (int) $this->reviewResource->getEntityIdByCode(Review::ENTITY_PRODUCT_CODE);
        }

        return $this->productEntityId;
    }
}
