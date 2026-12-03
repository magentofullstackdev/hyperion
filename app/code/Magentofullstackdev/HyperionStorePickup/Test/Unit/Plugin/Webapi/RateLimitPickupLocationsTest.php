<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Test\Unit\Plugin\Webapi;

use Magento\Framework\Webapi\Exception as WebapiException;
use Magento\Framework\Webapi\Rest\Request as RestRequest;
use Magento\Framework\Webapi\Rest\Response as RestResponse;
use Magento\InventoryInStorePickupApi\Api\Data\SearchRequestInterface;
use Magento\InventoryInStorePickupApi\Api\GetPickupLocationsInterface;
use Magentofullstackdev\HyperionCore\Model\Security\RateLimiter;
use Magentofullstackdev\HyperionStorePickup\Plugin\Webapi\RateLimitPickupLocations;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionStorePickup\Plugin\Webapi\RateLimitPickupLocations
 */
class RateLimitPickupLocationsTest extends TestCase
{
    private const ROUTE = '/V1/inventory/in-store-pickup/pickup-locations/';

    public function testASearchUnderTheBudgetPasses(): void
    {
        $limiter = $this->createMock(RateLimiter::class);
        $limiter->method('isEnabled')->willReturn(true);
        $limiter->expects(self::once())->method('hit')->with('pickup_search')->willReturn(true);
        $response = $this->createMock(RestResponse::class);
        $response->expects(self::never())->method('setHeader');

        self::assertNull($this->plugin($limiter, self::ROUTE, $response)->beforeExecute(
            $this->createStub(GetPickupLocationsInterface::class),
            $this->createStub(SearchRequestInterface::class)
        ));
    }

    public function testASearchOverTheBudgetIsRefusedWith429AndRetryAfter(): void
    {
        $limiter = $this->createMock(RateLimiter::class);
        $limiter->method('isEnabled')->willReturn(true);
        $limiter->expects(self::once())->method('hit')->with('pickup_search')->willReturn(false);
        $response = $this->createMock(RestResponse::class);
        $response->expects(self::once())->method('setHeader')->with('Retry-After', '10', true);

        try {
            $this->plugin($limiter, '/rest/default' . self::ROUTE, $response)->beforeExecute(
                $this->createStub(GetPickupLocationsInterface::class),
                $this->createStub(SearchRequestInterface::class)
            );
            self::fail('The search over the budget was not refused.');
        } catch (WebapiException $e) {
            self::assertSame(429, $e->getHttpCode());
            self::assertSame(
                'You sent too many requests in a short time. Please wait 10 seconds and try again.',
                $e->getMessage()
            );
        }
    }

    public function testADisabledLimiterCountsNothing(): void
    {
        $limiter = $this->createMock(RateLimiter::class);
        $limiter->method('isEnabled')->willReturn(false);
        $limiter->expects(self::never())->method('hit');

        self::assertNull($this->plugin($limiter, self::ROUTE)->beforeExecute(
            $this->createStub(GetPickupLocationsInterface::class),
            $this->createStub(SearchRequestInterface::class)
        ));
    }

    public function testACallInsideAnotherRouteIsNotCounted(): void
    {
        $limiter = $this->createMock(RateLimiter::class);
        $limiter->method('isEnabled')->willReturn(true);
        $limiter->expects(self::never())->method('hit');

        self::assertNull($this->plugin($limiter, '/V1/carts/mine/estimate-shipping-methods')->beforeExecute(
            $this->createStub(GetPickupLocationsInterface::class),
            $this->createStub(SearchRequestInterface::class)
        ));
    }

    public function testALimiterFailureLetsTheSearchRunAndIsLogged(): void
    {
        $limiter = $this->createStub(RateLimiter::class);
        $limiter->method('isEnabled')->willReturn(true);
        $limiter->method('hit')->willThrowException(new \RuntimeException('cache down'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        self::assertNull($this->plugin($limiter, self::ROUTE, null, $logger)->beforeExecute(
            $this->createStub(GetPickupLocationsInterface::class),
            $this->createStub(SearchRequestInterface::class)
        ));
    }

    private function plugin(
        RateLimiter $limiter,
        string $path,
        ?RestResponse $response = null,
        ?LoggerInterface $logger = null
    ): RateLimitPickupLocations {
        $request = $this->createStub(RestRequest::class);
        $request->method('getPathInfo')->willReturn($path);
        return new RateLimitPickupLocations(
            $limiter,
            $request,
            $response ?? $this->createStub(RestResponse::class),
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }
}
