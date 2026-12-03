<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model\ResourceModel;

use Magento\Framework\App\ResourceConnection;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryRow;

/**
 * Reads and writes `hyperion_delivery_order` (one row per order).
 */
class OrderDelivery
{
    public const TABLE = 'hyperion_delivery_order';
    private const CONNECTION = 'sales';

    /**
     * @param ResourceConnection $resource
     */
    public function __construct(private readonly ResourceConnection $resource)
    {
    }

    /**
     * The row of an order, null when it has none.
     *
     * @param int $orderId
     * @return array{delivery_date: string|null, slot_code: string|null, slot_label: string|null,
     *     courier_note: string|null, leave_safe: int}|null
     */
    public function load(int $orderId): ?array
    {
        return $this->loadMany([$orderId])[$orderId] ?? null;
    }

    /**
     * The rows of several orders in one query, by order id; orders without a row are absent.
     *
     * @param int[] $orderIds
     * @return array<int, array{delivery_date: string|null, slot_code: string|null, slot_label: string|null,
     *     courier_note: string|null, leave_safe: int}>
     */
    public function loadMany(array $orderIds): array
    {
        $orderIds = array_map('intval', $orderIds);
        $orderIds = array_values(array_unique(array_filter($orderIds, static fn (int $id): bool => $id > 0)));
        if ($orderIds === []) {
            return [];
        }
        $connection = $this->resource->getConnection(self::CONNECTION);
        $select = $connection->select()
            ->from(
                $this->resource->getTableName(self::TABLE, self::CONNECTION),
                array_merge(['order_id'], DeliveryRow::COLUMNS)
            )
            ->where('order_id IN (?)', $orderIds);
        $rows = [];
        foreach ($connection->fetchAll($select) as $row) {
            $rows[(int) $row['order_id']] = DeliveryRow::normalize($row);
        }
        return $rows;
    }

    /**
     * Writes the row of an order (insert or replace).
     *
     * @param int $orderId
     * @param array<string, mixed> $row
     * @return void
     */
    public function save(int $orderId, array $row): void
    {
        $data = ['order_id' => $orderId] + DeliveryRow::normalize($row);
        $this->resource->getConnection(self::CONNECTION)->insertOnDuplicate(
            $this->resource->getTableName(self::TABLE, self::CONNECTION),
            $data,
            DeliveryRow::COLUMNS
        );
    }
}
