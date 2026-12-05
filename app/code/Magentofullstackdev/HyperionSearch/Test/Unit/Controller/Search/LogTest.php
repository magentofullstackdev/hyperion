<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSearch\Test\Unit\Controller\Search;

use Magento\Framework\App\Action\HttpDeleteActionInterface;
use Magento\Framework\App\Action\HttpGetActionInterface;
use Magento\Framework\App\Action\HttpPostActionInterface;
use Magento\Framework\App\Action\HttpPutActionInterface;
use Magento\Framework\App\CacheInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\Request\HttpMethodMap;
use Magento\Framework\App\Request\HttpMethodValidator;
use Magento\Framework\App\Request\InvalidRequestException;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Data\Form\FormKey\Validator as FormKeyValidator;
use Magento\Search\Model\Query;
use Magento\Search\Model\QueryFactory;
use Magento\Search\Model\QueryInterface;
use Magento\Store\Api\Data\StoreInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;
use Magentofullstackdev\HyperionCore\Model\Security\ClientAddress;
use Magentofullstackdev\HyperionSearch\Controller\Search\Log;
use PHPUnit\Framework\MockObject\MockObject;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionSearch\Controller\Search\Log
 */
class LogTest extends TestCase
{
    /** @var Raw[] */
    private array $results = [];

    protected function setUp(): void
    {
        $this->results = [];
    }

    public function testACountedTermSavesItsPopularityAndResultCountAndAnswers204Private(): void
    {
        $query = $this->query('shirt', 12, 42);
        $query->expects(self::once())->method('setStoreId')->with(3);
        $query->expects(self::once())->method('saveIncrementalPopularity')->willReturnSelf();
        $query->expects(self::once())->method('saveNumResults')->with(42)->willReturnSelf();

        $cache = $this->createMock(CacheInterface::class);
        $cache->expects(self::once())->method('load')->willReturn(false);
        $cache->expects(self::once())->method('save')->with(
            '1',
            self::stringStartsWith('hyperion_search_log_'),
            [],
            Log::DEDUPE_LIFETIME
        )->willReturn(true);

        $this->action($query, $cache)->execute();

        $this->assertEmptyPrivateAnswer(204);
    }

    public function testARepeatedTermInsideTheDedupeWindowAnswers204AndWritesNothing(): void
    {
        $query = $this->query('shirt', 12, 42);
        $query->expects(self::never())->method('saveIncrementalPopularity');
        $query->expects(self::never())->method('saveNumResults');

        $cache = $this->createMock(CacheInterface::class);
        $cache->expects(self::once())->method('load')->willReturn('1');
        $cache->expects(self::never())->method('save');

        $this->action($query, $cache)->execute();

        $this->assertEmptyPrivateAnswer(204);
    }

    public function testTheDedupeKeyIgnoresCaseAndRepeatedSpacesButNotTheClient(): void
    {
        $keys = [];
        $cache = $this->createMock(CacheInterface::class);
        $cache->expects(self::exactly(3))->method('load')->willReturnCallback(
            function (string $key) use (&$keys) {
                $keys[] = $key;
                return '1';
            }
        );
        $cache->expects(self::never())->method('save');

        $requests = [['Blue  Shirt', '203.0.113.7'], ['blue shirt', '203.0.113.7'], ['blue shirt', '198.51.100.9']];
        foreach ($requests as [$text, $client]) {
            $query = $this->query($text, 1, 0);
            $query->expects(self::never())->method('saveIncrementalPopularity');
            $this->action($query, $cache, $client)->execute();
        }

        self::assertSame($keys[0], $keys[1], 'one key for the same term written differently');
        self::assertNotSame($keys[1], $keys[2], 'another client has a key of its own');
    }

    public function testATermWithoutARowGetsItsPopularityButNoInventedResultCount(): void
    {
        $query = $this->query('fresh term', null, 0);
        $query->expects(self::once())->method('saveIncrementalPopularity')->willReturnSelf();
        $query->expects(self::never())->method('saveNumResults');

        $cache = $this->createMock(CacheInterface::class);
        $cache->expects(self::once())->method('load')->willReturn(false);
        $cache->expects(self::once())->method('save')->willReturn(true);

        $this->action($query, $cache)->execute();

        $this->assertEmptyPrivateAnswer(204);
    }

    public function testAnEmptyOrTooShortTermIsNotCounted(): void
    {
        foreach ([['', false], ['a', true]] as [$text, $short]) {
            $query = $this->query($text, null, 0, $short);
            $query->expects(self::never())->method('saveIncrementalPopularity');

            $cache = $this->createMock(CacheInterface::class);
            $cache->expects(self::never())->method('load');
            $cache->expects(self::never())->method('save');

            $this->action($query, $cache)->execute();

            $this->assertEmptyPrivateAnswer(204);
        }
    }

    public function testAFailedWriteIsLoggedAnswers500AndLeavesNoDedupeKey(): void
    {
        $query = $this->query('shirt', 12, 42);
        $query->expects(self::once())->method('saveIncrementalPopularity')
            ->willThrowException(new \RuntimeException('database gone'));

        $cache = $this->createMock(CacheInterface::class);
        $cache->expects(self::once())->method('load')->willReturn(false);
        $cache->expects(self::never())->method('save');

        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('database gone'));

        $this->action($query, $cache, '203.0.113.7', $logger)->execute();

