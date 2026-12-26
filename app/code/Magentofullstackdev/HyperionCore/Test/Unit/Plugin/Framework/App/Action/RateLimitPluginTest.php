<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Framework\App\Action;

use Magento\Framework\App\ActionInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\Raw;
use Magentofullstackdev\HyperionCore\Model\Security\RateLimiter;
use Magentofullstackdev\HyperionCore\Model\Security\TooManyRequests;
use Magentofullstackdev\HyperionCore\Plugin\Framework\App\Action\RateLimitPlugin;
use PHPUnit\Framework\MockObject\Stub;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCore\Plugin\Framework\App\Action\RateLimitPlugin
 */
class RateLimitPluginTest extends TestCase
{
    /** @var RateLimiter&Stub */
    private RateLimiter $limiter;
    /** @var HttpRequest&Stub */
    private HttpRequest $request;
    /** @var Raw&Stub */
    private Raw $refusal;
    private RateLimitPlugin $plugin;

    protected function setUp(): void
    {
        $this->limiter = $this->createStub(RateLimiter::class);
        $this->request = $this->createStub(HttpRequest::class);
        $this->refusal = $this->createStub(Raw::class);
        $this->plugin = $this->plugin($this->limiter);
    }

    /**
     * The limiter is the one dependency a test verifies: a stub by default, a
     * mock when the test hands one in.
     */
    private function plugin(RateLimiter $limiter): RateLimitPlugin
    {
        $tooMany = $this->createStub(TooManyRequests::class);
        $tooMany->method('create')->willReturn($this->refusal);

        return new RateLimitPlugin(
            $limiter,
            $tooMany,
            $this->request,
            $this->createStub(LoggerInterface::class),
            ['hyperion_search_suggest' => 'search_suggest', 'catalogsearch_result_index' => 'search_result']
        );
    }

    public function testAMappedRouteOverItsBudgetGetsTheRefusalAndTheActionNeverRuns(): void
    {
        $this->request->method('getFullActionName')->willReturn('hyperion_search_suggest');
        $limiter = $this->createMock(RateLimiter::class);
        $limiter->expects(self::once())->method('hit')->with('search_suggest')->willReturn(false);
        $calls = 0;

        $result = $this->plugin($limiter)->aroundExecute($this->createStub(ActionInterface::class), function () use (&$calls) {
            $calls++;
            return 'page';
        });

        self::assertSame($this->refusal, $result);
        self::assertSame(0, $calls);
    }

    /**
     * The router finds a controller whatever the case of the URL, and the
     * action name of the request keeps the spelling of the URL.
     */
    public function testARouteWrittenWithCapitalsCountsAgainstTheSameBudget(): void
    {
        $this->request->method('getFullActionName')->willReturn('hyperion_SEARCH_Suggest');
        $limiter = $this->createMock(RateLimiter::class);
        $limiter->expects(self::once())->method('hit')->with('search_suggest')->willReturn(false);

        self::assertSame(
            $this->refusal,
            $this->plugin($limiter)->aroundExecute($this->createStub(ActionInterface::class), static fn () => 'page')
        );
    }

    public function testAMappedRouteWithinItsBudgetRunsOnce(): void
    {
        $this->request->method('getFullActionName')->willReturn('catalogsearch_result_index');
        $this->limiter->method('hit')->willReturn(true);
        $calls = 0;

        $result = $this->plugin->aroundExecute($this->createStub(ActionInterface::class), function () use (&$calls) {
            $calls++;
            return 'page';
        });

        self::assertSame('page', $result);
        self::assertSame(1, $calls);
    }

    public function testUnmappedRoutesAreNotCounted(): void
    {
        $this->request->method('getFullActionName')->willReturn('catalog_product_view');
        $limiter = $this->createMock(RateLimiter::class);
        $limiter->expects(self::never())->method('hit');

        self::assertSame('page', $this->plugin($limiter)->aroundExecute($this->createStub(ActionInterface::class), static fn () => 'page'));
    }

    public function testAFailingLimiterLetsTheRequestThroughAndTheActionExceptionPropagates(): void
    {
        $this->request->method('getFullActionName')->willReturn('hyperion_search_suggest');
        $this->limiter->method('hit')->willThrowException(new \RuntimeException('cache down'));
        self::assertSame('ok', $this->plugin->aroundExecute($this->createStub(ActionInterface::class), static fn () => 'ok'));

        $this->expectException(\LogicException::class);
        $this->plugin->aroundExecute($this->createStub(ActionInterface::class), static function (): never {
            throw new \LogicException('from the action');
        });
    }

    public function testTheReviewListRouteIsCountedInItsOwnGroupWithAShippedLimit(): void
    {
        $module = dirname(__DIR__, 6);
        $di = new \DOMXPath($this->load($module . '/etc/frontend/di.xml'));
        $type = '//type[@name="%s"]/arguments/argument[@name="%s"]/item[@name="%s"]';

        $route = $di->query(sprintf($type, RateLimitPlugin::class, 'routes', 'hyperion_review_product_listajax'));
        $group = $di->query(sprintf($type, RateLimiter::class, 'groups', 'review_list'));
        self::assertNotFalse($route);
        self::assertNotFalse($group);
        self::assertSame('review_list', trim((string) $route->item(0)?->textContent));
        self::assertSame('hyperion/security/review_list_limit', trim((string) $group->item(0)?->textContent));

        $limit = (new \DOMXPath($this->load($module . '/etc/config.xml')))
            ->query('/config/default/hyperion/security/review_list_limit');
        self::assertNotFalse($limit);
        self::assertGreaterThan(0, (int) $limit->item(0)?->textContent);
    }

    private function load(string $file): \DOMDocument
    {
        $document = new \DOMDocument();
        self::assertTrue($document->load($file), $file);

        return $document;
    }
}
