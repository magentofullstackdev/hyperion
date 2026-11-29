<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Wishlist\Controller\Index;

use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Event\ManagerInterface as EventManagerInterface;
use Magento\Framework\Url\EncoderInterface;
use Magento\Framework\UrlInterface;
use Magento\Wishlist\Controller\Index\Remove;
use Magentofullstackdev\HyperionCore\Model\CacheHeadersInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\ActionResponse;
use Magentofullstackdev\HyperionCore\Model\Htmx\EventTransport;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;
use Magentofullstackdev\HyperionCore\Plugin\Wishlist\Controller\Index\RemovePlugin;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The htmx answer of the wish list remove: a guest whose session expired is sent to
 * the login page instead of receiving the login page markup in the toast, a customer
 * gets the toast and the header fragment through the `wishlist_remove` action event.
 *
 * @covers \Magentofullstackdev\HyperionCore\Plugin\Wishlist\Controller\Index\RemovePlugin
 * @covers \Magentofullstackdev\HyperionCore\Plugin\Wishlist\Controller\Index\AbstractHtmxPlugin
 */
class RemovePluginTest extends TestCase
{
    /** @var array<string, string> */
    private array $headers = [];

    /** @var array<int, array{string, array<string, string>}> The login URLs asked of the URL builder. */
    private array $loginUrls = [];

    /**
     * @return array<string, array{string|null, bool, array<string, string>}>
     */
    public static function guestProvider(): array
    {
        return [
            'the page the request came from is the referer' => ['https://shop.test/wishlist/', false, ['referer' => 'encoded']],
            'no referer when the login goes to the dashboard' => ['https://shop.test/wishlist/', true, []],
            'no referer when the page is unknown' => [null, false, []],
        ];
    }

    /**
     * @param array<string, string> $expectedParams
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('guestProvider')]
    public function testAGuestGetsAnEmptyAnswerThatSendsItToTheLoginPage(
        ?string $currentUrl,
        bool $toDashboard,
        array $expectedParams
    ): void {
        $response = $this->createMock(HttpResponse::class);
        $response->expects(self::once())->method('setHttpResponseCode')->with(200);
        $response->expects(self::once())->method('clearHeader')->with('Location');
        $messages = $this->createMock(MessageCollector::class);
        $messages->expects(self::never())->method('collect');
        $events = $this->createMock(EventManagerInterface::class);
        $events->expects(self::never())->method('dispatch');
        $raw = $this->raw();
        $raw->expects(self::once())->method('setContents')->with('')->willReturnSelf();

        $result = $this->plugin(false, $response, $messages, $events, $raw, $currentUrl, $toDashboard)
            ->afterDispatch($this->createStub(Remove::class), null, $this->htmxRequest());

        self::assertSame($raw, $result);
        self::assertSame([['customer/account/login', $expectedParams]], $this->loginUrls);
        self::assertSame('https://shop.test/customer/account/login/', $this->headers['HX-Redirect']);
    }

    public function testACustomerGetsTheToastAndTheCounterThroughTheRemoveActionEvent(): void
    {
        $response = $this->createMock(HttpResponse::class);
        $response->expects(self::never())->method('setHttpResponseCode');
        $messages = $this->createMock(MessageCollector::class);
        $messages->expects(self::once())->method('collect')->willReturn(['html' => 'Removed.', 'has_error' => false]);
        $events = $this->createMock(EventManagerInterface::class);
        $events->expects(self::once())->method('dispatch')
            ->with(ActionResponse::EVENT_NAME, self::callback(
                static fn (array $data): bool => $data['action'] === ActionResponse::ACTION_WISHLIST_REMOVE
            ));
        $raw = $this->raw();
        $raw->expects(self::once())->method('setContents')
            ->with("<toast success>Removed.</toast>\n<wishlist oob>")
            ->willReturnSelf();

        $this->plugin(true, $response, $messages, $events, $raw)
            ->afterDispatch($this->createStub(Remove::class), null, $this->htmxRequest());
    }

    /**
     * @return Raw&\PHPUnit\Framework\MockObject\MockObject
     */
    private function raw(): Raw
    {
        $raw = $this->createMock(Raw::class);
        $raw->method('setHeader')->willReturnCallback(function (string $name, string $value) use ($raw): Raw {
            $this->headers[$name] = $value;
            return $raw;
        });

        return $raw;
    }

    private function plugin(
        bool $loggedIn,
        HttpResponse $response,
        MessageCollector $messages,
        EventManagerInterface $events,
        Raw $raw,
        ?string $currentUrl = 'https://shop.test/wishlist/',
        bool $toDashboard = false
    ): RemovePlugin {
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willReturn($raw);
        $session = $this->createStub(CustomerSession::class);
        $session->method('isLoggedIn')->willReturn($loggedIn);
        $cacheHeaders = $this->createStub(CacheHeadersInterface::class);
        $cacheHeaders->method('applyPrivate')->willReturnArgument(0);
        $notifications = $this->createStub(NotificationRendererInterface::class);
        $notifications->method('render')->willReturnCallback(
            static fn (string $html, string $tone): string => "<toast {$tone}>{$html}</toast>"
        );
        $fragments = $this->createStub(FragmentRendererInterface::class);
        $fragments->method('render')->willReturnCallback(
            static fn (string $handle, string $block, array $data = []): string
                => $handle === 'hyperion_customer_wishlist' && !empty($data['oob']) ? '<wishlist oob>' : '<other>'
        );
        $urlBuilder = $this->createStub(UrlInterface::class);
        $urlBuilder->method('getUrl')->willReturnCallback(function ($route = null, $params = null): string {
            $this->loginUrls[] = [(string) $route, (array) $params];
            return 'https://shop.test/customer/account/login/';
        });
        $encoder = $this->createStub(EncoderInterface::class);
        $encoder->method('encode')->willReturn('encoded');
        $context = $this->createStub(RequestContext::class);
        $context->method('getCurrentUrl')->willReturn($currentUrl);
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturn($toDashboard);
        $logger = $this->createStub(LoggerInterface::class);

        return new RemovePlugin(
            $rawFactory,
            $session,
            $cacheHeaders,
            $response,
            $messages,
            $notifications,
            $fragments,
            $urlBuilder,
            $encoder,
            $context,
            $scopeConfig,
            new ActionResponse($events, new EventTransport($logger), $logger)
        );
    }

    private function htmxRequest(): HttpRequest
    {
        $request = $this->createStub(HttpRequest::class);
        $request->method('getHeader')->willReturnCallback(
            static fn (string $name) => $name === 'HX-Request' ? 'true' : false
        );

        return $request;
    }
}
