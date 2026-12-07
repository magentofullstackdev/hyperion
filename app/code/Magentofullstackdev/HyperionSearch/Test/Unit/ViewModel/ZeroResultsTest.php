<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSearch\Test\Unit\ViewModel;

use Magento\AdvancedSearch\Model\SuggestedQueries;
use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory as CategoryCollectionFactory;
use Magento\Framework\App\CacheInterface;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\Serialize\Serializer\Json;
use Magento\Framework\UrlInterface;
use Magento\Search\Model\Query;
use Magento\Search\Model\QueryFactory;
use Magento\Search\Model\QueryResult;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionSearch\Model\Config;
use Magentofullstackdev\HyperionSearch\Model\QueryText;
use Magentofullstackdev\HyperionSearch\Model\Suggest\CategoryProvider;
use Magentofullstackdev\HyperionSearch\Model\Suggest\ProductProvider;
use Magentofullstackdev\HyperionSearch\Model\ZeroResults\FallbackCache;
use Magentofullstackdev\HyperionSearch\ViewModel\ZeroResults;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionSearch\ViewModel\ZeroResults
 */
class ZeroResultsTest extends TestCase
{
    /** Sixteen words, 64 characters: the longest query the normalization keeps. */
    private const SIXTEEN_WORDS = 'quiz aaa bbb ccc ddd eee fff ggg hhh iii jjj kkk lll mmm nnn ooo';

    private const BAG = ['id' => 5, 'sku' => '24-MB01', 'name' => 'Joust Duffle Bag', 'url' => '/joust.html'];

    private const BAGS_CATEGORY = ['id' => 4, 'name' => 'Bags', 'path' => 'Gear / Bags', 'url' => '/gear/bags.html'];

    /** @var array<string, string> the application cache shared by the requests of a test */
    private array $entries = [];

    private int $cacheSaves = 0;

    private string $varyString = 'vary';

    private DegradedResponse $degradedResponse;

    protected function setUp(): void
    {
        $this->entries = [];
        $this->cacheSaves = 0;
        $this->varyString = 'vary';
        $this->degradedResponse = new DegradedResponse();
    }

    public function testSixteenWordsCostAtMostTheConfiguredCandidatesAndOneCategoryQuery(): void
    {
        $searched = [];
        $products = $this->createMock(ProductProvider::class);
        $products->expects(self::exactly(4))->method('searchIds')->willReturnCallback(
            static function (string $candidate, int $limit) use (&$searched): array {
                $searched[] = $candidate;

                return [];
            }
        );
        $products->expects(self::never())->method('load');
        $categories = $this->createMock(CategoryProvider::class);
        $categories->expects(self::once())->method('searchAny')
            ->with(['quiz', 'aaa', 'bbb', 'ccc'], 4)
            ->willReturn([]);

        $zeroResults = $this->zeroResults(self::SIXTEEN_WORDS, ['quip', 'quit', 'quiz'], $products, $categories);

        self::assertNull($zeroResults->getSimilar());
        self::assertSame([], $zeroResults->getCategories());
        self::assertSame(['quip', 'quit', 'quiz', 'aaa'], $searched, 'spelling suggestions first, then the longest words');
        self::assertSame(1, $this->cacheSaves, 'a fallback that found nothing is an answer too');
    }

    public function testTheCandidatesAreCappedByTheSettingAndDeduplicated(): void
    {
        $searched = [];
        $products = $this->createMock(ProductProvider::class);
        $products->expects(self::exactly(2))->method('searchIds')->willReturnCallback(
            static function (string $candidate) use (&$searched): array {
                $searched[] = $candidate;

                return [];
            }
        );
        $categories = $this->createMock(CategoryProvider::class);
        $categories->expects(self::once())->method('searchAny')->with(['duffle', 'joust'], 4)->willReturn([]);

        $this->zeroResults('joust duffle', ['duffle'], $products, $categories, 2)->getSimilar();

        self::assertSame(['duffle', 'joust'], $searched);
    }

    public function testTheFirstCandidateWithProductsWinsAndTheResultIsStored(): void
    {
        $products = $this->createMock(ProductProvider::class);
        $products->expects(self::exactly(2))->method('searchIds')->willReturnCallback(
            static fn (string $candidate): array => $candidate === 'duffle' ? [5] : []
        );
        $products->expects(self::once())->method('load')->with([5], 7)->willReturn([self::BAG]);
        $categories = $this->createMock(CategoryProvider::class);
        $categories->expects(self::once())->method('searchAny')->willReturn([self::BAGS_CATEGORY]);

        $zeroResults = $this->zeroResults('zzzzzz duffle', [], $products, $categories);

        self::assertSame(['term' => 'duffle', 'products' => [self::BAG]], $zeroResults->getSimilar());
        self::assertSame([self::BAGS_CATEGORY], $zeroResults->getCategories());
        self::assertSame(1, $this->cacheSaves);
    }

