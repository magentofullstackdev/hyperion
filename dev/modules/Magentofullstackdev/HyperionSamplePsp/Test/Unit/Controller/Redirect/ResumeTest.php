<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSamplePsp\Test\Unit\Controller\Redirect;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Controller\Result\Redirect;
use Magento\Framework\Controller\Result\RedirectFactory;
use Magento\Framework\Exception\NotFoundException;
use Magento\Sales\Model\Order;
use Magento\Sales\Model\Order\Payment;
use Magentofullstackdev\HyperionSamplePsp\Controller\Redirect\Resume;
use Magentofullstackdev\HyperionSamplePsp\Model\Config;
use PHPUnit\Framework\TestCase;

class ResumeTest extends TestCase
{
    /**
     * @return array<string, array{int|null, string|null, string, string}>
     */
    public static function lastOrders(): array
    {
        return [
            'a new order of the redirect method' => [
                7, Config::REDIRECT, Order::STATE_NEW, 'hyperionsample/redirect/start',
            ],
            'an order already paid' => [7, Config::REDIRECT, Order::STATE_PROCESSING, 'checkout/cart'],
            'a canceled order' => [7, Config::REDIRECT, Order::STATE_CANCELED, 'checkout/cart'],
            'an order of another method' => [7, 'checkmo', Order::STATE_NEW, 'checkout/cart'],
            'an order without a payment' => [7, null, Order::STATE_NEW, 'checkout/cart'],
            'no order in the session' => [null, null, '', 'checkout/cart'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('lastOrders')]
    public function testOnlyAnOrderThatWaitsForItsPaymentGoesBackToTheHostedPage(
        ?int $id,
        ?string $method,
        string $state,
        string $path
    ): void {
        $payment = null;
        if ($method !== null) {
            $payment = $this->createStub(Payment::class);
            $payment->method('getMethod')->willReturn($method);
        }
        $order = $this->createStub(Order::class);
        $order->method('getId')->willReturn($id);
        $order->method('getPayment')->willReturn($payment);
        $order->method('getState')->willReturn($state);
        $redirect = $this->createMock(Redirect::class);
        $redirect->expects($this->once())->method('setPath')->with($path)->willReturnSelf();

        self::assertSame($redirect, $this->action(true, $order, $redirect)->execute());
    }

    public function testAnswersNotFoundWhileTheMethodIsOff(): void
    {
        $this->expectException(NotFoundException::class);

        $this->action(false, $this->createStub(Order::class), $this->createStub(Redirect::class))->execute();
    }

    private function action(bool $active, Order $order, Redirect $redirect): Resume
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturn($active);
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getLastRealOrder')->willReturn($order);
        $redirectFactory = $this->createStub(RedirectFactory::class);
        $redirectFactory->method('create')->willReturn($redirect);

        return new Resume(new Config($scopeConfig), $session, $redirectFactory);
    }
}
