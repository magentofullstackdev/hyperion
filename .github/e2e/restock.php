<?php
// SPDX-License-Identifier: MIT
// Tops up the sample products that earlier end-to-end runs sold out. Runs inside php-fpm as www-data:
//   php /tmp/hyperion-restock.php /var/www/html [--min=100] [--target=500] [--dry-run]
//
// Candidates are the simple, virtual and downloadable SKUs that were ordered on this install at least once
// (sales_order_item): a product that sample data or a fixture keeps out of stock on purpose was never
// ordered and is left alone. A candidate whose salable quantity (source quantity plus open reservations,
// through MSI when it is installed) is below --min gets its quantity raised through the stock registry so
// that the salable quantity becomes --target, is set "in stock" and is reindexed. Prints one JSON line:
//   {"checked":N,"restocked":N,"items":[{"sku":..,"salable_before":..,"qty_after":..}],"skipped":[..]}
declare(strict_types=1);
$root = $argv[1] ?? '/var/www/html';
$opt = static function (string $name, float $default) use ($argv): float {
    foreach ($argv as $arg) {
        if (str_starts_with($arg, "--$name=")) {
            return (float) substr($arg, strlen($name) + 3);
        }
    }
    return $default;
};
$min = $opt('min', 100.0);
$target = $opt('target', 500.0);
$dryRun = in_array('--dry-run', $argv, true);

require $root . '/app/bootstrap.php';
$bootstrap = \Magento\Framework\App\Bootstrap::create($root, $_SERVER);
$om = $bootstrap->getObjectManager();
$om->get(\Magento\Framework\App\State::class)->setAreaCode('adminhtml');
$resource = $om->get(\Magento\Framework\App\ResourceConnection::class);
$db = $resource->getConnection();
$registry = $om->get(\Magento\CatalogInventory\Api\StockRegistryInterface::class);

$skus = $db->fetchCol(
    $db->select()->distinct()
        ->from(['i' => $resource->getTableName('sales_order_item')], ['sku'])
        ->join(['p' => $resource->getTableName('catalog_product_entity')], 'p.sku = i.sku', [])
        ->where('p.type_id IN (?)', ['simple', 'virtual', 'downloadable'])
);

// Salable quantity through MSI when it is there (string names: the module is optional on an install).
$salable = null;
$salableApi = 'Magento\InventorySalesApi\Api\GetProductSalableQtyInterface';
$resolverApi = 'Magento\InventorySalesApi\Api\StockResolverInterface';
if (interface_exists($salableApi) && interface_exists($resolverApi)) {
    try {
        $websiteCode = $om->get(\Magento\Store\Model\StoreManagerInterface::class)->getDefaultStoreView()->getWebsite()->getCode();
        $stockId = (int) $om->get($resolverApi)->execute('website', $websiteCode)->getStockId();
        $api = $om->get($salableApi);
        $salable = static fn (string $sku): float => (float) $api->execute($sku, $stockId);
    } catch (\Throwable $e) {
        fwrite(STDERR, 'MSI salable quantity not available, using the stock item quantity: ' . $e->getMessage() . "\n");
    }
}

$items = [];
$skipped = [];
foreach ($skus as $sku) {
    $sku = (string) $sku;
    try {
        $item = $registry->getStockItemBySku($sku);
        if (!$item->getProductId() || !$item->getManageStock()) {
            continue;
        }
        $qty = (float) $item->getQty();
        $before = $salable ? $salable($sku) : $qty;
        if ($before >= $min && $item->getIsInStock()) {
            continue;
        }
        $after = $qty + max(0.0, $target - $before);
        if (!$dryRun) {
            $item->setQty($after);
            $item->setIsInStock(true);
            $registry->updateStockItemBySku($sku, $item);
            $om->get(\Magento\CatalogInventory\Model\Indexer\Stock\Processor::class)->reindexRow((int) $item->getProductId(), true);
        }
        $items[] = ['sku' => $sku, 'salable_before' => $before, 'qty_after' => $after];
    } catch (\Throwable $e) {
        $skipped[] = ['sku' => $sku, 'reason' => $e->getMessage()];
    }
}
echo json_encode(['checked' => count($skus), 'restocked' => count($items), 'dry_run' => $dryRun, 'items' => $items, 'skipped' => $skipped]) . "\n";
