<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\ViewModel;

use Magento\Catalog\Block\Product\ListProduct;
use Magento\Catalog\Block\Product\ProductList\Toolbar;
use Magento\Catalog\Block\Product\Widget\Html\Pager as WidgetPager;
use Magento\Catalog\Model\Category;
use Magento\Catalog\Model\Layer;
use Magento\Catalog\Model\Layer\Filter\AbstractFilter;
use Magento\Catalog\Model\Layer\Filter\Item;
use Magento\Catalog\Model\Layer\Search as SearchLayer;
use Magento\Catalog\Model\Layer\State;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\AbstractBlock;
use Magento\Framework\View\LayoutInterface;
use Magento\Search\Model\Query;
use Magento\Search\Model\QueryFactory;
use Magento\Theme\Block\Html\Pager;
use Magentofullstackdev\HyperionCatalog\Model\FilterGuard;
use Magentofullstackdev\HyperionCatalog\Model\InfiniteScroll;
use Magentofullstackdev\HyperionCatalog\Model\Listing\ListingUrl;
use Magentofullstackdev\HyperionCatalog\ViewModel\Listing;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCatalog\ViewModel\Listing
 */
class ListingTest extends TestCase
{
    private const CATEGORY_FRAGMENT = 'https://shop.test/hyperion/category/filter/?id=23';
    private const SEARCH_FRAGMENT = 'https://shop.test/hyperion/catalog/search/?q=jacket';

    private DegradedResponse $degradedResponse;

    protected function setUp(): void
    {
        $this->degradedResponse = new DegradedResponse();
    }

    public function testAListingWithoutFiltersKeepsTheBareFragmentUrl(): void
    {
        $block = $this->listBlock($this->categoryLayer([]));

        self::assertSame(self::CATEGORY_FRAGMENT, $this->listing()->getStateFragmentUrl($block));
    }

    public function testEveryActiveFilterTravelsInTheFragmentUrl(): void
    {
        // Core's price filter keeps the parsed pair in the state; the request holds the form the filter reads.
        $block = $this->listBlock($this->categoryLayer([
            $this->item('color', '49'),
            $this->item('price', ['10', '20']),
        ]));

        self::assertSame(
            self::CATEGORY_FRAGMENT . '&color=49&price=10-20',
            $this->listing(['price' => '10-20'])->getStateFragmentUrl($block)
        );
    }

    public function testAFilterThatSitsTwiceInTheStateYieldsOnePair(): void
    {
        $block = $this->listBlock($this->categoryLayer([
            $this->item('color', '49'),
            $this->item('size', '168'),
            $this->item('color', '49'),
            $this->item('size', '168'),
        ]));

        self::assertSame(self::CATEGORY_FRAGMENT . '&color=49&size=168', $this->listing()->getStateFragmentUrl($block));
    }

    public function testAStateItemTheGuardWouldNotAcceptIsLeftOut(): void
    {
        $block = $this->listBlock($this->categoryLayer([
            $this->item('rating_summary', '4'),
            $this->item('', '1'),
            $this->item('color', '49'),
        ]));

        self::assertSame(self::CATEGORY_FRAGMENT . '&color=49', $this->listing()->getStateFragmentUrl($block));
    }

    public function testTheValuesAControlSetsItselfAreAppendedAfterTheFilters(): void
    {
        $block = $this->listBlock($this->categoryLayer([$this->item('color', '49')]));
        $listing = $this->listing();

        self::assertSame(
            self::CATEGORY_FRAGMENT . '&color=49&product_list_mode=list',
            $listing->getStateFragmentUrl($block, ['product_list_mode' => 'list'])
        );
        self::assertSame(self::CATEGORY_FRAGMENT . '&color=49&p=3', $listing->getStateFragmentUrl($block, ['p' => 3]));
        self::assertSame(
            self::CATEGORY_FRAGMENT . '&color=49',
            $listing->getStateFragmentUrl($block, ['p' => null, 'id' => '99']),
            'an empty value is dropped and the category id of the endpoint cannot be replaced'
        );
    }

    public function testAFilterValueIsUrlEncoded(): void
    {
        $block = $this->listBlock($this->categoryLayer([$this->item('color', 'dark blue&red')]));

        self::assertSame(self::CATEGORY_FRAGMENT . '&color=dark+blue%26red', $this->listing()->getStateFragmentUrl($block));
    }

