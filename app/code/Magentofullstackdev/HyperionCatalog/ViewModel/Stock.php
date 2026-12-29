<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\ViewModel;

use Magento\Catalog\Model\Product;
use Magento\CatalogInventory\Api\Data\StockItemInterface;
use Magento\CatalogInventory\Api\StockRegistryInterface;
use Magento\CatalogInventory\Api\StockStateInterface;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Stdlib\DateTime\TimezoneInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCatalog\Model\Stock\SalableQuantity;
use Psr\Log\LoggerInterface;

/**
 * Stock notices, availability states and quantity rules of a product page.
 *
 * Mirrors core's Stockqty block ("Only N left" under
 * `cataloginventory/options/stock_threshold_qty`), the quantity increments
 * block ("%1 is available to buy in increments of %2") and the quantity
 * validators core attaches to the qty input (min / max sale qty, increment,
 * decimal quantities), which all live in containers the theme does not
 * render.
 *
 * Quantities left come from MSI's salable quantity when MSI is enabled
 * (Model\Stock\SalableQuantity: index quantity plus the reservations of open
 * orders, minus the out-of-stock threshold), otherwise from the legacy stock
 * item. The legacy `StockStateInterface::getStockQty()` is only the fallback:
 * MSI does not plug into it, so it never sees the reservations.
 *
 * Nothing here reads the session: the product page is block and edge cached.
 *
 * @api
 */
class Stock implements ArgumentInterface
{
    public const XML_PATH_STOCK_THRESHOLD_QTY = 'cataloginventory/options/stock_threshold_qty';
    public const XML_PATH_DISPLAY_STOCK_STATUS = 'cataloginventory/options/display_product_stock_status';
    public const XML_PATH_SHOW_BACKORDER_NOTICE = 'hyperion/catalog/show_backorder_notice';

    /** The product attribute of a preorder: the first day the product ships (date, global scope). */
    public const AVAILABLE_FROM_ATTRIBUTE = 'hyperion_available_from';

    public const STATE_IN_STOCK = 'in_stock';
    public const STATE_LOW = 'low';
    public const STATE_BACKORDER = 'backorder';
    public const STATE_PREORDER = 'preorder';
    public const STATE_OUT_OF_STOCK = 'out_of_stock';

    /** Core's backorders modes (`StockItemInterface::BACKORDERS_*`). */
    public const BACKORDERS_NO = 0;
    public const BACKORDERS_YES_NONOTIFY = 1;
    public const BACKORDERS_YES_NOTIFY = 2;

    /** The smallest quantity a decimal product accepts when it sets no minimum (as the cart does). */
    private const DECIMAL_QTY_MIN = 0.0001;

    private const ISO_DATE = '/^(\d{4}-\d{2}-\d{2})/';

    /**
     * @param StockRegistryInterface $stockRegistry
     * @param StockStateInterface $stockState
     * @param ScopeConfigInterface $scopeConfig
     * @param StoreManagerInterface $storeManager
     * @param LoggerInterface $logger
     * @param SalableQuantity $salableQuantity
     * @param TimezoneInterface $timezone
     */
    public function __construct(
        private readonly StockRegistryInterface $stockRegistry,
        private readonly StockStateInterface $stockState,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly StoreManagerInterface $storeManager,
        private readonly LoggerInterface $logger,
        private readonly SalableQuantity $salableQuantity,
        private readonly TimezoneInterface $timezone
    ) {
    }

    /**
     * Whether the product page shows the stock availability ("Display Products Availability in Stock
     * on Storefront"), like core's stock status block.
     *
     * @return bool
     */
    public function isStockStatusDisplayed(): bool
    {
        return $this->scopeConfig->isSetFlag(self::XML_PATH_DISPLAY_STOCK_STATUS, ScopeInterface::SCOPE_STORE);
    }

    /**
     * @return float
     */
    public function getThresholdQty(): float
    {
        return (float) $this->scopeConfig->getValue(self::XML_PATH_STOCK_THRESHOLD_QTY, ScopeInterface::SCOPE_STORE);
    }

