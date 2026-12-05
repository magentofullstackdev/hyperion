<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel;

use Magento\Framework\Exception\LocalizedException;
use Magento\Framework\Model\AbstractModel;
use Magento\Framework\Model\ResourceModel\Db\AbstractDb;
use Magentofullstackdev\HyperionMegaMenu\Model\Item as ItemModel;

class Item extends AbstractDb
{
    public const TABLE = 'hyperion_megamenu_item';

    protected function _construct(): void
    {
        $this->_init(self::TABLE, 'item_id');
    }

    /**
     * Normalizes the list columns (arrays from the admin form), clamps the
     * numeric fields, checks the text lengths, keeps the level consistent
     * with the parent (at most `Item::MAX_LEVEL`) and forgets the imported
     * category of an item that no longer links to it.
     *
     * @param AbstractModel $object
     * @return $this
     * @throws LocalizedException a text longer than its column, or an item below the deepest level
     */
    protected function _beforeSave(AbstractModel $object)
    {
        foreach (['customer_group_ids', 'store_ids'] as $field) {
            $raw = $object->getData($field);
            if (is_array($raw)) {
                $ids = ItemModel::idList($raw);
                $object->setData($field, $ids === [] ? null : implode(',', $ids));
            } elseif ($raw !== null && trim((string) $raw) === '') {
                $object->setData($field, null);
            }
        }
        $type = (string) $object->getData('item_type');
        $type = in_array($type, ItemModel::TYPES, true) ? $type : ItemModel::TYPE_CUSTOM;
        $object->setData('item_type', $type);
        $object->setData('title', (string) $object->getData('title'));
        $object->setData('dropdown_width', max(0, min(12, (int) $object->getData('dropdown_width'))));
        $object->setData('children_depth', max(0, min(ItemModel::MAX_CHILDREN_DEPTH, (int) $object->getData('children_depth'))));
        $object->setData('url_target', (string) $object->getData('url_target') === '_blank' ? '_blank' : '_self');
        $object->setData('badge_color', ItemValueRules::badgeColor($object->getData('badge_color')));
        if (trim((string) $object->getData('badge_text')) === '') {
            $object->setData('badge_text', null);
        }
        ItemValueRules::assertLengths($object->getData());
        $sourceCategoryId = (int) $object->getData('source_category_id');
        if ($sourceCategoryId > 0
            && ($type !== ItemModel::TYPE_CATEGORY || (int) trim((string) $object->getData('item_target_value')) !== $sourceCategoryId)
        ) {
            $object->setData('source_category_id', null);
        }
        $parentId = (int) $object->getData('parent_id');
        $object->setData('parent_id', max(0, $parentId));
        $level = $parentId > 0 ? $this->getLevelOf($parentId) + 1 : 0;
        if ($level > ItemModel::MAX_LEVEL) {
            throw new LocalizedException(__('A menu is at most %1 levels deep.', ItemModel::MAX_LEVEL + 1));
        }
        $object->setData('level', $level);

        return parent::_beforeSave($object);
    }

    public function getLevelOf(int $itemId): int
    {
        $connection = $this->getConnection();
        $select = $connection->select()->from($this->getMainTable(), 'level')->where('item_id = ?', $itemId);

        return (int) $connection->fetchOne($select);
    }

    /**
     * Next free position under a parent.
     */
    public function getNextPosition(int $groupId, int $parentId): int
    {
        $connection = $this->getConnection();
        $select = $connection->select()
            ->from($this->getMainTable(), new \Zend_Db_Expr('MAX(position)'))
            ->where('group_id = ?', $groupId)
            ->where('parent_id = ?', $parentId);
        $max = $connection->fetchOne($select);

        return is_numeric($max) ? (int) $max + 1 : 0;
    }

