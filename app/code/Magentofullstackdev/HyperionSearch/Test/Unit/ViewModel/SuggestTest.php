<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSearch\Test\Unit\ViewModel;

use Magento\Catalog\Model\Category;
use Magento\Catalog\Model\ResourceModel\Category\Collection as CategoryCollection;
use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory as CategoryCollectionFactory;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\DataObject;
use Magento\Framework\Escaper;
use Magento\Framework\UrlInterface;
use Magento\Search\Model\QueryFactory;
use Magento\Search\Model\ResourceModel\Query\Collection as QueryCollection;
use Magento\Search\Model\ResourceModel\Query\CollectionFactory as QueryCollectionFactory;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionSearch\Model\Config;
use Magentofullstackdev\HyperionSearch\Model\QueryText;
use Magentofullstackdev\HyperionSearch\Model\Suggest\CategoryProvider;
use Magentofullstackdev\HyperionSearch\Model\Suggest\ProductProvider;
use Magentofullstackdev\HyperionSearch\Model\Suggest\TermProvider;
use Magentofullstackdev\HyperionSearch\ViewModel\Suggest;
use PHPUnit\Framework\MockObject\MockObject;
use PHPUnit\Framework\MockObject\Stub;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionSearch\ViewModel\Suggest
 */
class SuggestTest extends TestCase
{
    private const OPEN = '<strong class="font-bold text-primary">';
    private const CLOSE = '</strong>';

    /** @var ProductProvider&Stub */
    private ProductProvider $products;

    /** @var (CategoryProvider&Stub)|(CategoryProvider&MockObject) */
    private CategoryProvider $categories;

    /** @var (TermProvider&Stub)|(TermProvider&MockObject) */
    private TermProvider $terms;

    /** @var string[] the stop words of the store */
    private array $stopWords = [];

