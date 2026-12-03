<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Observer;

use Magento\Framework\App\Area;
use Magento\Framework\DataObject;
use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;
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
use Magentofullstackdev\HyperionDelivery\ViewModel\OrderDelivery as OrderDeliveryViewModel;
use Psr\Log\LoggerInterface;

/**
 * Adds the delivery preferences to the variables of the order and shipment
 * emails (`email_order_set_template_vars_before`,
 * `email_shipment_set_template_vars_before`): `hyperion_delivery_date`
 * (formatted in the locale of the order's store view),
 * `hyperion_delivery_slot`, `hyperion_courier_note`, `hyperion_leave_safe`
 * and `hyperion_delivery_html` (`templates/email/delivery.phtml`, an empty
 * string when there is nothing). Core's templates print none of them.
 *
 * The order confirmation can be sent in the same request that places the
 * order, before the order row is written: the quote's row is read then,
 * without a date that can no longer be chosen (the copy drops it the same
 * way). Never throws.
 */
class AddEmailVariables implements ObserverInterface
{
    public const TEMPLATE = 'Magentofullstackdev_HyperionDelivery::email/delivery.phtml';

    /**
     * @param OrderDelivery $orderDelivery
     * @param QuoteDelivery $quoteDelivery
     * @param DeliveryOptionsValidator $validator
     * @param DateFormatter $dateFormatter
     * @param Config $config
     * @param LayoutInterface $layout
     * @param Emulation $appEmulation
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly OrderDelivery $orderDelivery,
        private readonly QuoteDelivery $quoteDelivery,
        private readonly DeliveryOptionsValidator $validator,
        private readonly DateFormatter $dateFormatter,
        private readonly Config $config,
        private readonly LayoutInterface $layout,
        private readonly Emulation $appEmulation,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Add the variables.
     *
     * @param Observer $observer
     * @return void
     */
    public function execute(Observer $observer)
    {
        try {
            $transport = $observer->getEvent()->getData('transportObject');
            if (!$transport instanceof DataObject) {
                return;
            }
            $transport->addData([
                'hyperion_delivery_date' => '',
                'hyperion_delivery_slot' => '',
                'hyperion_courier_note' => '',
                'hyperion_leave_safe' => false,
                'hyperion_delivery_html' => '',
            ]);
            $order = $transport->getData('order');
            if (!$order instanceof Order) {
                return;
            }
            $row = $this->row($order);
            if ($row === null || DeliveryRow::isEmpty($row)) {
                return;
            }
            $storeId = (int) $order->getStoreId();
            $locale = $this->config->getLocale($storeId);
            $transport->addData([
                'hyperion_delivery_date' => $row['delivery_date'] === null
                    ? ''
                    : $this->dateFormatter->format($row['delivery_date'], $locale),
                'hyperion_delivery_slot' => (string) $row['slot_label'],
                'hyperion_courier_note' => (string) $row['courier_note'],
                'hyperion_leave_safe' => $row['leave_safe'] === 1,
                'hyperion_delivery_html' => $this->html($row, $locale, $storeId),
            ]);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion delivery: the delivery preferences were not added to an email', [
                'exception' => $e,
            ]);
        }
    }

    /**
     * The order's row, else the quote's row without a stale date.
     *
     * @param Order $order
     * @return array{delivery_date: string|null, slot_code: string|null, slot_label: string|null,
     *     courier_note: string|null, leave_safe: int}|null
     */
    private function row(Order $order): ?array
    {
        $row = $this->orderDelivery->load((int) $order->getEntityId());
        if ($row !== null) {
            return $row;
        }
        $quoteRow = $this->quoteDelivery->load((int) $order->getQuoteId());
        if ($quoteRow === null) {
            return null;
        }
        return $this->validator->withoutStaleDate(
            $quoteRow,
            (string) $order->getShippingMethod(),
            (int) $order->getStoreId()
        );
    }

    /**
     * The email partial, an empty string when it cannot be rendered.
     *
     * Rendered in the order's store view (its translations and storefront
     * templates), whatever the area and store of the request that sends the
     * email: an admin shipment, a REST order, the asynchronous sending.
     *
     * @param array{delivery_date: string|null, slot_code: string|null, slot_label: string|null,
     *     courier_note: string|null, leave_safe: int} $row
     * @param string $locale
     * @param int $storeId
     * @return string
     */
    private function html(array $row, string $locale, int $storeId): string
    {
        $this->appEmulation->startEnvironmentEmulation($storeId, Area::AREA_FRONTEND, true);
        try {
            $lines = OrderDeliveryViewModel::linesOf($row, $this->dateFormatter, $locale);
            if ($lines === []) {
                return '';
            }
            $block = $this->layout->createBlock(Template::class);
            if (!$block instanceof Template) {
                return '';
            }
            return $block->setData('area', Area::AREA_FRONTEND)
                ->setTemplate(self::TEMPLATE)
                ->setData('delivery_lines', $lines)
                ->toHtml();
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion delivery: the delivery email partial could not be rendered', [
                'exception' => $e,
            ]);
            return '';
        } finally {
            $this->appEmulation->stopEnvironmentEmulation();
        }
    }
}