    /**
     * The availability state of a product for the shopper, in this order:
     *
     * - `out_of_stock`: the product is not saleable (the stock index);
     * - `preorder`: saleable and `hyperion_available_from` is after today in
     *   the store time zone (`date` is that day, `YYYY-MM-DD`);
     * - composite types (configurable, bundle, grouped) and products that do
     *   not manage stock are `in_stock` from here on: their own stock item
     *   holds no quantity;
     * - `backorder`: backorders are allowed (mode 1 or 2) and nothing is left
     *   on hand (the salable quantity plus the out-of-stock threshold, the
     *   quantity core's backorder notice compares, at or below 0);
     * - `low`: a stock threshold is configured and what is left is above 0
     *   and within it (`qty_left`);
     * - `in_stock` otherwise, also when reservations used up the salable
     *   quantity while the index still says in stock (the page still offers
     *   the product; no "Only 0 left").
     *
     * The quantity is read only when it can change the answer (a threshold is
     * set or backorders are allowed); `qty_left` is 0.0 when it was not read.
     * `backorders` carries the mode for getAvailabilityText(). Never throws:
     * a failure is logged and gives `in_stock` or `out_of_stock` from
     * `isSaleable()`.
     *
     * @param Product $product
     * @return array{state: string, qty_left: float, date: ?string, backorders: int}
     */
    public function getAvailability(Product $product): array
    {
        try {
            return $this->resolveAvailability($product);
        } catch (\Throwable $e) {
            $this->logger->error('Stock::getAvailability -- ' . $e->getMessage());
            try {
                $saleable = (bool) $product->isSaleable();
            } catch (\Throwable $inner) {
                $this->logger->error('Stock::getAvailability saleable check -- ' . $inner->getMessage());
                $saleable = false;
            }

            return $this->availability($saleable ? self::STATE_IN_STOCK : self::STATE_OUT_OF_STOCK);
        }
    }

    /**
     * The sentence the shopper reads for an availability array of
     * getAvailability(), '' when there is none: "Only %1 left" for `low`,
     * "Available on backorder" for `backorder` (mode 2 always, mode 1 only
     * when `hyperion/catalog/show_backorder_notice` is on; a missing mode
     * counts as 1), "Preorder: available from %1" for `preorder` with the
     * date in the store locale. Other states, and an array without the data
     * a state needs, give ''.
     *
     * @param array<string, mixed> $availability
     * @return string
     */
    public function getAvailabilityText(array $availability): string
    {
        try {
            switch ((string) ($availability['state'] ?? '')) {
                case self::STATE_LOW:
                    $left = (float) ($availability['qty_left'] ?? 0.0);

                    return $left > 0 ? (string) __('Only %1 left', self::formatQty($left)) : '';
                case self::STATE_BACKORDER:
                    $mode = (int) ($availability['backorders'] ?? self::BACKORDERS_YES_NONOTIFY);
                    $shown = $mode === self::BACKORDERS_YES_NOTIFY
                        || $this->scopeConfig->isSetFlag(self::XML_PATH_SHOW_BACKORDER_NOTICE, ScopeInterface::SCOPE_STORE);

                    return $shown ? (string) __('Available on backorder') : '';
                case self::STATE_PREORDER:
                    $date = (string) ($availability['date'] ?? '');
                    if (preg_match(self::ISO_DATE, $date, $match) !== 1) {
                        return '';
                    }

                    return (string) __('Preorder: available from %1', $this->formatDay($match[1]));
                default:
                    return '';
            }
        } catch (\Throwable $e) {
            $this->logger->error('Stock::getAvailabilityText -- ' . $e->getMessage());

            return '';
        }
    }

    /**
     * Units left for the shopper: MSI's salable quantity when MSI answers
     * (the out-of-stock threshold is already subtracted there), otherwise the
     * legacy stock quantity minus the threshold; for a product that allows
     * backorders, the quantity on hand (the threshold added back, as core's
     * backorder notice computes it). Never below 0.
     *
     * @param Product $product
     * @return float
     */
    public function getStockQtyLeft(Product $product): float
    {
        try {
            return max(0.0, $this->getQuantityLeft($product, $this->getStockSettings($product)));
        } catch (\Throwable $e) {
            $this->logger->error('Stock::getStockQtyLeft -- ' . $e->getMessage());

            return 0.0;
        }
    }

    /**
     * Whether "Only N left" applies: a threshold is set and the availability
     * state is `low` (a simple type that is saleable, manages stock and has
     * more than 0 and at most the threshold left).
     *
     * @param Product $product
     * @return bool
     */
    public function isLowStockVisible(Product $product): bool
    {
        if ($this->getThresholdQty() <= 0) {
            return false;
        }

        return $this->getAvailability($product)['state'] === self::STATE_LOW;
    }

