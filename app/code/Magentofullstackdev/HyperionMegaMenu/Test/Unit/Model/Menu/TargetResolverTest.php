<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Test\Unit\Model\Menu;

use Magento\Catalog\Model\Category;
use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\ResourceModel\Category\Collection as CategoryCollection;
use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory as CategoryCollectionFactory;
use Magento\Catalog\Model\ResourceModel\Product\Collection as ProductCollection;
use Magento\Catalog\Model\ResourceModel\Product\CollectionFactory as ProductCollectionFactory;
use Magento\Cms\Model\Block;
use Magento\Cms\Model\Page;
use Magento\Cms\Model\ResourceModel\Block\Collection as BlockCollection;
use Magento\Cms\Model\ResourceModel\Block\CollectionFactory as BlockCollectionFactory;
use Magento\Cms\Model\ResourceModel\Page\Collection as PageCollection;
use Magento\Cms\Model\ResourceModel\Page\CollectionFactory as PageCollectionFactory;
use Magento\Cms\Model\Template\Filter as CmsFilter;
use Magento\Cms\Model\Template\FilterProvider;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\UrlInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\TargetResolver;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionMegaMenu\Model\Menu\TargetResolver
 */
class TargetResolverTest extends TestCase
{
    private const STORE_ROOT = 2;

    private DegradedResponse $degraded;

    protected function setUp(): void
    {
        $this->degraded = new DegradedResponse();
    }

    public function testCategoriesOutsideTheStoreRootAreDroppedAndEveryRequestedIdIsTagged(): void
    {
        $collection = $this->categoryCollection([$this->category(20, '1/2/20', 2, 2, 'Women')], true);
        $categories = $this->createStub(CategoryCollectionFactory::class);
        $categories->method('create')->willReturn($collection);

        $targets = $this->resolver(categories: $categories)->resolve([
            1 => $this->row('category', '20'),
            2 => $this->row('category', '42'),
            3 => $this->row('category', '30'),
        ], 1);

        self::assertSame([20], array_keys($targets->categories), 'only the category under the store root resolves');
        self::assertContains('cat_c_20', $targets->identities);
        self::assertContains('cat_c_42', $targets->identities, 'a category of another root purges the menu when it moves in');
        self::assertContains('cat_c_30', $targets->identities, 'a disabled category purges the menu when it is enabled');
        self::assertNotContains('cat_c', $targets->identities, 'no item asks for live subcategories');
        self::assertFalse($this->degraded->isDegraded());
    }

    public function testAnItemWithLiveChildrenEmitsTheBareCategoryTagAndKeepsThePreciseOnes(): void
    {
        $items = $this->categoryCollection([$this->category(20, '1/2/20', 2, 2, 'Women')], true);
        $live = $this->categoryCollection([
            $this->category(21, '1/2/20/21', 3, 20, 'Tops'),
            $this->category(22, '1/2/20/22', 3, 20, 'Bottoms'),
        ]);
        $categories = $this->createStub(CategoryCollectionFactory::class);
        $categories->method('create')->willReturnOnConsecutiveCalls($items, $live);

        $targets = $this->resolver(categories: $categories)->resolve([
            1 => $this->row('category', '20', ['children_depth' => 1]),
        ], 1);

        self::assertSame([21, 22], $targets->categories[20]['children']);
        self::assertContains('cat_c', $targets->identities, 'a new subcategory purges the menu');
        foreach (['cat_c_20', 'cat_c_21', 'cat_c_22'] as $tag) {
            self::assertContains($tag, $targets->identities, 'a renamed or disabled live subcategory purges the menu');
        }
    }

    public function testSkusMatchWithoutRegardToCase(): void
    {
        $collection = $this->productCollection([$this->product(5, 'WS12', 'https://shop.test/ws12.html')]);
        $products = $this->createMock(ProductCollectionFactory::class);
        $products->expects(self::once())->method('create')->willReturn($collection);

        $targets = $this->resolver(products: $products)->resolve([
            1 => $this->row('product', 'ws12'),
            2 => $this->row('product', 'Ws12'),
        ], 1);

        self::assertSame(['ws12' => 'https://shop.test/ws12.html'], $targets->products, 'the map is keyed by the lower-case SKU');
        self::assertSame(['cat_p_5'], $targets->identities, 'every typed SKU resolved: no lookup of unresolved ones');
    }

