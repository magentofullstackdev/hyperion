<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Wishlist\Controller\Index;

use Magento\Catalog\Api\ProductRepositoryInterface;
use Magento\Catalog\Model\Product;
use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Event\ManagerInterface as EventManagerInterface;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Item as QuoteItem;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magento\Wishlist\Controller\Index\Fromcart;
use Magentofullstackdev\HyperionCore\Model\CacheHeadersInterface;
use Magentofullstackdev\HyperionCore\Model\Gtm\EventRecord;
use Magentofullstackdev\HyperionCore\Model\Htmx\ActionResponse;
use Magentofullstackdev\HyperionCore\Model\Htmx\EventTransport;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use Magentofullstackdev\HyperionCore\Plugin\Wishlist\Controller\Index\FromcartPlugin;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The htmx answer of "Move to Wish List" on the cart page: the cart section as the
 * main swap, the mini-cart badge and the wish list counter out of band and the toast
 * out of band, always private; a plain request keeps core's redirect. While
 * analytics is on, a successful move also carries the `add_to_wishlist` record
 * of the product that left the cart.
 *
 * @covers \Magentofullstackdev\HyperionCore\Plugin\Wishlist\Controller\Index\FromcartPlugin
 */
class FromcartPluginTest extends TestCase
{
    /** @var array<int, array{string, string}> */
    private array $toasts = [];
    private string $body = '';

    public function testTheCartSectionComesFirstAndTheHeaderAndToastOutOfBand(): void
    {
        $raw = $this->createStub(Raw::class);
        $raw->method('setHeader')->willReturnSelf();
        $body = null;
        $raw->method('setContents')->willReturnCallback(function (string $html) use (&$body, $raw): Raw {
            $body = $html;
            return $raw;
        });
        $events = $this->createMock(EventManagerInterface::class);
        $events->expects(self::once())->method('dispatch')->with(ActionResponse::EVENT_NAME, self::callback(
            static fn (array $data): bool => $data['action'] === ActionResponse::ACTION_WISHLIST_FROMCART
        ));
        $cacheHeaders = $this->createMock(CacheHeadersInterface::class);
        $cacheHeaders->expects(self::once())->method('applyPrivate')->with($raw)->willReturnArgument(0);

        $result = $this->plugin($raw, ['html' => 'Moved.', 'has_error' => false], $events, $cacheHeaders)
            ->afterDispatch($this->createStub(Fromcart::class), 'redirect', $this->request(true));

        self::assertSame($raw, $result);
        self::assertSame(
            "<hyperion.cart.items>\n<hyperion.minicart.count oob>\n<hyperion.customer.wishlist.fragment oob>\n<toast oob>",
            $body
        );
        self::assertSame([['Moved.', NotificationRendererInterface::TONE_SUCCESS]], $this->toasts);
    }

    public function testARefusedMoveAnswersTheErrorToast(): void
    {
        $raw = $this->createStub(Raw::class);
        $raw->method('setHeader')->willReturnSelf();
        $raw->method('setContents')->willReturnSelf();
        $cacheHeaders = $this->createStub(CacheHeadersInterface::class);
        $cacheHeaders->method('applyPrivate')->willReturnArgument(0);

        $this->plugin($raw, ['html' => 'We can\'t move the item to the wish list.', 'has_error' => true], $this->createStub(EventManagerInterface::class), $cacheHeaders)
            ->afterDispatch($this->createStub(Fromcart::class), 'redirect', $this->request(true));

        self::assertSame([['We can\'t move the item to the wish list.', NotificationRendererInterface::TONE_ERROR]], $this->toasts);
    }

    public function testAPlainRequestKeepsCoresRedirect(): void
    {
        $rawFactory = $this->createMock(RawFactory::class);
        $rawFactory->expects(self::never())->method('create');
        $messages = $this->createMock(MessageCollector::class);
        $messages->expects(self::never())->method('collect');
        $logger = $this->createStub(LoggerInterface::class);

        $plugin = new FromcartPlugin(
            $rawFactory,
            $this->createStub(CacheHeadersInterface::class),
            $messages,
            $this->createStub(NotificationRendererInterface::class),
            $this->createStub(FragmentRendererInterface::class),
            new ActionResponse($this->createStub(EventManagerInterface::class), new EventTransport($logger), $logger),
            $this->createStub(CheckoutSession::class),
            $this->createStub(GoogleGtag::class),
            $this->createStub(EventRecord::class),
            $this->createStub(ProductRepositoryInterface::class),
            $this->createStub(StoreManagerInterface::class),
            $logger
        );

        self::assertSame('redirect', $plugin->afterDispatch($this->createStub(Fromcart::class), 'redirect', $this->request(false)));
    }

    public function testAMoveReportsTheProductThatLeftTheCartOnce(): void
    {
        $repository = $this->createMock(ProductRepositoryInterface::class);
        $repository->expects(self::once())->method('getById')->with(5, false, 3)->willReturn($this->product());
        $plugin = $this->analyticsPlugin(true, $repository, $this->createStub(LoggerInterface::class));

        self::assertSame(1, substr_count($this->move($plugin), '<record add_to_wishlist 24-MB01>'));
        self::assertStringNotContainsString(
            '<record',
            (string) $this->answer($plugin),
            'An answer without a move of its own repeats no record'
        );
    }

    public function testAMoveThatDidNotSucceedReportsNothing(): void
    {
        $repository = $this->createMock(ProductRepositoryInterface::class);
        $repository->expects(self::never())->method('getById');

        self::assertStringNotContainsString('<record', $this->move(
            $this->analyticsPlugin(true, $repository, $this->createStub(LoggerInterface::class), false)
        ));
    }