    /**
     * The increment the product must be bought in, 0 when increments are
     * off. A whole-unit product keeps increments above 1 only (1 is the
     * browser's own step); a decimal product keeps any increment above 0.
     *
     * @param Product $product
     * @return float
     */
    public function getQtyIncrements(Product $product): float
    {
        $item = $this->getStockItem($product);
        if (!$item || !$item->getEnableQtyIncrements()) {
            return 0.0;
        }
        $increment = (float) $item->getQtyIncrements();
        if ($item->getIsQtyDecimal()) {
            return $increment > 0 ? $increment : 0.0;
        }

        return $increment > 1 ? $increment : 0.0;
    }

    /**
     * The minimum sale quantity: at least 1 and whole for a whole-unit
     * product; for a decimal product the configured minimum, or the smallest
     * decimal quantity when none is set.
     *
     * @param Product $product
     * @return float
     */
    public function getMinSaleQty(Product $product): float
    {
        $item = $this->getStockItem($product);
        if (!$item) {
            return 1.0;
        }
        $min = (float) $item->getMinSaleQty();
        if ($item->getIsQtyDecimal()) {
            return $min > 0 ? $min : self::DECIMAL_QTY_MIN;
        }

        return max(1.0, ceil($min));
    }

    /**
     * @param Product $product
     * @return float 0 when unlimited
     */
    public function getMaxSaleQty(Product $product): float
    {
        $item = $this->getStockItem($product);

        return $item ? (float) $item->getMaxSaleQty() : 0.0;
    }

    /**
     * `min`, `max`, `step`, `value` and `decimal` for the quantity input:
     * `step` is the increment (getQtyIncrements()) or 0.0 when none applies,
     * the minimum is raised to the first multiple of the increment, the
     * default value is the minimum (one unit for a decimal product that sets
     * neither a minimum nor an increment), `decimal` says the product is sold
     * in decimal quantities.
     *
     * @param Product $product
     * @return array{min: float, max: float, step: float, value: float, decimal: bool}
     */
    public function getQtyInputAttributes(Product $product): array
    {
        try {
            $item = $this->getStockItem($product);
            $decimal = $item !== null && (bool) $item->getIsQtyDecimal();
            $step = $this->getQtyIncrements($product);
            $min = $this->getMinSaleQty($product);
            if ($step > 0) {
                // The browser counts steps from `min`: keep it on the increment grid.
                $min = round(max(1.0, ceil(round($min / $step, 4))) * $step, 4);
            }
            $value = $min;
            if ($item !== null && $decimal && $step <= 0 && (float) $item->getMinSaleQty() <= 0) {
                $value = 1.0;
            }
            $max = $this->getMaxSaleQty($product);
            if ($max > 0 && $max < $min) {
                $max = $min;
            }
            if ($max > 0 && $value > $max) {
                $value = $min;
            }

            return ['min' => $min, 'max' => $max, 'step' => $step, 'value' => $value, 'decimal' => $decimal];
        } catch (\Throwable $e) {
            $this->logger->error('Stock::getQtyInputAttributes -- ' . $e->getMessage());

            return ['min' => 1.0, 'max' => 0.0, 'step' => 0.0, 'value' => 1.0, 'decimal' => false];
        }
    }

    /**
     * @param Product $product
     * @return array{state: string, qty_left: float, date: ?string, backorders: int}
     */
    private function resolveAvailability(Product $product): array
    {
        if (!$product->isSaleable()) {
            return $this->availability(self::STATE_OUT_OF_STOCK);
        }
        $date = $this->getAvailableFromDate($product);
        if ($date !== null) {
            return $this->availability(self::STATE_PREORDER, 0.0, $date);
        }
        if ($product->getTypeInstance()->isComposite($product)) {
            return $this->availability(self::STATE_IN_STOCK);
        }
        $settings = $this->getStockSettings($product);
        if (!$settings['manage_stock']) {
            return $this->availability(self::STATE_IN_STOCK);
        }
        $backorders = in_array($settings['backorders'], [self::BACKORDERS_YES_NONOTIFY, self::BACKORDERS_YES_NOTIFY], true)
            ? $settings['backorders']
            : self::BACKORDERS_NO;
        $threshold = $this->getThresholdQty();
        if ($backorders === self::BACKORDERS_NO && $threshold <= 0) {
            return $this->availability(self::STATE_IN_STOCK);
        }
        $left = $this->getQuantityLeft($product, $settings);
        if ($backorders !== self::BACKORDERS_NO && $left <= 0) {
            return $this->availability(self::STATE_BACKORDER, 0.0, null, $backorders);
        }
        if ($threshold > 0 && $left > 0 && $left <= $threshold) {
            return $this->availability(self::STATE_LOW, $left, null, $backorders);
        }

        return $this->availability(self::STATE_IN_STOCK, max(0.0, $left), null, $backorders);
    }

