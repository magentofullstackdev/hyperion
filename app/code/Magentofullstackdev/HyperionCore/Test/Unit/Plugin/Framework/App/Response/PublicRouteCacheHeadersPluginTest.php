<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Framework\App\Response;

use Laminas\Http\Header\GenericHeader;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\PageCache\Model\Config as PageCacheConfig;
use Magentofullstackdev\HyperionCore\Plugin\Framework\App\Response\PublicRouteCacheHeadersPlugin;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The send time Cache-Control of a public fragment follows the full page cache
 * in use; the internal marker never reaches the wire.
 */
class PublicRouteCacheHeadersPluginTest extends TestCase
{
    private const NO_CACHE = 'no-store, no-cache, must-revalidate, max-age=0';

    /** @var array<string, string> */
    private array $headers = [];

    /** @var string|null the X-Magento-Vary cookie of the request */
    private ?string $requestVary = null;

    /** @var string|null the vary string of the context the answer was rendered in */
    private ?string $renderedVary = null;

    public function testBehindVarnishThePublicHeaderIsAsserted(): void
    {
        $response = $this->response(['X-Hyperion-Public-Cache' => '3600', 'Cache-Control' => self::NO_CACHE, 'Pragma' => 'no-cache']);

        $this->plugin(true, PageCacheConfig::VARNISH)->beforeSendResponse($response);

        self::assertSame(['Cache-Control' => 'public, max-age=3600, s-maxage=3600'], $this->headers);
    }

    public function testBehindVarnishTheAnswerOfTheRequestBucketIsPublic(): void
    {
        $this->requestVary = 'aa11';
        $this->renderedVary = 'aa11';
        $response = $this->response(['X-Hyperion-Public-Cache' => '3600']);

        $this->plugin(true, PageCacheConfig::VARNISH)->beforeSendResponse($response);

        self::assertSame(['Cache-Control' => 'public, max-age=3600, s-maxage=3600'], $this->headers);
    }

    public function testBehindVarnishAnAnswerRenderedForAnotherBucketIsNeverStored(): void
    {
        $this->requestVary = 'aa11';
        $this->renderedVary = 'bb22';
        $response = $this->response(['X-Hyperion-Public-Cache' => '3600', 'Cache-Control' => 'public, max-age=3600, s-maxage=3600']);

        $this->plugin(true, PageCacheConfig::VARNISH)->beforeSendResponse($response);

        self::assertSame(['Cache-Control' => self::NO_CACHE, 'Pragma' => 'no-cache'], $this->headers);
    }

    public function testBehindVarnishAnAnswerRenderedInTheDefaultContextForAVaryCookieIsNeverStored(): void
    {
        $this->requestVary = 'aa11';
        $response = $this->response(['X-Hyperion-Public-Cache' => '3600']);

        $this->plugin(true, PageCacheConfig::VARNISH)->beforeSendResponse($response);

        self::assertSame(['Cache-Control' => self::NO_CACHE, 'Pragma' => 'no-cache'], $this->headers);
    }

    public function testWithTheBuiltInCacheTheKernelHeadersAreKept(): void
    {
        $response = $this->response(['X-Hyperion-Public-Cache' => '3600', 'Cache-Control' => self::NO_CACHE, 'Pragma' => 'no-cache']);

        $this->plugin(true, PageCacheConfig::BUILT_IN)->beforeSendResponse($response);

        self::assertSame(['Cache-Control' => self::NO_CACHE, 'Pragma' => 'no-cache'], $this->headers);
    }

    public function testWithTheFullPageCacheOffTheAnswerIsPrivate(): void
    {
        $response = $this->response([
            'X-Hyperion-Public-Cache' => '3600',
            'Cache-Control' => 'public, max-age=3600, s-maxage=3600',
        ]);

        $this->plugin(false, PageCacheConfig::VARNISH)->beforeSendResponse($response);

        self::assertSame(
            [
                'Cache-Control' => 'private, no-store, no-cache, must-revalidate',
                'Pragma' => 'no-cache',
                'Expires' => '0',
            ],
            $this->headers
        );
    }