    public function testACachedFallbackCostsNoEngineCallAndNoCategoryQuery(): void
    {
        $first = $this->createStub(ProductProvider::class);
        $first->method('searchIds')->willReturnCallback(static fn (string $candidate): array => $candidate === 'duffle' ? [5] : []);
        $first->method('load')->willReturn([self::BAG]);
        $firstCategories = $this->createStub(CategoryProvider::class);
        $firstCategories->method('searchAny')->willReturn([self::BAGS_CATEGORY]);
        $this->zeroResults('zzzzzz duffle', [], $first, $firstCategories)->getSimilar();

        $products = $this->createMock(ProductProvider::class);
        $products->expects(self::never())->method('searchIds');
        $products->expects(self::once())->method('load')->with([5], 7)->willReturn([self::BAG]);
        $categories = $this->createMock(CategoryProvider::class);
        $categories->expects(self::never())->method('searchAny');
        $suggestions = $this->createMock(SuggestedQueries::class);
        $suggestions->expects(self::never())->method('getItems');

        $zeroResults = $this->zeroResults(' Zzzzzz  DUFFLE ', [], $products, $categories, 4, $suggestions);

        self::assertSame(['term' => 'duffle', 'products' => [self::BAG]], $zeroResults->getSimilar());
        self::assertSame([self::BAGS_CATEGORY], $zeroResults->getCategories());
        self::assertSame(1, $this->cacheSaves, 'the hit is not written again');
    }

    public function testAnotherVaryStringIsAnotherEntry(): void
    {
        $this->zeroResults('zzzzzz duffle', [])->getSimilar();
        $this->varyString = 'other';
        $products = $this->createMock(ProductProvider::class);
        $products->expects(self::exactly(2))->method('searchIds')->willReturn([]);

        $this->zeroResults('zzzzzz duffle', [], $products)->getSimilar();

        self::assertSame(2, $this->cacheSaves);
    }

    public function testAFallbackComputedWhileTheEngineFailedIsShownButNotStored(): void
    {
        $products = $this->createMock(ProductProvider::class);
        $products->expects(self::exactly(2))->method('searchIds')->willReturnCallback(function (): array {
            $this->degradedResponse->mark();

            return [];
        });

        $zeroResults = $this->zeroResults('zzzzzz duffle', [], $products);

        self::assertNull($zeroResults->getSimilar());
        self::assertSame(0, $this->cacheSaves);
    }

