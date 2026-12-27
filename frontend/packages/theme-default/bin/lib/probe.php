<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The facts `hyperion doctor` needs from a Magento install, as one JSON
 * object. Reads only. Nothing else of app/etc/env.php leaves this script (it
 * holds credentials), and an error is reported without its message.
 *
 * Usage: php probe.php <magento root>
 *
 * `env` needs no database. `config` holds the effective default scope values
 * (what `bin/magento config:show` prints as an empty line when the value is
 * a module default, and refuses for a path without an admin field), so it
 * needs an install that boots; it is null when this one does not.
 */

declare(strict_types=1);

// Notices and errors of the install must not end up in the JSON, nor on the screen.
ini_set('display_errors', '0');
error_reporting(0);

$root = rtrim((string) ($argv[1] ?? ''), '/');
$facts = ['env' => null, 'config' => null, 'locales' => null, 'imageBacklog' => null, 'designScripts' => null];

// Printed at shutdown, so that a fatal error while Magento boots keeps the facts found before it.
ob_start();
register_shutdown_function(static function () use (&$facts): void {
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    echo json_encode($facts);
});

$env = is_file($root . '/app/etc/env.php') ? include $root . '/app/etc/env.php' : null;
if (is_array($env)) {
    $save = (string) ($env['session']['save'] ?? 'files');
    $consumers = $env['cron_consumers_runner']['consumers'] ?? [];
    $facts['env'] = [
        'mode' => (string) ($env['MAGE_MODE'] ?? 'default'),
        'httpCacheHosts' => count((array) ($env['http_cache_hosts'] ?? [])),
        'consumers' => is_array($consumers) ? array_values(array_filter($consumers, 'is_string')) : [],
        'sessionSave' => $save,
        'sessionConcurrency' => isset($env['session'][$save]['max_concurrency'])
            ? (int) $env['session'][$save]['max_concurrency']
            : null,
    ];
}
unset($env);

if (!is_file($root . '/app/bootstrap.php')) {
    return;
}

try {
    require $root . '/app/bootstrap.php';
    $objects = \Magento\Framework\App\Bootstrap::create(BP, $_SERVER)->getObjectManager();
    $scope = $objects->get(\Magento\Framework\App\Config\ScopeConfigInterface::class);

    $config = [];
    $paths = [
        'dev/js/minify_files',
        'dev/css/minify_files',
        'dev/js/minify_exclude',
        'dev/css/minify_exclude',
        'system/full_page_cache/caching_application',
        'hyperion_checkout/general/enabled',
        'hyperion/security/trusted_proxies',
        'multishipping/options/checkout_multiple',
        'hyperion_image/general/enabled',
        'hyperion_image/webp/enabled',
    ];
    foreach ($paths as $path) {
        $value = $scope->getValue($path);
        $config[$path] = is_array($value) ? array_values($value) : ($value === null ? null : (string) $value);
    }
    $facts['config'] = $config;

    $locales = [];
    $stores = $objects->get(\Magento\Store\Model\StoreManagerInterface::class)->getStores();
    foreach ($stores as $store) {
        $locales[] = (string) $scope->getValue('general/locale/code', 'store', $store->getCode());
    }
    $facts['locales'] = array_values(array_unique($locales));

    // Which design fields hold a script, and for which store views: never the content.
    $designScripts = [];
    foreach (['design/head/includes', 'design/footer/absolute_footer'] as $path) {
        $holders = [];
        foreach ($stores as $store) {
            if (stripos((string) $scope->getValue($path, 'store', $store->getCode()), '<script') !== false) {
                $holders[] = (string) $store->getCode();
            }
        }
        if ($holders !== []) {
            $designScripts[] = ['path' => $path, 'stores' => $holders];
        }
    }
    $facts['designScripts'] = $designScripts;

    $resource = $objects->get(\Magento\Framework\App\ResourceConnection::class);
    $connection = $resource->getConnection();
    $status = $resource->getTableName('queue_message_status');
    if ($connection->isTableExists($status)) {
        // 2 new, 3 in progress, 5 retry: Magento\MysqlMq\Model\QueueManagement.
        $select = $connection->select()
            ->from(['s' => $status], [new \Zend_Db_Expr('COUNT(*)')])
            ->join(['m' => $resource->getTableName('queue_message')], 'm.id = s.message_id', [])
            ->where('m.topic_name = ?', 'hyperion.image.convert')
            ->where('s.status IN (?)', [2, 3, 5]);
        $facts['imageBacklog'] = (int) $connection->fetchOne($select);
    }
} catch (\Throwable) {
    $facts['failed'] = true;
}
