<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\ViewModel;

use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\Product\Type as ProductType;
use Magento\Framework\Registry;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCatalog\ViewModel\Stock;
use Magentofullstackdev\HyperionDelivery\Model\Calendar;
use Magentofullstackdev\HyperionDelivery\Model\Clock;
use Magentofullstackdev\HyperionDelivery\Model\Config;
use Psr\Log\LoggerInterface;

/**
 * The delivery estimate of the product page (`<hyperion-delivery-estimate>`).
 *
 * The page is shared by every visitor and edge cached, so the server prints
 * only what is true at any time: the calendar rules (`data-estimate`, the
 * browser computes the dates in the store time zone), the phrases
 * (`data-l10n`) and a static sentence. Nothing depends on the session.
 *
 * @internal Serves the data of `<hyperion-delivery-estimate>`.
 */
class DeliveryEstimate implements ArgumentInterface
{
    public const HANDLING_DAYS_ATTRIBUTE = 'hyperion_handling_days';
    public const PAYLOAD_VERSION = 1;

    /**
     * @param Config $config
     * @param Calendar $calendar
     * @param Clock $clock
     * @param Stock $stock
     * @param StoreManagerInterface $storeManager
     * @param Registry $registry
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly Config $config,
        private readonly Calendar $calendar,
        private readonly Clock $clock,
        private readonly Stock $stock,
        private readonly StoreManagerInterface $storeManager,
        private readonly Registry $registry,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The product of the page, null outside a product page.
     *
     * @return Product|null
     */
    public function getCurrentProduct(): ?Product
    {
        $product = $this->registry->registry('current_product');
        return $product instanceof Product ? $product : null;
    }

    /**
     * The `data-estimate` payload, null when no estimate is shown: the
     * setting is off, the product is virtual, downloadable, not saleable or
     * out of stock, or anything fails (logged).
     *
     * Keys: `v` (payload version), the calendar rules of `Calendar::getRules()`
     * (`tz`, `cutoff`, `handling`, `dispatch`, `deliver`, `holidays`, `min`,
     * `max`), `backorderExtra`, `state` (`in_stock`, `backorder` or
     * `preorder`), `countdown`, `locale` and, for a preorder with a date,
     * `from` (`YYYY-MM-DD`).
     * `handling` is the product's handling days (its attribute, else the
     * store's) and already includes the back order extra days when `state`
     * is `backorder`. `backorderExtra` is the store's back order extra days
     * in every state, so the script can add them for a configurable variant
     * on back order while the page is printed for its parent.
     *
     * @param Product $product
     * @return array<string, mixed>|null
     */
    public function getConfig(Product $product): ?array
    {
        try {
            $storeId = (int) $this->storeManager->getStore()->getId();
            if (!$this->config->isEstimateEnabled($storeId)
                || $product->getIsVirtual()
                || in_array($product->getTypeId(), [ProductType::TYPE_VIRTUAL, 'downloadable'], true)
                || !$product->isSaleable()
            ) {
                return null;
            }
            $availability = $this->stock->getAvailability($product);
            $state = $availability['state'];
            if ($state === Stock::STATE_OUT_OF_STOCK) {
                return null;
            }
            $rules = $this->calendar->getRules($this->clock->now(), $storeId);
            $handling = $product->getData(self::HANDLING_DAYS_ATTRIBUTE);
            if (is_numeric($handling) && (int) $handling >= 0) {
                $rules['handling'] = min(Config::DAYS_MAX, (int) $handling);
            }
            $backorderExtra = $this->config->getBackorderExtraDays($storeId);
            $payloadState = 'in_stock';
            if ($state === Stock::STATE_BACKORDER) {
                $payloadState = 'backorder';
                $rules['handling'] += $backorderExtra;
            } elseif ($state === Stock::STATE_PREORDER) {
                $payloadState = 'preorder';
            }
            $payload = ['v' => self::PAYLOAD_VERSION] + $rules + [
                'backorderExtra' => $backorderExtra,
                'state' => $payloadState,
                'countdown' => $this->config->isCountdownShown($storeId),
                'locale' => str_replace('_', '-', $this->config->getLocale($storeId)),
            ];
            $from = $availability['date'] ?? null;
            if ($payloadState === 'preorder' && is_string($from) && Calendar::civil(substr($from, 0, 10)) !== null) {
                $payload['from'] = substr($from, 0, 10);
            }
            return $payload;
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion delivery: the delivery estimate could not be built', [
                'product_id' => (int) $product->getId(),
                'exception' => $e,
            ]);
            return null;
        }
    }

    /**
     * The `data-l10n` phrases the script fills (`%1`, `%2`, `%3` stay placeholders).
     *
     * @return array<string, string>
     */
    public function getPhrases(): array
    {
        return [
            'single' => (string) __('Order within %1 for delivery on %2'),
            'range' => (string) __('Order within %1 for delivery between %2 and %3'),
            'laterSingle' => (string) __('Order now for delivery on %1'),
            'laterRange' => (string) __('Order now for delivery between %1 and %2'),
            'hm' => (string) __('%1 h %2 min'),
            'm' => (string) __('%1 min'),
        ];
    }

    /**
     * The sentence printed before the script runs: true at any time of any
     * day, so it names no date and no "today". A backorder adds its extra
     * handling days to both numbers.
     *
     * @param array<string, mixed> $payload
     * @return string
     */
    public function getStaticSentence(array $payload): string
    {
        $min = (int) ($payload['min'] ?? 0);
        $max = (int) ($payload['max'] ?? 0);
        if (($payload['state'] ?? '') === 'backorder') {
            $extra = $this->config->getBackorderExtraDays((int) $this->storeManager->getStore()->getId());
            $min += $extra;
            $max += $extra;
        }
        if ($min === $max) {
            return $min === 1
                ? (string) __('Delivery in 1 working day after dispatch')
                : (string) __('Delivery in %1 working days after dispatch', $min);
        }
        return (string) __('Delivery in %1 to %2 working days after dispatch', $min, $max);
    }
}
