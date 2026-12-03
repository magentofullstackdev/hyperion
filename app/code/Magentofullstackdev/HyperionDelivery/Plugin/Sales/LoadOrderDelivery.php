<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Plugin\Sales;

use Magento\Sales\Api\Data\OrderExtensionFactory;
use Magento\Sales\Api\Data\OrderInterface;
use Magento\Sales\Api\Data\OrderSearchResultInterface;
use Magento\Sales\Api\OrderRepositoryInterface;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryOptionsFactory;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\OrderDelivery;
use Psr\Log\LoggerInterface;

/**
 * Puts `extension_attributes.hyperion_delivery` on the orders of the order
 * repository (REST, integrations): one query for one order, one for a page
 * of orders. An order without preferences gets none. A failure is logged
 * and leaves the orders as they are.
 */
class LoadOrderDelivery
{
    /**
     * @param OrderDelivery $orderDelivery
     * @param DeliveryOptionsFactory $optionsFactory
     * @param OrderExtensionFactory $extensionFactory
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly OrderDelivery $orderDelivery,
        private readonly DeliveryOptionsFactory $optionsFactory,
        private readonly OrderExtensionFactory $extensionFactory,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Attach the preferences of one order.
     *
     * @param OrderRepositoryInterface $subject
     * @param mixed $result
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterGet(OrderRepositoryInterface $subject, $result)
    {
        if ($result instanceof OrderInterface) {
            $this->attach([$result]);
        }
        return $result;
    }

    /**
     * Attach the preferences of a page of orders.
     *
     * @param OrderRepositoryInterface $subject
     * @param mixed $result
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterGetList(OrderRepositoryInterface $subject, $result)
    {
        if ($result instanceof OrderSearchResultInterface) {
            $this->attach($result->getItems());
        }
        return $result;
    }

    /**
     * One query for the orders, then one object per order that has a row.
     *
     * @param array<mixed> $orders
     * @return void
     */
    private function attach(array $orders): void
    {
        try {
            $byId = [];
            foreach ($orders as $order) {
                if ($order instanceof OrderInterface && (int) $order->getEntityId() > 0) {
                    $byId[(int) $order->getEntityId()][] = $order;
                }
            }
            if ($byId === []) {
                return;
            }
            foreach ($this->orderDelivery->loadMany(array_keys($byId)) as $orderId => $row) {
                foreach ($byId[$orderId] ?? [] as $order) {
                    $extension = $order->getExtensionAttributes() ?? $this->extensionFactory->create();
                    $extension->setHyperionDelivery($this->optionsFactory->create($row));
                    $order->setExtensionAttributes($extension);
                }
            }
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion delivery: the delivery preferences were not loaded on the orders', [
                'exception' => $e,
            ]);
        }
    }
}
