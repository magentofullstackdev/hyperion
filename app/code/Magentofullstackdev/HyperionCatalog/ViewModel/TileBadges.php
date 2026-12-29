<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\ViewModel;

use Magento\Catalog\Model\Product;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\Stdlib\DateTime\TimezoneInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Store\Model\ScopeInterface;
use Psr\Log\LoggerInterface;

/**
 * The badges a product tile prints on its image (data only; the classes
 * live in the template): "New" inside the product's `news_from_date` /
 * `news_to_date` window, "Sale" with the discount percent, "Only N left"
 * for a simple product within the stock threshold. The kinds a store shows
 * come from `hyperion/catalog/tile_badges`; at most MAX_BADGES are returned,
 * in the order new, sale, low stock.
 *
 * Prices follow the price info of the product, so they vary with the same
 * HTTP context as the tile (customer group, currency). Dates are evaluated at
 * render time: a cached listing block may keep a badge up to its cache
 * lifetime past the end of the window.
 *
 * @api
 */
class TileBadges implements ArgumentInterface, ResetAfterRequestInterface
{
    public const TYPE_NEW = 'new';
    public const TYPE_SALE = 'sale';
    public const TYPE_LOW_STOCK = 'low_stock';

    /** @internal A tuning value: it may change in a minor release. */
    public const MAX_BADGES = 2;

    public const XML_PATH_TILE_BADGES = 'hyperion/catalog/tile_badges';
    /** The kinds shown while the store has saved no value. */
    public const DEFAULT_TYPES = [self::TYPE_NEW, self::TYPE_SALE];

    /** Product types whose final and regular price compare as a discount. */
    private const SIMPLE_PRICE_TYPES = ['simple', 'virtual', 'downloadable'];
    private const CONFIGURABLE = 'configurable';

    /** @var string[]|null the store's badge kinds, read once per request */
    private ?array $enabledTypes = null;

    public function __construct(
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly TimezoneInterface $localeDate,
        private readonly Stock $stock,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Forgets the badge kinds read for the previous request's store.
     *
     * @return void
     */
    public function _resetState(): void
    {
        $this->enabledTypes = null;
    }

    /**
     * @return array<int, array{type: 'new'|'sale'|'low_stock', label: string}>
     */
    public function getBadges(Product $product): array
    {
        $badges = [];
        try {
            $types = $this->getEnabledTypes();
            if (in_array(self::TYPE_NEW, $types, true) && $this->isNew($product)) {
                $badges[] = ['type' => self::TYPE_NEW, 'label' => (string) __('New')];
            }
            if (in_array(self::TYPE_SALE, $types, true)) {
                $percent = $this->getDiscountPercent($product);
                if ($percent > 0) {
                    $badges[] = ['type' => self::TYPE_SALE, 'label' => (string) __('-%1%', $percent)];
                }
            }
            if (count($badges) < self::MAX_BADGES && in_array(self::TYPE_LOW_STOCK, $types, true)) {
                $label = $this->getLowStockLabel($product);
                if ($label !== '') {
                    $badges[] = ['type' => self::TYPE_LOW_STOCK, 'label' => $label];
                }
            }
        } catch (\Throwable $e) {
            $this->logger->error('Magentofullstackdev\Catalog TileBadges: badges failed -- ' . $e->getMessage());
        }

        return $badges;
    }

    /**
     * Inside the "Set Product as New" window, in the store's time zone: at
     * least one of the two dates is set, the start (when set) is today or
     * earlier, the end (when set) is today or later. The same rule as core's
     * new products widget.
     */
    private function isNew(Product $product): bool
    {
        $from = $this->toDay($product->getData('news_from_date'));
        $to = $this->toDay($product->getData('news_to_date'));
        if ($from === '' && $to === '') {
            return false;
        }
        $today = $this->localeDate->scopeDate($product->getStoreId())->format('Y-m-d');

        return ($from === '' || $from <= $today) && ($to === '' || $to >= $today);
    }

    /**
     * The discount of the tile's price in whole percent (rounded half up), 0
     * when there is none: the final price against the regular price for a
     * simple, virtual or downloadable product, the minimal final price
     * against the minimal regular price for a configurable one. Other types
     * (bundle, grouped) have no single pair to compare and show no badge.
     */
    private function getDiscountPercent(Product $product): int
    {
        $typeId = (string) $product->getTypeId();
        if (!in_array($typeId, self::SIMPLE_PRICE_TYPES, true) && $typeId !== self::CONFIGURABLE) {
            return 0;
        }
        $priceInfo = $product->getPriceInfo();
        $finalPrice = $priceInfo->getPrice('final_price');
        $regularPrice = $priceInfo->getPrice('regular_price');
        if ($typeId === self::CONFIGURABLE) {
            $final = method_exists($finalPrice, 'getMinimalPrice') ? $finalPrice->getMinimalPrice()->getValue() : null;
            $regular = method_exists($regularPrice, 'getMinRegularAmount')
                ? $regularPrice->getMinRegularAmount()->getValue()
                : null;
        } else {
            $final = $finalPrice->getAmount()->getValue();
            $regular = $regularPrice->getAmount()->getValue();
        }
        $final = (float) $final;
        $regular = (float) $regular;
        if ($regular <= 0 || $final <= 0 || $final >= $regular) {
            return 0;
        }

        return (int) round(($regular - $final) / $regular * 100, 0, PHP_ROUND_HALF_UP);
    }

    /**
     * "Only N left" for a simple product the stock rule of the product page
     * flags (Stock::isLowStockVisible()), '' otherwise. Composite products
     * are skipped without a stock read.
     */
    private function getLowStockLabel(Product $product): string
    {
        if (!in_array((string) $product->getTypeId(), self::SIMPLE_PRICE_TYPES, true)
            || !$this->stock->isLowStockVisible($product)
        ) {
            return '';
        }
        $left = rtrim(rtrim(number_format($this->stock->getStockQtyLeft($product), 2, '.', ''), '0'), '.');

        return (string) __('Only %1 left', $left);
    }

    /**
     * @return string[]
     */
    private function getEnabledTypes(): array
    {
        if ($this->enabledTypes === null) {
            $value = $this->scopeConfig->getValue(self::XML_PATH_TILE_BADGES, ScopeInterface::SCOPE_STORE);
            $this->enabledTypes = $value === null
                ? self::DEFAULT_TYPES
                : array_values(array_filter(array_map('trim', explode(',', (string) $value))));
        }

        return $this->enabledTypes;
    }

    /**
     * The `Y-m-d` part of a stored date, '' when it holds none.
     */
    private function toDay(mixed $value): string
    {
        $value = is_scalar($value) ? trim((string) $value) : '';

        return preg_match('/^\d{4}-\d{2}-\d{2}/', $value) === 1 ? substr($value, 0, 10) : '';
    }
}
