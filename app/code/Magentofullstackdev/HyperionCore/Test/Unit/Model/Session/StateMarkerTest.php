<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Session;

use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Stdlib\Cookie\CookieMetadata;
use Magento\Framework\Stdlib\Cookie\CookieMetadataFactory;
use Magento\Framework\Stdlib\Cookie\PublicCookieMetadata;
use Magento\Framework\Stdlib\CookieManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Session\StateMarker;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The `hyperion_state` session marker cookie: written once, never when the
 * request carries it, readable by scripts, and removed again.
 */
class StateMarkerTest extends TestCase
{
    /** @var array<int, array{0: string, 1: string|null, 2: CookieMetadata|null}> set and delete calls */
    private array $writes = [];

    public function testTheMarkerIsAScriptReadableLaxCookieOfTheWholeSite(): void
    {
        $this->marker(null, true)->mark();

        self::assertCount(1, $this->writes);
        [$name, $value, $metadata] = $this->writes[0];
        self::assertSame('hyperion_state', $name);
        self::assertSame('1', $value);
        self::assertInstanceOf(PublicCookieMetadata::class, $metadata);
        self::assertSame('/', $metadata->getPath());
        self::assertSame(315360000, $metadata->getDuration());
        self::assertFalse($metadata->getHttpOnly());
        self::assertTrue($metadata->getSecure());
        self::assertSame('Lax', $metadata->getSameSite());
    }

    public function testAPlainHttpRequestGetsNoSecureFlag(): void
    {
        $this->marker(null, false)->mark();

        self::assertFalse($this->writes[0][2]?->getSecure());
    }

    public function testTheMarkerIsWrittenOncePerRequest(): void
    {
        $marker = $this->marker(null);
        $marker->mark();
        $marker->mark();

        self::assertCount(1, $this->writes);
    }

    public function testARequestThatCarriesTheMarkerWritesNothing(): void
    {
        $this->marker('1')->mark();

        self::assertSame([], $this->writes);
    }

    public function testClearingRemovesTheCookieTheRequestCarries(): void
    {
        $this->marker('1')->clear();

        self::assertCount(1, $this->writes);
        self::assertSame(['hyperion_state', null], [$this->writes[0][0], $this->writes[0][1]]);
        self::assertSame('/', $this->writes[0][2]?->getPath());
    }

    public function testClearingWithoutAMarkerWritesNothing(): void
    {
        $this->marker(null)->clear();

        self::assertSame([], $this->writes);
    }

    public function testASignInAfterASignOutInTheSameRequestSetsTheMarkerAgain(): void
    {
        $marker = $this->marker('1');
        $marker->clear();
        $marker->mark();

        self::assertCount(2, $this->writes);
        self::assertSame('1', $this->writes[1][1]);
    }

    public function testTheNextRequestDecidesFromItsOwnCookieAgain(): void
    {
        $marker = $this->marker(null);
        $marker->mark();
        $marker->_resetState();
        $marker->mark();

        self::assertCount(2, $this->writes);
    }

    public function testACookieFailureIsLogged(): void
    {
        $cookies = $this->createStub(CookieManagerInterface::class);
        $cookies->method('getCookie')->willReturn(null);
        $cookies->method('setPublicCookie')->willThrowException(new \RuntimeException('headers already sent'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('headers already sent'));

        (new StateMarker($cookies, $this->metadataFactory(), $this->createStub(HttpRequest::class), $logger))->mark();
    }

    private function marker(?string $requestCookie, bool $secure = true): StateMarker
    {
        $cookies = $this->createStub(CookieManagerInterface::class);
        $cookies->method('getCookie')->willReturnCallback(
            static fn (string $name) => $name === 'hyperion_state' ? $requestCookie : null
        );
        $cookies->method('setPublicCookie')->willReturnCallback(
            function (string $name, string $value, ?PublicCookieMetadata $metadata = null): void {
                $this->writes[] = [$name, $value, $metadata];
            }
        );
        $cookies->method('deleteCookie')->willReturnCallback(
            function (string $name, ?CookieMetadata $metadata = null): void {
                $this->writes[] = [$name, null, $metadata];
            }
        );
        $request = $this->createStub(HttpRequest::class);
        $request->method('isSecure')->willReturn($secure);

        return new StateMarker($cookies, $this->metadataFactory(), $request, $this->createStub(LoggerInterface::class));
    }

    private function metadataFactory(): CookieMetadataFactory
    {
        $factory = $this->createStub(CookieMetadataFactory::class);
        $factory->method('createPublicCookieMetadata')->willReturnCallback(static fn () => new PublicCookieMetadata());
        $factory->method('createCookieMetadata')->willReturnCallback(static fn () => new CookieMetadata());

        return $factory;
    }
}
