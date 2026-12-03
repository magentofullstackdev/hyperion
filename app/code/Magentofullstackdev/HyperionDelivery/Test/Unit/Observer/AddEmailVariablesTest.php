<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Observer;

use Magento\Framework\DataObject;
use Magento\Framework\Event;
use Magento\Framework\Event\Observer;
use Magento\Framework\View\Element\Template;
use Magento\Framework\View\LayoutInterface;
use Magento\Sales\Model\Order;
use Magento\Store\Model\App\Emulation;
use Magentofullstackdev\HyperionDelivery\Model\Config;
use Magentofullstackdev\HyperionDelivery\Model\DateFormatter;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryOptionsValidator;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryRow;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\OrderDelivery;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\QuoteDelivery;
use Magentofullstackdev\HyperionDelivery\Observer\AddEmailVariables;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class AddEmailVariablesTest extends TestCase
{
    public function testTheOrderRowBecomesEmailVariables(): void
    {
        $block = $this->createMock(Template::class);
        $block->method('setTemplate')->willReturnSelf();
        $block->expects(self::exactly(2))->method('setData')->willReturnSelf();
        $block->method('toHtml')->willReturn('<table>delivery</table>');
        $emulation = $this->createMock(Emulation::class);
        $emulation->expects(self::once())->method('startEnvironmentEmulation')->with(1, 'frontend', true);
        $emulation->expects(self::once())->method('stopEnvironmentEmulation');
        $transport = new DataObject(['order' => $this->order()]);

        $this->observer(orderRow: [
            'delivery_date' => '2026-12-10', 'slot_label' => '9:00 to 12:00', 'courier_note' => 'Ring twice', 'leave_safe' => 1,
        ], block: $block, emulation: $emulation)->execute($this->event($transport));

        self::assertSame([
            'Thursday 10 December', '9:00 to 12:00', 'Ring twice', true, '<table>delivery</table>',
        ], [
            $transport->getData('hyperion_delivery_date'),
            $transport->getData('hyperion_delivery_slot'),
            $transport->getData('hyperion_courier_note'),
            $transport->getData('hyperion_leave_safe'),
            $transport->getData('hyperion_delivery_html'),
        ]);
    }

    public function testAnOrderWithoutPreferencesGetsEmptyVariables(): void
    {
        $transport = new DataObject(['order' => $this->order()]);

        $this->observer()->execute($this->event($transport));

        self::assertSame('', $transport->getData('hyperion_delivery_html'));
        self::assertSame('', $transport->getData('hyperion_delivery_date'));
        self::assertFalse($transport->getData('hyperion_leave_safe'));
    }

    public function testTheQuoteRowServesAnEmailSentBeforeTheOrderRowExists(): void
    {
        $validator = $this->createMock(DeliveryOptionsValidator::class);
        $validator->expects(self::once())->method('withoutStaleDate')
            ->with(DeliveryRow::normalize(['delivery_date' => '2026-12-01', 'courier_note' => 'Gate 4']), 'flatrate_flatrate', 1)
            ->willReturn(DeliveryRow::normalize(['courier_note' => 'Gate 4']));
        $transport = new DataObject(['order' => $this->order()]);

        $this->observer(quoteRow: ['delivery_date' => '2026-12-01', 'courier_note' => 'Gate 4'], validator: $validator)
            ->execute($this->event($transport));

        self::assertSame(['', 'Gate 4'], [$transport->getData('hyperion_delivery_date'), $transport->getData('hyperion_courier_note')]);
    }

    public function testAFailureIsLoggedAndTheEmailGoesOn(): void
    {
        $orderDelivery = $this->createStub(OrderDelivery::class);
        $orderDelivery->method('load')->willThrowException(new \RuntimeException('gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $transport = new DataObject(['order' => $this->order()]);

        $this->observer(orderDelivery: $orderDelivery, logger: $logger)->execute($this->event($transport));

        self::assertSame('', $transport->getData('hyperion_delivery_html'));
    }

    /**
     * @param array<string, mixed>|null $orderRow
     * @param array<string, mixed>|null $quoteRow
     */
    private function observer(
        ?array $orderRow = null,
        ?array $quoteRow = null,
        ?Template $block = null,
        ?DeliveryOptionsValidator $validator = null,
        ?OrderDelivery $orderDelivery = null,
        ?LoggerInterface $logger = null,
        ?Emulation $emulation = null
    ): AddEmailVariables {
        if ($orderDelivery === null) {
            $orderDelivery = $this->createStub(OrderDelivery::class);
            $orderDelivery->method('load')->willReturn($orderRow === null ? null : DeliveryRow::normalize($orderRow));
        }
        $quoteDelivery = $this->createStub(QuoteDelivery::class);
        $quoteDelivery->method('load')->willReturn($quoteRow === null ? null : DeliveryRow::normalize($quoteRow));
        $formatter = $this->createStub(DateFormatter::class);
        $formatter->method('format')->willReturn('Thursday 10 December');
        $config = $this->createStub(Config::class);
        $config->method('getLocale')->willReturn('en_GB');
        if ($block === null) {
            $block = $this->createStub(Template::class);
            $block->method('setTemplate')->willReturnSelf();
            $block->method('setData')->willReturnSelf();
            $block->method('toHtml')->willReturn('<table></table>');
        }
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('createBlock')->willReturn($block);

        return new AddEmailVariables(
            $orderDelivery,
            $quoteDelivery,
            $validator ?? $this->createStub(DeliveryOptionsValidator::class),
            $formatter,
            $config,
            $layout,
            $emulation ?? $this->createStub(Emulation::class),
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }

    private function order(): Order
    {
        $order = $this->createStub(Order::class);
        $order->method('getEntityId')->willReturn(100);
        $order->method('getQuoteId')->willReturn(42);
        $order->method('getStoreId')->willReturn(1);
        $order->method('getShippingMethod')->willReturn('flatrate_flatrate');
        return $order;
    }

    private function event(DataObject $transport): Observer
    {
        return new Observer(['event' => new Event(['transportObject' => $transport, 'transport' => $transport])]);
    }
}
