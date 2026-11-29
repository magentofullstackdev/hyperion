<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Observer;

use Magento\Catalog\Model\Category;
use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\ResourceModel\Category\Collection as CategoryCollection;
use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory as CategoryCollectionFactory;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Event\Observer;
use Magento\Framework\Registry;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\LayoutInterface;
use Magento\Framework\View\Page\Config as PageConfig;
use Magento\Store\Api\Data\GroupInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magento\Theme\Block\Html\Breadcrumbs;
use Magentofullstackdev\HyperionCore\Model\Breadcrumb\TrailCategories;
use Magentofullstackdev\HyperionCore\Observer\PopulateBreadcrumbs;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCore\Observer\PopulateBreadcrumbs
 */
class PopulateBreadcrumbsTest extends TestCase
{
    /** Category tree of the default store: id => [path, active]. */
    private const TREE = [
        3 => ['1/2/3', true],
        4 => ['1/2/3/4', true],
        20 => ['1/2/20', true],
        21 => ['1/2/20/21', true],
        23 => ['1/2/20/21/23', true],
        24 => ['1/2/20/21/24', false],
        30 => ['1/9/30', true],
        31 => ['1/9/30/31', true],
        32 => ['1/9/30/31/32', true],
    ];

    private TrailCategories $trailCategories;

    protected function setUp(): void
    {
        $this->trailCategories = new TrailCategories();
    }

    public function testTheCategoriesOfTheTrailAreRecordedForTheCacheTags(): void
    {
        $tree = self::TREE;
        $tree[20] = ['1/2/20', false];

        $this->trail([23], [], 2, null, $tree);

        // The disabled parent is recorded too: enabling it changes the trail.
        self::assertSame([20, 21, 23], $this->trailCategories->get());
    }

    public function testAProductWithoutATrailRecordsNoCategory(): void
    {
        $this->trail([24, 32]);

        self::assertSame([], $this->trailCategories->get());
    }

    public function testTheProductTrailIgnoresTheCategoryOfTheSession(): void
    {
        $registry = new Registry();
        // Core fills current_category from the last visited category when the URL carries none.
        $registry->register('current_category', $this->category(4));

        $crumbs = $this->trail([4, 23], [], 2, $registry);

        self::assertSame(['home', 'category20', 'category21', 'category23', 'product'], array_keys($crumbs));
    }

    public function testTheCategoryOfTheUrlIsHonored(): void
    {
        $crumbs = $this->trail([4, 23], ['category' => '4']);

        self::assertSame(['home', 'category3', 'category4', 'product'], array_keys($crumbs));
        self::assertSame('https://shop.test/c/3.html', $crumbs['category3']['link']);
        self::assertSame('https://shop.test/c/4.html', $crumbs['category4']['link']);
        self::assertArrayNotHasKey('link', $crumbs['product']);
    }

    public function testAnInactiveOrForeignCategoryOfTheUrlFallsBackToTheDeterministicPick(): void
    {
        self::assertSame(
            ['home', 'category3', 'category4', 'product'],
            array_keys($this->trail([4, 24, 32], ['category' => '24']))
        );
        self::assertSame(
            ['home', 'category3', 'category4', 'product'],
            array_keys($this->trail([4, 24, 32], ['category' => '32']))
        );
    }

    public function testInactiveAndForeignRootCategoriesAreNeverPicked(): void
    {
        // 24 (inactive) and 32 (another store's root) are deeper than 4.
        self::assertSame(
            ['home', 'category3', 'category4', 'product'],
            array_keys($this->trail([4, 24, 32]))
        );
    }

    public function testAProductWithoutAnEligibleCategoryShowsHomeAndItself(): void
    {
        self::assertSame(['home', 'product'], array_keys($this->trail([24, 32])));
    }

