<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// Delivery settings for the live check of the delivery options (e2e/pw-delivery.mjs) that are awkward to pass on a
// command line: the time slot rows (a serialized dynamic rows value) and the holiday lines. Runs inside php-fpm as
// www-data:
//   php /tmp/delivery-fixture.php /var/www/html --apply [--slots] [--holiday=YYYY-MM-DD]
//       --slots      stores two time slots offered on every day and for every delivery method in
//                    `hyperion_delivery/slots/rows`: `e2e_morning` "Morning 09:00 to 12:00" and `e2e_evening`
//                    "Evening 18:00 to 21:00"
//       --holiday    stores that one date as the only line of `hyperion_delivery/calendar/holidays`
//   php /tmp/delivery-fixture.php /var/www/html --remove
//       puts both settings back as the first --apply found them (no row, SQL NULL or the stored value)
// Default scope only. What the first --apply found is kept in var/hyperion-e2e-delivery-fixture.json until --remove,
// so a second --apply (an interrupted run started again) never records its own values as the originals. Switching
// the delivery date, the note and the estimate on and off is the script's work, not this file's. The configuration
// cache is cleaned; the caller flushes the page caches. Prints one JSON line.
declare(strict_types=1);

$root = $argv[1] ?? '/var/www/html';
$action = (string) ($argv[2] ?? '');
if (!in_array($action, ['--apply', '--remove'], true)) {
    fwrite(STDERR, "usage: php delivery-fixture.php <root> --apply [--slots] [--holiday=YYYY-MM-DD] | --remove\n");
    exit(2);
}
$options = array_slice($argv, 3);
const SLOTS_PATH = 'hyperion_delivery/slots/rows';
const HOLIDAYS_PATH = 'hyperion_delivery/calendar/holidays';
const SLOT_ROWS = [
    '_e2e_morning' => [
        'code' => 'e2e_morning',
        'label' => 'Morning 09:00 to 12:00',
        'from' => '09:00',
        'to' => '12:00',
        'weekdays' => '',
        'methods' => '',
    ],
    '_e2e_evening' => [
        'code' => 'e2e_evening',
        'label' => 'Evening 18:00 to 21:00',
        'from' => '18:00',
        'to' => '21:00',
        'weekdays' => '',
        'methods' => '',
    ],
];

$holiday = null;
$withSlots = false;
foreach ($options as $option) {
    if ($option === '--slots') {
        $withSlots = true;
    } elseif (str_starts_with($option, '--holiday=')) {
        $holiday = substr($option, strlen('--holiday='));
        $parts = explode('-', $holiday);
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $holiday) !== 1
            || !checkdate((int) $parts[1], (int) $parts[2], (int) $parts[0])
        ) {
            fwrite(STDERR, "--holiday takes a date as YYYY-MM-DD\n");
            exit(2);
        }
    } else {
        fwrite(STDERR, "unknown option: {$option}\n");
        exit(2);
    }
}

require $root . '/app/bootstrap.php';
$bootstrap = \Magento\Framework\App\Bootstrap::create($root, $_SERVER);
$om = $bootstrap->getObjectManager();
$om->get(\Magento\Framework\App\State::class)->setAreaCode('adminhtml');
$resource = $om->get(\Magento\Framework\App\ResourceConnection::class);
$db = $resource->getConnection();
$table = $resource->getTableName('core_config_data');
$backupFile = $root . '/var/hyperion-e2e-delivery-fixture.json';

/** The stored state of a default scope setting: no row, SQL NULL or a value. */
$snapshot = static function (string $path) use ($db, $table): array {
    $select = $db->select()->from($table, ['value'])
        ->where('scope = ?', 'default')->where('scope_id = ?', 0)->where('path = ?', $path);
    $row = $db->fetchRow($select);
    if ($row === false) {
        return ['state' => 'absent', 'value' => null];
    }
    return $row['value'] === null ? ['state' => 'null', 'value' => null] : ['state' => 'value', 'value' => (string) $row['value']];
};
/** Writes a default scope setting back to a stored state. */
$restore = static function (string $path, array $state) use ($db, $table): void {
    $where = ['scope = ?' => 'default', 'scope_id = ?' => 0, 'path = ?' => $path];
    if ($state['state'] === 'absent') {
        $db->delete($table, $where);
        return;
    }
    $db->insertOnDuplicate(
        $table,
        ['scope' => 'default', 'scope_id' => 0, 'path' => $path, 'value' => $state['value']],
        ['value']
    );
};
$cleanConfig = static function () use ($om): void {
    $om->get(\Magento\Framework\App\Cache\TypeListInterface::class)->cleanType('config');
};
$backup = is_file($backupFile) ? (json_decode((string) file_get_contents($backupFile), true) ?: []) : [];

if ($action === '--remove') {
    $restored = [];
    foreach ($backup as $path => $state) {
        $restore((string) $path, (array) $state);
        $restored[] = $path;
    }
    if (is_file($backupFile)) {
        unlink($backupFile);
    }
    $cleanConfig();
    echo json_encode(['removed' => true, 'restored' => $restored]) . "\n";
    exit(0);
}

$values = [];
if ($withSlots) {
    $values[SLOTS_PATH] = json_encode(SLOT_ROWS, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
}
if ($holiday !== null) {
    $values[HOLIDAYS_PATH] = $holiday;
}
foreach (array_keys($values) as $path) {
    if (!array_key_exists($path, $backup)) {
        $backup[$path] = $snapshot($path);
    }
}
file_put_contents($backupFile, json_encode($backup, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
foreach ($values as $path => $value) {
    $restore($path, ['state' => 'value', 'value' => $value]);
}
$cleanConfig();
$slots = [];
foreach (SLOT_ROWS as $row) {
    $slots[] = ['code' => $row['code'], 'label' => $row['label']];
}
echo json_encode([
    'applied' => true,
    'slots' => $withSlots ? $slots : [],
    'holidays' => $holiday === null ? [] : [$holiday],
]) . "\n";
