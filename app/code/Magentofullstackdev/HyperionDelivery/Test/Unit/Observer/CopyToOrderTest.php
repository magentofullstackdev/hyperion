<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Observer;

use Magento\Framework\Event;
use Magento\Framework\Event\Observer;
use Magento\Quote\Api\Data\CartInterface;
use Magento\Sales\Model\Order;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryOptionsValidator;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryRow;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\OrderDelivery;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\QuoteDelivery;
use Magentofullstackdev\HyperionDelivery\Observer\CopyToOrder;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class CopyToOrderTest extends TestCase
{
    public function testTheQuoteRowIsCopiedToTheOrder(): void
    {
        $row = DeliveryRow::normalize(['delivery_date' => '2026-12-07', 'slot_code' => 'am', 'slot_label' => 'Morning', 'courier_note' => 'Ring']);
        $validator = $this->createMock(DeliveryOptionsValidator::class);
        $validator->expects(self::once())->method('withoutStaleDate')->with($row, 'flatrate_flatrate', 1)->willReturn($row);
        $orderDelivery = $this->createMock(OrderDelivery::class);
        $orderDelivery->expects(self::once())->method('save')->with(100, $row);

        $this->observer($row, $validator, $orderDelivery)->execute($this->event());
    }

    public function testAStaleDateIsDroppedAndLogged(): void
    {
        $row = DeliveryRow::normalize(['delivery_date' => '2026-12-01', 'slot_code' => 'am', 'courier_note' => 'Ring']);
        $kept = DeliveryRow::normalize(['courier_note' => 'Ring']);
        $validator = $this->createStub(DeliveryOptionsValidator::class);
        $validator->method('withoutStaleDate')->willReturn($kept);
        $orderDelivery = $this->createMock(OrderDelivery::class);
        $orderDelivery->expects(self::once())->method('save')->with(100, $kept);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('info');

        $this->observer($row, $validator, $orderDelivery, $logger)->execute($this->event());
    }

    public function testNothingIsWrittenWhenOnlyAStaleDateWasStored(): void
    {
        $validator = $this->createStub(DeliveryOptionsValidator::class);
        $validator->method('withoutStaleDate')->willReturn(DeliveryRow::normalize([]));
        $orderDelivery = $this->createMock(OrderDelivery::class);
        $orderDelivery->expects(self::never())->method('save');

        $this->observer(DeliveryRow::normalize(['delivery_date' => '2026-12-01']), $validator, $orderDelivery)
            ->execute($this->event());
    }

    public function testAQuoteWithoutARowWritesNothing(): void
    {
        $orderDelivery = $this->createMock(OrderDelivery::class);
        $orderDelivery->expects(self::never())->method('save');

        $this->observer(null, $this->createStub(DeliveryOptionsValidator::class), $orderDelivery)->execute($this->event());
    }

    public function testAnOrderPlacedWithANonDeliveryMethodGetsNoRow(): void
    {
        $validator = $this->createStub(DeliveryOptionsValidator::class);
        $validator->method('withoutStaleDate')->willReturnArgument(0);
        $orderDelivery = $this->createMock(OrderDelivery::class);
        $orderDelivery->expects(self::never())->method('save');
        $row = DeliveryRow::normalize(['courier_note' => 'Ring', 'leave_safe' => 1]);

        $this->observer($row, $validator, $orderDelivery)->execute($this->event('instore_pickup'));
        $this->observer($row, $validator, $orderDelivery)->execute($this->event(''));
    }

    public function testAFailureNeverReachesTheOrder(): void
    {
        $validator = $this->createStub(DeliveryOptionsValidator::class);
        $validator->method('withoutStaleDate')->willReturnArgument(0);
        $orderDelivery = $this->createStub(OrderDelivery::class);
        $orderDelivery->method('save')->willThrowException(new \RuntimeException('lock wait timeout'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        $this->observer(DeliveryRow::normalize(['courier_note' => 'Ring']), $validator, $orderDelivery, $logger)
            ->execute($this->event());
    }

    /**
     * @param array<string, mixed>|null $row
     */
    private function observer(
        ?array $row,
        DeliveryOptionsValidator $validator,
        OrderDelivery $orderDelivery,
        ?LoggerInterface $logger = null
    ): CopyToOrder {
        $quoteDelivery = $this->createStub(QuoteDelivery::class);
        $quoteDelivery->method('load')->willReturn($row);
        return new CopyToOrder($quoteDelivery, $orderDelivery, $validator, $logger ?? $this->createStub(LoggerInterface::class));
    }

    private function event(string $shippingMethod = 'flatrate_flatrate'): Observer
    {
        $order = $this->createStub(Order::class);
        $order->method('getEntityId')->willReturn(100);
        $order->method('getStoreId')->willReturn(1);
        $order->method('getShippingMethod')->willReturn($shippingMethod);
        $quote = $this->createStub(CartInterface::class);
        $quote->method('getId')->willReturn(42);
        return new Observer(['event' => new Event(['order' => $order, 'quote' => $quote])]);
    }
}
