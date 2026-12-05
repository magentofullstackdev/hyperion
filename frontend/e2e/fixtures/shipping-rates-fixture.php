<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// Table rates and a coupon for the live check of the shipping rates (e2e/pw-delivery.mjs, part "rates"). Runs inside
// php-fpm as www-data:
//   php /tmp/shipping-rates-fixture.php /var/www/html --apply
//       WARNING: replaces every `shipping_tablerate` row of the default website for the run. The rows found are kept
//       in var/hyperion-e2e-shipping-rates-fixture.json and put back by --remove.
//       - activates the table rate carrier for the default website with the condition "price vs. destination"
//         (`carriers/tablerate/active` = 1, `carriers/tablerate/condition_name` = package_value_with_discount, both at
//         website scope, so a value stored for the website by an earlier table rate import cannot hide them);
//       - inserts four rows for the United States: a wildcard row (any state, any postcode) 11.00, a row for Michigan
//         7.00, a row for the Michigan postcode 49628 9.00 and, for that postcode from a discounted subtotal of 50,
//         4.00;
//       - creates the cart price rule "Hyperion e2e shipping rates" with the coupon HYPRATES25 (25 percent of the
//         items, every website and customer group), which moves a cart of one item between 50 and 66 below the
//         subtotal bracket;
//       - deactivates every active cart price rule that grants free shipping (the sample "Spend $50 or more -
//         shipping is free!" among them), so the free shipping carrier set out of reach by the script stays out of
//         reach for a cart above 50. The ids it switched off are kept in the same file.
//       Prints the website id, the region ids of Michigan and Texas, the prices, the coupon and the deactivated
//       rule ids as JSON.
//   php /tmp/shipping-rates-fixture.php /var/www/html --remove
//       puts the table rate rows and the two website settings back as the first --apply found them, activates
//       again exactly the rules --apply deactivated and deletes the coupon rule. Idempotent both ways.
// The other carrier settings of the check (free shipping out of reach shown as an error, the flat rate limited to
// another country, the tax display) are set and restored by the script through e2e/lib/run-config.mjs.
declare(strict_types=1);

$root = $argv[1] ?? '/var/www/html';
$action = (string) ($argv[2] ?? '');
if (!in_array($action, ['--apply', '--remove'], true)) {
    fwrite(STDERR, "usage: php shipping-rates-fixture.php <root> --apply|--remove\n");
    exit(2);
}
const RULE_NAME = 'Hyperion e2e shipping rates';
const COUPON = 'HYPRATES25';
const CONDITION = 'package_value_with_discount';
const POSTCODE = '49628';
const BRACKET = 50;
const PRICES = ['wildcard' => 11.0, 'region' => 7.0, 'postcode' => 9.0, 'postcodeAbove' => 4.0];
const WEBSITE_SETTINGS = [
    'carriers/tablerate/active' => '1',
    'carriers/tablerate/condition_name' => CONDITION,
];

require $root . '/app/bootstrap.php';
$bootstrap = \Magento\Framework\App\Bootstrap::create($root, $_SERVER);
$om = $bootstrap->getObjectManager();
$om->get(\Magento\Framework\App\State::class)->setAreaCode('adminhtml');
$resource = $om->get(\Magento\Framework\App\ResourceConnection::class);
$db = $resource->getConnection();
$rates = $resource->getTableName('shipping_tablerate');
$config = $resource->getTableName('core_config_data');
$regions = $resource->getTableName('directory_country_region');
$salesRules = $resource->getTableName('salesrule');
$websiteId = (int) $om->get(\Magento\Store\Model\StoreManagerInterface::class)->getDefaultStoreView()->getWebsiteId();
$backupFile = $root . '/var/hyperion-e2e-shipping-rates-fixture.json';

$regionId = static function (string $code) use ($db, $regions): int {
    return (int) $db->fetchOne(
        $db->select()->from($regions, ['region_id'])->where('country_id = ?', 'US')->where('code = ?', $code)
    );
};
/** The stored state of a website setting: no row, SQL NULL or a value. */
$snapshot = static function (string $path) use ($db, $config, $websiteId): array {
    $row = $db->fetchRow($db->select()->from($config, ['value'])
        ->where('scope = ?', 'websites')->where('scope_id = ?', $websiteId)->where('path = ?', $path));
    if ($row === false) {
        return ['state' => 'absent', 'value' => null];
    }
    return $row['value'] === null ? ['state' => 'null', 'value' => null] : ['state' => 'value', 'value' => (string) $row['value']];
};
$restore = static function (string $path, array $state) use ($db, $config, $websiteId): void {
    if ($state['state'] === 'absent') {
        $db->delete($config, ['scope = ?' => 'websites', 'scope_id = ?' => $websiteId, 'path = ?' => $path]);
        return;
    }
    $db->insertOnDuplicate(
        $config,
        ['scope' => 'websites', 'scope_id' => $websiteId, 'path' => $path, 'value' => $state['value']],
        ['value']
    );
};
$rules = static function () use ($om): array {
    $collection = $om->create(\Magento\SalesRule\Model\ResourceModel\Rule\Collection::class);
    $collection->addFieldToFilter('name', RULE_NAME);
    return $collection->getItems();
};
$cleanConfig = static function () use ($om): void {
    $om->get(\Magento\Framework\App\Cache\TypeListInterface::class)->cleanType('config');
};
$websiteRows = static function () use ($db, $rates, $websiteId): array {
    $columns = array_values(array_filter(array_keys($db->describeTable($rates)), static fn (string $c): bool => $c !== 'pk'));
    return $db->fetchAll($db->select()->from($rates, $columns)->where('website_id = ?', $websiteId));
};

