<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Security;

use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Escaper;
use Magento\Framework\Locale\ResolverInterface as LocaleResolver;
use Magento\Framework\UrlInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;
use Magentofullstackdev\HyperionCore\Model\Security\TooManyRequests;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * The 429 answer: private, Retry-After, never indexed; an HTML document for
 * a page opened by a browser, plain text for fragments and scripts.
 *
 * @covers \Magentofullstackdev\HyperionCore\Model\Security\TooManyRequests
 */
class TooManyRequestsTest extends TestCase
{
    /** @var array<string, string> headers set on the result */
    private array $headers = [];

    private ?int $status = null;

    private string $contents = '';

    public function testAPageRouteGetsAMinimalHtmlDocument(): void
    {
        $this->answer('catalogsearch_result_index');

        self::assertSame(429, $this->status);
        self::assertSame('text/html; charset=UTF-8', $this->headers['Content-Type']);
        self::assertStringStartsWith('<!doctype html>', $this->contents);
        self::assertStringContainsString('<html lang="fr-FR">', $this->contents);
        self::assertStringContainsString('<title>Too many requests</title>', $this->contents);
        self::assertStringContainsString('<h1>Too many requests</h1>', $this->contents);
        self::assertStringContainsString('Please wait 10 seconds and try again.', $this->contents);
        self::assertStringContainsString('<a href="https://shop.test/fr/">Go to the home page</a>', $this->contents);
        self::assertStringNotContainsString('<script', $this->contents);
    }

    /**
     * @param string $route
     * @param bool $htmx
     * @param bool $xhr
     */
    #[DataProvider('plainRequests')]
    public function testFragmentsHtmxAndScriptsGetPlainText(string $route, bool $htmx, bool $xhr): void
    {
        $this->answer($route, $htmx, $xhr);

        self::assertSame(429, $this->status);
        self::assertSame('text/plain; charset=UTF-8', $this->headers['Content-Type']);
        self::assertSame('Too Many Requests', $this->contents);
    }

    /**
     * @return array<string, array{0: string, 1: bool, 2: bool}>
     */
    public static function plainRequests(): array
    {
        return [
            'fragment route' => ['hyperion_search_suggest', false, false],
            'htmx request of a page route' => ['catalog_category_view', true, false],
            'script request of a page route' => ['catalogsearch_result_index', false, true],
        ];
    }

    /**
     * @param string $route
     * @param bool $htmx
     */
    #[DataProvider('everyRequest')]
    public function testEveryAnswerIsPrivateNotIndexedAndSaysWhenToRetry(string $route, bool $htmx): void
    {
        $this->answer($route, $htmx);

        self::assertSame('10', $this->headers['Retry-After']);
        self::assertSame('private, no-store', $this->headers['Cache-Control']);
        self::assertSame('noindex, nofollow', $this->headers['X-Robots-Tag']);
    }

    /**
     * @return array<string, array{0: string, 1: bool}>
     */
    public static function everyRequest(): array
    {
        return [
            'page' => ['catalogsearch_result_index', false],
            'fragment' => ['hyperion_review_product_listajax', true],
        ];
    }

    private function answer(string $route, bool $htmx = false, bool $xhr = false): void
    {
        $raw = $this->createStub(Raw::class);
        $raw->method('setHttpResponseCode')->willReturnCallback(function (int $code) use ($raw) {
            $this->status = $code;
            return $raw;
        });
        $raw->method('setHeader')->willReturnCallback(function (string $name, string $value) use ($raw) {
            $this->headers[$name] = $value;
            return $raw;
        });
        $raw->method('setContents')->willReturnCallback(function (string $contents) use ($raw) {
            $this->contents = $contents;
            return $raw;
        });
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willReturn($raw);

        $request = $this->createStub(HttpRequest::class);
        $request->method('getFullActionName')->willReturn($route);
        $request->method('isXmlHttpRequest')->willReturn($xhr);
        $requestContext = $this->createStub(RequestContext::class);
        $requestContext->method('isHtmx')->willReturn($htmx);

        $url = $this->createStub(UrlInterface::class);
        $url->method('getBaseUrl')->willReturn('https://shop.test/fr/');
        $locale = $this->createStub(LocaleResolver::class);
        $locale->method('getLocale')->willReturn('fr_FR');

        $escape = static fn (string $value): string => htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $escaper = $this->createStub(Escaper::class);
        $escaper->method('escapeHtml')->willReturnCallback($escape);
        $escaper->method('escapeHtmlAttr')->willReturnCallback($escape);
        $escaper->method('escapeUrl')->willReturnCallback($escape);

        (new TooManyRequests($rawFactory, $requestContext, $request, $escaper, $url, $locale))->create();
    }
}
