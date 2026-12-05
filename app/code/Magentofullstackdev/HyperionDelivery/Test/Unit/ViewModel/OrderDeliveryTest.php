<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\ViewModel;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\Locale\ResolverInterface;
use Magento\Framework\Registry;
use Magento\Framework\View\Element\Template;
use Magento\Framework\View\LayoutInterface;
use Magento\Sales\Api\Data\OrderInterface;
use Magento\Sales\Model\Order;
use Magentofullstackdev\HyperionDelivery\Model\DateFormatter;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryRow;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\OrderDelivery as OrderDeliveryResource;
use Magentofullstackdev\HyperionDelivery\ViewModel\OrderDelivery;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class OrderDeliveryTest extends TestCase
{
    public function testTheLinesLabelEveryStoredPreference(): void
    {
        $lines = $this->viewModel([
            'delivery_date' => '2026-12-10', 'slot_label' => '9:00 to 12:00', 'courier_note' => 'Ring', 'leave_safe' => 1,
        ])->getLines($this->order());

        self::assertSame([
            ['label' => 'Delivery date', 'value' => 'Thursday 10 December'],
            ['label' => 'Time slot', 'value' => '9:00 to 12:00'],
            ['label' => 'Note for the courier', 'value' => 'Ring'],
            ['label' => 'Leave in a safe place', 'value' => 'Yes'],
        ], $lines);
    }

    public function testAnOrderWithoutPreferencesRendersNothing(): void
    {
        $layout = $this->createMock(LayoutInterface::class);
        $layout->expects(self::never())->method('createBlock');

        self::assertSame('', $this->viewModel(null, $layout)->getHtml($this->order()));
        self::assertSame('', $this->viewModel(null)->getSummaryLine($this->order()));
    }

    public function testThePartialIsRenderedWithTheLines(): void
    {
        $block = $this->createMock(Template::class);
        $block->expects(self::once())->method('setTemplate')
            ->with('Magentofullstackdev_HyperionDelivery::order/delivery.phtml')->willReturnSelf();
        $block->expects(self::once())->method('setData')
            ->with('delivery_lines', self::callback(static fn ($lines): bool => is_array($lines)))
            ->willReturnSelf();
        $block->method('toHtml')->willReturn('<section></section>');
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('createBlock')->willReturn($block);

        self::assertSame('<section></section>', $this->viewModel(['courier_note' => 'Ring'], $layout)->getHtml($this->order()));
    }

    public function testTheSuccessPageLineNamesTheDateAndTheSlot(): void
    {
        self::assertSame(
            'Requested delivery: Thursday 10 December, 9:00 to 12:00',
            $this->viewModel(['delivery_date' => '2026-12-10', 'slot_label' => '9:00 to 12:00'])->getSummaryLine($this->order())
        );
        self::assertSame('', $this->viewModel(['courier_note' => 'Ring'])->getSummaryLine($this->order()));
    }

    public function testTheSummarySentenceFormatsTheDateInTheGivenLocale(): void
    {
        $formatter = $this->createStub(DateFormatter::class);
        $formatter->method('format')->willReturnCallback(
            static fn (string $date, string $locale): string => $date . ' in ' . $locale
        );

        self::assertSame(
            'Requested delivery: 2026-12-10 in it_IT',
            OrderDelivery::summaryOf(DeliveryRow::normalize(['delivery_date' => '2026-12-10']), $formatter, 'it_IT')
        );
        self::assertSame(
            '',
            OrderDelivery::summaryOf(DeliveryRow::normalize(['slot_label' => '9:00 to 12:00']), $formatter, 'it_IT')
        );
    }

    public function testAReadFailureIsLoggedAndShowsNothing(): void
    {
        $resource = $this->createStub(OrderDeliveryResource::class);
        $resource->method('load')->willThrowException(new \RuntimeException('gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        $viewModel = new OrderDelivery(
            $resource,
            $this->createStub(DateFormatter::class),
            $this->createStub(ResolverInterface::class),
            $this->createStub(Registry::class),
            $this->createStub(LayoutInterface::class),
            $logger,
            $this->createStub(CheckoutSession::class)
        );

        self::assertSame([], $viewModel->getLines($this->order()));
    }

    public function testTheSuccessPageLineIsTheSummaryOfTheLastOrderOfTheCheckout(): void
    {
        $lastOrder = $this->createStub(Order::class);
        $lastOrder->method('getEntityId')->willReturn(100);
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getLastRealOrder')->willReturn($lastOrder);

        self::assertSame(
            'Requested delivery: Thursday 10 December, 9:00 to 12:00',
            $this->viewModel(['delivery_date' => '2026-12-10', 'slot_label' => '9:00 to 12:00'], null, $session)
                ->getLastOrderSummaryLine()
        );
        self::assertSame(
            '',
            $this->viewModel(['courier_note' => 'Ring'], null, $session)->getLastOrderSummaryLine()
        );
    }

    public function testNoSuccessPageLineWithoutALastOrder(): void
    {
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getLastRealOrder')->willReturn($this->createStub(Order::class));
        $resource = $this->createMock(OrderDeliveryResource::class);
        $resource->expects(self::never())->method('load');

        $viewModel = new OrderDelivery(
            $resource,
            $this->createStub(DateFormatter::class),
            $this->createStub(ResolverInterface::class),
            $this->createStub(Registry::class),
            $this->createStub(LayoutInterface::class),
            $this->createStub(LoggerInterface::class),
            $session
        );

        self::assertSame('', $viewModel->getLastOrderSummaryLine());
    }

    public function testAFailingCheckoutSessionIsLoggedAndShowsNoSuccessPageLine(): void
    {
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getLastRealOrder')->willThrowException(new \RuntimeException('session storage unavailable'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')
            ->with(self::stringContains('last order'), self::arrayHasKey('exception'));

        self::assertSame(
            '',
            $this->viewModel(['delivery_date' => '2026-12-10'], null, $session, $logger)->getLastOrderSummaryLine()
        );
    }

    /**
     * @param array<string, mixed>|null $row
     */
    private function viewModel(
        ?array $row,
        ?LayoutInterface $layout = null,
        ?CheckoutSession $checkoutSession = null,
        ?LoggerInterface $logger = null
    ): OrderDelivery {
        $resource = $this->createStub(OrderDeliveryResource::class);
        $resource->method('load')->willReturn($row === null ? null : DeliveryRow::normalize($row));
        $formatter = $this->createStub(DateFormatter::class);
        $formatter->method('format')->willReturn('Thursday 10 December');
        $locale = $this->createStub(ResolverInterface::class);
        $locale->method('getLocale')->willReturn('en_GB');
        return new OrderDelivery(
            $resource,
            $formatter,
            $locale,
            $this->createStub(Registry::class),
            $layout ?? $this->createStub(LayoutInterface::class),
            $logger ?? $this->createStub(LoggerInterface::class),
            $checkoutSession ?? $this->createStub(CheckoutSession::class)
        );
    }

    private function order(): OrderInterface
    {
        $order = $this->createStub(OrderInterface::class);
        $order->method('getEntityId')->willReturn(100);
        return $order;
    }
}