if ($action === '--remove') {
    $backup = is_file($backupFile) ? (json_decode((string) file_get_contents($backupFile), true) ?: null) : null;
    $restoredRows = 0;
    $reactivated = [];
    if (is_array($backup)) {
        $db->delete($rates, ['website_id = ?' => $websiteId]);
        $rows = (array) ($backup['rows'] ?? []);
        if ($rows !== []) {
            $db->insertMultiple($rates, $rows);
        }
        $restoredRows = count($rows);
        foreach ((array) ($backup['settings'] ?? []) as $path => $state) {
            $restore((string) $path, (array) $state);
        }
        $reactivated = array_values(array_map('intval', (array) ($backup['freeShippingRules'] ?? [])));
        if ($reactivated !== []) {
            $db->update($salesRules, ['is_active' => 1], ['rule_id IN (?)' => $reactivated]);
        }
        unlink($backupFile);
    }
    $removedRules = 0;
    foreach ($rules() as $rule) {
        $rule->delete();
        $removedRules++;
    }
    $cleanConfig();
    echo json_encode([
        'removed' => true,
        'restoredRows' => $restoredRows,
        'reactivatedRules' => $reactivated,
        'removedRules' => $removedRules,
    ]) . "\n";
    exit(0);
}

$michigan = $regionId('MI');
$texas = $regionId('TX');
if ($michigan === 0 || $texas === 0) {
    fwrite(STDERR, "the regions MI and TX of the United States are missing from directory_country_region\n");
    exit(1);
}
// The rows, settings and active free shipping rules as the first --apply found them; a second --apply keeps that
// record. The record is written before anything changes, so --remove can always undo what follows.
if (!is_file($backupFile)) {
    $settings = [];
    foreach (array_keys(WEBSITE_SETTINGS) as $path) {
        $settings[$path] = $snapshot($path);
    }
    $freeShippingRules = array_map('intval', $db->fetchCol(
        $db->select()->from($salesRules, ['rule_id'])
            ->where('is_active = ?', 1)->where('simple_free_shipping > ?', 0)->where('name <> ?', RULE_NAME)
    ));
    file_put_contents($backupFile, json_encode(
        ['rows' => $websiteRows(), 'settings' => $settings, 'freeShippingRules' => $freeShippingRules],
        JSON_UNESCAPED_SLASHES
    ));
}
$backup = json_decode((string) file_get_contents($backupFile), true) ?: [];
$deactivated = array_values(array_map('intval', (array) ($backup['freeShippingRules'] ?? [])));
if ($deactivated !== []) {
    $db->update($salesRules, ['is_active' => 0], ['rule_id IN (?)' => $deactivated]);
}
$db->delete($rates, ['website_id = ?' => $websiteId]);
$row = static fn (int $region, string $zip, float $from, float $price): array => [
    'website_id' => $websiteId,
    'dest_country_id' => 'US',
    'dest_region_id' => $region,
    'dest_zip' => $zip,
    'condition_name' => CONDITION,
    'condition_value' => $from,
    'price' => $price,
    'cost' => 0,
];
$db->insertMultiple($rates, [
    $row(0, '*', 0, PRICES['wildcard']),
    $row($michigan, '*', 0, PRICES['region']),
    $row($michigan, POSTCODE, 0, PRICES['postcode']),
    $row($michigan, POSTCODE, BRACKET, PRICES['postcodeAbove']),
]);
foreach (WEBSITE_SETTINGS as $path => $value) {
    $restore($path, ['state' => 'value', 'value' => $value]);
}

$found = $rules();
if ($found !== []) {
    $ruleId = (int) reset($found)->getId();
} else {
    $websiteIds = array_map('intval', array_keys($om->get(\Magento\Store\Model\StoreManagerInterface::class)->getWebsites()));
    $groupIds = [];
    foreach ($om->create(\Magento\Customer\Model\ResourceModel\Group\Collection::class) as $group) {
        $groupIds[] = (int) $group->getId();
    }
    $rule = $om->create(\Magento\SalesRule\Model\Rule::class);
    $rule->setData([
        'name' => RULE_NAME,
        'description' => 'Created by e2e/fixtures/shipping-rates-fixture.php. Safe to delete.',
        'is_active' => 1,
        'website_ids' => $websiteIds,
        'customer_group_ids' => $groupIds,
        'coupon_type' => \Magento\SalesRule\Model\Rule::COUPON_TYPE_SPECIFIC,
        'coupon_code' => COUPON,
        'uses_per_coupon' => 0,
        'uses_per_customer' => 0,
        'simple_action' => \Magento\SalesRule\Model\Rule::BY_PERCENT_ACTION,
        'discount_amount' => 25,
        'discount_qty' => 0,
        'discount_step' => 0,
        'apply_to_shipping' => 0,
        'simple_free_shipping' => 0,
        'stop_rules_processing' => 0,
        'is_advanced' => 1,
        'sort_order' => 96,
    ]);
    $rule->save();
    $ruleId = (int) $rule->getId();
}
$cleanConfig();
echo json_encode([
    'applied' => true,
    'websiteId' => $websiteId,
    'regions' => ['MI' => $michigan, 'TX' => $texas],
    'postcode' => POSTCODE,
    'bracket' => BRACKET,
    'prices' => PRICES,
    'coupon' => COUPON,
    'ruleId' => $ruleId,
    'deactivatedRules' => $deactivated,
]) . "\n";
