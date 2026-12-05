<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSearch\Test\Unit\Model;

use Magento\Catalog\Model\ResourceModel\Product as ProductResource;
use Magento\Framework\App\Cache\Type\Config as ConfigCache;
use Magento\Framework\Serialize\Serializer\Json;
use Magentofullstackdev\HyperionSearch\Model\PromotedProductIds;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionSearch\Model\PromotedProductIds
 */
class PromotedProductIdsTest extends TestCase
{
    /** @var array<string, string> the config cache shared by the requests of a test */
    private array $entries = [];

    /** @var array<string, string[]> */
    private array $tags = [];

    protected function setUp(): void
    {
        $this->entries = [];
        $this->tags = [];
    }

    public function testTheIdsAreResolvedOnceAndThenReadFromTheConfigCache(): void
    {
        $resource = $this->createMock(ProductResource::class);
        $resource->expects(self::once())->method('getProductsIdsBySkus')->with(['24-MB01', '24-MB02'])
            ->willReturn(['24-MB01' => '2', '24-MB02' => '5']);

        self::assertSame([2, 5], $this->ids($resource)->resolve(['24-MB01', '24-MB02']));
        self::assertSame([2, 5], $this->ids($resource)->resolve(['24-MB01', '24-MB02']), 'the next request');
        self::assertSame([[PromotedProductIds::CACHE_TAG]], array_values($this->tags));
    }

    public function testEverySkuListHasItsOwnEntry(): void
    {
        $resource = $this->createMock(ProductResource::class);
        $resource->expects(self::exactly(2))->method('getProductsIdsBySkus')->willReturnCallback(
            static fn (array $skus): array => array_fill_keys($skus, '2')
        );
        $ids = $this->ids($resource);

        $ids->resolve(['24-MB01']);
        $ids->resolve(['24-MB01', '24-MB02']);

        self::assertCount(2, $this->entries);
    }

    public function testNoSkuReadsNothing(): void
    {
        $resource = $this->createMock(ProductResource::class);
        $resource->expects(self::never())->method('getProductsIdsBySkus');

        self::assertSame([], $this->ids($resource)->resolve([]));
    }

    public function testAnUnknownSkuListIsStoredAsAnEmptyList(): void
    {
        $resource = $this->createMock(ProductResource::class);
        $resource->expects(self::once())->method('getProductsIdsBySkus')->willReturn([]);

        self::assertSame([], $this->ids($resource)->resolve(['NO-SUCH']));
        self::assertSame([], $this->ids($resource)->resolve(['NO-SUCH']));
    }

    public function testAnUnreadableEntryIsResolvedAgain(): void
    {
        $resource = $this->createMock(ProductResource::class);
        $resource->expects(self::once())->method('getProductsIdsBySkus')->willReturn(['24-MB01' => '2']);
        $cache = $this->createStub(ConfigCache::class);
        $cache->method('load')->willReturn('not json {');
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning');

        self::assertSame([2], (new PromotedProductIds($cache, $resource, new Json(), $logger))->resolve(['24-MB01']));
    }

    public function testAFailingCacheWriteIsLoggedAndTheIdsStillServe(): void
    {
        $resource = $this->createStub(ProductResource::class);
        $resource->method('getProductsIdsBySkus')->willReturn(['24-MB01' => '2']);
        $cache = $this->createStub(ConfigCache::class);
        $cache->method('load')->willReturn(false);
        $cache->method('save')->willThrowException(new \RuntimeException('redis down'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('redis down'));

        self::assertSame([2], (new PromotedProductIds($cache, $resource, new Json(), $logger))->resolve(['24-MB01']));
    }

    public function testFlushCleansTheEntriesByTheirTag(): void
    {
        $cache = $this->createMock(ConfigCache::class);
        $cache->expects(self::once())->method('clean')
            ->with('matchingAnyTag', [PromotedProductIds::CACHE_TAG])
            ->willReturn(true);

        (new PromotedProductIds(
            $cache,
            $this->createStub(ProductResource::class),
            new Json(),
            $this->createStub(LoggerInterface::class)
        ))->flush();
    }

    public function testAFailingFlushIsLoggedAndNeverThrows(): void
    {
        $cache = $this->createStub(ConfigCache::class);
        $cache->method('clean')->willThrowException(new \RuntimeException('redis down'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('redis down'));

        (new PromotedProductIds($cache, $this->createStub(ProductResource::class), new Json(), $logger))->flush();
    }

    private function ids(ProductResource $resource): PromotedProductIds
    {
        $cache = $this->createStub(ConfigCache::class);
        $cache->method('load')->willReturnCallback(fn (string $id) => $this->entries[$id] ?? false);
        $cache->method('save')->willReturnCallback(function (string $data, string $id, array $tags = []): bool {
            $this->entries[$id] = $data;
            $this->tags[$id] = $tags;

            return true;
        });

        return new PromotedProductIds($cache, $resource, new Json(), $this->createStub(LoggerInterface::class));
    }
}
