<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\Model\Listing;

use Magento\Catalog\Model\Product\ProductList\ToolbarMemorizer;
use Magento\Catalog\Model\Session as CatalogSession;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Url\HostChecker;
use Magentofullstackdev\HyperionCatalog\Model\Listing\ToolbarMemory;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;
use Magentofullstackdev\HyperionCore\Model\Http\RememberedToolbar;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The listing fragments remember the toolbar values like core's listing pages:
 * the remembered values reach the HTTP context, and an answer that changed
 * them is never stored, so the browser receives the new vary cookie.
 */
class ToolbarMemoryTest extends TestCase
{
    /** @var array<string, mixed> the catalog session */
    private array $session = [];

    /** @var array<string, mixed> what the request makes the memorizer write */
    private array $requested = [];

    private bool $allowed = true;

    /** @var array<string, mixed> values set on the HTTP context */
    private array $context = [];

    /** @var array<string, string> headers set on the answer */
    private array $headers = [];

    private RequestContext $requestContext;

    /** @var array<int, array<string, mixed>> values recorded for the send time normalization */
    private array $recorded = [];

    protected function setUp(): void
    {
        $this->requestContext = new RequestContext(
            $this->createStub(HttpRequest::class),
            $this->createStub(HostChecker::class)
        );
    }

    public function testTheRememberedValuesReachTheHttpContextAndAnUnchangedAnswerStaysAsItIs(): void
    {
        $this->session = ['limit' => '24', 'order' => 'name'];
        $memory = $this->memory();

        self::assertFalse($memory->remember());
        self::assertSame(['product_list_order' => 'name', 'product_list_limit' => '24'], $this->context);

        $memory->applyTo($this->answer());
        self::assertSame([], $this->headers);
        self::assertFalse($this->requestContext->isVaryChanged());
    }

    public function testARequestThatChangesARememberedValueGetsAPrivateAnswer(): void
    {
        $this->session = ['limit' => '24'];
        $this->requested = ['limit' => '36'];
        $memory = $this->memory();

        self::assertTrue($memory->remember());
        self::assertSame(['product_list_limit' => '36'], $this->context, 'the context carries the new value');
        self::assertSame([['product_list_limit' => '36']], $this->recorded, 'recorded for the send time normalization');

        $memory->applyTo($this->answer());
        self::assertSame('private, no-store, no-cache, must-revalidate', $this->headers['Cache-Control']);
        self::assertSame('no-cache', $this->headers['Pragma']);
        self::assertSame('0', $this->headers['Expires']);
        self::assertSame('0', $this->headers['X-Hyperion-Public-Cache']);
    }

    public function testAChangedValueSendsTheNewVaryCookieEvenWhenTheRenderFailsLater(): void
    {
        $this->session = ['order' => 'name'];
        $this->requested = ['order' => 'price'];

        self::assertTrue($this->memory()->remember());

        self::assertTrue($this->requestContext->isVaryChanged(), 'recorded before the answer is built');
    }

    public function testTheNextRequestStartsWithNoChange(): void
    {
        $this->session = ['limit' => '24'];
        $this->requested = ['limit' => '36'];
        $memory = $this->memory();
        $memory->remember();

        $memory->_resetState();
        $memory->applyTo($this->answer());

        self::assertSame([], $this->headers);
    }

    public function testARequestThatRepeatsTheRememberedValueKeepsACacheableAnswer(): void
    {
        $this->session = ['mode' => 'list'];
        $this->requested = ['mode' => 'list'];
        $memory = $this->memory();

        self::assertFalse($memory->remember());
        $memory->applyTo($this->answer());
        self::assertSame([], $this->headers);
    }

    public function testNothingIsReadOrSetWhileTheStoreDoesNotRememberPagination(): void
    {
        $this->allowed = false;
        $this->session = ['limit' => '24'];
        $memorizer = $this->createMock(ToolbarMemorizer::class);
        $memorizer->method('isMemorizingAllowed')->willReturn(false);
        $memorizer->expects(self::never())->method('memorizeParams');
        $session = $this->createMock(CatalogSession::class);
        $session->expects(self::never())->method('getData');
        $memory = new ToolbarMemory(
            $memorizer,
            $session,
            $this->httpContext(),
            $this->createStub(LoggerInterface::class),
            $this->requestContext,
            $this->remembered()
        );

        self::assertFalse($memory->remember());
        self::assertSame([], $this->context);
    }

    public function testAFailureIsLoggedAndLeavesTheAnswerCacheable(): void
    {
        $memorizer = $this->createStub(ToolbarMemorizer::class);
        $memorizer->method('isMemorizingAllowed')->willReturn(true);
        $memorizer->method('memorizeParams')->willThrowException(new \RuntimeException('session storage down'));
        $session = $this->createStub(CatalogSession::class);
        $session->method('getData')->willReturn(null);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('session storage down'));
        $memory = new ToolbarMemory($memorizer, $session, $this->httpContext(), $logger, $this->requestContext, $this->remembered());

        self::assertFalse($memory->remember());
        $memory->applyTo($this->answer());
        self::assertSame([], $this->headers);
    }

    private function memory(): ToolbarMemory
    {
        $memorizer = $this->createStub(ToolbarMemorizer::class);
        $memorizer->method('isMemorizingAllowed')->willReturnCallback(fn (): bool => $this->allowed);
        $memorizer->method('memorizeParams')->willReturnCallback(function (): void {
            $this->session = array_merge($this->session, $this->requested);
        });
        $session = $this->createStub(CatalogSession::class);
        $session->method('getData')->willReturnCallback(
            fn (string $key = ''): mixed => $this->session[str_replace('product_list_', '', $key)] ?? null
        );

        return new ToolbarMemory(
            $memorizer,
            $session,
            $this->httpContext(),
            $this->createStub(LoggerInterface::class),
            $this->requestContext,
            $this->remembered()
        );
    }

    private function remembered(): RememberedToolbar
    {
        $remembered = $this->createStub(RememberedToolbar::class);
        $remembered->method('record')->willReturnCallback(function (array $values): void {
            $this->recorded[] = $values;
        });

        return $remembered;
    }

    private function httpContext(): HttpContext
    {
        $context = $this->createStub(HttpContext::class);
        $context->method('setValue')->willReturnCallback(function (string $name, mixed $value) use ($context) {
            $this->context[$name] = $value;

            return $context;
        });

        return $context;
    }

    private function answer(): Raw
    {
        $answer = $this->createStub(Raw::class);
        $answer->method('setHeader')->willReturnCallback(function (string $name, string $value) use ($answer) {
            $this->headers[$name] = $value;

            return $answer;
        });

        return $answer;
    }
}