    public function testAFailingFallbackIsLoggedMarkedDegradedAndNotStored(): void
    {
        $categories = $this->createMock(CategoryProvider::class);
        $categories->expects(self::once())->method('searchAny')->willThrowException(new \RuntimeException('db gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('db gone'));

        $zeroResults = $this->zeroResults('zzzzzz duffle', [], null, $categories, 4, null, $logger);

        self::assertSame([], $zeroResults->getCategories());
        self::assertTrue($this->degradedResponse->isDegraded());
        self::assertSame(0, $this->cacheSaves);
    }

    public function testAFallbackWhoseCategoryLookupFailedIsShownButNotStored(): void
    {
        $collections = $this->createMock(CategoryCollectionFactory::class);
        $collections->expects(self::once())->method('create')->willThrowException(new \RuntimeException('db gone'));
        $store = $this->createStub(Store::class);
        $store->method('getId')->willReturn(7);
        $store->method('getRootCategoryId')->willReturn(2);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $categories = new CategoryProvider(
            $collections,
            $storeManager,
            $this->createStub(LoggerInterface::class),
            $this->degradedResponse
        );

        $zeroResults = $this->zeroResults('zzzzzz duffle', [], null, $categories);

        self::assertSame([], $zeroResults->getCategories());
        self::assertTrue($this->degradedResponse->isDegraded());
        self::assertSame(0, $this->cacheSaves);
    }

    public function testUnavailableSpellingSuggestionsKeepThePageCacheableButAreNotStored(): void
    {
        $suggestions = $this->createMock(SuggestedQueries::class);
        $suggestions->expects(self::once())->method('getItems')->willThrowException(new \RuntimeException('no suggester'));

        $this->zeroResults('zzzzzz duffle', [], null, null, 4, $suggestions)->getSimilar();

        self::assertFalse($this->degradedResponse->isDegraded());
        self::assertSame(0, $this->cacheSaves);
    }

    public function testFailingPopularCategoriesAreLoggedAndMarkTheResponseDegraded(): void
    {
        $collections = $this->createMock(CategoryCollectionFactory::class);
        $collections->expects(self::once())->method('create')->willThrowException(new \RuntimeException('db gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('db gone'));

        $zeroResults = $this->zeroResults('zzzzzz duffle', [], null, null, 4, null, $logger, true, $collections);

        self::assertSame([], $zeroResults->getPopularCategories());
        self::assertTrue($this->degradedResponse->isDegraded());
    }

    public function testAOneWordQueryOnlyTriesTheSpellingSuggestions(): void
    {
        $products = $this->createMock(ProductProvider::class);
        $products->expects(self::never())->method('searchIds');
        $categories = $this->createMock(CategoryProvider::class);
        $categories->expects(self::once())->method('searchAny')->with(['dufle'], 4)->willReturn([]);

        $this->zeroResults('dufle', [], $products, $categories)->getSimilar();
    }

    public function testAWordTooShortToTryStillMakesTheQueryMultiWord(): void
    {
        $products = $this->createMock(ProductProvider::class);
        $products->expects(self::once())->method('searchIds')->with('duffle', 8)->willReturn([]);
        $categories = $this->createMock(CategoryProvider::class);
        $categories->expects(self::once())->method('searchAny')->with(['duffle'], 4)->willReturn([]);

        $this->zeroResults('xl duffle', [], $products, $categories)->getSimilar();
    }

    public function testADisabledFallbackReadsNothing(): void
    {
        $products = $this->createMock(ProductProvider::class);
        $products->expects(self::never())->method('searchIds');
        $categories = $this->createMock(CategoryProvider::class);
        $categories->expects(self::never())->method('searchAny');

        $zeroResults = $this->zeroResults('zzzzzz duffle', [], $products, $categories, 4, null, null, false);

        self::assertNull($zeroResults->getSimilar());
        self::assertSame([], $zeroResults->getCategories());
        self::assertSame([], $this->entries);
    }

    public function testTheFallbackIsComputedAgainAfterAReset(): void
    {
        $categories = $this->createMock(CategoryProvider::class);
        $categories->expects(self::exactly(2))->method('searchAny')->willReturn([]);
        $suggestions = $this->createStub(SuggestedQueries::class);
        $suggestions->method('getItems')->willThrowException(new \RuntimeException('nothing stored'));
        $zeroResults = $this->zeroResults('zzzzzz duffle', [], null, $categories, 4, $suggestions);

        $zeroResults->getCategories();
        $zeroResults->getCategories();
        $zeroResults->_resetState();
        $zeroResults->getCategories();
    }

    /**
     * One request of the results page for `$queryText` (the stop words already left it).
     *
     * @param string[] $spellingSuggestions the engine's "did you mean" terms
     * @param ProductProvider|null $products a mock when the test verifies the engine calls
     * @param CategoryProvider|null $categories a mock when the test verifies the category lookups
     * @param int $maxCandidates `hyperion_search/zero_results/max_candidates`
     * @param SuggestedQueries|null $suggestions a double other than one answering `$spellingSuggestions`
     * @param LoggerInterface|null $logger a mock when the test verifies the log
     * @param bool $enabled `hyperion_search/general/zero_results_fallback`
     * @param CategoryCollectionFactory|null $categoryCollections a mock when the test verifies the popular categories
     */
    private function zeroResults(
        string $queryText,
        array $spellingSuggestions,
        ?ProductProvider $products = null,
        ?CategoryProvider $categories = null,
        int $maxCandidates = 4,
        ?SuggestedQueries $suggestions = null,
        ?LoggerInterface $logger = null,
        bool $enabled = true,
        ?CategoryCollectionFactory $categoryCollections = null
    ): ZeroResults {
        $config = $this->createStub(Config::class);
        $config->method('isZeroResultsFallbackEnabled')->willReturn($enabled);
        $config->method('getZeroResultsMaxCandidates')->willReturn($maxCandidates);
        $config->method('getStopWords')->willReturn([]);
        $query = $this->createStub(Query::class);
        $query->method('getQueryText')->willReturn($queryText);
        $queryFactory = $this->createStub(QueryFactory::class);
        $queryFactory->method('get')->willReturn($query);
        if ($suggestions === null) {
            $suggestions = $this->createStub(SuggestedQueries::class);
            $suggestions->method('getItems')->willReturn(
                array_map(static fn (string $term): QueryResult => new QueryResult($term, '3'), $spellingSuggestions)
            );
        }
        if ($products === null) {
            $products = $this->createStub(ProductProvider::class);
            $products->method('searchIds')->willReturn([]);
        }
        if ($categories === null) {
            $categories = $this->createStub(CategoryProvider::class);
            $categories->method('searchAny')->willReturn([]);
        }
        $store = $this->createStub(Store::class);
        $store->method('getId')->willReturn(7);
        $store->method('getRootCategoryId')->willReturn(2);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $httpContext = $this->createStub(HttpContext::class);
        $httpContext->method('getVaryString')->willReturn($this->varyString);

        return new ZeroResults(
            $config,
            new QueryText($config),
            $products,
            $categories,
            $categoryCollections ?? $this->createStub(CategoryCollectionFactory::class),
            $storeManager,
            $this->createStub(UrlInterface::class),
            $queryFactory,
            $suggestions,
            $logger ?? $this->createStub(LoggerInterface::class),
            new FallbackCache($this->backend(), new Json(), $this->createStub(LoggerInterface::class)),
            $httpContext,
            $this->degradedResponse
        );
    }

    private function backend(): CacheInterface
    {
        $backend = $this->createStub(CacheInterface::class);
        $backend->method('load')->willReturnCallback(fn (string $id) => $this->entries[$id] ?? false);
        $backend->method('save')->willReturnCallback(function (string $data, string $id): bool {
            $this->entries[$id] = $data;
            ++$this->cacheSaves;

            return true;
        });

        return $backend;
    }
}