    public function testUnresolvedProductsPagesAndBlocksAreTaggedWithWhatTheirSaveEmits(): void
    {
        $found = $this->productCollection([$this->product(5, 'WS12', 'https://shop.test/ws12.html')]);
        $lookup = $this->createMock(ProductCollection::class);
        $lookup->expects(self::once())
            ->method('addAttributeToFilter')
            ->with('sku', ['in' => ['OFF-1']])
            ->willReturnSelf();
        $lookup->method('getAllIds')->willReturn([77]);
        $products = $this->createStub(ProductCollectionFactory::class);
        $products->method('create')->willReturnOnConsecutiveCalls($found, $lookup);

        $pagesFound = $this->createStub(PageCollection::class);
        $pagesFound->method('addStoreFilter')->willReturnSelf();
        $pagesFound->method('addFieldToFilter')->willReturnSelf();
        $pagesFound->method('getItems')->willReturn([$this->page(3, 'about-us')]);
        $pagesLookup = $this->createMock(PageCollection::class);
        $pagesLookup->expects(self::once())
            ->method('addFieldToFilter')
            ->with('identifier', ['in' => ['old-sale']])
            ->willReturnSelf();
        $pagesLookup->method('getAllIds')->willReturn([40]);
        $pages = $this->createStub(PageCollectionFactory::class);
        $pages->method('create')->willReturnOnConsecutiveCalls($pagesFound, $pagesLookup);

        $blocksFound = $this->createStub(BlockCollection::class);
        $blocksFound->method('addStoreFilter')->willReturnSelf();
        $blocksFound->method('addFieldToFilter')->willReturnSelf();
        $blocksFound->method('getItems')->willReturn([$this->block(9, 'promo', '<p>Promo</p>')]);
        $blocks = $this->createStub(BlockCollectionFactory::class);
        $blocks->method('create')->willReturn($blocksFound);

        $targets = $this->resolver(products: $products, pages: $pages, blocks: $blocks)->resolve([
            1 => $this->row('product', 'WS12'),
            2 => $this->row('product', 'OFF-1'),
            3 => $this->row('cms_page', 'about-us'),
            4 => $this->row('cms_page', '12'),
            5 => $this->row('cms_page', 'old-sale'),
            6 => $this->row('cms_block', 'promo'),
            7 => $this->row('cms_block', 'promo-off'),
        ], 1);

        self::assertSame(['ws12'], array_keys($targets->products));
        self::assertSame(['promo' => '<p>Promo</p>'], $targets->blocks);
        foreach (['cat_p_5', 'cat_p_77', 'cms_p_3', 'cms_p_12', 'cms_p_40', 'cms_b_9', 'cms_b_promo-off'] as $tag) {
            self::assertContains($tag, $targets->identities);
        }
        self::assertFalse($this->degraded->isDegraded());
    }

    /**
     * @return array<string, array{string}>
     */
    public static function failingBatches(): array
    {
        return [
            'categories' => ['category'],
            'products' => ['product'],
            'CMS pages' => ['cms_page'],
            'CMS blocks' => ['cms_block'],
        ];
    }

