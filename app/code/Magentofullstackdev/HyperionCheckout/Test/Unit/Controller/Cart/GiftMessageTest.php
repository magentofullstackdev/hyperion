<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Controller\Cart;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\ForwardFactory;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Controller\Result\RedirectFactory;
use Magento\Framework\Data\Form\FormKey\Validator as FormKeyValidator;
use Magento\Framework\Message\ManagerInterface as MessageManagerInterface;
use Magento\Quote\Model\Quote;
use Magentofullstackdev\HyperionCheckout\Controller\Cart\GiftMessage;
use Magentofullstackdev\HyperionCheckout\Model\Cart\StatusLine;
use Magentofullstackdev\HyperionCheckout\Model\GiftMessageBridge;
use Magentofullstackdev\HyperionCore\Model\CacheHeaders;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentRenderer;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRenderer;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The htmx answer of a gift message save is the cart fragment, the toast
 * and the cart page's status line, in that order.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Controller\Cart\GiftMessage
 */
class GiftMessageTest extends TestCase
{
    private const LINE = '<p id="hyperion-cart-status" hx-swap-oob="innerHTML">status</p>';

    /**
     * @return array<string, array{bool}>
     */
    public static function outcomes(): array
    {
        return [
            'a saved message' => [false],
            'a refused message' => [true],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('outcomes')]
    public function testTheAnswerEndsWithTheStatusLine(bool $hasError): void
    {
        $request = $this->createStub(HttpRequest::class);
        $request->method('getHeader')->willReturn('true');
        $request->method('getParam')->willReturnCallback(static fn (string $key) => $key === 'gift'
            ? ['item_id' => '0', 'sender' => 'A', 'recipient' => 'B', 'message' => 'Hello']
            : null);
        $formKeyValidator = $this->createStub(FormKeyValidator::class);
        $formKeyValidator->method('validate')->willReturn(true);
        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturn(5);
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willReturn($quote);
        $bridge = $this->createStub(GiftMessageBridge::class);
        $bridge->method('isAvailable')->willReturn(true);
        $messages = $this->createStub(MessageCollector::class);
        $messages->method('collect')->willReturn(['html' => 'message', 'has_error' => $hasError]);
        $fragments = $this->createStub(FragmentRenderer::class);
        $fragments->method('render')->willReturn('<section id="hyperion-cart-items"></section>');
        $toast = $this->createStub(NotificationRenderer::class);
        $toast->method('render')->willReturn('<hyperion-notification></hyperion-notification>');
        $statusLine = $this->createMock(StatusLine::class);
        $statusLine->expects(self::once())->method('render')->with($hasError)->willReturn(self::LINE);
        $raw = $this->createMock(Raw::class);
        $raw->expects(self::once())
            ->method('setContents')
            ->with('<section id="hyperion-cart-items"></section>' . "\n"
                . '<hyperion-notification></hyperion-notification>' . self::LINE)
            ->willReturnSelf();
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willReturn($raw);
        $cacheHeaders = $this->createStub(CacheHeaders::class);
        $cacheHeaders->method('applyPrivate')->willReturn($raw);

        $controller = new GiftMessage(
            $request,
            $formKeyValidator,
            $session,
            $this->createStub(MessageManagerInterface::class),
            $bridge,
            $this->createStub(ForwardFactory::class),
            $this->createStub(RedirectFactory::class),
            $rawFactory,
            $cacheHeaders,
            $messages,
            $toast,
            $fragments,
            $this->createStub(LoggerInterface::class),
            $statusLine
        );

        self::assertSame($raw, $controller->execute());
    }
}
