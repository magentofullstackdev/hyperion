<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Plugin\Sales;

use Magento\Framework\ObjectManagerInterface;
use Magento\Sales\Api\Data\OrderExtension;
use Magento\Sales\Api\Data\OrderExtensionFactory;
use Magento\Sales\Api\Data\OrderInterface;
use Magento\Sales\Api\Data\OrderSearchResultInterface;
use Magento\Sales\Api\OrderRepositoryInterface;
use Magentofullstackdev\HyperionDelivery\Api\Data\DeliveryOptionsInterface;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryOptions;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryOptionsFactory;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryRow;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\OrderDelivery;
use Magentofullstackdev\HyperionDelivery\Plugin\Sales\LoadOrderDelivery;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class LoadOrderDeliveryTest extends TestCase
{
    public function testGetAttachesThePreferencesOfTheOrder(): void
    {
        $orderDelivery = $this->createMock(OrderDelivery::class);
        $orderDelivery->expects(self::once())->method('loadMany')->with([7])->willReturn([
            7 => DeliveryRow::normalize([
                'delivery_date' => '2026-12-07', 'slot_code' => 'am', 'slot_label' => 'Morning',
                'courier_note' => 'Ring twice', 'leave_safe' => 1,
            ]),
        ]);
        $extension = $this->extension();
        $order = $this->order(7, $extension);

        $result = $this->plugin($orderDelivery)->afterGet($this->createStub(OrderRepositoryInterface::class), $order);

        self::assertSame($order, $result);
        $options = $extension->getHyperionDelivery();
        self::assertInstanceOf(DeliveryOptionsInterface::class, $options);
        self::assertSame(
            ['2026-12-07', 'am', 'Morning', 'Ring twice', true],
            [$options->getDeliveryDate(), $options->getSlotCode(), $options->getSlotLabel(), $options->getCourierNote(), $options->getLeaveSafe()]
        );
    }

    public function testGetListReadsThePageOfOrdersInOneQuery(): void
    {
        $orderDelivery = $this->createMock(OrderDelivery::class);
        $orderDelivery->expects(self::once())->method('loadMany')->with([7, 8, 9])
            ->willReturn([8 => DeliveryRow::normalize(['courier_note' => 'Back door'])]);
        $withRow = $this->extension();
        $withoutRow = $this->extension();
        $orders = [$this->order(7, $withoutRow), $this->order(8, $withRow), $this->order(9, null)];
        $page = $this->createStub(OrderSearchResultInterface::class);
        $page->method('getItems')->willReturn($orders);

        $this->plugin($orderDelivery)->afterGetList($this->createStub(OrderRepositoryInterface::class), $page);

        self::assertSame('Back door', $withRow->getHyperionDelivery()?->getCourierNote());
        self::assertNull($withoutRow->getHyperionDelivery());
    }

    public function testAnOrderWithoutExtensionAttributesGetsNewOnes(): void
    {
        $orderDelivery = $this->createStub(OrderDelivery::class);
        $orderDelivery->method('loadMany')->willReturn([7 => DeliveryRow::normalize(['leave_safe' => 1])]);
        $created = $this->extension();
        $factory = $this->createStub(OrderExtensionFactory::class);
        $factory->method('create')->willReturn($created);
        $order = $this->createMock(OrderInterface::class);
        $order->method('getEntityId')->willReturn(7);
        $order->method('getExtensionAttributes')->willReturn(null);
        $order->expects(self::once())->method('setExtensionAttributes')->with($created);

        $this->plugin($orderDelivery, $factory)->afterGet($this->createStub(OrderRepositoryInterface::class), $order);

        self::assertTrue($created->getHyperionDelivery()?->getLeaveSafe());
    }

    public function testAReadFailureIsLoggedAndTheOrderReturned(): void
    {
        $orderDelivery = $this->createStub(OrderDelivery::class);
        $orderDelivery->method('loadMany')->willThrowException(new \RuntimeException('gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $order = $this->order(7, $this->extension());

        self::assertSame($order, $this->plugin($orderDelivery, null, $logger)
            ->afterGet($this->createStub(OrderRepositoryInterface::class), $order));
    }

    private function plugin(
        OrderDelivery $orderDelivery,
        ?OrderExtensionFactory $extensionFactory = null,
        ?LoggerInterface $logger = null
    ): LoadOrderDelivery {
        $objectManager = $this->createStub(ObjectManagerInterface::class);
        $objectManager->method('create')->willReturnCallback(static fn () => new DeliveryOptions());
        $optionsFactory = new DeliveryOptionsFactory($objectManager);
        return new LoadOrderDelivery(
            $orderDelivery,
            $optionsFactory,
            $extensionFactory ?? $this->createStub(OrderExtensionFactory::class),
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }

    private function order(int $id, ?OrderExtension $extension): OrderInterface
    {
        $order = $this->createStub(OrderInterface::class);
        $order->method('getEntityId')->willReturn($id);
        $order->method('getExtensionAttributes')->willReturn($extension);
        return $order;
    }

    /**
     * The order extension with the attribute this module declares. The double
     * keeps its own value, so it works with or without the compiled extension class.
     */
    private function extension(): OrderExtension
    {
        return new class () extends OrderExtension {
            private ?DeliveryOptionsInterface $delivery = null;

            public function __construct()
            {
            }

            /**
             * @return DeliveryOptionsInterface|null
             */
            public function getHyperionDelivery()
            {
                return $this->delivery;
            }

            /**
             * @param DeliveryOptionsInterface $hyperionDelivery
             * @return $this
             */
            public function setHyperionDelivery($hyperionDelivery)
            {
                $this->delivery = $hyperionDelivery;
                return $this;
            }
        };
    }
}