    #[DataProvider('failingBatches')]
    public function testAFailedBatchIsLoggedAndMarksTheResponseDegraded(string $type): void
    {
        $categories = $this->createStub(CategoryCollectionFactory::class);
        $products = $this->createStub(ProductCollectionFactory::class);
        $pages = $this->createStub(PageCollectionFactory::class);
        $blocks = $this->createStub(BlockCollectionFactory::class);
        $failing = match ($type) {
            'category' => $categories,
            'product' => $products,
            'cms_page' => $pages,
            default => $blocks,
        };
        $failing->method('create')->willThrowException(new \RuntimeException('db down'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('db down'));

        $this->resolver($categories, $products, $pages, $blocks, $logger)
            ->resolve([1 => $this->row($type, $type === 'category' ? '20' : 'x')], 1);

        self::assertTrue($this->degraded->isDegraded(), 'a menu missing a batch of items is never stored');
    }

    /**
     * @param array<string, mixed> $extra
     * @return array<string, mixed>
     */
    private function row(string $type, string $value, array $extra = []): array
    {
        return array_merge(['item_type' => $type, 'item_target_value' => $value, 'children_depth' => 0], $extra);
    }

    /**
     * @param Category[] $items
     * @param bool $rootFiltered the collection of the items' own categories, limited to the store root
     */
    private function categoryCollection(array $items, bool $rootFiltered = false): CategoryCollection
    {
        if ($rootFiltered) {
            $collection = $this->createMock(CategoryCollection::class);
            $collection->expects(self::once())
                ->method('addFieldToFilter')
                ->with('path', ['like' => '1/' . self::STORE_ROOT . '/%'])
                ->willReturnSelf();
        } else {
            $collection = $this->createStub(CategoryCollection::class);
            $collection->method('addFieldToFilter')->willReturnSelf();
        }
        foreach (['setStoreId', 'addAttributeToSelect', 'addIsActiveFilter', 'addIdFilter', 'addUrlRewriteToResult',
            'addPathsFilter', 'addAttributeToFilter', 'addAttributeToSort'] as $method) {
            $collection->method($method)->willReturnSelf();
        }
        $collection->method('getItems')->willReturn($items);

        return $collection;
    }

    private function category(int $id, string $path, int $level, int $parentId, string $name): Category
    {
        $category = $this->createStub(Category::class);
        $category->method('getId')->willReturn($id);
        $category->method('getPath')->willReturn($path);
        $category->method('getLevel')->willReturn($level);
        $category->method('getParentId')->willReturn($parentId);
        $category->method('getName')->willReturn($name);
        $category->method('getUrl')->willReturn('https://shop.test/c' . $id . '.html');

        return $category;
    }

    /**
     * @param Product[] $items
     */
    private function productCollection(array $items): ProductCollection
    {
        $collection = $this->createStub(ProductCollection::class);
        foreach (['setStoreId', 'addAttributeToSelect', 'addAttributeToFilter', 'setVisibility', 'addStoreFilter', 'addUrlRewrite'] as $method) {
            $collection->method($method)->willReturnSelf();
        }
        $collection->method('getItems')->willReturn($items);

        return $collection;
    }

    private function product(int $id, string $sku, string $url): Product
    {
        $product = $this->createStub(Product::class);
        $product->method('getId')->willReturn($id);
        $product->method('getSku')->willReturn($sku);
        $product->method('getProductUrl')->willReturn($url);

        return $product;
    }

    private function page(int $id, string $identifier): Page
    {
        $page = $this->createStub(Page::class);
        $page->method('getId')->willReturn($id);
        $page->method('getIdentifier')->willReturn($identifier);

        return $page;
    }

    private function block(int $id, string $identifier, string $content): Block
    {
        $block = $this->createStub(Block::class);
        $block->method('getId')->willReturn($id);
        $block->method('getIdentifier')->willReturn($identifier);
        $block->method('getContent')->willReturn($content);

        return $block;
    }

    private function resolver(
        ?CategoryCollectionFactory $categories = null,
        ?ProductCollectionFactory $products = null,
        ?PageCollectionFactory $pages = null,
        ?BlockCollectionFactory $blocks = null,
        ?LoggerInterface $logger = null
    ): TargetResolver {
        $filter = $this->createStub(CmsFilter::class);
        $filter->method('filter')->willReturnArgument(0);
        $filterProvider = $this->createStub(FilterProvider::class);
        $filterProvider->method('getBlockFilter')->willReturn($filter);
        $url = $this->createStub(UrlInterface::class);
        $url->method('getUrl')->willReturnCallback(
            static fn (?string $route = null, array $params = []): string => 'https://shop.test/' . ($params['_direct'] ?? $route)
        );
        $store = $this->createStub(Store::class);
        $store->method('getRootCategoryId')->willReturn(self::STORE_ROOT);
        $store->method('getBaseUrl')->willReturn('https://shop.test/');
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturn('home');

        return new TargetResolver(
            $categories ?? $this->createStub(CategoryCollectionFactory::class),
            $products ?? $this->createStub(ProductCollectionFactory::class),
            $pages ?? $this->createStub(PageCollectionFactory::class),
            $blocks ?? $this->createStub(BlockCollectionFactory::class),
            $filterProvider,
            $url,
            $storeManager,
            $scopeConfig,
            $logger ?? $this->createStub(LoggerInterface::class),
            $this->degraded
        );
    }
}
