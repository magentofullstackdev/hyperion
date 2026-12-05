<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Observer;

use Magento\Framework\DataObject;
use Magento\Framework\Event;
use Magento\Framework\Event\Observer;
use Magentofullstackdev\HyperionCheckout\Model\Cart\StatusLine;
use Magentofullstackdev\HyperionCheckout\Observer\AppendCartStatus;
use Magentofullstackdev\HyperionCore\Model\Htmx\ActionResponse;
use PHPUnit\Framework\TestCase;

/**
 * The htmx answer of a cart action gains the cart page's status line after
 * what other observers added; other actions are left alone.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Observer\AppendCartStatus
 */
class AppendCartStatusTest extends TestCase
{
    private const LINE = '<p id="hyperion-cart-status" hx-swap-oob="innerHTML">status</p>';

    /**
     * @return array<string, array{string, bool}>
     */
    public static function cartActions(): array
    {
        return [
            'a quantity change' => [ActionResponse::ACTION_CART_UPDATE, false],
            'a removal' => [ActionResponse::ACTION_CART_DELETE, false],
            'a line moved to the wish list' => [ActionResponse::ACTION_WISHLIST_FROMCART, false],
            'a discount code' => [ActionResponse::ACTION_COUPON, true],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('cartActions')]
    public function testACartActionAppendsTheStatusLine(string $action, bool $withTotal): void
    {
        $statusLine = $this->createMock(StatusLine::class);
        $statusLine->expects(self::once())->method('render')->with(false, false, $withTotal)->willReturn(self::LINE);
        $transport = new DataObject(['additional_html' => '<div id="other" hx-swap-oob="true"></div>']);

        (new AppendCartStatus($statusLine))->execute($this->observer($action, false, $transport));

        self::assertSame('<div id="other" hx-swap-oob="true"></div>' . self::LINE, $transport->getData('additional_html'));
    }

    public function testARefusalAsksForTheEmptiedLine(): void
    {
        $statusLine = $this->createMock(StatusLine::class);
        $statusLine->expects(self::once())->method('render')->with(true, false, false)->willReturn(self::LINE);
        $transport = new DataObject(['additional_html' => '']);

        (new AppendCartStatus($statusLine))->execute(
            $this->observer(ActionResponse::ACTION_CART_UPDATE, true, $transport)
        );

        self::assertSame(self::LINE, $transport->getData('additional_html'));
    }

    /**
     * @return array<string, array{string}>
     */
    public static function otherActions(): array
    {
        return [
            'an add to cart' => [ActionResponse::ACTION_CART_ADD],
            'a wish list add' => [ActionResponse::ACTION_WISHLIST_ADD],
            'a compare removal' => [ActionResponse::ACTION_COMPARE_REMOVE],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('otherActions')]
    public function testAnotherActionIsLeftAlone(string $action): void
    {
        $statusLine = $this->createMock(StatusLine::class);
        $statusLine->expects(self::never())->method('render');
        $transport = new DataObject(['additional_html' => '']);

        (new AppendCartStatus($statusLine))->execute($this->observer($action, false, $transport));

        self::assertSame('', $transport->getData('additional_html'));
    }

    public function testAnAnswerForAnotherPageGainsNothing(): void
    {
        $statusLine = $this->createMock(StatusLine::class);
        $statusLine->expects(self::once())->method('render')->willReturn('');
        $transport = new DataObject(['additional_html' => '<i></i>']);

        (new AppendCartStatus($statusLine))->execute(
            $this->observer(ActionResponse::ACTION_CART_DELETE, false, $transport)
        );

        self::assertSame('<i></i>', $transport->getData('additional_html'));
    }

    private function observer(string $action, bool $hasError, DataObject $transport): Observer
    {
        return new Observer(['event' => new Event([
            'action' => $action,
            'messages' => ['html' => '', 'has_error' => $hasError],
            'transport' => $transport,
        ])]);
    }
}
