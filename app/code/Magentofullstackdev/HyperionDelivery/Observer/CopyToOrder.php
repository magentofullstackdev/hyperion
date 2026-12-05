<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Observer;

use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;
use Magento\Quote\Api\Data\CartInterface;
use Magento\Sales\Model\Order;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryOptionsValidator;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryRow;
use Magentofullstackdev\HyperionDelivery\Model\MethodMatcher;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\OrderDelivery;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\QuoteDelivery;
use Psr\Log\LoggerInterface;

/**
 * Copies the quote's delivery preferences to the order just placed
 * (`sales_model_service_quote_submit_success`: the first event of the
 * submission where the order has its id).
 *
 * A date that can no longer be chosen (the quote sat past it) is dropped
 * with its slot and logged at info level; the order never fails for it.
 * An order placed with a method that is not a delivery to an address
 * (in-store pickup, a virtual order) gets no row. Never throws.
 */
class CopyToOrder implements ObserverInterface
{
    /**
     * @param QuoteDelivery $quoteDelivery
     * @param OrderDelivery $orderDelivery
     * @param DeliveryOptionsValidator $validator
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly QuoteDelivery $quoteDelivery,
        private readonly OrderDelivery $orderDelivery,
        private readonly DeliveryOptionsValidator $validator,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Copy the row.
     *
     * @param Observer $observer
     * @return void
     */
    public function execute(Observer $observer)
    {
        try {
            $order = $observer->getEvent()->getData('order');
            $quote = $observer->getEvent()->getData('quote');
            if (!$order instanceof Order || !$quote instanceof CartInterface) {
                return;
            }
            $orderId = (int) $order->getEntityId();
            $method = (string) $order->getShippingMethod();
            if ($orderId <= 0 || !MethodMatcher::isDelivery($method)) {
                return;
            }
            $row = $this->quoteDelivery->load((int) $quote->getId());
            if ($row === null) {
                return;
            }
            $storeId = (int) $order->getStoreId();
            $kept = $this->validator->withoutStaleDate($row, $method, $storeId);
            if ($kept['delivery_date'] !== $row['delivery_date']) {
                $this->logger->info('Hyperion delivery: a delivery date no longer available was not copied', [
                    'order_id' => $orderId,
                    'date' => $row['delivery_date'],
                ]);
            }
            if (!DeliveryRow::isEmpty($kept)) {
                $this->orderDelivery->save($orderId, $kept);
            }
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion delivery: the delivery preferences were not copied to the order', [
                'exception' => $e,
            ]);
        }
    }
}
