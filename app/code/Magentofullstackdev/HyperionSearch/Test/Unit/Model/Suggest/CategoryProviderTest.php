<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSearch\Test\Unit\Model\Suggest;

use Magento\Catalog\Model\Category;
use Magento\Catalog\Model\ResourceModel\Category\Collection as CategoryCollection;
use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory as CategoryCollectionFactory;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionSearch\Model\Suggest\CategoryProvider;
use PHPUnit\Framework\MockObject\MockObject;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionSearch\Model\Suggest\CategoryProvider
 */
class CategoryProviderTest extends TestCase
{
    public function testSeveralWordsAreMatchedByOneCollectionWithTheirNameConditionsCombined(): void
    {
        $collection = $this->collection([]);
        $collection->expects(self::once())->method('addAttributeToFilter')
            ->with('name', [['like' => '%duffle%'], ['like' => '%50\\%\\_off%']])
            ->willReturnSelf();
        $collection->expects(self::once())->method('setPageSize')->with(4)->willReturnSelf();
        $factory = $this->createMock(CategoryCollectionFactory::class);
        $factory->expects(self::once())->method('create')->willReturn($collection);

        self::assertSame([], $this->provider($factory)->searchAny(['duffle', ' ', '50%_off', 'duffle'], 4));
    }

    public function testOneQueryKeepsItsSingleCondition(): void
    {
        $collection = $this->collection([]);
        $collection->expects(self::once())->method('addAttributeToFilter')
            ->with('name', [['like' => '%bag%']])
            ->willReturnSelf();
        $collection->expects(self::once())->method('setPageSize')->with(3)->willReturnSelf();
        $factory = $this->createMock(CategoryCollectionFactory::class);
        $factory->expects(self::once())->method('create')->willReturn($collection);

        self::assertSame([], $this->provider($factory)->search(' bag ', 3));
    }

    public function testNoWordOrNoLimitReadsNothing(): void
    {
        $factory = $this->createMock(CategoryCollectionFactory::class);
        $factory->expects(self::never())->method('create');
        $provider = $this->provider($factory);

        self::assertSame([], $provider->searchAny([' ', ''], 4));
        self::assertSame([], $provider->searchAny(['bag'], 0));
    }

    public function testMatchesComeWithTheirPath(): void
    {
        $bags = $this->createStub(Category::class);
        $bags->method('getId')->willReturn(4);
        $bags->method('getName')->willReturn('Bags');
        $bags->method('getUrl')->willReturn('/gear/bags.html');
        $bags->method('getParentIds')->willReturn(['1', '2', '3']);
        $gear = $this->createStub(Category::class);
        $gear->method('getId')->willReturn(3);
        $gear->method('getName')->willReturn('Gear');
        $matches = $this->collection([$bags]);
        $matches->expects(self::once())->method('addAttributeToFilter')
            ->with('name', [['like' => '%bag%'], ['like' => '%gear%']])
            ->willReturnSelf();
        $matches->method('setPageSize')->willReturnSelf();
        $names = $this->collection([$gear]);
        $names->expects(self::once())->method('addIdFilter')->with([3])->willReturnSelf();
        $factory = $this->createStub(CategoryCollectionFactory::class);
        $factory->method('create')->willReturnOnConsecutiveCalls($matches, $names);

        self::assertSame(
            [['id' => 4, 'name' => 'Bags', 'path' => 'Gear / Bags', 'url' => '/gear/bags.html']],
            $this->provider($factory)->searchAny(['bag', 'gear'], 4)
        );
    }

    public function testAFailedQueryIsLoggedAndMarksTheResponseDegradedOnce(): void
    {
        $factory = $this->createMock(CategoryCollectionFactory::class);
        $factory->expects(self::once())->method('create')->willThrowException(new \RuntimeException('db gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('db gone'));
        $degradedResponse = $this->createMock(DegradedResponse::class);
        $degradedResponse->expects(self::once())->method('mark');

        self::assertSame([], $this->provider($factory, $logger, $degradedResponse)->searchAny(['bag'], 4));
    }

    public function testASuccessfulQueryLeavesTheResponseCacheable(): void
    {
        $collection = $this->collection([]);
        $collection->expects(self::once())->method('addAttributeToFilter')->willReturnSelf();
        $collection->method('setPageSize')->willReturnSelf();
        $factory = $this->createStub(CategoryCollectionFactory::class);
        $factory->method('create')->willReturn($collection);
        $degradedResponse = new DegradedResponse();

        $this->provider($factory, null, $degradedResponse)->searchAny(['bag'], 4);

        self::assertFalse($degradedResponse->isDegraded());
    }

    private function provider(
        CategoryCollectionFactory $factory,
        ?LoggerInterface $logger = null,
        ?DegradedResponse $degradedResponse = null
    ): CategoryProvider {
        $store = $this->createStub(Store::class);
        $store->method('getId')->willReturn(1);
        $store->method('getRootCategoryId')->willReturn(2);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);

        return new CategoryProvider(
            $factory,
            $storeManager,
            $logger ?? $this->createStub(LoggerInterface::class),
            $degradedResponse ?? new DegradedResponse()
        );
    }

    /**
     * A collection that iterates the given categories; the filters it is not asked about return it.
     *
     * @param Category[] $categories
     * @return CategoryCollection&MockObject
     */
    private function collection(array $categories): CategoryCollection
    {
        $collection = $this->createMock(CategoryCollection::class);
        foreach (['setStoreId', 'addAttributeToSelect', 'addIsActiveFilter', 'addPathFilter', 'setOrder'] as $method) {
            $collection->method($method)->willReturnSelf();
        }
        $collection->method('getIterator')->willReturn(new \ArrayIterator($categories));

        return $collection;
    }
}
