<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\ViewModel;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\Locale\ResolverInterface;
use Magento\Framework\Registry;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Framework\View\Element\Template;
use Magento\Framework\View\LayoutInterface;
use Magento\Sales\Api\Data\OrderInterface;
use Magentofullstackdev\HyperionDelivery\Model\DateFormatter;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\OrderDelivery as OrderDeliveryResource;
use Psr\Log\LoggerInterface;

/**
 * The delivery preferences of an order for the order pages (storefront
 * order view and print page, the success page line, the admin order view).
 *
 * The theme prints the module's partial through
 * `$viewModels->optional(OrderDelivery::class)?->getHtml($order)`, which is
 * silent when the module is absent. Every value is plain text: templates
 * escape it. Nothing is printed for an order without preferences.
 *
 * @api
 */
class OrderDelivery implements ArgumentInterface
{
    public const TEMPLATE = 'Magentofullstackdev_HyperionDelivery::order/delivery.phtml';

    /**
     * @param OrderDeliveryResource $orderDelivery
     * @param DateFormatter $dateFormatter
     * @param ResolverInterface $localeResolver
     * @param Registry $registry
     * @param LayoutInterface $layout
     * @param LoggerInterface $logger
     * @param CheckoutSession $checkoutSession injected as its proxy (etc/di.xml): only the success page reads it
     */
    public function __construct(
        private readonly OrderDeliveryResource $orderDelivery,
        private readonly DateFormatter $dateFormatter,
        private readonly ResolverInterface $localeResolver,
        private readonly Registry $registry,
        private readonly LayoutInterface $layout,
        private readonly LoggerInterface $logger,
        private readonly CheckoutSession $checkoutSession
    ) {
    }

    /**
     * The order of the page (storefront and admin order views), null elsewhere.
     *
     * @internal
     * @return OrderInterface|null
     */
    public function getCurrentOrder(): ?OrderInterface
    {
        $order = $this->registry->registry('current_order');
        return $order instanceof OrderInterface ? $order : null;
    }

    /**
     * The labeled values of the order's preferences, empty when it has none.
     *
     * @param OrderInterface $order
     * @param string|null $locale for the date; null: the locale of the current area (admin user, store view)
     * @return array<int, array{label: string, value: string}>
     */
    public function getLines(OrderInterface $order, ?string $locale = null): array
    {
        try {
            $row = $this->orderDelivery->load((int) $order->getEntityId());
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion delivery: the delivery preferences of an order could not be read', [
                'order_id' => (int) $order->getEntityId(),
                'exception' => $e,
            ]);
            return [];
        }
        if ($row === null) {
            return [];
        }
        return self::linesOf($row, $this->dateFormatter, $locale ?? $this->localeResolver->getLocale());
    }

    /**
     * The storefront partial for an order, an empty string when it has no preferences.
     *
     * @param OrderInterface $order
     * @param string $template
     * @return string
     */
    public function getHtml(OrderInterface $order, string $template = self::TEMPLATE): string
    {
        $lines = $this->getLines($order);
        if ($lines === []) {
            return '';
        }
        try {
            $block = $this->layout->createBlock(Template::class);
            if (!$block instanceof Template) {
                return '';
            }
            return $block->setTemplate($template)->setData('delivery_lines', $lines)->toHtml();
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion delivery: the delivery preferences of an order could not be rendered', [
                'exception' => $e,
            ]);
            return '';
        }
    }

    /**
     * One line for the success page ("Requested delivery: Thursday 14 November, 9:00 to 12:00"),
     * empty when the order has no requested date.
     *
     * @param OrderInterface $order
     * @return string
     */
    public function getSummaryLine(OrderInterface $order): string
    {
        try {
            $row = $this->orderDelivery->load((int) $order->getEntityId());
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion delivery: the delivery preferences of an order could not be read', [
                'exception' => $e,
            ]);
            return '';
        }
        if ($row === null) {
            return '';
        }
        return self::summaryOf($row, $this->dateFormatter, $this->localeResolver->getLocale());
    }

    /**
     * The summary line of the order the checkout just placed (success page),
     * empty without such an order or when it has no requested date.
     *
     * @return string
     */
    public function getLastOrderSummaryLine(): string
    {
        try {
            $order = $this->checkoutSession->getLastRealOrder();
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion delivery: the last order could not be read', ['exception' => $e]);
            return '';
        }
        return $order->getEntityId() ? $this->getSummaryLine($order) : '';
    }

    /**
     * The requested day and slot of a delivery row as one sentence ("Requested delivery: Thursday
     * 14 November, 9:00 to 12:00"), empty without a date. Shared by the success page and the order email.
     *
     * @internal
     * @param array{delivery_date: string|null, slot_label: string|null} $row
     * @param DateFormatter $dateFormatter
     * @param string $locale for the date
     * @return string
     */
    public static function summaryOf(array $row, DateFormatter $dateFormatter, string $locale): string
    {
        if ($row['delivery_date'] === null) {
            return '';
        }
        $text = $dateFormatter->format($row['delivery_date'], $locale);
        if ($row['slot_label'] !== null) {
            $text .= ', ' . $row['slot_label'];
        }
        return (string) __('Requested delivery: %1', $text);
    }

    /**
     * The labeled values of a delivery row.
     *
     * @internal
     * @param array{delivery_date: string|null, slot_label: string|null, courier_note: string|null,
     *     leave_safe: int} $row
     * @param DateFormatter $dateFormatter
     * @param string $locale
     * @return array<int, array{label: string, value: string}>
     */
    public static function linesOf(array $row, DateFormatter $dateFormatter, string $locale): array
    {
        $lines = [];
        if ($row['delivery_date'] !== null) {
            $lines[] = [
                'label' => (string) __('Delivery date'),
                'value' => $dateFormatter->format($row['delivery_date'], $locale),
            ];
        }
        if ($row['slot_label'] !== null) {
            $lines[] = ['label' => (string) __('Time slot'), 'value' => $row['slot_label']];
        }
        if ($row['courier_note'] !== null) {
            $lines[] = ['label' => (string) __('Note for the courier'), 'value' => $row['courier_note']];
        }
        if ($row['leave_safe'] === 1) {
            $lines[] = ['label' => (string) __('Leave in a safe place'), 'value' => (string) __('Yes')];
        }
        return $lines;
    }
}
