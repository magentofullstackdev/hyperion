<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\ViewModel;

use Magento\Catalog\Model\Product;
use Magento\Framework\DB\Adapter\AdapterInterface;
use Magento\Framework\DB\Select;
use Magento\Review\Model\ResourceModel\Review as ReviewResource;
use Magento\Review\Model\Review;
use Magento\Store\Api\Data\StoreInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCatalog\ViewModel\ReviewBreakdown;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The star distribution is read from the product's approved reviews of the
 * store, the votes joined by review, one average per review.
 */
class ReviewBreakdownTest extends TestCase
{
    /** @var array<int, array{0: string, 1: array<int, mixed>}> calls made on the select */
    private array $calls = [];

    public function testTheQueryStartsFromTheReviewsOfTheProductAndJoinsTheVotesByReview(): void
    {
        $this->breakdown([])->getDistribution($this->product(42));

        self::assertSame('from', $this->calls[0][0]);
        self::assertSame([['r' => 'review'], ['review_id' => 'r.review_id']], array_slice($this->calls[0][1], 0, 2));
        $joins = array_values(array_filter($this->calls, static fn (array $call): bool => $call[0] === 'join'));
        self::assertCount(2, $joins);
        self::assertSame(['v' => 'rating_option_vote'], $joins[0][1][0]);
        self::assertSame('v.review_id = r.review_id', $joins[0][1][1]);
        self::assertSame('AVG(v.value)', (string) $joins[0][1][2]['avg_value']);
        self::assertSame(['rs' => 'review_store'], $joins[1][1][0]);
        self::assertSame('rs.review_id = r.review_id', $joins[1][1][1]);

        $wheres = [];
        foreach ($this->calls as [$method, $args]) {
            if ($method === 'where') {
                $wheres[$args[0]] = $args[1];
            }
        }
        self::assertSame([
            'r.entity_pk_value = ?' => 42,
            'r.entity_id = ?' => 1,
            'r.status_id = ?' => Review::STATUS_APPROVED,
            'rs.store_id = ?' => 3,
        ], $wheres);
        $groups = array_values(array_filter($this->calls, static fn (array $call): bool => $call[0] === 'group'));
        self::assertCount(1, $groups);
        self::assertSame('r.review_id', $groups[0][1][0]);
    }

    public function testEachReviewCountsOnceWithItsAverageRoundedToAStar(): void
    {
        $result = $this->breakdown([
            ['review_id' => 1, 'avg_value' => '4.6667'],
            ['review_id' => 2, 'avg_value' => '4.3333'],
            ['review_id' => 3, 'avg_value' => '1.0000'],
            ['review_id' => 4, 'avg_value' => '5.0000'],
        ])->getDistribution($this->product(42));

        self::assertSame(4, $result['total']);
        self::assertSame(3.8, $result['average']);
        self::assertSame(['count' => 2, 'percent' => 50], $result['stars'][5]);
        self::assertSame(['count' => 1, 'percent' => 25], $result['stars'][4]);
        self::assertSame(['count' => 0, 'percent' => 0], $result['stars'][3]);
        self::assertSame(['count' => 1, 'percent' => 25], $result['stars'][1]);
    }

    public function testTheProductEntityTypeIsReadOnceForSeveralProducts(): void
    {
        $breakdown = $this->breakdown([], true);

        $breakdown->getDistribution($this->product(42));
        $breakdown->getDistribution($this->product(43));
    }

    public function testAFailedQueryIsLoggedAndAnswersAnEmptyDistribution(): void
    {
        $resource = $this->createStub(ReviewResource::class);
        $resource->method('getConnection')->willThrowException(new \RuntimeException('gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        $result = (new ReviewBreakdown($resource, $this->storeManager(), $logger))
            ->getDistribution($this->product(42));

        self::assertSame(0, $result['total']);
        self::assertSame(0.0, $result['average']);
        self::assertSame(['count' => 0, 'percent' => 0], $result['stars'][5]);
    }

    /**
     * @param array<int, array<string, mixed>> $rows
     */
    private function breakdown(array $rows, bool $expectOneEntityTypeRead = false): ReviewBreakdown
    {
        $select = $this->createStub(Select::class);
        foreach (['from', 'join', 'where', 'group'] as $method) {
            $select->method($method)->willReturnCallback(
                function (...$args) use ($method, $select) {
                    $this->calls[] = [$method, $args];

                    return $select;
                }
            );
        }
        $connection = $this->createStub(AdapterInterface::class);
        $connection->method('select')->willReturn($select);
        $connection->method('fetchAll')->willReturn($rows);
        if ($expectOneEntityTypeRead) {
            $resource = $this->createMock(ReviewResource::class);
            $resource->expects(self::once())->method('getEntityIdByCode')
                ->with(Review::ENTITY_PRODUCT_CODE)->willReturn('1');
        } else {
            $resource = $this->createStub(ReviewResource::class);
            $resource->method('getEntityIdByCode')->willReturn('1');
        }
        $resource->method('getConnection')->willReturn($connection);
        $resource->method('getTable')->willReturnArgument(0);

        return new ReviewBreakdown($resource, $this->storeManager(), $this->createStub(LoggerInterface::class));
    }

    private function storeManager(): StoreManagerInterface
    {
        $store = $this->createStub(StoreInterface::class);
        $store->method('getId')->willReturn(3);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);

        return $storeManager;
    }

    private function product(int $id): Product
    {
        $product = $this->createStub(Product::class);
        $product->method('getId')->willReturn($id);

        return $product;
    }
}
