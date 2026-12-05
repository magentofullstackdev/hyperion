<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Model\Import;

use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory as CategoryCollectionFactory;
use Magento\Framework\DB\Adapter\AdapterInterface;
use Magento\Framework\DB\Select;
use Magento\Framework\Exception\LocalizedException;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionMegaMenu\Model\Cache\Flusher;
use Magentofullstackdev\HyperionMegaMenu\Model\Group;
use Magentofullstackdev\HyperionMegaMenu\Model\Item;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\Item as ItemResource;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\TransactionRunner;

/**
 * "Import from Categories": creates one category item per active category
 * shown in the menu under the group's root category (or the default store's
 * root), keeping the category hierarchy and positions, up to a depth.
 *
 * A category that already has a category item in the group (any item of
 * type category that links to it, imported or added by hand) is skipped, and
 * its subcategories go under that item, so the import can run again after
 * new categories were added. Nothing goes below `Item::MAX_LEVEL`.
 *
 * The items get an empty title: the storefront shows the category name of
 * each store view. The categories are read as plain rows (no category
 * model is loaded), every level is written with one multi-row insert, all
 * in one transaction, and the menu cache is cleaned once.
 */
class CategoryImporter
{
    public const MAX_DEPTH = 3;

    public function __construct(
        private readonly CategoryCollectionFactory $categoryCollectionFactory,
        private readonly StoreManagerInterface $storeManager,
        private readonly ItemResource $itemResource,
        private readonly Flusher $flusher,
        private readonly TransactionRunner $transaction
    ) {
    }

    /**
     * @return int the number of items created
     * @throws LocalizedException a failed write (nothing is kept)
     */
    public function import(Group $group, int $depth = self::MAX_DEPTH): int
    {
        $groupId = (int) $group->getId();
        $defaultStore = $this->storeManager->getDefaultStoreView();
        $rootId = $group->getRootCategoryId() ?? ($defaultStore instanceof Store ? (int) $defaultStore->getRootCategoryId() : 0);
        $depth = max(1, min(self::MAX_DEPTH, $depth));
        $root = $this->categoryCollectionFactory->create()->addIdFilter([$rootId])->getFirstItem();
        if (!(int) $root->getData('entity_id')) {
            return 0;
        }
        $levels = $this->categoryLevels((string) $root->getData('path'), (int) $root->getData('level') + $depth);
        $connection = $this->itemResource->getConnection();
        $table = $this->itemResource->getMainTable();
        $existing = $this->existingCategoryItems($connection, $table, $groupId);
        $nextPosition = $this->nextPositions($connection, $table, $groupId);

        $created = $this->transaction->run(
            $connection,
            fn (): int => $this->insertLevels($connection, $table, $groupId, $rootId, $levels, $existing, $nextPosition),
            'category import of group ' . $groupId
        );
        if ($created > 0) {
            $this->flusher->flushGroup($groupId);
        }

        return $created;
    }

    /**
     * Inserts the items of every level with one statement per level; the
     * items of a level are the parents of the next one.
     *
     * @param array<int, array<int, int>> $levels category id => parent category id, per level
     * @param array{0: array<int, int>, 1: array<int, int>} $existing category id => item id, item id => level
     * @param array<int, int> $nextPosition parent item id => next free position
     * @return int the number of items created
     */
    private function insertLevels(
        AdapterInterface $connection,
        string $table,
        int $groupId,
        int $rootId,
        array $levels,
        array $existing,
        array $nextPosition
    ): int {
        [$itemIdByCategory, $levelByItem] = $existing;
        $created = 0;
        foreach ($levels as $categories) {
            $rows = [];
            foreach ($categories as $categoryId => $parentCategoryId) {
                if (isset($itemIdByCategory[$categoryId])) {
                    continue;
                }
                if ($parentCategoryId === $rootId) {
                    $parentItemId = 0;
                    $level = 0;
                } elseif (isset($itemIdByCategory[$parentCategoryId])) {
                    $parentItemId = $itemIdByCategory[$parentCategoryId];
                    $level = ($levelByItem[$parentItemId] ?? 0) + 1;
                } else {
                    // The parent category is hidden from the menu or was not imported: its subtree is skipped.
                    continue;
                }
                if ($level > Item::MAX_LEVEL) {
                    continue;
                }
                $position = $nextPosition[$parentItemId] ?? 0;
                $nextPosition[$parentItemId] = $position + 1;
                $rows[$categoryId] = [
                    'group_id' => $groupId,
                    'parent_id' => $parentItemId,
                    'level' => $level,
                    'position' => $position,
                    'title' => '',
                    'is_active' => 1,
                    'item_type' => Item::TYPE_CATEGORY,
                    'item_target_value' => (string) $categoryId,
                    'source_category_id' => $categoryId,
                ];
            }
            if ($rows === []) {
                continue;
            }
            $connection->insertMultiple($table, array_values($rows));
            $created += count($rows);
            foreach ($this->createdItemIds($connection, $table, $groupId, array_keys($rows)) as $categoryId => $itemId) {
                $itemIdByCategory[$categoryId] = $itemId;
                $levelByItem[$itemId] = $rows[$categoryId]['level'];
            }
        }

        return $created;
    }