    public function testAResponseWithoutTheMarkerIsLeftAlone(): void
    {
        $response = $this->response(['Cache-Control' => 'public, max-age=86400, s-maxage=86400']);

        $this->plugin(false, PageCacheConfig::BUILT_IN)->beforeSendResponse($response);

        self::assertSame(['Cache-Control' => 'public, max-age=86400, s-maxage=86400'], $this->headers);
    }

    /**
     * @return array<string, array{0: bool, 1: int}>
     */
    public static function cacheModes(): array
    {
        return [
            'Varnish' => [true, PageCacheConfig::VARNISH],
            'built-in cache' => [true, PageCacheConfig::BUILT_IN],
            'full page cache off' => [false, PageCacheConfig::BUILT_IN],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('cacheModes')]
    public function testTheMarkerIsStrippedInEveryMode(bool $enabled, int $type): void
    {
        $response = $this->response(['X-Hyperion-Public-Cache' => '600']);

        $this->plugin($enabled, $type)->beforeSendResponse($response);

        self::assertArrayNotHasKey('X-Hyperion-Public-Cache', $this->headers);
    }

    public function testAMarkerWithoutATtlIsOnlyStripped(): void
    {
        $response = $this->response(['X-Hyperion-Public-Cache' => '0', 'Cache-Control' => self::NO_CACHE]);

        $this->plugin(true, PageCacheConfig::VARNISH)->beforeSendResponse($response);

        self::assertSame(['Cache-Control' => self::NO_CACHE], $this->headers);
    }

    public function testAFailureIsLoggedAndTheResponseStillGoesOut(): void
    {
        $response = $this->createStub(HttpResponse::class);
        $response->method('getHeader')->willThrowException(new \RuntimeException('headers broken'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('headers broken'));
        $plugin = new PublicRouteCacheHeadersPlugin(
            $logger,
            $this->createStub(PageCacheConfig::class),
            $this->createStub(HttpContext::class),
            $this->createStub(HttpRequest::class)
        );

        self::assertSame([], $plugin->beforeSendResponse($response));
    }

    private function plugin(bool $enabled, int $type): PublicRouteCacheHeadersPlugin
    {
        $config = $this->createStub(PageCacheConfig::class);
        $config->method('isEnabled')->willReturn($enabled);
        $config->method('getType')->willReturn($type);

        $httpContext = $this->createStub(HttpContext::class);
        $httpContext->method('getVaryString')->willReturnCallback(fn (): ?string => $this->renderedVary);
        $request = $this->createStub(HttpRequest::class);
        $request->method('getServer')->willReturnCallback(
            fn (?string $name = null): ?string => $name === 'HTTP_COOKIE' && $this->requestVary !== null
                ? 'PHPSESSID=abc; X-Magento-Vary=' . $this->requestVary . '; form_key=def'
                : null
        );

        return new PublicRouteCacheHeadersPlugin($this->createStub(LoggerInterface::class), $config, $httpContext, $request);
    }

    /**
     * A response whose header collection is `$this->headers`.
     *
     * @param array<string, string> $headers
     */
    private function response(array $headers): HttpResponse
    {
        $this->headers = $headers;
        $response = $this->createStub(HttpResponse::class);
        $response->method('getHeader')->willReturnCallback(
            fn (string $name) => isset($this->headers[$name]) ? new GenericHeader($name, $this->headers[$name]) : false
        );
        $response->method('clearHeader')->willReturnCallback(
            function (string $name) use ($response) {
                unset($this->headers[$name]);
                return $response;
            }
        );
        $response->method('setHeader')->willReturnCallback(
            function (string $name, string $value) use ($response) {
                $this->headers[$name] = $value;
                return $response;
            }
        );

        return $response;
    }
}
