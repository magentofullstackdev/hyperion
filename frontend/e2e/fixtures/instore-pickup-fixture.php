<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// WARNING: this fixture rebinds the stock of the default website. While it is applied the website sells from the
// stock `hyp_pickup_stock` (the Default Source plus two pickup locations), so the products of the other scripts
// stay salable, but no other script may run at the same time, and `--remove` must follow every `--apply`
// (e2e/pw-instore-pickup.mjs runs it in its `finally` and on an interruption).
//
// In-store pickup locations for the live check of the pickup checkout (e2e/pw-instore-pickup.mjs). Runs inside
// php-fpm as www-data:
//   php /tmp/instore-pickup-fixture.php /var/www/html --apply
//       sources `hyp_pickup_a` (Milano, province of Milano, Italy; its storefront description carries a script
//       element and an inline event handler that the checkout must leave inert) and `hyp_pickup_b` (Traverse City,
//       Michigan, United States), both enabled pickup locations with coordinates; the stock `hyp_pickup_stock`
//       holding the Default Source and both; the default website's sales channel moved to it; source items:
//       24-MB01, 24-MB02, 24-WB04 on A (100 each, in stock), 24-MB01 (100, in stock) and 24-MB02 (0, out of stock)
//       on B; a few `inventory_geoname` rows for the postcodes of the check (no network import); the index table
//       of the stock, created with core's index structure service when it is missing (a stock written as a row
//       gets none from the save observer); a full reindex of the inventory index
//   php /tmp/instore-pickup-fixture.php /var/www/html --remove
//       moves the website back to the stock it pointed at before the first --apply (the Default Stock when that
//       is unknown), deletes the stock, its index table and the reservations made on it, disables both sources
//       and clears their pickup flag (Magento has no source deletion), deletes their source items and the geoname
//       rows, reindexes the stock, the prices and the search
//   php /tmp/instore-pickup-fixture.php /var/www/html --set-pickup=<source code>:<0|1>
//       switches the pickup flag of one of the two sources (a location withdrawn while a shopper holds it)
//   php /tmp/instore-pickup-fixture.php /var/www/html --status
//       prints the stock of the website's sales channel and whether the fixture is applied
// Idempotent both ways: a second --apply re-enables the sources and keeps the stock found by the first one (kept in
// var/hyperion-e2e-instore-pickup-fixture.json until --remove), a --remove without an --apply changes nothing it
// did not create. Settings (the carrier, the distance provider, the search radius) are the script's work, set and
// restored there. The caller flushes the caches. Prints one JSON line.
declare(strict_types=1);

$root = $argv[1] ?? '/var/www/html';
$action = (string) ($argv[2] ?? '');
$setPickup = null;
if (str_starts_with($action, '--set-pickup=')) {
    $setPickup = explode(':', substr($action, strlen('--set-pickup=')));
    $action = '--set-pickup';
}
if (!in_array($action, ['--apply', '--remove', '--set-pickup', '--status'], true)) {
    fwrite(STDERR, "usage: php instore-pickup-fixture.php <root> --apply | --remove | --set-pickup=<code>:<0|1> | --status\n");
    exit(2);
}

const STOCK_NAME = 'hyp_pickup_stock';
const GEONAME_MARKER = 'hyperion-e2e';
const DEFAULT_STOCK_ID = 1;
const DEFAULT_SOURCE = 'default';
// The description of A proves that the storefront prints it sanitized: neither the script nor the handler may run.
const HOSTILE_DESCRIPTION = '<p>Open Monday to Saturday, 9:00 to 19:00.</p>'
    . '<script>window.__hyperionE2ePickupScript = 1;</script>'
    . '<img src="data:," alt="" onerror="window.__hyperionE2ePickupScript = 2">';
