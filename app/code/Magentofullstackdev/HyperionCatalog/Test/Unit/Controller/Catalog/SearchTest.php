<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\Controller\Catalog;

use Magento\Catalog\Model\Layer\Resolver as LayerResolver;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\View\Element\AbstractBlock;
use Magento\Framework\View\LayoutInterface;
use Magento\Search\Model\Query;
use Magento\Search\Model\QueryFactory;
use Magento\Store\Api\Data\StoreInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCatalog\Controller\Catalog\Search;
use Magentofullstackdev\HyperionCatalog\Model\Listing\FragmentResponse;
use Magentofullstackdev\HyperionCatalog\Model\Listing\ToolbarMemory;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentLayoutFactory;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The search results grid fragment renders its handle on a fragment layout
 * loaded after the root handle, after the toolbar values were remembered, and
 * the remembered state decides the cacheability of the answer; an empty query
 * builds no layout.
 */
class SearchTest extends TestCase
{
    public function testTheGridIsRenderedFromTheFragmentLayoutOfTheHandleAndTheRootHandle(): void
    {
        $list = $this->createStub(AbstractBlock::class);
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getBlock')->willReturnMap([['search_result_list', $list]]);
        $layouts = $this->createMock(FragmentLayoutFactory::class);
        $layouts->expects(self::once())
            ->method('get')
            ->with('hyperion_catalog_search', [FragmentLayoutFactory::ROOT_HANDLE])
            ->willReturn($layout);
        $answer = $this->createStub(Raw::class);
        $response = $this->createMock(FragmentResponse::class);
        $response->expects(self::once())
            ->method('build')
            ->with($layout, $list, 'hyperion.search.layered.nav', 'search-result')
            ->willReturn($answer);
        $memory = $this->createMock(ToolbarMemory::class);
        $memory->expects(self::once())->method('remember')->willReturn(false);
        $memory->expects(self::once())->method('applyTo')->with($answer)->willReturn($answer);

        self::assertSame($answer, $this->controller('jacket', $layouts, $response, null, $memory)->execute());
    }

    public function testAnEmptyQueryIsNotFoundWithoutALayout(): void
    {
        $layouts = $this->createMock(FragmentLayoutFactory::class);
        $layouts->expects(self::never())->method('get');
        $notFound = $this->createStub(Raw::class);
        $notFound->method('setHttpResponseCode')->willReturnSelf();
        $notFound->method('setContents')->willReturnSelf();

        self::assertSame(
            $notFound,
            $this->controller(' ', $layouts, $this->createStub(FragmentResponse::class), $notFound)->execute()
        );
    }

    private function controller(
        string $queryText,
        FragmentLayoutFactory $layouts,
        FragmentResponse $response,
        ?Raw $raw = null,
        ?ToolbarMemory $memory = null
    ): Search {
        $query = $this->createStub(Query::class);
        $query->method('getQueryText')->willReturn($queryText);
        $queryFactory = $this->createStub(QueryFactory::class);
        $queryFactory->method('get')->willReturn($query);
        $store = $this->createStub(StoreInterface::class);
        $store->method('getId')->willReturn(1);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willReturn($raw ?? $this->createStub(Raw::class));

        return new Search(
            $layouts,
            $rawFactory,
            $this->createStub(LayerResolver::class),
            $queryFactory,
            $storeManager,
            $response,
            $this->createStub(LoggerInterface::class),
            $memory ?? $this->createStub(ToolbarMemory::class)
        );
    }
}