    public function testTheStoreRootIsRemovedByPositionNotById(): void
    {
        $tree = [
            2 => ['1/9/2', true],
            31 => ['1/9/2/31', true],
        ];

        self::assertSame(
            ['home', 'category2', 'category31', 'product'],
            array_keys($this->trail([31], [], 9, null, $tree))
        );
    }

    public function testADepthTieGoesToTheLowestCategoryId(): void
    {
        // 21 is listed first; 4 has the same depth and the lower id.
        self::assertSame(
            ['home', 'category3', 'category4', 'product'],
            array_keys($this->trail([21, 4]))
        );
    }

    public function testAnInactiveParentIsLeftOutOfTheTrail(): void
    {
        $tree = self::TREE;
        $tree[20] = ['1/2/20', false];

        self::assertSame(
            ['home', 'category21', 'category23', 'product'],
            array_keys($this->trail([23], [], 2, null, $tree))
        );
    }

    /**
     * Run the observer on a product page and return the crumbs it added, by name.
     *
     * @param int[] $productCategoryIds
     * @param array<string, string> $params
     * @param int $rootId
     * @param Registry|null $registry
     * @param array<int, array{0: string, 1: bool}>|null $tree
     * @return array<string, array<string, string>>
     */
    private function trail(
        array $productCategoryIds,
        array $params = [],
        int $rootId = 2,
        ?Registry $registry = null,
        ?array $tree = null
    ): array {
        $tree ??= self::TREE;
        $registry ??= new Registry();

        $product = $this->createStub(Product::class);
        $product->method('getCategoryIds')->willReturn($productCategoryIds);
        $product->method('getName')->willReturn('Joust Duffle Bag');
        $registry->register('current_product', $product);

        $crumbs = [];
        $breadcrumbs = $this->createMock(Breadcrumbs::class);
        $breadcrumbs->expects(self::atLeastOnce())->method('addCrumb')->willReturnCallback(
            function (string $name, array $info) use (&$crumbs, $breadcrumbs) {
                $crumbs[$name] = $info;
                return $breadcrumbs;
            }
        );

        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getBlock')->willReturn($breadcrumbs);

        $request = $this->createStub(HttpRequest::class);
        $request->method('getParam')->willReturnCallback(
            static fn(string $key, $default = null) => $params[$key] ?? $default
        );

        $store = $this->createStub(Store::class);
        $store->method('getId')->willReturn(1);
        $group = $this->createStub(GroupInterface::class);
        $group->method('getRootCategoryId')->willReturn($rootId);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $storeManager->method('getGroup')->willReturn($group);

        $categories = [];
        foreach (array_keys($tree) as $id) {
            $categories[] = $this->category($id, $tree);
        }
        $factory = $this->createStub(CategoryCollectionFactory::class);
        $factory->method('create')->willReturnCallback(function () use ($categories) {
            $collection = $this->createStub(CategoryCollection::class);
            $collection->method('getIterator')->willReturn(new \ArrayIterator($categories));
            return $collection;
        });

        $url = $this->createStub(UrlInterface::class);
        $url->method('getUrl')->willReturn('https://shop.test/');

        $observer = new PopulateBreadcrumbs(
            $registry,
            $url,
            $request,
            $factory,
            $this->createStub(LoggerInterface::class),
            $this->createStub(PageConfig::class),
            $storeManager,
            $this->trailCategories
        );
        $observer->execute(new Observer(['layout' => $layout]));

        return $crumbs;
    }

    /**
     * @param int $id
     * @param array<int, array{0: string, 1: bool}>|null $tree
     * @return Category
     */
    private function category(int $id, ?array $tree = null): Category
    {
        [$path, $active] = ($tree ?? self::TREE)[$id];
        $category = $this->createStub(Category::class);
        $category->method('getId')->willReturn($id);
        $category->method('getPath')->willReturn($path);
        $category->method('getIsActive')->willReturn($active);
        $category->method('getName')->willReturn('Category ' . $id);
        $category->method('getUrl')->willReturn('https://shop.test/c/' . $id . '.html');

        return $category;
    }
}
