<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Wishlist\Controller\Index;

use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Event\ManagerInterface as EventManagerInterface;
use Magento\Wishlist\Controller\Index\Fromcart;
use Magentofullstackdev\HyperionCore\Model\CacheHeadersInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\ActionResponse;
use Magentofullstackdev\HyperionCore\Model\Htmx\EventTransport;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use Magentofullstackdev\HyperionCore\Plugin\Wishlist\Controller\Index\FromcartPlugin;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The htmx answer of "Move to Wish List" on the cart page: the cart section as the
 * main swap, the mini-cart badge and the wish list counter out of band and the toast
 * out of band, always private; a plain request keeps core's redirect.
 *
 * @covers \Magentofullstackdev\HyperionCore\Plugin\Wishlist\Controller\Index\FromcartPlugin
 */
class FromcartPluginTest extends TestCase
{
    /** @var array<int, array{string, string}> */
    private array $toasts = [];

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
            new ActionResponse($this->createStub(EventManagerInterface::class), new EventTransport($logger), $logger)
        );

        self::assertSame('redirect', $plugin->afterDispatch($this->createStub(Fromcart::class), 'redirect', $this->request(false)));
    }

    /**
     * @param array{html: string, has_error: bool} $collected
     */
    private function plugin(
        Raw $raw,
        array $collected,
        EventManagerInterface $events,
        CacheHeadersInterface $cacheHeaders
    ): FromcartPlugin {
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willReturn($raw);
        $messages = $this->createStub(MessageCollector::class);
        $messages->method('collect')->willReturn($collected);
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
        $logger = $this->createStub(LoggerInterface::class);

        return new FromcartPlugin(
            $rawFactory,
            $cacheHeaders,
            $messages,
            $notifications,
            $fragments,
            new ActionResponse($events, new EventTransport($logger), $logger)
        );
    }

    private function request(bool $htmx): HttpRequest
    {
        $request = $this->createStub(HttpRequest::class);
        $request->method('getHeader')->willReturnCallback(
            static fn (string $name) => $htmx && $name === 'HX-Request' ? 'true' : false
        );

        return $request;
    }
}
