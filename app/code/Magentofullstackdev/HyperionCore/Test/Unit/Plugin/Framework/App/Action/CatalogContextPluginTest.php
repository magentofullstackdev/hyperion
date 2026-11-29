<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Framework\App\Action;

use Magento\Catalog\Model\Product\ProductList\ToolbarMemorizer;
use Magento\Catalog\Model\Session as CatalogSession;
use Magento\Framework\App\Action\AbstractAction;
use Magento\Framework\App\ActionInterface;
use Magento\Framework\App\Http\Context as HttpContext;
use Magentofullstackdev\HyperionCore\Model\Http\RememberedToolbar;
use Magentofullstackdev\HyperionCore\Plugin\Framework\App\Action\CatalogContextPlugin;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * A controller that implements ActionInterface directly gets the remembered
 * toolbar values in its HTTP context, as core's pages do, so its vary string
 * is the page's.
 */
class CatalogContextPluginTest extends TestCase
{
    /** @var array<string, array{0: mixed, 1: mixed}> values and defaults set on the HTTP context */
    private array $context = [];

    /** @var array<int, array<string, mixed>> values recorded for the send time normalization */
    private array $recorded = [];

    public function testTheRememberedValuesReachTheContextWithCoreDefaults(): void
    {
        $session = $this->session(
            ['product_list_order' => 'name', 'product_list_limit' => '24', 'product_list_mode' => '']
        );

        $this->plugin(true, $session)->beforeExecute($this->createStub(ActionInterface::class));

        self::assertSame(
            ['product_list_order' => ['name', false], 'product_list_limit' => ['24', false]],
            $this->context
        );
        self::assertSame([['product_list_order' => 'name', 'product_list_limit' => '24']], $this->recorded);
    }

    public function testACoreActionGetsItsContextFromCoreAndOnlyTheRecord(): void
    {
        $session = $this->session(['product_list_limit' => '12']);

        $this->plugin(true, $session)->beforeExecute($this->createStub(AbstractAction::class));

        self::assertSame([], $this->context);
        self::assertSame([['product_list_limit' => '12']], $this->recorded);
    }

    public function testNothingIsReadWhileTheStoreDoesNotRememberPagination(): void
    {
        $session = $this->createMock(CatalogSession::class);
        $session->expects(self::never())->method('getData');

        $this->plugin(false, $session)->beforeExecute($this->createStub(ActionInterface::class));
        $this->plugin(false, $session)->beforeExecute($this->createStub(AbstractAction::class));

        self::assertSame([], $this->context);
        self::assertSame([], $this->recorded, 'nothing to normalize while the setting is off');
    }

    public function testAFailureIsLoggedAndTheActionRuns(): void
    {
        $session = $this->createStub(CatalogSession::class);
        $session->method('getData')->willThrowException(new \RuntimeException('session storage down'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('session storage down'));

        $this->plugin(true, $session, $logger)->beforeExecute($this->createStub(ActionInterface::class));

        self::assertSame([], $this->context);
    }

    /**
     * @param array<string, string> $data
     */
    private function session(array $data): CatalogSession
    {
        $session = $this->createStub(CatalogSession::class);
        $session->method('getData')->willReturnCallback(static fn (string $key = '') => $data[$key] ?? null);

        return $session;
    }

    private function plugin(
        bool $allowed,
        CatalogSession $session,
        ?LoggerInterface $logger = null
    ): CatalogContextPlugin {
        $memorizer = $this->createStub(ToolbarMemorizer::class);
        $memorizer->method('isMemorizingAllowed')->willReturn($allowed);
        $httpContext = $this->createStub(HttpContext::class);
        $httpContext->method('setValue')->willReturnCallback(
            function (string $name, mixed $value, mixed $default) use ($httpContext): HttpContext {
                $this->context[$name] = [$value, $default];

                return $httpContext;
            }
        );

        $remembered = $this->createStub(RememberedToolbar::class);
        $remembered->method('record')->willReturnCallback(function (array $values): void {
            $this->recorded[] = $values;
        });

        return new CatalogContextPlugin(
            $memorizer,
            $session,
            $httpContext,
            $logger ?? $this->createStub(LoggerInterface::class),
            $remembered
        );
    }
}