const SOURCES = [
    'hyp_pickup_a' => [
        'name' => 'Hyperion Pickup Milano',
        'description' => 'E2E pickup location in Milano.',
        'frontend_description' => HOSTILE_DESCRIPTION,
        'country_id' => 'IT',
        'region_code' => 'MI',
        'region' => 'Milano',
        'city' => 'Milano',
        'street' => 'Via Dante 7',
        'postcode' => '20121',
        'latitude' => 45.4668,
        'longitude' => 9.1859,
        'phone' => '+39 02 1234567',
        'email' => 'pickup.milano@example.com',
        'contact_name' => 'Milano Desk',
    ],
    'hyp_pickup_b' => [
        'name' => 'Hyperion Pickup Traverse City',
        'description' => 'E2E pickup location in Traverse City.',
        'frontend_description' => '<p>Open every day, 10:00 to 18:00.</p>',
        'country_id' => 'US',
        'region_code' => 'MI',
        'region' => 'Michigan',
        'city' => 'Traverse City',
        'street' => '120 Front Street',
        'postcode' => '49684',
        'latitude' => 44.7631,
        'longitude' => -85.6206,
        'phone' => '2315550123',
        'email' => 'pickup.traverse@example.com',
        'contact_name' => 'Traverse Desk',
    ],
];
// sku => [source => [quantity, status]]
const SOURCE_ITEMS = [
    '24-MB01' => ['hyp_pickup_a' => [100, 1], 'hyp_pickup_b' => [100, 1]],
    '24-MB02' => ['hyp_pickup_a' => [100, 1], 'hyp_pickup_b' => [0, 0]],
    '24-WB04' => ['hyp_pickup_a' => [100, 1]],
];
// A product of the catalog that neither pickup location holds: no location can serve a cart with it.
const UNSTOCKED_SKU = '24-MB05';
// country, postcode, city, region, latitude, longitude
const GEONAMES = [
    ['IT', '20121', 'Milano', 'Lombardia', 45.4729, 9.1876],
    ['IT', '20122', 'Milano', 'Lombardia', 45.4613, 9.1980],
    ['US', '49628', 'Copemish', 'Michigan', 44.4811, -85.9220],
    ['US', '49684', 'Traverse City', 'Michigan', 44.7631, -85.6206],
];

require $root . '/app/bootstrap.php';
$bootstrap = \Magento\Framework\App\Bootstrap::create($root, $_SERVER);
$om = $bootstrap->getObjectManager();
$om->get(\Magento\Framework\App\State::class)->setAreaCode('adminhtml');
$resource = $om->get(\Magento\Framework\App\ResourceConnection::class);
$db = $resource->getConnection();
$t = static fn (string $name): string => $resource->getTableName($name);
$backupFile = $root . '/var/hyperion-e2e-instore-pickup-fixture.json';
$backup = is_file($backupFile) ? (json_decode((string) file_get_contents($backupFile), true) ?: []) : [];

