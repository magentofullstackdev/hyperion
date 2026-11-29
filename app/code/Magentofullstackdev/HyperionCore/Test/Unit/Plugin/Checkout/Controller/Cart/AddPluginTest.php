<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Checkout\Controller\Cart;

use Magento\Checkout\Controller\Cart\Add;
use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Escaper;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\BlockFactory;
use Magento\Framework\View\Element\Template;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Item as QuoteItem;
use Magento\Store\Model\ScopeInterface;
use Magentofullstackdev\HyperionCore\Model\CacheHeadersInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\ActionResponse;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use Magentofullstackdev\HyperionCore\Plugin\Checkout\Controller\Cart\AddPlugin;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use PHPUnit\Framework\MockObject\MockObject;
use PHPUnit\Framework\MockObject\Rule\InvocationOrder;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The htmx answer of the cart add action: the toast and the mini-cart count,
 * or an `HX-Redirect` to the cart after a successful add when the store sends
 * the shopper to the cart, except for an add an express button made. A
 * successful add carries the `hyperion:cart-added` trigger and a toast with
 * the "View cart" action.
 */
class AddPluginTest extends TestCase
{
    private const CART_URL = 'https://shop.test/checkout/cart/';
    private const TOAST = '<div id="hyperion-notification">Added</div>';
    private const TRIGGER = '{"hyperion:cart-added":{"productId":42}}';

    /** @var array<string, string> */
    private array $headers = [];

    /** @var array<int, array{0: string, 1: string, 2: array<string, string>|null}> The toasts asked of the renderer. */
    private array $toasts = [];

    public function testAStandardFormPostKeepsTheNativeResult(): void
    {
        $result = new \stdClass();
        $factory = $this->createMock(RawFactory::class);
        $factory->expects(self::never())->method('create');

        $plugin = $this->plugin(
            $factory,
            $this->createStub(MessageCollector::class),
            false,
            $this->createStub(BlockFactory::class),
            false
        );

        self::assertSame($result, $plugin->afterExecute($this->createStub(Add::class), $result));
    }

    public function testWithoutTheRedirectSettingASuccessAnswersTheToast(): void
    {
        $collector = $this->createMock(MessageCollector::class);
        $collector->expects(self::never())->method('hasOnlySuccess');
        $collector->expects(self::once())->method('collect')->willReturn(['html' => 'Added', 'has_error' => false]);

        $raw = $this->createMock(Raw::class);
        $raw->expects(self::once())->method('setHttpResponseCode')->with(200)->willReturnSelf();
        $raw->method('setHeader')->willReturnCallback($this->headerCollector($raw));
        $raw->expects(self::once())->method('setContents')->with(self::TOAST)->willReturnSelf();

        $plugin = $this->plugin($this->rawFactory($raw), $collector, false, $this->toastBlockFactory(self::once()));

        self::assertSame($raw, $plugin->afterExecute($this->createStub(Add::class), null));
        self::assertSame(
            ['Content-Type' => 'text/html; charset=UTF-8', 'HX-Trigger' => self::TRIGGER],
            $this->headers
        );
        self::assertSame(
            [['Added', NotificationRendererInterface::TONE_SUCCESS, ['label' => 'View cart', 'url' => self::CART_URL]]],
            $this->toasts
        );
    }

    public function testASuccessWithoutAQueuedMessageSaysTheProductWasAdded(): void
    {
        $collector = $this->createStub(MessageCollector::class);
        $collector->method('collect')->willReturn(['html' => '', 'has_error' => false]);
        $raw = $this->createStub(Raw::class);
        $raw->method('setHttpResponseCode')->willReturnSelf();
        $raw->method('setHeader')->willReturnCallback($this->headerCollector($raw));
        $raw->method('setContents')->willReturnSelf();

        $this->plugin($this->rawFactory($raw), $collector, false, $this->toastBlockFactory(self::once()))
            ->afterExecute($this->createStub(Add::class), null);

        self::assertSame('Added to your cart.', $this->toasts[0][0]);
    }

