<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel;

use Magento\Framework\App\ResourceConnection;
use Magento\Framework\Exception\LocalizedException;

/**
 * The per store view values of the items (`hyperion_megamenu_item_store`):
 * one row per item and store, every value column nullable, null meaning
 * "use the default scope value". A row whose values are all null is deleted.
 */
class ItemStore
{
    public const TABLE = 'hyperion_megamenu_item_store';
    public const VALUE_COLUMNS = ['title', 'badge_text', 'badge_color', 'item_target_value', 'is_active', 'position'];

    public function __construct(
        private readonly ResourceConnection $resource,
        private readonly TransactionRunner $transaction
    ) {
    }

    /**
     * @return array<string, mixed> the row's value columns (absent columns null)
     */
    public function getValues(int $itemId, int $storeId): array
    {
        $connection = $this->resource->getConnection();
        $select = $connection->select()
            ->from($this->resource->getTableName(self::TABLE), self::VALUE_COLUMNS)
            ->where('item_id = ?', $itemId)
            ->where('store_id = ?', $storeId);
        $row = $connection->fetchRow($select);
        $values = [];
        foreach (self::VALUE_COLUMNS as $column) {
            $values[$column] = is_array($row) && array_key_exists($column, $row) ? $row[$column] : null;
        }

        return $values;
    }

    /**
     * Merges the given values into the store row (null or an empty text clears
     * a value, "use default"). The values are checked and normalized like the
     * default values of the item, then the row is written with one statement
     * (or deleted when no value is left) inside a transaction.
     *
     * @param array<string, mixed> $values
     * @throws LocalizedException a text longer than its column, or a failed write
     */
    public function saveValues(int $itemId, int $storeId, array $values): void
    {
        $values = $this->normalize($values);
        $connection = $this->resource->getConnection();
        $table = $this->resource->getTableName(self::TABLE);
        $this->transaction->run($connection, function () use ($connection, $table, $itemId, $storeId, $values): void {
            $row = array_replace($this->getValues($itemId, $storeId), $values);
            if (array_filter($row, static fn ($value) => $value !== null) === []) {
                $connection->delete($table, ['item_id = ?' => $itemId, 'store_id = ?' => $storeId]);

                return;
            }
            $connection->insertOnDuplicate(
                $table,
                array_merge(['item_id' => $itemId, 'store_id' => $storeId], $row),
                self::VALUE_COLUMNS
            );
        }, 'store values of item ' . $itemId);
    }

    /**
     * Clears the store view positions of the given items in every store view
     * (after a Default Config reorder of their parent) and drops the rows left
     * without any value.
     *
     * @param int[] $itemIds
     */
    public function clearPositions(array $itemIds): void
    {
        $itemIds = array_values(array_unique(array_map('intval', $itemIds)));
        if ($itemIds === []) {
            return;
        }
        $connection = $this->resource->getConnection();
        $table = $this->resource->getTableName(self::TABLE);
        $connection->update($table, ['position' => null], ['item_id IN (?)' => $itemIds]);
        $empty = ['item_id IN (?)' => $itemIds];
        foreach (self::VALUE_COLUMNS as $column) {
            $empty[] = $column . ' IS NULL';
        }
        $connection->delete($table, $empty);
    }

    /**
     * The store rows of every item of a group, keyed by item id.
     *
     * @return array<int, array<string, mixed>>
     */
    public function getRowsForGroup(int $groupId, int $storeId): array
    {
        $connection = $this->resource->getConnection();
        $select = $connection->select()
            ->from(['s' => $this->resource->getTableName(self::TABLE)], array_merge(['item_id'], self::VALUE_COLUMNS))
            ->join(['i' => $this->resource->getTableName(Item::TABLE)], 'i.item_id = s.item_id', [])
            ->where('i.group_id = ?', $groupId)
            ->where('s.store_id = ?', $storeId);
        $rows = [];
        foreach ($connection->fetchAll($select) as $row) {
            $rows[(int) $row['item_id']] = $row;
        }

        return $rows;
    }

    /**
     * Keeps the value columns, with an empty text as null and the rules of the default values.
     *
     * @param array<string, mixed> $values
     * @return array<string, mixed>
     * @throws LocalizedException a text longer than its column
     */
    private function normalize(array $values): array
    {
        $normalized = [];
        foreach ($values as $column => $value) {
            if (!in_array($column, self::VALUE_COLUMNS, true)) {
                continue;
            }
            if (is_string($value)) {
                $value = trim($value);
            }
            if ($value === null || $value === '') {
                $normalized[$column] = null;
                continue;
            }
            $normalized[$column] = match ($column) {
                'is_active' => $value ? 1 : 0,
                'position' => (int) $value,
                'badge_color' => ItemValueRules::badgeColor($value),
                default => (string) $value,
            };
        }
        ItemValueRules::assertLengths($normalized);

        return $normalized;
    }

    public function deleteValues(int $itemId, int $storeId): void
    {
        $this->resource->getConnection()->delete(
            $this->resource->getTableName(self::TABLE),
            ['item_id = ?' => $itemId, 'store_id = ?' => $storeId]
        );
    }
}