$website = $db->fetchRow($db->select()->from($t('store_website'), ['website_id', 'code', 'default_group_id'])->where('is_default = ?', 1));
if ($website === false) {
    fwrite(STDERR, "no default website\n");
    exit(1);
}
$websiteCode = (string) $website['code'];
$channelStock = static function () use ($db, $t, $websiteCode): ?int {
    $id = $db->fetchOne($db->select()->from($t('inventory_stock_sales_channel'), ['stock_id'])
        ->where('type = ?', 'website')->where('code = ?', $websiteCode));
    return $id === false ? null : (int) $id;
};
$fixtureStock = static function () use ($db, $t): ?int {
    $id = $db->fetchOne($db->select()->from($t('inventory_stock'), ['stock_id'])->where('name = ?', STOCK_NAME)->order('stock_id ASC')->limit(1));
    return $id === false ? null : (int) $id;
};
$moveChannel = static function (int $stockId) use ($db, $t, $websiteCode): void {
    $db->insertOnDuplicate(
        $t('inventory_stock_sales_channel'),
        ['type' => 'website', 'code' => $websiteCode, 'stock_id' => $stockId],
        ['stock_id']
    );
};
// The stock indexes after every change. The removal also rebuilds the price index and the search index: a shipment
// made while the website sold from the pickup stock runs the platform's partial stock reindex, which on a stock
// other than the default one can drop the stock row of a shipped product that lists another shipped product as
// related, up-sell or cross-sell, and with it the product's price index rows and search documents. Neither comes
// back with the stock indexes, so without the two rebuilds the product stays out of the search and the listings.
$reindex = static function (array $indexerIds = ['inventory', 'cataloginventory_stock']) use ($om): void {
    $registry = $om->get(\Magento\Framework\Indexer\IndexerRegistry::class);
    foreach ($indexerIds as $indexerId) {
        try {
            $registry->get($indexerId)->reindexAll();
        } catch (\Throwable $e) {
            fwrite(STDERR, "reindex of {$indexerId} failed: " . $e->getMessage() . "\n");
            exit(1);
        }
    }
};
$cleanCaches = static function () use ($om): void {
    $types = $om->get(\Magento\Framework\App\Cache\TypeListInterface::class);
    foreach (['config', 'full_page', 'block_html'] as $type) {
        $types->cleanType($type);
    }
};
$sourceState = static function () use ($db, $t): array {
    $rows = $db->fetchAll($db->select()->from($t('inventory_source'), ['source_code', 'enabled', 'is_pickup_location_active'])
        ->where('source_code IN (?)', array_keys(SOURCES)));
    $out = [];
    foreach ($rows as $row) {
        $out[(string) $row['source_code']] = ['enabled' => (int) $row['enabled'], 'pickup' => (int) $row['is_pickup_location_active']];
    }
    return $out;
};

if ($action === '--status') {
    echo json_encode([
        'website' => $websiteCode,
        'channelStockId' => $channelStock(),
        'fixtureStockId' => $fixtureStock(),
        'applied' => $fixtureStock() !== null && $channelStock() === $fixtureStock(),
        'sources' => $sourceState(),
    ]) . "\n";
    exit(0);
}

if ($action === '--set-pickup') {
    $code = (string) ($setPickup[0] ?? '');
    $flag = (string) ($setPickup[1] ?? '');
    if (!array_key_exists($code, SOURCES) || !in_array($flag, ['0', '1'], true)) {
        fwrite(STDERR, "--set-pickup takes one of " . implode(', ', array_keys(SOURCES)) . " and 0 or 1\n");
        exit(2);
    }
    $db->update($t('inventory_source'), ['is_pickup_location_active' => (int) $flag], ['source_code = ?' => $code]);
    $cleanCaches();
    echo json_encode(['source' => $code, 'pickup' => (int) $flag, 'sources' => $sourceState()]) . "\n";
    exit(0);
}

if ($action === '--remove') {
    $stockId = $fixtureStock();
    $previous = isset($backup['previousStockId']) ? (int) $backup['previousStockId'] : DEFAULT_STOCK_ID;
    if ($stockId !== null && $channelStock() === $stockId) {
        $moveChannel($previous === $stockId ? DEFAULT_STOCK_ID : $previous);
    }
    $droppedTables = [];
    $deletedReservations = 0;
    if ($stockId !== null && $stockId !== DEFAULT_STOCK_ID) {
        // The links of the stock and its sales channels go with it (foreign keys); the reservations of the orders
        // placed on it have no key and would only point at a stock that no longer exists.
        $db->delete($t('inventory_stock'), ['stock_id = ?' => $stockId]);
        $deletedReservations = $db->delete($t('inventory_reservation'), ['stock_id = ?' => $stockId]);
        $indexTable = $t('inventory_stock_' . $stockId);
        if ($db->isTableExists($indexTable)) {
            $db->dropTable($indexTable);
            $droppedTables[] = $indexTable;
        }
    }
    $db->update(
        $t('inventory_source'),
        ['enabled' => 0, 'is_pickup_location_active' => 0],
        ['source_code IN (?)' => array_keys(SOURCES)]
    );
    $deletedItems = $db->delete($t('inventory_source_item'), ['source_code IN (?)' => array_keys(SOURCES)]);
    $deletedGeonames = $db->delete($t('inventory_geoname'), ['province = ?' => GEONAME_MARKER]);
    if (is_file($backupFile)) {
        unlink($backupFile);
    }
    $reindex(['inventory', 'cataloginventory_stock', 'catalog_product_price', 'catalogsearch_fulltext']);
    $cleanCaches();
    echo json_encode([
        'removed' => true,
        'website' => $websiteCode,
        'channelStockId' => $channelStock(),
        'deletedStockId' => $stockId,
        'droppedTables' => $droppedTables,
        'deletedReservations' => $deletedReservations,
        'deletedSourceItems' => $deletedItems,
        'deletedGeonames' => $deletedGeonames,
        'sources' => $sourceState(),
    ]) . "\n";
    exit(0);
}

