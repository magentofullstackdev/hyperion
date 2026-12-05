<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSearch\Test\Unit\ViewModel;

use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\UrlInterface;
use Magento\Search\Model\PopularSearchTerms;
use Magento\Search\Model\Query;
use Magento\Search\Model\QueryFactory;
use Magento\Store\Api\Data\StoreInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionSearch\ViewModel\SearchBeacon;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionSearch\ViewModel\SearchBeacon
 */
class SearchBeaconTest extends TestCase
{
    /**
     * @return array<string, array{0: string, 1: array<string, mixed>, 2: string, 3: bool, 4: bool}>
     */
    public static function pages(): array
    {
        return [
            'a popular term alone is core\'s cacheable path' => [
                'catalogsearch_result_index', ['q' => 'shirt'], 'shirt', true, true,
            ],
            'a term outside the cacheable popular ones is counted by core' => [
                'catalogsearch_result_index', ['q' => 'shirt'], 'shirt', false, false,
            ],
            'any other parameter sends core down its uncacheable path' => [
                'catalogsearch_result_index', ['q' => 'shirt', 'p' => '2'], 'shirt', true, false,
            ],
            'a filter parameter too' => [
                'catalogsearch_result_index', ['q' => 'shirt', 'color' => '49'], 'shirt', true, false,
            ],
            'an empty query has no page to count' => [
                'catalogsearch_result_index', ['q' => ''], '', true, false,
            ],
            'the listing fragment of the search page never prints the marker' => [
                'hyperion_catalog_search', ['q' => 'shirt'], 'shirt', true, false,
            ],
        ];
    }

    /**
     * @param array<string, mixed> $params
     */
    #[DataProvider('pages')]
    public function testTheRequestIsNeededOnlyOnCoresCacheablePath(
        string $fullActionName,
        array $params,
        string $queryText,
        bool $popular,
        bool $expected
    ): void {
        $popularTerms = $this->createStub(PopularSearchTerms::class);
        $popularTerms->method('isCacheable')->willReturnMap([
            [$queryText, 4, $popular],
        ]);

        $viewModel = $this->viewModel($fullActionName, $params, $queryText, $popularTerms);

        self::assertSame($expected, $viewModel->isNeeded());
    }

    public function testAFailureIsLoggedAndPrintsNoMarker(): void
    {
        $popularTerms = $this->createStub(PopularSearchTerms::class);
        $popularTerms->method('isCacheable')->willThrowException(new \RuntimeException('no database'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('no database'));

        $viewModel = $this->viewModel('catalogsearch_result_index', ['q' => 'shirt'], 'shirt', $popularTerms, $logger);

        self::assertFalse($viewModel->isNeeded());
    }

    public function testTheUrlIsTheAbsoluteEndpointWithoutASessionId(): void
    {
        $url = $this->createMock(UrlInterface::class);
        $url->expects(self::once())->method('getUrl')
            ->with('hyperion/search/log', ['_nosid' => true])
            ->willReturn('https://store.example/hyperion/search/log/');

        $viewModel = new SearchBeacon(
            $this->createStub(HttpRequest::class),
            $this->createStub(QueryFactory::class),
            $this->createStub(PopularSearchTerms::class),
            $this->createStub(StoreManagerInterface::class),
            $url,
            $this->createStub(LoggerInterface::class)
        );

        self::assertSame('https://store.example/hyperion/search/log/', $viewModel->getUrl());
    }

    public function testTheQueryIsTheTermCoreRecords(): void
    {
        $viewModel = $this->viewModel(
            'catalogsearch_result_index',
            ['q' => '  the blue shirt '],
            'blue shirt',
            $this->createStub(PopularSearchTerms::class)
        );

        self::assertSame('blue shirt', $viewModel->getQuery());
    }

    /**
     * @param array<string, mixed> $params
     */
    private function viewModel(
        string $fullActionName,
        array $params,
        string $queryText,
        PopularSearchTerms $popularTerms,
        ?LoggerInterface $logger = null
    ): SearchBeacon {
        $request = $this->createStub(HttpRequest::class);
        $request->method('getFullActionName')->willReturn($fullActionName);
        $request->method('getParams')->willReturn($params);

        $query = $this->createStub(Query::class);
        $query->method('getQueryText')->willReturn($queryText);
        $queryFactory = $this->createStub(QueryFactory::class);
        $queryFactory->method('get')->willReturn($query);

        $store = $this->createStub(StoreInterface::class);
        $store->method('getId')->willReturn(4);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);

        return new SearchBeacon(
            $request,
            $queryFactory,
            $popularTerms,
            $storeManager,
            $this->createStub(UrlInterface::class),
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }
}
