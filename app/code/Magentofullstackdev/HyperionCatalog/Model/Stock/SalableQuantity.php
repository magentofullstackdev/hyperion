<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Model\Stock;

use Magento\Catalog\Model\Product;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\ObjectManagerInterface;
use Magento\Store\Model\StoreManagerInterface;
use Psr\Log\LoggerInterface;

/**
 * The salable quantity and the stock settings of a product as Multi-Source
 * Inventory (MSI) knows them for the stock of the current website.
 *
 * The legacy `StockStateInterface::getStockQty()` returns the quantity of the
 * legacy stock item: MSI plugs nothing into it, so the reservations of open
 * orders never reach it. MSI's `GetProductSalableQtyInterface` returns the
 * index quantity plus the reservations minus the out-of-stock threshold
 * (not clamped, it can be negative, and 0 for an item that is not salable).
 *
 * MSI is optional: its services are resolved by name behind
 * `Module\Manager::isEnabled()`, and every method answers null when MSI is
 * off or the service fails (a composite type, a SKU not assigned to the
 * stock), so the caller falls back to the legacy stock item. The stock id is
 * constant per website and resolved once per request; quantities and
 * settings are kept per SKU for the request.
 *
 * @internal Templates read stock from ViewModel\Stock.
 */
class SalableQuantity implements ResetAfterRequestInterface
{
    private const SALES_MODULES = ['Magento_InventorySalesApi', 'Magento_InventorySales'];
    private const CONFIGURATION_MODULES = ['Magento_InventoryConfigurationApi', 'Magento_InventoryConfiguration'];

    private const STOCK_RESOLVER = 'Magento\InventorySalesApi\Api\StockResolverInterface';
    private const SALABLE_QTY = 'Magento\InventorySalesApi\Api\GetProductSalableQtyInterface';
    private const ITEM_CONFIGURATION = 'Magento\InventoryConfigurationApi\Api\GetStockItemConfigurationInterface';

    /** The sales channel type of a website (`SalesChannelInterface::TYPE_WEBSITE`). */
    private const CHANNEL_WEBSITE = 'website';

    /** @var array<string, int|false> stock id per website code, false when it cannot be resolved */
    private array $stockIds = [];

    /** @var array<string, float|null> salable quantity per stock id and SKU */
    private array $quantities = [];

    /** @var array<string, array{manage_stock: bool, backorders: int, min_qty: float}|null> */
    private array $settings = [];

    private ?bool $salesEnabled = null;
    private ?bool $configurationEnabled = null;

    /**
     * @param ModuleManager $moduleManager
     * @param ObjectManagerInterface $objectManager
     * @param StoreManagerInterface $storeManager
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ModuleManager $moduleManager,
        private readonly ObjectManagerInterface $objectManager,
        private readonly StoreManagerInterface $storeManager,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The salable quantity of a product on the stock of the current website,
     * as MSI computes it (the out-of-stock threshold already subtracted); null
     * when MSI is off or cannot answer for this product.
     *
     * @param Product $product
     * @return float|null
     */
    public function get(Product $product): ?float
    {
        $sku = (string) $product->getSku();
        if ($sku === '' || !$this->isSalesEnabled()) {
            return null;
        }
        $stockId = $this->getStockId();
        if ($stockId === null) {
            return null;
        }
        $key = $stockId . "\n" . $sku;
        if (!array_key_exists($key, $this->quantities)) {
            try {
                $this->quantities[$key] = (float) $this->objectManager->get(self::SALABLE_QTY)->execute($sku, $stockId);
            } catch (\Throwable $e) {
                $this->logger->warning(
                    'HyperionCatalog SalableQuantity: no salable quantity for ' . $sku . ' -- ' . $e->getMessage()
                );
                $this->quantities[$key] = null;
            }
        }

        return $this->quantities[$key];
    }

    /**
     * Manage stock, the backorders mode (0 no, 1 allowed, 2 allowed with a
     * customer notice) and the out-of-stock threshold of a product for the
     * stock of the current website, from MSI's stock item configuration; null
     * when MSI is off or cannot answer for this product.
     *
     * @param Product $product
     * @return array{manage_stock: bool, backorders: int, min_qty: float}|null
     */
    public function getSettings(Product $product): ?array
    {
        $sku = (string) $product->getSku();
        if ($sku === '' || !$this->isSalesEnabled() || !$this->isConfigurationEnabled()) {
            return null;
        }
        $stockId = $this->getStockId();
        if ($stockId === null) {
            return null;
        }
        $key = $stockId . "\n" . $sku;
        if (!array_key_exists($key, $this->settings)) {
            try {
                $configuration = $this->objectManager->get(self::ITEM_CONFIGURATION)->execute($sku, $stockId);
                $this->settings[$key] = [
                    'manage_stock' => (bool) $configuration->isManageStock(),
                    'backorders' => (int) $configuration->getBackorders(),
                    'min_qty' => (float) $configuration->getMinQty(),
                ];
            } catch (\Throwable $e) {
                $this->logger->warning(
                    'HyperionCatalog SalableQuantity: no stock settings for ' . $sku . ' -- ' . $e->getMessage()
                );
                $this->settings[$key] = null;
            }
        }

        return $this->settings[$key];
    }

    /**
     * Forgets the stock ids, quantities and settings read in this request.
     *
     * @return void
     */
    public function _resetState(): void
    {
        $this->stockIds = [];
        $this->quantities = [];
        $this->settings = [];
        $this->salesEnabled = null;
        $this->configurationEnabled = null;
    }

    /**
     * The stock id of the current website, null when it cannot be resolved.
     *
     * @return int|null
     */
    private function getStockId(): ?int
    {
        try {
            $code = (string) $this->storeManager->getWebsite()->getCode();
        } catch (\Throwable $e) {
            $this->logger->warning('HyperionCatalog SalableQuantity: no current website -- ' . $e->getMessage());

            return null;
        }
        if (!array_key_exists($code, $this->stockIds)) {
            try {
                $this->stockIds[$code] = (int) $this->objectManager->get(self::STOCK_RESOLVER)
                    ->execute(self::CHANNEL_WEBSITE, $code)
                    ->getStockId();
            } catch (\Throwable $e) {
                $this->logger->warning(
                    'HyperionCatalog SalableQuantity: no stock for website ' . $code . ' -- ' . $e->getMessage()
                );
                $this->stockIds[$code] = false;
            }
        }
        $stockId = $this->stockIds[$code];

        return $stockId === false || $stockId <= 0 ? null : $stockId;
    }

    /**
     * @return bool
     */
    private function isSalesEnabled(): bool
    {
        return $this->salesEnabled ??= $this->modulesEnabled(self::SALES_MODULES)
            && interface_exists(self::STOCK_RESOLVER)
            && interface_exists(self::SALABLE_QTY);
    }

    /**
     * @return bool
     */
    private function isConfigurationEnabled(): bool
    {
        return $this->configurationEnabled ??= $this->modulesEnabled(self::CONFIGURATION_MODULES)
            && interface_exists(self::ITEM_CONFIGURATION);
    }

    /**
     * @param string[] $modules
     * @return bool
     */
    private function modulesEnabled(array $modules): bool
    {
        foreach ($modules as $module) {
            if (!$this->moduleManager->isEnabled($module)) {
                return false;
            }
        }

        return true;
    }
}
