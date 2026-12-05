<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSearch\Test\Unit\Model\ZeroResults;

use Magento\Framework\App\CacheInterface;
use Magento\Framework\Serialize\Serializer\Json;
use Magentofullstackdev\HyperionSearch\Model\Suggest\Cache as SuggestCache;
use Magentofullstackdev\HyperionSearch\Model\ZeroResults\FallbackCache;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionSearch\Model\ZeroResults\FallbackCache
 */
class FallbackCacheTest extends TestCase
{
    /** @var array<string, string> */
    private array $entries = [];

    public function testKeysDependOnStoreVaryStringAndQuery(): void
    {
        $cache = $this->cache($this->createStub(CacheInterface::class));

        self::assertSame($cache->key(1, 'v1', 'joust dufle'), $cache->key(1, 'v1', 'joust dufle'));
        self::assertNotSame($cache->key(1, 'v1', 'joust dufle'), $cache->key(2, 'v1', 'joust dufle'));
        self::assertNotSame($cache->key(1, 'v1', 'joust dufle'), $cache->key(1, 'v2', 'joust dufle'));
        self::assertNotSame($cache->key(1, 'v1', 'joust dufle'), $cache->key(1, 'v1', 'joust duffle'));
    }

    public function testTheResultIsStoredUnderTheSuggestTagForTheSuggestLifetimeAndLoadsBack(): void
    {
        $backend = $this->createStub(CacheInterface::class);
        $backend->method('save')->willReturnCallback(function (string $data, string $id, array $tags, $lifetime): bool {
            self::assertSame([SuggestCache::TAG], $tags);
            self::assertSame(SuggestCache::LIFETIME, $lifetime);
            $this->entries[$id] = $data;

            return true;
        });
        $backend->method('load')->willReturnCallback(fn (string $id) => $this->entries[$id] ?? false);
        $cache = $this->cache($backend);
        $categories = [['id' => 4, 'name' => 'Bags', 'path' => 'Gear / Bags', 'url' => '/gear/bags.html']];

        $cache->save('k', ['term' => 'duffle', 'product_ids' => [5, 9], 'categories' => $categories]);

        self::assertSame(
            ['term' => 'duffle', 'product_ids' => [5, 9], 'categories' => $categories],
            $cache->load('k')
        );
        self::assertNull($cache->load('missing'));
    }

    public function testAnEmptyFallbackIsAnAnswerToo(): void
    {
        $backend = $this->createStub(CacheInterface::class);
        $backend->method('load')->willReturn('{"term":"","product_ids":[],"categories":[]}');

        self::assertSame(['term' => '', 'product_ids' => [], 'categories' => []], $this->cache($backend)->load('k'));
    }

    public function testACorruptEntryIsLoggedAndIgnored(): void
    {
        $backend = $this->createStub(CacheInterface::class);
        $backend->method('load')->willReturn('not json {');
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning');

        self::assertNull($this->cache($backend, $logger)->load('k'));
    }

    public function testAnEntryOfAnotherShapeIsIgnored(): void
    {
        $backend = $this->createStub(CacheInterface::class);
        $backend->method('load')->willReturn('{"term":"bag"}');

        self::assertNull($this->cache($backend)->load('k'));
    }

    public function testAFailingSaveIsLoggedAndNeverThrows(): void
    {
        $backend = $this->createStub(CacheInterface::class);
        $backend->method('save')->willThrowException(new \RuntimeException('redis down'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('redis down'));

        $this->cache($backend, $logger)->save('k', ['term' => '', 'product_ids' => [], 'categories' => []]);
    }

    private function cache(CacheInterface $backend, ?LoggerInterface $logger = null): FallbackCache
    {
        return new FallbackCache($backend, new Json(), $logger ?? $this->createStub(LoggerInterface::class));
    }
}