// --apply
$missing = [];
foreach (array_merge(array_keys(SOURCE_ITEMS), [UNSTOCKED_SKU]) as $sku) {
    if ($db->fetchOne($db->select()->from($t('catalog_product_entity'), ['entity_id'])->where('sku = ?', $sku)) === false) {
        $missing[] = $sku;
    }
}
if ($missing !== []) {
    fwrite(STDERR, 'the sample products are missing: ' . implode(', ', $missing) . "\n");
    exit(1);
}
$regionId = static function (string $country, string $code) use ($db, $t): ?int {
    $id = $db->fetchOne($db->select()->from($t('directory_country_region'), ['region_id'])
        ->where('country_id = ?', $country)->where('code = ?', $code));
    return $id === false ? null : (int) $id;
};

$stockId = $fixtureStock();
if (!array_key_exists('previousStockId', $backup)) {
    $current = $channelStock();
    // A website already bound to the fixture stock (an earlier run killed before its removal) goes back to the
    // Default Stock.
    $backup['previousStockId'] = $current === null || $current === $stockId ? DEFAULT_STOCK_ID : $current;
    file_put_contents($backupFile, json_encode($backup, JSON_UNESCAPED_SLASHES));
}

$db->beginTransaction();
try {
    $out = [];
    foreach (SOURCES as $code => $source) {
        $row = [
            'source_code' => $code,
            'name' => $source['name'],
            'enabled' => 1,
            'description' => $source['description'],
            'latitude' => $source['latitude'],
            'longitude' => $source['longitude'],
            'country_id' => $source['country_id'],
            'region_id' => $regionId($source['country_id'], $source['region_code']),
            'region' => $source['region'],
            'city' => $source['city'],
            'street' => $source['street'],
            'postcode' => $source['postcode'],
            'contact_name' => $source['contact_name'],
            'email' => $source['email'],
            'phone' => $source['phone'],
            'use_default_carrier_config' => 1,
            'is_pickup_location_active' => 1,
            'frontend_name' => $source['name'],
            'frontend_description' => $source['frontend_description'],
        ];
        $db->insertOnDuplicate($t('inventory_source'), $row, array_keys(array_diff_key($row, ['source_code' => true])));
        $out[$code] = [
            'code' => $code,
            'name' => $source['name'],
            'street' => $source['street'],
            'city' => $source['city'],
            'postcode' => $source['postcode'],
            'country' => $source['country_id'],
            'region' => $source['region'],
            'regionId' => $row['region_id'],
            'latitude' => $source['latitude'],
            'longitude' => $source['longitude'],
        ];
    }
    if ($stockId === null) {
        $db->insert($t('inventory_stock'), ['name' => STOCK_NAME]);
        $stockId = (int) $db->lastInsertId($t('inventory_stock'));
    }
    $priority = 0;
    foreach (array_merge([DEFAULT_SOURCE], array_keys(SOURCES)) as $code) {
        $db->insertOnDuplicate(
            $t('inventory_source_stock_link'),
            ['stock_id' => $stockId, 'source_code' => $code, 'priority' => ++$priority],
            ['priority']
        );
    }
    $moveChannel($stockId);
    foreach (SOURCE_ITEMS as $sku => $bySource) {
        foreach ($bySource as $code => [$quantity, $status]) {
            $db->insertOnDuplicate(
                $t('inventory_source_item'),
                ['source_code' => $code, 'sku' => $sku, 'quantity' => $quantity, 'status' => $status],
                ['quantity', 'status']
            );
        }
    }
    $db->delete($t('inventory_geoname'), ['province = ?' => GEONAME_MARKER]);
    foreach (GEONAMES as [$country, $postcode, $city, $region, $latitude, $longitude]) {
        $db->insert($t('inventory_geoname'), [
            'country_code' => $country,
            'postcode' => $postcode,
            'city' => $city,
            'region' => $region,
            'province' => GEONAME_MARKER,
            'latitude' => $latitude,
            'longitude' => $longitude,
        ]);
    }
    $db->commit();
} catch (\Throwable $e) {
    $db->rollBack();
    fwrite(STDERR, 'the fixture could not be applied: ' . $e->getMessage() . "\n");
    exit(1);
}
// A stock saved through its repository gets its index table from an observer of the save; a stock written as a row
// does not, and the inventory indexer reads that table before it would create it. Created here, after the commit
// (a table creation ends an open transaction).
try {
    $indexName = $om->create(\Magento\InventoryMultiDimensionalIndexerApi\Model\IndexNameBuilder::class)
        ->setIndexId(\Magento\InventoryIndexer\Indexer\InventoryIndexer::INDEXER_ID)
        ->addDimension('stock_', (string) $stockId)
        ->setAlias(\Magento\InventoryMultiDimensionalIndexerApi\Model\Alias::ALIAS_MAIN)
        ->build();
    $indexStructure = $om->get(\Magento\InventoryIndexer\Indexer\IndexStructure::class);
    if (!$indexStructure->isExist($indexName, \Magento\Framework\App\ResourceConnection::DEFAULT_CONNECTION)) {
        $indexStructure->create($indexName, \Magento\Framework\App\ResourceConnection::DEFAULT_CONNECTION);
    }
} catch (\Throwable $e) {
    fwrite(STDERR, 'the index table of the stock could not be created: ' . $e->getMessage() . "\n");
    exit(1);
}
$reindex();
$cleanCaches();

