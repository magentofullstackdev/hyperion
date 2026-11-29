<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Framework\Session;

use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Session\SessionManagerInterface;
use Magentofullstackdev\HyperionCore\Model\PublicRouteRegistry;
use Magentofullstackdev\HyperionCore\Plugin\Framework\Session\PublicRouteCacheLimiterPlugin;
use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * PHP's session cache limiter is switched off before the session starts on a public
 * route only, so session_start() adds no no-cache headers to an answer meant for
 * Varnish while every other route keeps them.
 *
 * Each case runs in its own process: the limiter is process wide and the runner's
 * own output would count as sent headers.
 *
 * @covers \Magentofullstackdev\HyperionCore\Plugin\Framework\Session\PublicRouteCacheLimiterPlugin
 */
class PublicRouteCacheLimiterPluginTest extends TestCase
{
    #[RunInSeparateProcess]
    #[PreserveGlobalState(false)]
    public function testAPublicRouteStartsItsSessionWithoutTheNoCacheHeaders(): void
    {
        session_cache_limiter('nocache');

        self::assertSame([], $this->plugin('/hyperion/navigation/menu/index')->beforeStart($this->createStub(SessionManagerInterface::class)));
        self::assertSame('', session_cache_limiter());
    }

    #[RunInSeparateProcess]
    #[PreserveGlobalState(false)]
    public function testARouteThatOnlySharesThePrefixKeepsTheNoCacheHeaders(): void
    {
        session_cache_limiter('nocache');

        $this->plugin('/hyperion/navigation/menus')->beforeStart($this->createStub(SessionManagerInterface::class));

        self::assertSame('nocache', session_cache_limiter());
    }

    #[RunInSeparateProcess]
    #[PreserveGlobalState(false)]
    public function testASessionRouteKeepsTheNoCacheHeaders(): void
    {
        session_cache_limiter('nocache');

        $this->plugin('/checkout/cart/index')->beforeStart($this->createStub(SessionManagerInterface::class));

        self::assertSame('nocache', session_cache_limiter());
    }

    #[RunInSeparateProcess]
    #[PreserveGlobalState(false)]
    public function testAFailureIsLoggedAndTheSessionStillStarts(): void
    {
        $request = $this->createStub(HttpRequest::class);
        $request->method('getPathInfo')->willThrowException(new \RuntimeException('no request'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('no request'));

        $plugin = new PublicRouteCacheLimiterPlugin($request, new PublicRouteRegistry(['/hyperion/navigation/menu']), $logger);

        self::assertSame([], $plugin->beforeStart($this->createStub(SessionManagerInterface::class)));
    }

    private function plugin(string $pathInfo): PublicRouteCacheLimiterPlugin
    {
        self::assertFalse(headers_sent(), 'the case needs a process that has sent nothing yet');
        $request = $this->createStub(HttpRequest::class);
        $request->method('getPathInfo')->willReturn($pathInfo);

        return new PublicRouteCacheLimiterPlugin(
            $request,
            new PublicRouteRegistry(['/hyperion/navigation/menu', '/hyperion/category/filter']),
            $this->createStub(LoggerInterface::class)
        );
    }
}
