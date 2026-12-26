<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Checkout\Controller\Cart;

use Magento\Checkout\Controller\Cart\Add;
use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Directory\Model\CurrencyFactory;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\ScopeResolverInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Escaper;
use Magento\Framework\Locale\Format;
use Magento\Framework\Locale\ResolverInterface;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\BlockFactory;
use Magento\Framework\View\Element\Template;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Item as QuoteItem;
use Magento\Store\Model\ScopeInterface;
use Magentofullstackdev\HyperionCore\Model\CacheHeadersInterface;
use Magentofullstackdev\HyperionCore\Model\Gtm\EventRecord;
use Magentofullstackdev\HyperionCore\Model\Gtm\PendingEvents;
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
 * the "View cart" action. The `add_to_cart` record of the lines the request
 * added travels out of band with the toast, or is queued for the cart page
 * when the answer is the redirect.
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

    public function testTheToastCarriesTheRecordOfTheLineThisRequestAdded(): void
    {
        $first = $this->line(42, 1.0, null);
        $added = $this->line(42, 1.0, 1.0);

        $data = $this->toastData($this->quote([$this->line(7, 2.0, null), $first, $added]));

        self::assertEquals(
            ['items' => [$this->reported($added, 1.0)]],
            $this->recordPayload($data['gtag_record_html'])
        );
        self::assertStringStartsWith('<oob><record name="add_to_cart" ', $data['gtag_record_html']);
        self::assertFalse($data['is_error']);
        self::assertArrayNotHasKey('gtag_event_json', $data);
    }

    public function testTheRecordReportsTheQuantityAddedNotTheLineTotal(): void
    {
        $line = $this->line(42, 4.0, 3.0);

        $data = $this->toastData($this->quote([$line]));

        self::assertEquals(
            ['items' => [$this->reported($line, 3.0)]],
            $this->recordPayload($data['gtag_record_html'])
        );
    }

    public function testEveryLineTheAddTouchedIsReportedInTheOrderOfTheQuote(): void
    {
        $related = $this->line(9, 1.0, 1.0);
        $main = $this->line(42, 2.0, 2.0);

        $data = $this->toastData($this->quote([$related, $main]), ['product' => '42'], 9);

        self::assertEquals(
            ['items' => [$this->reported($related, 1.0), $this->reported($main, 2.0)]],
            $this->recordPayload($data['gtag_record_html'])
        );
    }

    public function testAGroupedAddReportsEachChildLineWithTheQuantityThisAddPutOnIt(): void
    {
        $earlier = $this->line(7, 1.0, null);
        $strapA = $this->line(42, 3.0, 2.0);
        $strapB = $this->line(43, 1.0, 1.0);

        $data = $this->toastData($this->quote([$earlier, $strapA, $strapB]), ['product' => '45'], 42);

        self::assertEquals(
            ['items' => [$this->reported($strapA, 2.0), $this->reported($strapB, 1.0)]],
            $this->recordPayload($data['gtag_record_html'])
        );
    }

    public function testAConfigurableReportsItsParentLineAndNotTheMarkedChildLine(): void
    {
        $parent = $this->line(42, 1.0, 1.0);
        $child = $this->line(43, 1.0, 1.0, $parent);

        $data = $this->toastData($this->quote([$parent], [$parent, $child]), ['product' => '42'], 42);

        self::assertEquals(
            ['items' => [$this->reported($parent, 1.0)]],
            $this->recordPayload($data['gtag_record_html'])
        );
    }

    public function testTheRedirectPathQueuesEveryLineOfAGroupedAdd(): void
    {
        $strapA = $this->line(42, 2.0, 2.0);
        $strapB = $this->line(43, 1.0, 1.0);

        $pending = $this->createMock(PendingEvents::class);
        $pending->expects(self::once())->method('push')->with(
            'add_to_cart',
            ['items' => [$this->reported($strapA, 2.0), $this->reported($strapB, 1.0)]]
        );
        $collector = $this->createStub(MessageCollector::class);
        $collector->method('hasOnlySuccess')->willReturn(true);
        $raw = $this->createStub(Raw::class);
        $raw->method('setHttpResponseCode')->willReturnSelf();
        $raw->method('setHeader')->willReturnSelf();
        $raw->method('setContents')->willReturnSelf();

        $this->plugin(
            $this->rawFactory($raw),
            $collector,
            true,
            $this->toastBlockFactory(self::never()),
            gtag: $this->gtag(true),
            quote: $this->quote([$strapA, $strapB]),
            pendingEvents: $pending
        )->afterExecute($this->createStub(Add::class), null);
    }

    /**
     * @return array<string, array{0: string, 1: string|null, 2: float}>
     */
    public static function requestQuantities(): array
    {
        return [
            'a decimal comma under a comma locale' => ['de_DE', '2,5', 2.5],
            'a decimal point under a comma locale' => ['de_DE', '2.5', 2.5],
            'a decimal point under a point locale' => ['en_US', '2.5', 2.5],
            'no quantity' => ['de_DE', null, 1.0],
            'zero' => ['de_DE', '0', 1.0],
            'a negative quantity' => ['en_US', '-3', 1.0],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('requestQuantities')]
    public function testWithoutAMarkedLineTheRequestQuantityIsReadInTheStoresLocale(
        string $locale,
        ?string $qty,
        float $expected
    ): void {
        $line = $this->line(42, 7.0, null);

        $data = $this->toastData($this->quote([$this->line(7, 1.0, null), $line]), ['qty' => $qty], 42, $locale);

        self::assertEquals(
            ['items' => [$this->reported($line, $expected)]],
            $this->recordPayload($data['gtag_record_html'])
        );
    }

    public function testTheRedirectPathQueuesThePayloadTheToastRendersAndPrintsNothing(): void
    {
        $line = $this->line(42, 3.0, 2.0);
        $quote = $this->quote([$line]);
        $toastPayload = $this->recordPayload($this->toastData($quote)['gtag_record_html']);

        $pending = $this->createMock(PendingEvents::class);
        $pending->expects(self::once())->method('push')->with('add_to_cart', $toastPayload);
        $collector = $this->createStub(MessageCollector::class);
        $collector->method('hasOnlySuccess')->willReturn(true);
        $raw = $this->createMock(Raw::class);
        $raw->expects(self::once())->method('setHttpResponseCode')->with(200)->willReturnSelf();
        $raw->expects(self::once())->method('setHeader')->with('HX-Redirect', self::CART_URL, true)->willReturnSelf();
        $raw->expects(self::once())->method('setContents')->with('')->willReturnSelf();

        $plugin = $this->plugin(
            $this->rawFactory($raw),
            $collector,
            true,
            $this->toastBlockFactory(self::never()),
            gtag: $this->gtag(true),
            quote: $quote,
            pendingEvents: $pending
        );

        self::assertSame($raw, $plugin->afterExecute($this->createStub(Add::class), null));
    }

    public function testWhileAnalyticsIsOffTheToastCarriesNoRecord(): void
    {
        $data = $this->toastData($this->quote([$this->line(42, 1.0, 1.0)]), gtag: $this->gtag(false));

        self::assertSame('', $data['gtag_record_html']);
    }

    public function testWhileAnalyticsIsOffTheRedirectQueuesNothing(): void
    {
        $pending = $this->createMock(PendingEvents::class);
        $pending->expects(self::never())->method('push');
        $collector = $this->createStub(MessageCollector::class);
        $collector->method('hasOnlySuccess')->willReturn(true);
        $raw = $this->createStub(Raw::class);
        $raw->method('setHttpResponseCode')->willReturnSelf();
        $raw->method('setHeader')->willReturnSelf();
        $raw->method('setContents')->willReturnSelf();

        $this->plugin(
            $this->rawFactory($raw),
            $collector,
            true,
            $this->toastBlockFactory(self::never()),
            gtag: $this->gtag(false),
            quote: $this->quote([$this->line(42, 1.0, 1.0)]),
            pendingEvents: $pending
        )->afterExecute($this->createStub(Add::class), null);
    }

    public function testARefusedAddCarriesNoAddToCartRecord(): void
    {
        $data = $this->toastData($this->quote([$this->line(42, 1.0, 1.0)]), refused: true);

        self::assertSame('', $data['gtag_record_html']);
        self::assertTrue($data['is_error']);
    }

    public function testAThrowingBuilderLeavesTheToastAnswerIntact(): void
    {
        $gtag = $this->createStub(GoogleGtag::class);
        $gtag->method('isEnabled')->willReturn(true);
        $gtag->method('addToCartLines')->willThrowException(new \RuntimeException('no price'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('no price'));
        $logger->expects(self::never())->method('error');
        $raw = $this->createMock(Raw::class);
        $raw->expects(self::once())->method('setHttpResponseCode')->with(200)->willReturnSelf();
        $raw->method('setHeader')->willReturnCallback($this->headerCollector($raw));
        $raw->expects(self::once())->method('setContents')->with(self::TOAST)->willReturnSelf();

        $data = $this->toastData($this->quote([$this->line(42, 1.0, 1.0)]), gtag: $gtag, logger: $logger, raw: $raw);

        self::assertSame('', $data['gtag_record_html']);
        self::assertSame(self::TRIGGER, $this->headers['HX-Trigger']);
    }

    public function testAThrowingBuilderLeavesTheRedirectIntact(): void
    {
        $gtag = $this->createStub(GoogleGtag::class);
        $gtag->method('isEnabled')->willReturn(true);
        $gtag->method('addToCartLines')->willThrowException(new \RuntimeException('no price'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('no price'));
        $pending = $this->createMock(PendingEvents::class);
        $pending->expects(self::never())->method('push');
        $collector = $this->createStub(MessageCollector::class);
        $collector->method('hasOnlySuccess')->willReturn(true);
        $raw = $this->createMock(Raw::class);
        $raw->expects(self::once())->method('setHttpResponseCode')->with(200)->willReturnSelf();
        $raw->expects(self::once())->method('setHeader')->with('HX-Redirect', self::CART_URL, true)->willReturnSelf();
        $raw->expects(self::once())->method('setContents')->with('')->willReturnSelf();

        $plugin = $this->plugin(
            $this->rawFactory($raw),
            $collector,
            true,
            $this->toastBlockFactory(self::never()),
            logger: $logger,
            gtag: $gtag,
            quote: $this->quote([$this->line(42, 1.0, 1.0)]),
            pendingEvents: $pending
        );

        self::assertSame($raw, $plugin->afterExecute($this->createStub(Add::class), null));
    }

    /**
     * The same count as the badge of the header state answer (`checkout/cart_link/use_qty`).
     *
     * @return array<string, array{bool, float|string, int, float|int}>
     */
    public static function cartCounts(): array
    {
        return [
            'sum of whole quantities' => [true, 3.0, 2, 3],
            'sum with a decimal quantity' => [true, 2.5, 2, 2.5],
            'a sum as the database gives it' => [true, '2.5000', 2, 2.5],
            'half a unit is not an empty cart' => [true, 0.5, 1, 0.5],
            'sum rounded to two decimals' => [true, 1.999, 1, 2],
            'number of lines' => [false, 2.5, 4, 4],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('cartCounts')]
    public function testTheAnswerCountsTheCartLikeTheHeader(
        bool $useQty,
        float|string $itemsQty,
        int $itemsCount,
        float|int $expected
    ): void {
        $quote = $this->createStub(Quote::class);
        $quote->method('getAllVisibleItems')->willReturn([]);
        $quote->method('getItemsQty')->willReturn($itemsQty);
        $quote->method('getItemsCount')->willReturn($itemsCount);

        self::assertSame($expected, $this->toastData($quote, useQty: $useQty)['item_count']);
    }

    /**
     * The data the plugin hands to the response template for a toast answer of an add of product 42.
     *
     * @param Quote $quote the quote of the checkout session
     * @param array<string, string|null> $params request parameters on top of `product` = 7
     * @param int $lastAddedProductId
     * @param string $locale the store's locale
     * @param bool $refused whether the add collected a failure
     * @param GoogleGtag|null $gtag analytics on by default
     * @param LoggerInterface|null $logger
     * @param Raw|null $raw
     * @param bool $useQty whether the cart link shows the sum of the quantities
     * @return array<string, mixed>
     */
    private function toastData(
        Quote $quote,
        array $params = [],
        int $lastAddedProductId = 42,
        string $locale = 'en_US',
        bool $refused = false,
        ?GoogleGtag $gtag = null,
        ?LoggerInterface $logger = null,
        ?Raw $raw = null,
        bool $useQty = true
    ): array {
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

        if ($raw === null) {
            $raw = $this->createStub(Raw::class);
            $raw->method('setHttpResponseCode')->willReturnSelf();
            $raw->method('setHeader')->willReturnSelf();
            $raw->method('setContents')->willReturnSelf();
        }

        $this->plugin(
            $this->rawFactory($raw),
            $collector,
            false,
            $blockFactory,
            lastAddedProductId: $lastAddedProductId,
            logger: $logger,
            gtag: $gtag ?? $this->gtag(true),
            quote: $quote,
            params: $params,
            locale: $locale,
            useQty: $useQty
        )->afterExecute($this->createStub(Add::class), null);

        return $data;
    }

    /**
     * A view model whose `add_to_cart` payload lists each line (its object id) with its quantity.
     */
    private function gtag(bool $enabled): GoogleGtag
    {
        $gtag = $this->createStub(GoogleGtag::class);
        $gtag->method('isEnabled')->willReturn($enabled);
        $gtag->method('addToCartLines')->willReturnCallback(
            fn (array $lines): array => [
                'items' => array_map(fn (array $line): array => $this->reported($line['item'], $line['qty']), $lines),
            ]
        );
        $gtag->method('toJson')->willReturnCallback(static fn (array $payload): string => (string) json_encode($payload));

        return $gtag;
    }

    /**
     * How the view model double describes a reported line: its object id and the quantity added.
     *
     * @return array{line: int, quantity: float}
     */
    private function reported(QuoteItem $line, float $qty): array
    {
        return ['line' => spl_object_id($line), 'quantity' => $qty];
    }

    /**
     * A quote line; `$qtyToAdd` is what core marks on a line the request touched, null otherwise.
     */
    private function line(int $productId, float $qty, ?float $qtyToAdd, ?QuoteItem $parent = null): QuoteItem
    {
        $line = $this->createStub(QuoteItem::class);
        $line->method('getParentItem')->willReturn($parent);
        $line->method('getData')->willReturnCallback(
            static fn ($key = '') => match ($key) {
                'product_id' => (string) $productId,
                'qty_to_add' => $qtyToAdd,
                'qty' => $qty,
                default => null,
            }
        );
        $line->method('getQty')->willReturn($qty);

        return $line;
    }

    /**
     * A quote whose visible lines are `$lines`; `$allLines` adds the child lines core keeps out of them.
     *
     * @param QuoteItem[] $lines
     * @param QuoteItem[]|null $allLines
     */
    private function quote(array $lines, ?array $allLines = null): Quote
    {
        $quote = $this->createStub(Quote::class);
        $quote->method('getAllVisibleItems')->willReturn($lines);
        $quote->method('getAllItems')->willReturn($allLines ?? $lines);
        $quote->method('getItemsQty')->willReturn(count($lines));

        return $quote;
    }

    /**
     * A record renderer that prints each record as `<record name payload>` inside `<oob>`, `''` for none.
     */
    private function eventRecord(): EventRecord
    {
        $records = $this->createStub(EventRecord::class);
        $records->method('renderOutOfBand')->willReturnCallback(
            static function (array $list): string {
                $html = '';
                foreach ($list as $record) {
                    $html .= '<record name="' . $record['name'] . '" data-hyperion-gtag-payload="'
                        . htmlspecialchars((string) json_encode($record['payload']), ENT_QUOTES) . '">';
                }

                return $html === '' ? '' : '<oob>' . $html . '</oob>';
            }
        );

        return $records;
    }

    /**
     * The decoded payload of the single record of an out of band part.
     *
     * @return array<string, mixed>
     */
    private function recordPayload(string $html): array
    {
        self::assertSame(1, preg_match('/data-hyperion-gtag-payload="([^"]*)"/', $html, $match), 'one record');

        return (array) json_decode(html_entity_decode($match[1], ENT_QUOTES | ENT_HTML5), true);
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
     * @param PendingEvents|null $pendingEvents
     * @param array<string, string|null> $params request parameters on top of `product` = 7
     * @param string $locale the store's locale
     * @param bool $useQty whether the cart link shows the sum of the quantities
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
        ?Quote $quote = null,
        ?PendingEvents $pendingEvents = null,
        array $params = [],
        string $locale = 'en_US',
        bool $useQty = true
    ): AddPlugin {
        $params += ['product' => '7'];
        $request = $this->createStub(HttpRequest::class);
        $request->method('getParam')->willReturnCallback(
            static fn (string $name) => $params[$name] ?? null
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
            static fn (string $path, string $scope = 'default'): bool => $scope === ScopeInterface::SCOPE_STORE
                && match ($path) {
                    'checkout/cart/redirect_to_cart' => $redirectToCart,
                    'checkout/cart_link/use_qty' => $useQty,
                    default => false,
                }
        );

        $urlBuilder = $this->createStub(UrlInterface::class);
        $urlBuilder->method('getUrl')->willReturnCallback(
            static fn (?string $route = null): string => $route === 'checkout/cart' ? self::CART_URL : ''
        );

        $actionResponse = $this->createStub(ActionResponse::class);
        $actionResponse->method('build')->willReturnArgument(2);

        $gtag ??= $this->createStub(GoogleGtag::class);
        $localeResolver = $this->createStub(ResolverInterface::class);
        $localeResolver->method('getLocale')->willReturn($locale);
        $logger ??= $this->createStub(LoggerInterface::class);

        return new AddPlugin(
            $request,
            $rawFactory,
            $blockFactory,
            $collector,
            $checkoutSession,
            $cacheHeaders,
            $logger,
            $gtag,
            $actionResponse,
            $scopeConfig,
            $urlBuilder,
            $notifications,
            new Escaper(),
            $this->eventRecord(),
            $pendingEvents ?? $this->createStub(PendingEvents::class),
            new Format(
                $this->createStub(ScopeResolverInterface::class),
                $localeResolver,
                $this->createStub(CurrencyFactory::class)
            )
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