    /**
     * @param string $state
     * @param float $left
     * @param string|null $date
     * @param int $backorders
     * @return array{state: string, qty_left: float, date: ?string, backorders: int}
     */
    private function availability(
        string $state,
        float $left = 0.0,
        ?string $date = null,
        int $backorders = self::BACKORDERS_NO
    ): array {
        return ['state' => $state, 'qty_left' => $left, 'date' => $date, 'backorders' => $backorders];
    }

    /**
     * Manage stock, backorders mode and out-of-stock threshold: from MSI when
     * it answers, otherwise from the legacy stock item; a stock item that
     * cannot be read counts as managed, without backorders or threshold.
     *
     * @param Product $product
     * @return array{manage_stock: bool, backorders: int, min_qty: float}
     */
    private function getStockSettings(Product $product): array
    {
        $settings = $this->salableQuantity->getSettings($product);
        if ($settings !== null) {
            return $settings;
        }
        $item = $this->getStockItem($product);

        return [
            'manage_stock' => $item === null || (bool) $item->getManageStock(),
            'backorders' => $item === null ? self::BACKORDERS_NO : (int) $item->getBackorders(),
            'min_qty' => $item === null ? 0.0 : (float) $item->getMinQty(),
        ];
    }

    /**
     * What is left, not clamped: the salable quantity (MSI, or the legacy
     * quantity minus the threshold), with the threshold added back for a
     * product that allows backorders (the quantity on hand).
     *
     * @param Product $product
     * @param array{manage_stock: bool, backorders: int, min_qty: float} $settings
     * @return float
     */
    private function getQuantityLeft(Product $product, array $settings): float
    {
        $salable = $this->salableQuantity->get($product);
        if ($salable === null) {
            $salable = (float) $this->stockState->getStockQty((int) $product->getId(), $this->getWebsiteId())
                - $settings['min_qty'];
        }

        return $settings['backorders'] !== self::BACKORDERS_NO ? $salable + $settings['min_qty'] : $salable;
    }

    /**
     * `hyperion_available_from` as `YYYY-MM-DD` when it is after today in the
     * store time zone, null otherwise.
     *
     * @param Product $product
     * @return string|null
     */
    private function getAvailableFromDate(Product $product): ?string
    {
        $value = $product->getData(self::AVAILABLE_FROM_ATTRIBUTE);
        if (!is_string($value) || preg_match(self::ISO_DATE, $value, $match) !== 1) {
            return null;
        }
        $today = $this->timezone->scopeDate()->format('Y-m-d');

        return $match[1] > $today ? $match[1] : null;
    }

    /**
     * A calendar day in the store locale. The day is formatted in UTC from
     * UTC midnight, so no time zone moves it to the day before.
     *
     * @param string $day YYYY-MM-DD
     * @return string
     */
    private function formatDay(string $day): string
    {
        return (string) $this->timezone->formatDateTime(
            new \DateTime($day, new \DateTimeZone('UTC')),
            \IntlDateFormatter::LONG,
            \IntlDateFormatter::NONE,
            null,
            'UTC'
        );
    }

    /**
     * A quantity without trailing zeros, at most two decimals ("3", "2.5").
     *
     * @param float $qty
     * @return string
     */
    private static function formatQty(float $qty): string
    {
        return rtrim(rtrim(number_format($qty, 2, '.', ''), '0'), '.');
    }

    /**
     * @param Product $product
     * @return StockItemInterface|null
     */
    private function getStockItem(Product $product): ?StockItemInterface
    {
        try {
            return $this->stockRegistry->getStockItem((int) $product->getId(), $this->getWebsiteId());
        } catch (\Throwable $e) {
            $this->logger->error('Stock::getStockItem -- ' . $e->getMessage());

            return null;
        }
    }

    /**
     * @return int
     */
    private function getWebsiteId(): int
    {
        return (int) $this->storeManager->getStore()->getWebsiteId();
    }
}