    public function testTheTriggerFallsBackToTheProductParameter(): void
    {
        $collector = $this->createStub(MessageCollector::class);
        $collector->method('collect')->willReturn(['html' => 'Added', 'has_error' => false]);
        $raw = $this->createStub(Raw::class);
        $raw->method('setHttpResponseCode')->willReturnSelf();
        $raw->method('setHeader')->willReturnCallback($this->headerCollector($raw));
        $raw->method('setContents')->willReturnSelf();

        $this->plugin($this->rawFactory($raw), $collector, false, $this->toastBlockFactory(self::once()), true, null, 0)
            ->afterExecute($this->createStub(Add::class), null);

        self::assertSame('{"hyperion:cart-added":{"productId":7}}', $this->headers['HX-Trigger']);
    }

    public function testWithTheRedirectSettingASuccessAnswersARedirectToTheCartWithoutABody(): void
    {
        $collector = $this->createMock(MessageCollector::class);
        $collector->expects(self::once())->method('hasOnlySuccess')->willReturn(true);
        $collector->expects(self::never())->method('collect');

        $raw = $this->createMock(Raw::class);
        $raw->expects(self::once())->method('setHttpResponseCode')->with(200)->willReturnSelf();
        $raw->expects(self::once())->method('setHeader')->with('HX-Redirect', self::CART_URL, true)->willReturnSelf();
        $raw->expects(self::once())->method('setContents')->with('')->willReturnSelf();

        $plugin = $this->plugin($this->rawFactory($raw), $collector, true, $this->toastBlockFactory(self::never()));

        self::assertSame($raw, $plugin->afterExecute($this->createStub(Add::class), null));
    }