    /**
     * @return array<string, array{string, string, string}>
     */
    public static function highlightProvider(): array
    {
        return [
            'prefix of a word, case kept' => ['ear', 'Youth Earphones', 'Youth ' . self::OPEN . 'Ear' . self::CLOSE . 'phones'],
            'every occurrence' => ['bag', 'Bag in a bag', self::OPEN . 'Bag' . self::CLOSE . ' in a ' . self::OPEN . 'bag' . self::CLOSE],
            'phrase first, then its words' => [
                'duffle bag',
                'Joust Duffle Bag, a bag',
                'Joust ' . self::OPEN . 'Duffle Bag' . self::CLOSE . ', a ' . self::OPEN . 'bag' . self::CLOSE,
            ],
            'category path' => ['bag', 'Gear / Bags', 'Gear / ' . self::OPEN . 'Bag' . self::CLOSE . 's'],
            'text is escaped around and inside the match' => [
                'a&b',
                '<b>A&B</b> & a&b',
                '&lt;b&gt;' . self::OPEN . 'A&amp;B' . self::CLOSE . '&lt;/b&gt; &amp; ' . self::OPEN . 'a&amp;b' . self::CLOSE,
            ],
            'regex characters in the query are literal' => ['c++ (x)', 'C++ (x) and c', self::OPEN . 'C++ (x)' . self::CLOSE . ' and c'],
            'one letter words are skipped, the phrase still matches' => ['a bag', 'a bag, a Bag, a', self::OPEN . 'a bag' . self::CLOSE . ', ' . self::OPEN . 'a Bag' . self::CLOSE . ', a'],
            'no match' => ['zzz', 'Hoodie <3', 'Hoodie &lt;3'],
            'no query' => ['', 'Hoodie <3', 'Hoodie &lt;3'],
            'multibyte' => ['élé', 'Téléphone', 'T' . self::OPEN . 'élé' . self::CLOSE . 'phone'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('highlightProvider')]
    public function testHighlightWrapsTheMatchesAndEscapesEverything(string $query, string $text, string $expected): void
    {
        self::assertSame($expected, $this->suggest($query)->highlight($text));
        self::assertSame($expected, $this->suggest('other')->highlight($text, $query));
    }

    public function testTotalAndRemainingComeFromTheEngineTotal(): void
    {
        $products = [['id' => 1, 'sku' => 'BAG-01', 'name' => 'Bag 1'], ['id' => 2, 'sku' => 'X', 'name' => 'Bag 2']];
        $provider = $this->createMock(ProductProvider::class);
        $provider->expects(self::once())->method('searchWithTotal')->with('bag', 4, 7)
            ->willReturn(['products' => $products, 'total' => 10]);
        $this->categories->method('search')->willReturn([['id' => 5, 'name' => 'Bags', 'path' => 'Gear / Bags', 'url' => '/bags']]);
        $this->terms->method('get')->willReturn([]);
        $suggest = $this->suggest('bag', $provider);

        self::assertSame(10, $suggest->getTotalProductCount());
        self::assertSame(8, $suggest->getRemainingProductCount());
        self::assertSame($products, $suggest->getProducts());
        self::assertTrue($suggest->hasResults());
        self::assertSame(['cat_p_1', 'cat_p_2', 'cat_c_5'], $suggest->getCacheTags());
        self::assertTrue($suggest->isSkuMatch($products[0]));
        self::assertFalse($suggest->isSkuMatch($products[1]));
    }

    public function testRemainingNeverGoesBelowZero(): void
    {
        $this->products->method('searchWithTotal')->willReturn(['products' => [['id' => 1], ['id' => 2]], 'total' => 1]);
        $this->categories->method('search')->willReturn([]);
        $this->terms->method('get')->willReturn([]);

        self::assertSame(0, $this->suggest('bag')->getRemainingProductCount());
    }

    public function testShortQueryComputesNothing(): void
    {
        $provider = $this->createMock(ProductProvider::class);
        $provider->expects(self::never())->method('searchWithTotal');
        $suggest = $this->suggest(' B ', $provider);

        self::assertSame('b', $suggest->getQuery());
        self::assertFalse($suggest->isQueryLongEnough());
        self::assertFalse($suggest->hasResults());
        self::assertSame(0, $suggest->getTotalProductCount());
        self::assertSame(0, $suggest->getRemainingProductCount());
    }

    public function testAnEmptyQueryIsTheInstantPanelOfPopularTermsAndTopCategories(): void
    {
        $provider = $this->createMock(ProductProvider::class);
        $provider->expects(self::never())->method('searchWithTotal');
        $categories = $this->createMock(CategoryProvider::class);
        $categories->expects(self::never())->method('search');
        $terms = $this->createMock(TermProvider::class);
        $terms->expects(self::never())->method('get');
        $this->terms = $terms;
        $this->categories = $categories;
        $popular = $this->createMock(QueryCollection::class);
        $popular->expects(self::once())->method('setPopularQueryFilter')->with(7)->willReturnSelf();
        $popular->expects(self::once())->method('setPageSize')->with(4)->willReturnSelf();
        $popular->method('getIterator')->willReturn(new \ArrayIterator([
            new DataObject(['query_text' => 'jacket', 'num_results' => 23]),
            new DataObject(['query_text' => ' ', 'num_results' => 2]),
            new DataObject(['query_text' => 'tee', 'num_results' => 8]),
        ]));
        $collection = $this->categoryCollection([
            $this->category(20, 'Women', '/women.html'),
            $this->category(11, 'Men', '/men.html'),
        ]);
        $collection->expects(self::once())->method('addFieldToFilter')->with('parent_id', 2)->willReturnSelf();
        $collection->expects(self::once())->method('setPageSize')->with(3)->willReturnSelf();

        $suggest = $this->suggest('', $provider, $collection, $popular);

        self::assertTrue($suggest->isInstantPanel());
        self::assertFalse($suggest->isQueryLongEnough());
        self::assertSame(
            [
                ['title' => 'jacket', 'num_results' => 23, 'url' => '/catalogsearch/result?q=jacket'],
                ['title' => 'tee', 'num_results' => 8, 'url' => '/catalogsearch/result?q=tee'],
            ],
            $suggest->getTerms()
        );
        self::assertSame(
            [
                ['id' => 20, 'name' => 'Women', 'path' => 'Women', 'url' => '/women.html'],
                ['id' => 11, 'name' => 'Men', 'path' => 'Men', 'url' => '/men.html'],
            ],
            $suggest->getCategories()
        );
        self::assertSame([], $suggest->getProducts());
        self::assertTrue($suggest->hasResults());
        self::assertSame(['cat_c_20', 'cat_c_11'], $suggest->getCacheTags());
    }

    public function testStopWordsLeaveTheQueryOfTheKeyTheEngineAndTheHighlight(): void
    {
        $this->stopWords = ['the', 'for'];
        $products = $this->createMock(ProductProvider::class);
        $products->expects(self::once())->method('searchWithTotal')->with('red jacket', 4, 7)
            ->willReturn(['products' => [], 'total' => 0]);
        $this->categories->method('search')->willReturn([]);
        $this->terms->method('get')->willReturn([]);

        $suggest = $this->suggest('  The RED jacket ', $products);

        self::assertSame($this->suggest('red jacket')->getQuery(), $suggest->getQuery());
        self::assertSame('red jacket', $suggest->getQuery());
        self::assertSame(0, $suggest->getTotalProductCount());
        self::assertSame(
            'The ' . self::OPEN . 'Red Jacket' . self::CLOSE . ' for the ' . self::OPEN . 'red' . self::CLOSE,
            $suggest->highlight('The Red Jacket for the red')
        );
        self::assertSame('/catalogsearch/result?q=red+jacket', $suggest->getSearchResultUrl());
    }

    public function testAQueryOfStopWordsOnlyIsKept(): void
    {
        $this->stopWords = ['the', 'for'];

        self::assertSame('for the', $this->suggest('For  the')->getQuery());
    }

    public function testAQueryIsNotTheInstantPanel(): void
    {
        $this->products->method('searchWithTotal')->willReturn(['products' => [], 'total' => 0]);
        $this->categories->method('search')->willReturn([]);
        $this->terms->method('get')->willReturn([]);

        self::assertFalse($this->suggest('bag')->isInstantPanel());
        self::assertFalse($this->suggest('b')->isInstantPanel());
    }

    protected function setUp(): void
    {
        $this->products = $this->createStub(ProductProvider::class);
        $this->categories = $this->createStub(CategoryProvider::class);
        $this->terms = $this->createStub(TermProvider::class);
        $this->stopWords = [];
    }

    /**
     * @param (ProductProvider&MockObject)|null $products a mock when the test verifies the provider calls
     * @param (CategoryCollection&MockObject)|null $topCategories the collection of the store's top categories
     * @param (QueryCollection&MockObject)|(QueryCollection&Stub)|null $popularTerms the collection of the store's popular terms
     * @param DegradedResponse|null $degradedResponse the request's degraded flag
     * @param RequestInterface|null $request a request other than one carrying `$query`
     */
    private function suggest(
        string $query,
        ?ProductProvider $products = null,
        ?CategoryCollection $topCategories = null,
        ?QueryCollection $popularTerms = null,
        ?DegradedResponse $degradedResponse = null,
        ?RequestInterface $request = null
    ): Suggest {
        if ($request === null) {
            $request = $this->createStub(RequestInterface::class);
            $request->method('getParam')->willReturnCallback(
                static fn (string $name, $default = null) => $name === QueryFactory::QUERY_VAR_NAME ? $query : $default
            );
        }
        $store = $this->createStub(Store::class);
        $store->method('getId')->willReturn(7);
        $store->method('getRootCategoryId')->willReturn(2);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $config = $this->createStub(Config::class);
        $config->method('getSuggestProducts')->willReturn(4);
        $config->method('getSuggestTerms')->willReturn(4);
        $config->method('getSuggestCategories')->willReturn(3);
        $config->method('getStopWords')->willReturn($this->stopWords);

        return new Suggest(
            $request,
            $storeManager,
            $this->urlBuilder(),
            new Escaper(),
            $config,
            new QueryText($config),
            $products ?? $this->products,
            $this->categories,
            $this->terms,
            $this->categoryCollectionFactory($topCategories),
            $this->queryCollectionFactory($popularTerms),
            $this->createStub(LoggerInterface::class),
            $degradedResponse ?? new DegradedResponse()
        );
    }

    public function testAFailingPopularTermsSectionMarksTheInstantPanelDegraded(): void
    {
        $popularTerms = $this->createMock(QueryCollection::class);
        $popularTerms->expects(self::once())->method('setPopularQueryFilter')
            ->willThrowException(new \RuntimeException('search_query unreadable'));
        $degraded = new DegradedResponse();

        $suggest = $this->suggest('', null, $this->emptyTopCategories(), $popularTerms, $degraded);

        self::assertSame([], $suggest->getTerms());
        self::assertTrue($degraded->isDegraded());
    }

    public function testAFailingTopCategoriesSectionMarksTheInstantPanelDegraded(): void
    {
        $topCategories = $this->createMock(CategoryCollection::class);
        $topCategories->expects(self::once())->method('setStoreId')
            ->willThrowException(new \RuntimeException('catalog_category_entity unreadable'));
        $degraded = new DegradedResponse();

        $suggest = $this->suggest('', null, $topCategories, null, $degraded);

        self::assertSame([], $suggest->getCategories());
        self::assertTrue($degraded->isDegraded());
    }

    public function testAHealthyInstantPanelIsNotDegraded(): void
    {
        $degraded = new DegradedResponse();

        $popularTerms = $this->createStub(QueryCollection::class);
        $popularTerms->method('getIterator')->willReturn(new \ArrayIterator([]));

        $suggest = $this->suggest('', null, $this->emptyTopCategories(), $popularTerms, $degraded);

        self::assertSame([], $suggest->getCategories());
        self::assertSame([], $suggest->getTerms());
        self::assertFalse($degraded->isDegraded());
    }

    public function testTheSectionsAreComputedAgainAfterAReset(): void
    {
        $query = 'bag';
        $request = $this->createStub(RequestInterface::class);
        $request->method('getParam')->willReturnCallback(
            static function (string $name, $default = null) use (&$query) {
                return $name === QueryFactory::QUERY_VAR_NAME ? $query : $default;
            }
        );
        $products = $this->createMock(ProductProvider::class);
        $products->expects(self::exactly(2))->method('searchWithTotal')->willReturnCallback(
            static fn (string $text): array => ['products' => [['id' => strlen($text)]], 'total' => strlen($text)]
        );
        $suggest = $this->suggest($query, $products, null, null, null, $request);

        self::assertSame(3, $suggest->getTotalProductCount());
        $query = 'jacket';
        self::assertSame(3, $suggest->getTotalProductCount());

        $suggest->_resetState();

        self::assertSame(6, $suggest->getTotalProductCount());
    }

    /**
     * A healthy top categories query that finds nothing.
     *
     * @return CategoryCollection&MockObject
     */
    private function emptyTopCategories(): CategoryCollection
    {
        $collection = $this->categoryCollection([]);
        $collection->expects(self::once())->method('addFieldToFilter')->willReturnSelf();
        $collection->expects(self::once())->method('setPageSize')->willReturnSelf();

        return $collection;
    }

    private function urlBuilder(): UrlInterface
    {
        $urlBuilder = $this->createStub(UrlInterface::class);
        $urlBuilder->method('getUrl')->willReturnCallback(
            static fn (string $route, array $params = []): string => '/' . $route
                . (isset($params['_query']) ? '?' . http_build_query($params['_query']) : '')
        );

        return $urlBuilder;
    }

    private function queryCollectionFactory(?QueryCollection $collection): QueryCollectionFactory
    {
        $factory = $this->createStub(QueryCollectionFactory::class);
        $factory->method('create')->willReturn($collection ?? $this->createStub(QueryCollection::class));

        return $factory;
    }

    private function categoryCollectionFactory(?CategoryCollection $collection): CategoryCollectionFactory
    {
        $factory = $this->createStub(CategoryCollectionFactory::class);
        $factory->method('create')->willReturn($collection ?? $this->createStub(CategoryCollection::class));

        return $factory;
    }

    /**
     * A category collection that answers the given categories; every filter returns the collection.
     *
     * @param Category[] $categories
     * @return CategoryCollection&MockObject
     */
    private function categoryCollection(array $categories): CategoryCollection
    {
        $collection = $this->createMock(CategoryCollection::class);
        $chained = ['setStoreId', 'addAttributeToSelect', 'addAttributeToFilter', 'addIsActiveFilter', 'setOrder'];
        foreach ($chained as $method) {
            $collection->method($method)->willReturnSelf();
        }
        $collection->method('getIterator')->willReturn(new \ArrayIterator($categories));

        return $collection;
    }

    private function category(int $id, string $name, string $url): Category
    {
        $category = $this->createStub(Category::class);
        $category->method('getId')->willReturn($id);
        $category->method('getName')->willReturn($name);
        $category->method('getUrl')->willReturn($url);

        return $category;
    }
}