    /**
     * Ids of the item and every descendant (the tree is at most four levels deep).
     *
     * @return int[]
     */
    public function getSubtreeIds(int $itemId): array
    {
        $connection = $this->getConnection();
        $ids = [$itemId];
        $frontier = [$itemId];
        for ($depth = 0; $depth <= ItemModel::MAX_LEVEL && $frontier !== []; $depth++) {
            $select = $connection->select()->from($this->getMainTable(), 'item_id')->where('parent_id IN (?)', $frontier);
            $frontier = array_map('intval', $connection->fetchCol($select));
            $ids = array_merge($ids, $frontier);
        }

        return array_values(array_unique($ids));
    }

    /**
     * Rewrites `level` of every descendant after a move (one statement per level).
     */
    public function relevelSubtree(int $itemId, int $level): void
    {
        $connection = $this->getConnection();
        $frontier = [$itemId];
        for ($depth = $level + 1; $depth <= ItemModel::MAX_LEVEL + 1 && $frontier !== []; $depth++) {
            $select = $connection->select()->from($this->getMainTable(), 'item_id')->where('parent_id IN (?)', $frontier);
            $frontier = array_map('intval', $connection->fetchCol($select));
            if ($frontier !== []) {
                $connection->update($this->getMainTable(), ['level' => $depth], ['item_id IN (?)' => $frontier]);
            }
        }
    }

    /**
     * Ids of the children of a parent (0 = the root level) in a group.
     *
     * @return int[]
     */
    public function getChildIds(int $groupId, int $parentId): array
    {
        $connection = $this->getConnection();
        $select = $connection->select()
            ->from($this->getMainTable(), 'item_id')
            ->where('group_id = ?', $groupId)
            ->where('parent_id = ?', $parentId);

        return array_map('intval', $connection->fetchCol($select));
    }

    /**
     * The `store_ids` column of the given items, keyed by item id.
     *
     * @param int[] $itemIds
     * @return array<int, string|null>
     */
    public function getStoreIdsOf(array $itemIds): array
    {
        if ($itemIds === []) {
            return [];
        }
        $connection = $this->getConnection();
        $select = $connection->select()
            ->from($this->getMainTable(), ['item_id', 'store_ids'])
            ->where('item_id IN (?)', array_map('intval', $itemIds));
        $storeIds = [];
        foreach ($connection->fetchPairs($select) as $itemId => $value) {
            $storeIds[(int) $itemId] = $value === null ? null : (string) $value;
        }

        return $storeIds;
    }

    /**
     * Deletes the given items with one statement (their store values go with them, foreign key cascade).
     * The caller cleans the menu cache.
     *
     * @param int[] $itemIds
     */
    public function deleteItems(array $itemIds): void
    {
        if ($itemIds !== []) {
            $this->getConnection()->delete($this->getMainTable(), ['item_id IN (?)' => array_map('intval', $itemIds)]);
        }
    }

    /**
     * Writes the positions of the children of a parent in the given order.
     * Default scope: the `position` column, and the store view positions of
     * those children are cleared, so every store view follows the new order.
     * A store view: its store rows. Ids that are not children of the parent
     * are ignored. Ids may arrive as numeric strings (request values): they
     * are cast, and a repeated id keeps its first position.
     *
     * @param array<int|numeric-string> $orderedIds
     */
    public function reorder(int $groupId, int $parentId, array $orderedIds, int $storeId, ItemStore $itemStore): void
    {
        $children = $this->getChildIds($groupId, $parentId);
        $orderedIds = array_values(array_intersect(array_unique(array_map('intval', $orderedIds)), $children));
        $connection = $this->getConnection();
        foreach ($orderedIds as $position => $id) {
            if ($storeId === 0) {
                $connection->update($this->getMainTable(), ['position' => $position], ['item_id = ?' => $id]);
            } else {
                $itemStore->saveValues($id, $storeId, ['position' => $position]);
            }
        }
        if ($storeId === 0) {
            $itemStore->clearPositions($children);
        }
    }
}