    public function testAMultiValueItemTheRequestDoesNotCarryIsJoinedWithCommas(): void
    {
        $block = $this->listBlock($this->categoryLayer([$this->item('size', ['166', '167'])]));

        self::assertSame(self::CATEGORY_FRAGMENT . '&size=166%2C167', $this->listing()->getStateFragmentUrl($block));
    }

    public function testAStateItemThatThrowsIsLoggedAndSkipped(): void
    {
        $broken = new Item($this->createStub(UrlInterface::class), $this->createStub(Pager::class), ['value' => '1']);
        $block = $this->listBlock($this->categoryLayer([$this->item('color', '49'), $broken, $this->item('size', '168')]));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('active filter skipped'));

        self::assertSame(
            self::CATEGORY_FRAGMENT . '&color=49&size=168',
            $this->listing([], $logger)->getStateFragmentUrl($block)
        );
    }

    public function testTheSearchListingKeepsItsQueryAndAddsTheCategoryFilter(): void
    {
        $block = $this->listBlock($this->layer(SearchLayer::class, [$this->item('cat', '5')]));

        self::assertSame(self::SEARCH_FRAGMENT . '&cat=5', $this->listing()->getStateFragmentUrl($block));
    }

    public function testTheAppendUrlCarriesThePageTheFiltersAndTheAppendMarker(): void
    {
        $block = $this->listBlock($this->categoryLayer([$this->item('size', '168')]));

        self::assertSame(self::CATEGORY_FRAGMENT . '&size=168&p=2&append=1', $this->listing()->getAppendFragmentUrl($block, 2));
    }

    public function testThePrependUrlCarriesThePageTheFiltersAndThePreviousMarker(): void
    {
        $block = $this->listBlock($this->categoryLayer([$this->item('size', '168')]));
        $listing = $this->listing();

        self::assertSame(self::CATEGORY_FRAGMENT . '&size=168&p=2&append=prev', $listing->getPrependFragmentUrl($block, 2));
        self::assertSame(
            self::CATEGORY_FRAGMENT . '&size=168&p=1&append=prev',
            $listing->getPrependFragmentUrl($block, 0),
            'a page below 1 asks for the first page'
        );
    }

    public function testWithoutALayerThereIsNoFragmentUrl(): void
    {
        $listing = $this->listing();

        self::assertSame('', $listing->getStateFragmentUrl(null));
        self::assertSame('', $listing->getStateFragmentUrl($this->createStub(AbstractBlock::class)));
        self::assertSame('', $listing->getAppendFragmentUrl(null, 2));
        self::assertSame('', $listing->getPrependFragmentUrl(null, 2));
    }

    /**
     * @return array<string, array{mixed, bool, bool}>
     */
    public static function appendValues(): array
    {
        return [
            'load more' => ['1', true, false],
            'load previous' => ['prev', true, true],
            'none' => [null, false, false],
            'empty' => ['', false, false],
            'another value' => ['2', false, false],
            'an array' => [['prev'], false, false],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('appendValues')]
    public function testTheAppendParameterTellsAppendAndPrependApart(mixed $value, bool $append, bool $prepend): void
    {
        $listing = $this->listing($value === null ? [] : ['append' => $value]);

        self::assertSame($append, $listing->isAppend());
        self::assertSame($prepend, $listing->isPrepend());
    }

    /**
     * @return array<string, array{int, int, int, int, string}>
     */
    public static function statusLines(): array
    {
        return [
            'first page with more to come' => [1, 1, 12, 50, 'Showing 12 of 50 products'],
            'three pages from the first' => [1, 3, 12, 50, 'Showing 36 of 50 products'],
            'every product from the first page' => [1, 5, 12, 50, 'You have seen all 50 products'],
            'landing on page three' => [3, 3, 12, 50, 'Showing 25 to 36 of 50 products'],
            'pages three to five, the last one short' => [3, 5, 12, 50, 'Showing 25 to 50 of 50 products'],
            'a current page before the first is the first' => [4, 2, 12, 50, 'Showing 37 to 48 of 50 products'],
            'a single short page' => [1, 1, 12, 7, 'You have seen all 7 products'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('statusLines')]
    public function testTheStatusLineNamesTheRangeOnlyWhenEarlierPagesAreMissing(
        int $firstPage,
        int $currentPage,
        int $pageSize,
        int $total,
        string $expected
    ): void {
        self::assertSame($expected, $this->listing()->getStatusText($firstPage, $currentPage, $pageSize, $total));
    }

    public function testAListBlockThatCouldNotLoadMarksTheRequestAsDegraded(): void
    {
        $failed = $this->createStub(ListProduct::class);
        $failed->method('getData')->willReturnCallback(
            static fn (string $key = '', mixed $index = null): mixed => $key === 'has_error' ? true : null
        );
        $loaded = $this->createStub(ListProduct::class);
        $loaded->method('getData')->willReturn(null);
        $listing = $this->listing();

        self::assertFalse($listing->isLoadFailed(null));
        self::assertFalse($listing->isLoadFailed($loaded));
        self::assertFalse($this->degradedResponse->isDegraded(), 'an empty listing is not a failure');
        self::assertTrue($listing->isLoadFailed($failed));
        self::assertTrue($this->degradedResponse->isDegraded());
    }

    /**
     * @return array<string, array{int}>
     */
    public static function automaticLoadCaps(): array
    {
        return ['three pages' => [3], 'no cap' => [0]];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('automaticLoadCaps')]
    public function testTheAutomaticLoadCapIsTheInfiniteScrollSetting(int $cap): void
    {
        $infiniteScroll = $this->createStub(InfiniteScroll::class);
        $infiniteScroll->method('getAutoPages')->willReturn($cap);
        $block = $this->listBlock($this->categoryLayer([]));

        self::assertSame($cap, $this->listing([], null, $infiniteScroll)->getAutoPages($block));
        self::assertSame($cap, $this->listing([], null, $infiniteScroll)->getAutoPages(null));
    }

    public function testAFailingCapIsLoggedAndMeansNoCap(): void
    {
        $infiniteScroll = $this->createStub(InfiniteScroll::class);
        $infiniteScroll->method('getAutoPages')->willThrowException(new \RuntimeException('config unavailable'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('config unavailable'));

        self::assertSame(0, $this->listing([], $logger, $infiniteScroll)->getAutoPages(null));
    }

    public function testThePagerOfTheListingToolbarPagesTheListing(): void
    {
        foreach (Listing::LIST_BLOCKS as $name) {
            $layout = $this->layout([
                $name => [ListProduct::class, null],
                'product_list_toolbar' => [Toolbar::class, $name],
                'product_list_toolbar_pager' => [Pager::class, 'product_list_toolbar'],
            ]);

            self::assertTrue($this->pagesTheListing($layout, 'product_list_toolbar_pager'), $name);
        }
    }

    public function testThePagerPrintedByTheListItselfPagesTheListing(): void
    {
        $layout = $this->layout([
            'category.products.list' => [ListProduct::class, null],
            'product_list_toolbar_pager' => [Pager::class, 'category.products.list'],
        ]);

        self::assertTrue($this->pagesTheListing($layout, 'product_list_toolbar_pager'));
    }

    public function testAToolbarOfAnotherNameStillHoldsThePagerOfTheListing(): void
    {
        $layout = $this->layout([
            'category.products.list' => [ListProduct::class, null],
            'child.toolbar' => [Toolbar::class, 'category.products.list'],
            'child.pager' => [Pager::class, 'child.toolbar'],
        ]);

        self::assertTrue($this->pagesTheListing($layout, 'child.pager'));
    }

    public function testAnyOtherPagerOnAListingPageDoesNotPageTheListing(): void
    {
        $layout = $this->layout([
            'category.products.list' => [ListProduct::class, null],
            'product_list_toolbar' => [Toolbar::class, 'category.products.list'],
            'widget.products.list.pager' => [WidgetPager::class, null],
            'other.list' => [ListProduct::class, null],
            'other.toolbar' => [Toolbar::class, 'other.list'],
            'other.pager' => [Pager::class, 'other.toolbar'],
            'extra' => [AbstractBlock::class, 'category.products.list'],
            'extra.pager' => [Pager::class, 'extra'],
        ]);

        foreach (['widget.products.list.pager', 'other.pager', 'extra.pager'] as $name) {
            self::assertFalse($this->pagesTheListing($layout, $name), $name);
        }
    }

    public function testAPagerOnAPageWithoutAListingDoesNotPageOne(): void
    {
        $layout = $this->layout([
            'sales.order.history' => [AbstractBlock::class, null],
            'sales.order.history.pager' => [Pager::class, 'sales.order.history'],
        ]);

        self::assertFalse($this->pagesTheListing($layout, 'sales.order.history.pager'));
    }

    private function pagesTheListing(LayoutInterface $layout, string $name): bool
    {
        $pager = $layout->getBlock($name);
        self::assertInstanceOf(AbstractBlock::class, $pager);

        return $this->listing()->isListingPager($pager);
    }

    /**
     * A layout of blocks by name, each with its class and the name of its parent block.
     *
     * @param array<string, array{class-string<AbstractBlock>, string|null}> $tree
     */
    private function layout(array $tree): LayoutInterface
    {
        $layout = $this->createStub(LayoutInterface::class);
        $blocks = [];
        foreach ($tree as $name => [$class, $parent]) {
            $block = $this->createStub($class);
            $block->method('getNameInLayout')->willReturn($name);
            $block->method('getLayout')->willReturn($layout);
            // A parent is listed before its children.
            $block->method('getParentBlock')->willReturn($parent === null ? false : $blocks[$parent]);
            $blocks[$name] = $block;
        }
        $layout->method('getBlock')->willReturnCallback(static fn ($name) => $blocks[$name] ?? false);

        return $layout;
    }

    /**
     * @param array<string, mixed> $requestParams
     */
    private function listing(
        array $requestParams = [],
        ?LoggerInterface $logger = null,
        ?InfiniteScroll $infiniteScroll = null
    ): Listing {
        $logger ??= $this->createStub(LoggerInterface::class);
        $request = $this->createStub(RequestInterface::class);
        $request->method('getParam')->willReturnCallback(
            static fn (string $key, mixed $default = null): mixed => $requestParams[$key] ?? $default
        );
        $urlBuilder = $this->createStub(UrlInterface::class);
        $urlBuilder->method('getUrl')->willReturnCallback(
            static fn (?string $route = null, ?array $params = null): string
                => 'https://shop.test/' . $route . '/?' . http_build_query($params['_query'] ?? [])
        );
        $query = $this->createStub(Query::class);
        $query->method('getQueryText')->willReturn('jacket');
        $queryFactory = $this->createStub(QueryFactory::class);
        $queryFactory->method('get')->willReturn($query);
        $filterGuard = $this->createStub(FilterGuard::class);
        $filterGuard->method('getFilterableCodes')->willReturn(['cat', 'price', 'color', 'size']);

        return new Listing(
            $request,
            new ListingUrl($urlBuilder, $queryFactory, $logger),
            $infiniteScroll ?? $this->createStub(InfiniteScroll::class),
            $logger,
            $filterGuard,
            $this->degradedResponse
        );
    }

    private function listBlock(Layer $layer): ListProduct
    {
        $block = $this->createStub(ListProduct::class);
        $block->method('getLayer')->willReturn($layer);

        return $block;
    }

    /**
     * @param Item[] $items
     */
    private function categoryLayer(array $items): Layer
    {
        return $this->layer(Layer::class, $items);
    }

    /**
     * @param class-string<Layer> $class
     * @param Item[] $items
     */
    private function layer(string $class, array $items): Layer
    {
        $state = $this->createStub(State::class);
        $state->method('getFilters')->willReturn($items);
        $category = $this->createStub(Category::class);
        $category->method('getId')->willReturn(23);
        $layer = $this->createStub($class);
        $layer->method('getState')->willReturn($state);
        $layer->method('getCurrentCategory')->willReturn($category);

        return $layer;
    }

    /**
     * A layer state item as core builds it: a data object holding the filter and the applied value.
     */
    private function item(string $requestVar, mixed $value): Item
    {
        $filter = $this->createStub(AbstractFilter::class);
        $filter->method('getRequestVar')->willReturn($requestVar);

        return new Item(
            $this->createStub(UrlInterface::class),
            $this->createStub(Pager::class),
            ['filter' => $filter, 'value' => $value]
        );
    }
}