    public function testWhileAnalyticsIsOffNoProductIsLoaded(): void
    {
        $repository = $this->createMock(ProductRepositoryInterface::class);
        $repository->expects(self::never())->method('getById');

        self::assertStringNotContainsString('<record', $this->move(
            $this->analyticsPlugin(false, $repository, $this->createStub(LoggerInterface::class))
        ));
    }

    public function testAProductThatCannotBeLoadedLeavesTheAnswerWithoutTheRecord(): void
    {
        $repository = $this->createStub(ProductRepositoryInterface::class);
        $repository->method('getById')->willThrowException(new NoSuchEntityException(__('No such product.')));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('No such product.'));

        self::assertStringEndsWith('<toast oob>', $this->move($this->analyticsPlugin(true, $repository, $logger)));
    }

    /**
     * The htmx answer of a request that moves line 71 (product 5) to the wish list.
     */
    private function move(FromcartPlugin $plugin): string
    {
        $subject = $this->createStub(Fromcart::class);
        $subject->method('getRequest')->willReturn($this->request(true, '71'));
        $plugin->beforeExecute($subject);

        return $this->answer($plugin);
    }

    private function answer(FromcartPlugin $plugin): string
    {
        $this->body = '';
        $plugin->afterDispatch($this->createStub(Fromcart::class), 'redirect', $this->request(true, '71'));

        return $this->body;
    }

    private function analyticsPlugin(
        bool $analytics,
        ProductRepositoryInterface $repository,
        LoggerInterface $logger,
        bool $succeeded = true
    ): FromcartPlugin {
        $raw = $this->createStub(Raw::class);
        $raw->method('setHeader')->willReturnSelf();
        $raw->method('setContents')->willReturnCallback(function (string $html) use ($raw): Raw {
            $this->body = $html;
            return $raw;
        });
        $cacheHeaders = $this->createStub(CacheHeadersInterface::class);
        $cacheHeaders->method('applyPrivate')->willReturnArgument(0);
        $gtag = $this->createStub(GoogleGtag::class);
        $gtag->method('isEnabled')->willReturn($analytics);
        $gtag->method('addToWishlist')->willReturnCallback(
            static fn (Product $product): array => ['item_id' => (string) $product->getSku()]
        );

        return $this->plugin(
            $raw,
            ['html' => $succeeded ? 'Moved.' : '', 'has_error' => false],
            $this->createStub(EventManagerInterface::class),
            $cacheHeaders,
            $gtag,
            $repository,
            $logger
        );
    }

    private function product(): Product
    {
        $product = $this->createStub(Product::class);
        $product->method('getSku')->willReturn('24-MB01');

        return $product;
    }

    /**
     * A quote whose only line, 71, holds product 5.
     */
    private function checkoutSession(): CheckoutSession
    {
        $item = $this->createStub(QuoteItem::class);
        $item->method('getData')->willReturnMap([['product_id', null, 5]]);
        $quote = $this->createStub(Quote::class);
        $quote->method('getItemById')->willReturnMap([[71, $item]]);
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willReturn($quote);

        return $session;
    }

    /**
     * @param array{html: string, has_error: bool} $collected
     */
    private function plugin(
        Raw $raw,
        array $collected,
        EventManagerInterface $events,
        CacheHeadersInterface $cacheHeaders,
        ?GoogleGtag $gtag = null,
        ?ProductRepositoryInterface $repository = null,
        ?LoggerInterface $logger = null
    ): FromcartPlugin {
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willReturn($raw);
        $messages = $this->createStub(MessageCollector::class);
        $messages->method('collect')->willReturn($collected);
        $messages->method('hasOnlySuccess')->willReturn(!$collected['has_error'] && $collected['html'] !== '');
        $notifications = $this->createStub(NotificationRendererInterface::class);
        $notifications->method('render')->willReturnCallback(
            function (string $html, string $tone, bool $oob = false): string {
                $this->toasts[] = [$html, $tone];
                return $oob ? '<toast oob>' : '<toast>';
            }
        );
        $fragments = $this->createStub(FragmentRendererInterface::class);
        $fragments->method('render')->willReturnCallback(
            static fn (string $handle, string $block, array $data = []): string
                => '<' . $block . (empty($data['oob']) ? '' : ' oob') . '>'
        );
        $logger ??= $this->createStub(LoggerInterface::class);
        $records = $this->createStub(EventRecord::class);
        $records->method('renderOutOfBand')->willReturnCallback(
            static fn (array $events): string => implode('', array_map(
                static fn (array $event): string => "<record {$event['name']} {$event['payload']['item_id']}>",
                $events
            ))
        );
        $store = $this->createStub(Store::class);
        $store->method('getId')->willReturn(3);
        $stores = $this->createStub(StoreManagerInterface::class);
        $stores->method('getStore')->willReturn($store);

        return new FromcartPlugin(
            $rawFactory,
            $cacheHeaders,
            $messages,
            $notifications,
            $fragments,
            new ActionResponse($events, new EventTransport($logger), $logger),
            $this->checkoutSession(),
            $gtag ?? $this->createStub(GoogleGtag::class),
            $records,
            $repository ?? $this->createStub(ProductRepositoryInterface::class),
            $stores,
            $logger
        );
    }

    private function request(bool $htmx, string $item = ''): HttpRequest
    {
        $request = $this->createStub(HttpRequest::class);
        $request->method('getHeader')->willReturnCallback(
            static fn (string $name) => $htmx && $name === 'HX-Request' ? 'true' : false
        );
        $request->method('getParam')->willReturnMap([['item', null, $item]]);

        return $request;
    }
}