        $this->assertEmptyPrivateAnswer(500);
    }

    public function testATermModelOtherThanCoreQueryIsNotCountedAndLogsAWarning(): void
    {
        $query = $this->createStub(QueryInterface::class);
        $query->method('getQueryText')->willReturn('shirt');

        $cache = $this->createMock(CacheInterface::class);
        $cache->expects(self::never())->method('load');
        $cache->expects(self::never())->method('save');

        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('not counted'));
        $logger->expects(self::never())->method('error');

        $this->action($query, $cache, '203.0.113.7', $logger)->execute();

        $this->assertEmptyPrivateAnswer(204);
    }

    public function testTheFormKeyDecidesEvenForAnXmlHttpRequest(): void
    {
        $request = $this->createStub(HttpRequest::class);
        $request->method('isXmlHttpRequest')->willReturn(true);

        $refused = $this->createStub(FormKeyValidator::class);
        $refused->method('validate')->willReturn(false);
        $accepted = $this->createStub(FormKeyValidator::class);
        $accepted->method('validate')->willReturn(true);

        self::assertFalse($this->action(formKeyValidator: $refused)->validateForCsrf($request));
        self::assertTrue($this->action(formKeyValidator: $accepted)->validateForCsrf($request));
    }

    public function testAnInvalidFormKeyIsRefusedWith422PrivateWithoutMessageAndKeepsTheVaryCookie(): void
    {
        $response = $this->createMock(HttpResponse::class);
        $response->expects(self::once())->method('setMetadata')->with('NotCacheable', true);

        $exception = $this->action(response: $response)
            ->createCsrfValidationException($this->createStub(HttpRequest::class));

        self::assertInstanceOf(InvalidRequestException::class, $exception);
        self::assertSame([], $exception->getMessages(), 'no session message for a request the shopper never sees');
        self::assertSame(end($this->results), $exception->getReplaceResult());
        $this->assertEmptyPrivateAnswer(422);
    }

    public function testAGetIsRefusedByTheMethodValidationAndAPostIsAccepted(): void
    {
        $validator = new HttpMethodValidator(
            new HttpMethodMap([
                'GET' => HttpGetActionInterface::class,
                'HEAD' => HttpGetActionInterface::class,
                'POST' => HttpPostActionInterface::class,
                'PUT' => HttpPutActionInterface::class,
                'DELETE' => HttpDeleteActionInterface::class,
            ]),
            $this->createStub(LoggerInterface::class)
        );
        $action = $this->action();

        $post = $this->createStub(HttpRequest::class);
        $post->method('getMethod')->willReturn('POST');
        $validator->validate($post, $action);

        $get = $this->createStub(HttpRequest::class);
        $get->method('getMethod')->willReturn('GET');
        $get->method('getRequestUri')->willReturn('/hyperion/search/log?q=shirt');
        $this->expectException(InvalidRequestException::class);
        $validator->validate($get, $action);
    }

    /**
     * A term model whose real data methods answer the stored result count.
     *
     * @return Query&MockObject
     */
    private function query(string $text, ?int $id, int $numResults, bool $short = false): Query
    {
        $query = $this->createPartialMock(Query::class, [
            'setStoreId',
            'getQueryText',
            'isQueryTextShort',
            'getId',
            'saveIncrementalPopularity',
            'saveNumResults',
        ]);
        $query->method('setStoreId')->willReturnSelf();
        $query->method('getQueryText')->willReturn($text);
        $query->method('isQueryTextShort')->willReturn($short);
        $query->method('getId')->willReturn($id);
        $query->setData('num_results', $numResults);

        return $query;
    }

    private function action(
        ?QueryInterface $query = null,
        ?CacheInterface $cache = null,
        string $client = '203.0.113.7',
        ?LoggerInterface $logger = null,
        ?FormKeyValidator $formKeyValidator = null,
        ?HttpResponse $response = null
    ): Log {
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willReturnCallback(function (): Raw {
            $result = new Raw();
            $this->results[] = $result;
            return $result;
        });

        $queryFactory = $this->createStub(QueryFactory::class);
        if ($query !== null) {
            $queryFactory->method('get')->willReturn($query);
        }
        $store = $this->createStub(StoreInterface::class);
        $store->method('getId')->willReturn(3);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $clientAddress = $this->createStub(ClientAddress::class);
        $clientAddress->method('get')->willReturn($client);

        return new Log(
            $rawFactory,
            $queryFactory,
            $storeManager,
            $cache ?? $this->createStub(CacheInterface::class),
            $clientAddress,
            $formKeyValidator ?? $this->createStub(FormKeyValidator::class),
            $this->createStub(RequestContext::class),
            $response ?? $this->createStub(HttpResponse::class),
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }

    private function assertEmptyPrivateAnswer(int $status): void
    {
        $result = end($this->results);
        self::assertInstanceOf(Raw::class, $result, 'an answer was built');
        self::assertSame($status, $this->read($result, 'httpResponseCode'));
        self::assertSame('private, no-store', $this->header($result, 'Cache-Control'));
        self::assertSame('noindex', $this->header($result, 'X-Robots-Tag'));
        self::assertSame('', $this->read($result, 'contents'));
    }

    private function header(Raw $result, string $name): ?string
    {
        $value = null;
        foreach ((array) $this->read($result, 'headers') as $header) {
            if ($header['name'] === $name) {
                $value = (string) $header['value'];
            }
        }
        return $value;
    }

    private function read(Raw $result, string $property): mixed
    {
        return (new \ReflectionProperty($result, $property))->getValue($result);
    }
}
