<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionNavigation\Test\Unit\ViewModel;

use Magento\Catalog\Model\Category;
use Magento\Catalog\Model\ResourceModel\Category\Collection;
use Magento\Catalog\Model\ResourceModel\Category\StateDependentCollectionFactory;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionNavigation\ViewModel\TopCategories;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

#[CoversClass(TopCategories::class)]
class TopCategoriesTest extends TestCase
{
    /** @var array<int, array{0: string, 1: mixed}> */
    private array $filters = [];

    /** @var array<int, array{0: string, 1: string}> */
    private array $orders = [];

    /** @var int[] */
    private array $storeIds = [];

    /** @var int[] */
    private array $pageSizes = [];

    private int $activeFilters = 0;

    private int $queries = 0;

    /** @var string[] */
    private array $errors = [];

    public function testTheLinksAreTheNameAndUrlOfEachCategoryInMenuOrder(): void
    {
        $links = $this->viewModel([
            $this->category('Women', 'https://shop.example.com/women.html'),
            $this->category('Men', 'https://shop.example.com/men.html'),
        ])->getLinks(6);

        self::assertSame([
            ['label' => 'Women', 'url' => 'https://shop.example.com/women.html'],
            ['label' => 'Men', 'url' => 'https://shop.example.com/men.html'],
        ], $links);
        self::assertSame([], $this->errors);
    }

    public function testOnlyActiveMenuCategoriesUnderTheStoreRootAreAskedForInMenuOrder(): void
    {
        $this->viewModel([], 3, 42)->getLinks(4);

        self::assertSame([['parent_id', ['eq' => 42]], ['include_in_menu', ['eq' => 1]]], $this->filters);
        self::assertSame(1, $this->activeFilters);
        self::assertSame([3], $this->storeIds);
        self::assertSame([['position', 'ASC'], ['entity_id', 'ASC']], $this->orders);
        self::assertSame([4], $this->pageSizes);
    }

    public function testAStoreWithoutCategoriesGivesAnEmptyListWithoutAnError(): void
    {
        self::assertSame([], $this->viewModel([])->getLinks(6));
        self::assertSame([], $this->errors);
    }

    public function testAStoreWithoutARootCategoryAsksNothing(): void
    {
        self::assertSame([], $this->viewModel([$this->category('Women', '/women.html')], 1, 0)->getLinks(6));
        self::assertSame(0, $this->queries);
    }

    public function testANonPositiveLimitAsksNothing(): void
    {
        $viewModel = $this->viewModel([$this->category('Women', '/women.html')]);

        self::assertSame([], $viewModel->getLinks(0));
        self::assertSame([], $viewModel->getLinks(-2));
        self::assertSame(0, $this->queries);
    }

    public function testACategoryWithoutANameOrAUrlIsLeftOut(): void
    {
        $links = $this->viewModel([
            $this->category('  ', '/blank.html'),
            $this->category('Gear', ''),
            $this->category(' Sale ', '/sale.html'),
        ])->getLinks(6);

        self::assertSame([['label' => 'Sale', 'url' => '/sale.html']], $links);
    }

    public function testTheSameLimitAskedTwiceQueriesOnce(): void
    {
        $viewModel = $this->viewModel([$this->category('Women', '/women.html')]);

        $first = $viewModel->getLinks(6);
        $second = $viewModel->getLinks(6);

        self::assertSame($first, $second);
        self::assertSame(1, $this->queries);
    }

    public function testANewRequestListsTheCategoriesAgain(): void
    {
        $viewModel = $this->viewModel([$this->category('Women', '/women.html')]);

        $viewModel->getLinks(6);
        self::assertInstanceOf(ResetAfterRequestInterface::class, $viewModel);
        $viewModel->_resetState();
        $viewModel->getLinks(6);

        self::assertSame(2, $this->queries);
    }

    public function testAFailureGivesAnEmptyListAndIsLoggedOnce(): void
    {
        $factory = $this->createStub(StateDependentCollectionFactory::class);
        $factory->method('create')->willThrowException(new \RuntimeException('connection lost'));
        $viewModel = new TopCategories($factory, $this->storeManager(1, 2), $this->logger());

        self::assertSame([], $viewModel->getLinks(6));
        self::assertSame([], $viewModel->getLinks(6));
        self::assertCount(1, $this->errors);
        self::assertStringContainsString('connection lost', $this->errors[0]);
    }

    /**
     * @param Category[] $categories
     */
    private function viewModel(array $categories, int $storeId = 1, int $rootId = 2): TopCategories
    {
        $collection = $this->createStub(Collection::class);
        $collection->method('setStoreId')->willReturnCallback(function ($id) use ($collection) {
            $this->storeIds[] = (int) $id;
            return $collection;
        });
        $collection->method('addAttributeToSelect')->willReturn($collection);
        $collection->method('addAttributeToFilter')->willReturnCallback(
            function ($attribute, $condition = null) use ($collection) {
                $this->filters[] = [$attribute, $condition];
                return $collection;
            }
        );
        $collection->method('addIsActiveFilter')->willReturnCallback(function () use ($collection) {
            $this->activeFilters++;
            return $collection;
        });
        $collection->method('addUrlRewriteToResult')->willReturn($collection);
        $collection->method('addOrder')->willReturnCallback(function ($field, $direction) use ($collection) {
            $this->orders[] = [(string) $field, (string) $direction];
            return $collection;
        });
        $collection->method('setPageSize')->willReturnCallback(function ($size) use ($collection) {
            $this->pageSizes[] = (int) $size;
            return $collection;
        });
        $collection->method('getIterator')->willReturn(new \ArrayIterator($categories));

        $factory = $this->createStub(StateDependentCollectionFactory::class);
        $factory->method('create')->willReturnCallback(function () use ($collection) {
            $this->queries++;
            return $collection;
        });

        return new TopCategories($factory, $this->storeManager($storeId, $rootId), $this->logger());
    }

    private function storeManager(int $storeId, int $rootId): StoreManagerInterface
    {
        $store = $this->createStub(Store::class);
        $store->method('getId')->willReturn($storeId);
        $store->method('getRootCategoryId')->willReturn($rootId);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);

        return $storeManager;
    }

    private function logger(): LoggerInterface
    {
        $logger = $this->createStub(LoggerInterface::class);
        $logger->method('error')->willReturnCallback(function ($message): void {
            $this->errors[] = (string) $message;
        });

        return $logger;
    }

    private function category(string $name, string $url): Category
    {
        $category = $this->createStub(Category::class);
        $category->method('getName')->willReturn($name);
        $category->method('getUrl')->willReturn($url);

        return $category;
    }
}