    /**
     * @return array<string, array{0: string}>
     */
    public static function expressHeaderValues(): array
    {
        return [
            'the value the express context sends' => ['1'],
            'any other non-empty value' => ['true'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('expressHeaderValues')]
    public function testWithTheRedirectSettingAnExpressAddAnswersTheToastOfAnOrdinaryAdd(string $express): void
    {
        $collector = $this->createMock(MessageCollector::class);
        $collector->expects(self::never())->method('hasOnlySuccess');
        $collector->expects(self::once())->method('collect')->willReturn(['html' => 'Added', 'has_error' => false]);

        $raw = $this->createMock(Raw::class);
        $raw->expects(self::once())->method('setHttpResponseCode')->with(200)->willReturnSelf();
        $raw->method('setHeader')->willReturnCallback($this->headerCollector($raw));
        $raw->expects(self::once())->method('setContents')->with(self::TOAST)->willReturnSelf();

        $plugin = $this->plugin(
            $this->rawFactory($raw),
            $collector,
            true,
            $this->toastBlockFactory(self::once()),
            true,
            $express
        );

        self::assertSame($raw, $plugin->afterExecute($this->createStub(Add::class), null));
        self::assertSame(['Content-Type' => 'text/html; charset=UTF-8'], $this->headers);
    }

    public function testWithTheRedirectSettingAnEmptyExpressHeaderStillRedirectsToTheCart(): void
    {
        $collector = $this->createMock(MessageCollector::class);
        $collector->expects(self::once())->method('hasOnlySuccess')->willReturn(true);
        $collector->expects(self::never())->method('collect');

        $raw = $this->createMock(Raw::class);
        $raw->expects(self::once())->method('setHttpResponseCode')->with(200)->willReturnSelf();
        $raw->expects(self::once())->method('setHeader')->with('HX-Redirect', self::CART_URL, true)->willReturnSelf();
        $raw->expects(self::once())->method('setContents')->with('')->willReturnSelf();

        $plugin = $this->plugin(
            $this->rawFactory($raw),
            $collector,
            true,
            $this->toastBlockFactory(self::never()),
            true,
            ''
        );

        self::assertSame($raw, $plugin->afterExecute($this->createStub(Add::class), null));
    }

    public function testWithTheRedirectSettingARefusedAddStillAnswersTheToast(): void
    {
        $collector = $this->createMock(MessageCollector::class);
        $collector->expects(self::once())->method('hasOnlySuccess')->willReturn(false);
        $collector->expects(self::once())
            ->method('collect')
            ->willReturn(['html' => 'You need to choose options for your item.', 'has_error' => true]);

        $raw = $this->createMock(Raw::class);
        $raw->expects(self::once())->method('setHttpResponseCode')->with(422)->willReturnSelf();
        $raw->method('setHeader')->willReturnCallback($this->headerCollector($raw));
        $raw->expects(self::once())->method('setContents')->with(self::TOAST)->willReturnSelf();

        $plugin = $this->plugin($this->rawFactory($raw), $collector, true, $this->toastBlockFactory(self::once()));

        self::assertSame($raw, $plugin->afterExecute($this->createStub(Add::class), null));
        self::assertSame(['Content-Type' => 'text/html; charset=UTF-8'], $this->headers);
        self::assertSame(
            [['You need to choose options for your item.', NotificationRendererInterface::TONE_ERROR, null]],
            $this->toasts
        );
    }

    public function testARenderFailureIsLoggedAndAnswersAnEmptyPrivate500(): void
    {
        $collector = $this->createStub(MessageCollector::class);
        $collector->method('collect')->willReturn(['html' => 'Added', 'has_error' => false]);
        $blockFactory = $this->createStub(BlockFactory::class);
        $blockFactory->method('createBlock')->willThrowException(new \RuntimeException('template not found'));

        $raw = $this->createMock(Raw::class);
        $raw->expects(self::once())->method('setHttpResponseCode')->with(500)->willReturnSelf();
        $raw->method('setHeader')->willReturnCallback($this->headerCollector($raw));
        $raw->expects(self::once())->method('setContents')->with('')->willReturnSelf();
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('template not found'));
        $cacheHeaders = $this->createMock(CacheHeadersInterface::class);
        $cacheHeaders->expects(self::once())->method('applyPrivate')->with($raw)->willReturnArgument(0);

        $plugin = $this->plugin($this->rawFactory($raw), $collector, false, $blockFactory, true, null, 42, $logger, null, $cacheHeaders);

        self::assertSame($raw, $plugin->afterExecute($this->createStub(Add::class), null));
        self::assertArrayNotHasKey('HX-Trigger', $this->headers, 'a failed answer announces no add');
    }

    public function testASuccessfulAddCarriesTheAddToCartRecordOfTheAddedLine(): void
    {
        $data = $this->renderedBlockData(false);

        self::assertSame('{"event":"add_to_cart","qty":1}', $data['gtag_event_json']);
        self::assertFalse($data['is_error']);
    }

    public function testARefusedAddCarriesNoAddToCartRecord(): void
    {
        $data = $this->renderedBlockData(true);

        self::assertSame('', $data['gtag_event_json']);
        self::assertTrue($data['is_error']);
    }

    /**
     * The data the plugin hands to the response template for an add of product 42 with
     * tracking on, the quote holding a line of product 7 and a line of product 42.
     *
     * @return array<string, mixed>
     */
    private function renderedBlockData(bool $refused): array
    {
        $collector = $this->createStub(MessageCollector::class);
        $collector->method('collect')->willReturn(['html' => $refused ? 'Out of stock' : 'Added', 'has_error' => $refused]);

        $data = [];
        $block = $this->createStub(Template::class);
        $block->method('setData')->willReturnCallback(function ($key, $value = null) use (&$data, $block) {
            $data[$key] = $value;
            return $block;
        });
        $block->method('toHtml')->willReturn(self::TOAST);
        $blockFactory = $this->createStub(BlockFactory::class);
        $blockFactory->method('createBlock')->willReturn($block);

        $lines = [];
        foreach ([7, 42] as $productId) {
            $line = $this->createStub(QuoteItem::class);
            $line->method('getData')->willReturnCallback(
                static fn ($key = '') => $key === 'product_id' ? (string) $productId : null
            );
            $lines[$productId] = $line;
        }
        $quote = $this->createStub(Quote::class);
        $quote->method('getAllVisibleItems')->willReturn(array_values($lines));
        $quote->method('getItemsQty')->willReturn(2);

        $gtag = $this->createStub(GoogleGtag::class);
        $gtag->method('isEnabled')->willReturn(true);
        $gtag->method('addToCart')->willReturnCallback(
            static fn (QuoteItem $item, float $qty): array => $item === $lines[42]
                ? ['event' => 'add_to_cart', 'qty' => (int) $qty]
                : ['event' => 'wrong_line']
        );
        $gtag->method('toJson')->willReturnCallback(static fn (array $payload): string => (string) json_encode($payload));

        $raw = $this->createStub(Raw::class);
        $raw->method('setHttpResponseCode')->willReturnSelf();
        $raw->method('setHeader')->willReturnSelf();
        $raw->method('setContents')->willReturnSelf();

        $this->plugin($this->rawFactory($raw), $collector, false, $blockFactory, true, null, 42, null, $gtag, null, $quote)
            ->afterExecute($this->createStub(Add::class), null);

        return $data;
    }

    /**
     * @param RawFactory $rawFactory
     * @param MessageCollector $collector
     * @param bool $redirectToCart the `checkout/cart/redirect_to_cart` flag of the store
     * @param BlockFactory $blockFactory
     * @param bool $htmx whether the request carries `HX-Request`
     * @param string|null $express the `X-Hyperion-Express` value, null when the header is absent
     * @param int $lastAddedProductId the `last_added_product_id` of the checkout session
     * @param LoggerInterface|null $logger
     * @param GoogleGtag|null $gtag
     * @param CacheHeadersInterface|null $cacheHeaders
     * @param Quote|null $quote the quote of the checkout session
     */
    private function plugin(
        RawFactory $rawFactory,
        MessageCollector $collector,
        bool $redirectToCart,
        BlockFactory $blockFactory,
        bool $htmx = true,
        ?string $express = null,
        int $lastAddedProductId = 42,
        ?LoggerInterface $logger = null,
        ?GoogleGtag $gtag = null,
        ?CacheHeadersInterface $cacheHeaders = null,
        ?Quote $quote = null
    ): AddPlugin {
        $request = $this->createStub(HttpRequest::class);
        $request->method('getParam')->willReturnCallback(
            static fn (string $name) => $name === 'product' ? '7' : null
        );
        $checkoutSession = $this->createStub(CheckoutSession::class);
        $checkoutSession->method('getData')->willReturnCallback(
            static fn ($key = '') => $key === 'last_added_product_id' ? $lastAddedProductId : null
        );
        if ($quote !== null) {
            $checkoutSession->method('getQuote')->willReturn($quote);
        }
        $notifications = $this->createStub(NotificationRendererInterface::class);
        $notifications->method('render')->willReturnCallback(
            function (string $html, string $tone = 'success', bool $oob = false, ?array $action = null): string {
                $this->toasts[] = [$html, $tone, $action];
                return '<toast>';
            }
        );
        $request->method('getHeader')->willReturnCallback(
            static fn (string $name): string|false => match ($name) {
                'HX-Request' => $htmx ? 'true' : false,
                'X-Hyperion-Express' => $express ?? false,
                default => false,
            }
        );

        if ($cacheHeaders === null) {
            $cacheHeaders = $this->createStub(CacheHeadersInterface::class);
            $cacheHeaders->method('applyPrivate')->willReturnArgument(0);
        }

        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturnCallback(
            static fn (string $path, string $scope = 'default'): bool => $redirectToCart
                && $path === 'checkout/cart/redirect_to_cart'
                && $scope === ScopeInterface::SCOPE_STORE
        );

        $urlBuilder = $this->createStub(UrlInterface::class);
        $urlBuilder->method('getUrl')->willReturnCallback(
            static fn (?string $route = null): string => $route === 'checkout/cart' ? self::CART_URL : ''
        );

        $actionResponse = $this->createStub(ActionResponse::class);
        $actionResponse->method('build')->willReturnArgument(2);

        return new AddPlugin(
            $request,
            $rawFactory,
            $blockFactory,
            $collector,
            $checkoutSession,
            $cacheHeaders,
            $logger ?? $this->createStub(LoggerInterface::class),
            $gtag ?? $this->createStub(GoogleGtag::class),
            $actionResponse,
            $scopeConfig,
            $urlBuilder,
            $notifications,
            new Escaper()
        );
    }

    /**
     * A setHeader callback that records the headers in `$this->headers`.
     */
    private function headerCollector(Raw $raw): \Closure
    {
        return function (string $name, string $value) use ($raw): Raw {
            $this->headers[$name] = $value;
            return $raw;
        };
    }

    private function rawFactory(Raw $raw): RawFactory
    {
        $factory = $this->createStub(RawFactory::class);
        $factory->method('create')->willReturn($raw);

        return $factory;
    }

    /**
     * A block factory that renders the toast template, asked as often as `$count` says.
     *
     * @param InvocationOrder $count
     */
    private function toastBlockFactory(InvocationOrder $count): BlockFactory&MockObject
    {
        $block = $this->createStub(Template::class);
        $block->method('toHtml')->willReturn(self::TOAST);

        $factory = $this->createMock(BlockFactory::class);
        $factory->expects($count)->method('createBlock')->with(Template::class)->willReturn($block);

        return $factory;
    }
}