    /**
     * The active menu categories under the root path up to a level, as
     * `category id => parent category id` per level, each level in category
     * position order. Read as plain rows: no category model is built.
     *
     * @return array<int, array<int, int>>
     */
    private function categoryLevels(string $rootPath, int $maxLevel): array
    {
        $collection = $this->categoryCollectionFactory->create();
        $collection->setStoreId(0)
            ->addIsActiveFilter()
            ->addAttributeToFilter('include_in_menu', ['eq' => 1])
            ->addPathsFilter([$rootPath . '/'])
            ->addLevelFilter($maxLevel)
            ->addAttributeToSort('level', 'ASC')
            ->addAttributeToSort('position', 'ASC');
        $select = $collection->getSelect();
        $select->reset(Select::COLUMNS)->columns(['entity_id', 'parent_id', 'level'], 'e');
        $levels = [];
        foreach ($collection->getConnection()->fetchAll($select) as $row) {
            $levels[(int) $row['level']][(int) $row['entity_id']] = (int) $row['parent_id'];
        }
        ksort($levels);

        return $levels;
    }

    /**
     * The category items the group already has (lowest id first when several
     * link to one category) and their levels.
     *
     * @return array{0: array<int, int>, 1: array<int, int>} category id => item id, item id => level
     */
    private function existingCategoryItems(AdapterInterface $connection, string $table, int $groupId): array
    {
        $select = $connection->select()
            ->from($table, ['item_id', 'item_target_value', 'level'])
            ->where('group_id = ?', $groupId)
            ->where('item_type = ?', Item::TYPE_CATEGORY)
            ->order('item_id ASC');
        $itemIdByCategory = [];
        $levelByItem = [];
        foreach ($connection->fetchAll($select) as $row) {
            $categoryId = (int) trim((string) $row['item_target_value']);
            $itemId = (int) $row['item_id'];
            $levelByItem[$itemId] = (int) $row['level'];
            if ($categoryId > 0 && !isset($itemIdByCategory[$categoryId])) {
                $itemIdByCategory[$categoryId] = $itemId;
            }
        }

        return [$itemIdByCategory, $levelByItem];
    }

    /**
     * The next free position under every parent item of the group.
     *
     * @return array<int, int> parent item id => position
     */
    private function nextPositions(AdapterInterface $connection, string $table, int $groupId): array
    {
        $select = $connection->select()
            ->from($table, ['parent_id', 'max_position' => new \Zend_Db_Expr('MAX(position)')])
            ->where('group_id = ?', $groupId)
            ->group('parent_id');
        $next = [];
        foreach ($connection->fetchPairs($select) as $parentId => $max) {
            $next[(int) $parentId] = (int) $max + 1;
        }

        return $next;
    }

    /**
     * The ids the database gave the items just inserted for these categories
     * (the newest item wins when an older one carries the same source category).
     *
     * @param int[] $categoryIds
     * @return array<int, int> category id => item id
     */
    private function createdItemIds(AdapterInterface $connection, string $table, int $groupId, array $categoryIds): array
    {
        $select = $connection->select()
            ->from($table, ['source_category_id', 'item_id'])
            ->where('source_category_id IN (?)', $categoryIds)
            ->where('group_id = ?', $groupId)
            ->where('item_type = ?', Item::TYPE_CATEGORY)
            ->order('item_id ASC');
        $ids = [];
        foreach ($connection->fetchPairs($select) as $categoryId => $itemId) {
            $ids[(int) $categoryId] = (int) $itemId;
        }

        return $ids;
    }
}