// The storefront path of each product of the check, as the default store view of the website prints it.
$storeId = (int) $db->fetchOne($db->select()->from($t('store_group'), ['default_store_id'])->where('group_id = ?', (int) $website['default_group_id']));
$paths = [];
foreach (array_merge(array_keys(SOURCE_ITEMS), [UNSTOCKED_SKU]) as $sku) {
    $path = $db->fetchOne(
        $db->select()->from(['u' => $t('url_rewrite')], ['request_path'])
            ->join(['p' => $t('catalog_product_entity')], 'p.entity_id = u.entity_id', [])
            ->where('u.entity_type = ?', 'product')->where('u.store_id = ?', $storeId)
            ->where('u.redirect_type = ?', 0)->where('u.metadata IS NULL')->where('p.sku = ?', $sku)
            ->limit(1)
    );
    $paths[$sku] = $path === false ? null : '/' . ltrim((string) $path, '/');
}
echo json_encode([
    'applied' => true,
    'website' => $websiteCode,
    'stockId' => $stockId,
    'channelStockId' => $channelStock(),
    'previousStockId' => (int) $backup['previousStockId'],
    'sources' => $out,
    'products' => $paths,
    'items' => SOURCE_ITEMS,
    'unstockedSku' => UNSTOCKED_SKU,
    'geonames' => array_map(static fn (array $g): string => $g[0] . ' ' . $g[1], GEONAMES),
], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
