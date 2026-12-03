<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model\ResourceModel;

use Magento\Framework\App\ResourceConnection;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryRow;

/**
 * Reads and writes `hyperion_delivery_quote` (one row per quote).
 */
class QuoteDelivery
{
    public const TABLE = 'hyperion_delivery_quote';
    private const CONNECTION = 'checkout';

    /**
     * @param ResourceConnection $resource
     */
    public function __construct(private readonly ResourceConnection $resource)
    {
    }

    /**
     * The row of a quote, null when it has none.
     *
     * @param int $quoteId
     * @return array{delivery_date: string|null, slot_code: string|null, slot_label: string|null,
     *     courier_note: string|null, leave_safe: int}|null
     */
    public function load(int $quoteId): ?array
    {
        if ($quoteId <= 0) {
            return null;
        }
        $connection = $this->resource->getConnection(self::CONNECTION);
        $select = $connection->select()
            ->from($this->resource->getTableName(self::TABLE, self::CONNECTION), DeliveryRow::COLUMNS)
            ->where('quote_id = ?', $quoteId);
        $row = $connection->fetchRow($select);
        return is_array($row) ? DeliveryRow::normalize($row) : null;
    }

    /**
     * Writes the row of a quote (insert or replace).
     *
     * @param int $quoteId
     * @param array<string, mixed> $row
     * @return void
     */
    public function save(int $quoteId, array $row): void
    {
        $data = ['quote_id' => $quoteId] + DeliveryRow::normalize($row);
        $this->resource->getConnection(self::CONNECTION)->insertOnDuplicate(
            $this->resource->getTableName(self::TABLE, self::CONNECTION),
            $data,
            DeliveryRow::COLUMNS
        );
    }

    /**
     * Deletes the row of a quote.
     *
     * @param int $quoteId
     * @return void
     */
    public function delete(int $quoteId): void
    {
        $this->resource->getConnection(self::CONNECTION)->delete(
            $this->resource->getTableName(self::TABLE, self::CONNECTION),
            ['quote_id = ?' => $quoteId]
        );
    }
}
