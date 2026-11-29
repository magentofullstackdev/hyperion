<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model;

use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Url\HostChecker;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\Model\CacheHeaders;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;
use PHPUnit\Framework\TestCase;

/**
 * Cache-Control of the Raw fragment answers, and the fragment mark a private answer leaves on the request.
 */
class CacheHeadersTest extends TestCase
{
    /** @var array<string, string> */
    private array $headers = [];

    public function testAPrivateAnswerIsNeverStoredAndMarksTheRequestAsAFragment(): void
    {
        $context = $this->context();

        (new CacheHeaders(new DegradedResponse(), $context))->applyPrivate($this->raw());

        self::assertSame(
            [
                'Cache-Control' => 'private, no-store, no-cache, must-revalidate',
                'Pragma' => 'no-cache',
                'Expires' => '0',
            ],
            $this->headers
        );
        self::assertTrue($context->isFragmentResponse());
    }

    public function testAPublicAnswerCarriesTheStorableHeaderAndTheSendTimeMarker(): void
    {
        $context = $this->context();

        (new CacheHeaders(new DegradedResponse(), $context))->applyPublic($this->raw(), 600);

        self::assertSame('public, max-age=600, s-maxage=600', $this->headers['Cache-Control']);
        self::assertSame('600', $this->headers['X-Hyperion-Public-Cache']);
        self::assertSame('1', $this->headers['X-Hyperion-Edge-Cache']);
        self::assertFalse($context->isFragmentResponse());
    }

    public function testADegradedRenderTurnsThePublicAnswerPrivate(): void
    {
        $degraded = new DegradedResponse();
        $degraded->mark();
        $context = $this->context();

        (new CacheHeaders($degraded, $context))->applyPublic($this->raw(), 600);

        self::assertSame('private, no-store, no-cache, must-revalidate', $this->headers['Cache-Control']);
        self::assertArrayNotHasKey('X-Hyperion-Public-Cache', $this->headers);
        self::assertArrayNotHasKey('X-Hyperion-Edge-Cache', $this->headers);
        self::assertTrue($context->isFragmentResponse());
    }

    public function testWithoutARequestContextThePrivateAnswerKeepsItsHeaders(): void
    {
        (new CacheHeaders(new DegradedResponse()))->applyPrivate($this->raw());

        self::assertSame('private, no-store, no-cache, must-revalidate', $this->headers['Cache-Control']);
    }

    private function context(): RequestContext
    {
        return new RequestContext($this->createStub(HttpRequest::class), $this->createStub(HostChecker::class));
    }

    private function raw(): Raw
    {
        $this->headers = [];
        $raw = $this->createStub(Raw::class);
        $raw->method('setHeader')->willReturnCallback(
            function (string $name, string $value) use ($raw) {
                $this->headers[$name] = $value;
                return $raw;
            }
        );

        return $raw;
    }
}
