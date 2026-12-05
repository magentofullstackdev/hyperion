<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Test\Unit\Model\ResourceModel;

use Magento\Framework\DB\Adapter\AdapterInterface;
use Magento\Framework\Exception\LocalizedException;
use Magento\Framework\Model\AbstractModel;
use Magentofullstackdev\HyperionMegaMenu\Model\Item;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\Item as ItemResource;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\ItemStore;
use Magentofullstackdev\HyperionMegaMenu\Test\Unit\RecordingConnectionTrait;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\Item
 */
class ItemTest extends TestCase
{
    use RecordingConnectionTrait;

    private const GROUP_ID = 5;
    private const PARENT_ID = 7;

    /** @var int[] the children of the parent in the database */
    private array $children = [3, 4, 5];

    public function testADefaultScopeReorderWritesThePositionsAndClearsTheStorePositionsOfTheSiblings(): void
    {
        $itemStore = $this->createMock(ItemStore::class);
        $itemStore->expects(self::never())->method('saveValues');
        $itemStore->expects(self::once())->method('clearPositions')->with([3, 4, 5]);

        $this->resource()->reorder(self::GROUP_ID, self::PARENT_ID, [5, 3, 4], 0, $itemStore);

        $positions = [];
        foreach ($this->dbArgs('update') as [, $bind, $where]) {
            $positions[$where['item_id = ?']] = $bind['position'];
        }
        self::assertSame([5 => 0, 3 => 1, 4 => 2], $positions);
    }

    public function testADefaultScopeReorderIgnoresIdsThatAreNotChildrenOfTheParent(): void
    {
        $itemStore = $this->createMock(ItemStore::class);
        $itemStore->expects(self::once())->method('clearPositions')->with([3, 4, 5]);

        $this->resource()->reorder(self::GROUP_ID, self::PARENT_ID, [99, 4, 3, 5], 0, $itemStore);

        $ids = array_map(static fn (array $args): int => $args[2]['item_id = ?'], $this->dbArgs('update'));
        self::assertSame([4, 3, 5], $ids);
    }

    public function testAStoreViewReorderWritesStorePositionsOnlyForTheChildrenOfTheParent(): void
    {
        $writes = [];
        $itemStore = $this->createMock(ItemStore::class);
        $itemStore->expects(self::exactly(2))->method('saveValues')->willReturnCallback(
            static function (int $itemId, int $storeId, array $values) use (&$writes): void {
                $writes[] = [$itemId, $storeId, $values];
            }
        );
        $itemStore->expects(self::never())->method('clearPositions');

        $this->resource()->reorder(self::GROUP_ID, self::PARENT_ID, ['5', '99', '3', '5'], 2, $itemStore);

        self::assertSame([[5, 2, ['position' => 0]], [3, 2, ['position' => 1]]], $writes);
        self::assertSame([], $this->dbArgs('update'), 'the default positions stay as they are');
    }

    public function testAnItemBelowTheDeepestLevelIsRefused(): void
    {
        $this->expectException(LocalizedException::class);
        $this->expectExceptionMessage('A menu is at most 4 levels deep.');

        $this->beforeSave($this->resource(Item::MAX_LEVEL), $this->item(['parent_id' => self::PARENT_ID]));
    }

    public function testAnItemOnTheDeepestLevelIsAccepted(): void
    {
        $item = $this->item(['parent_id' => self::PARENT_ID]);

        $this->beforeSave($this->resource(Item::MAX_LEVEL - 1), $item);

        self::assertSame(Item::MAX_LEVEL, $item->getLevel());
    }

    public function testRetargetingAnImportedCategoryItemClearsItsSourceCategory(): void
    {
        $item = $this->item(['item_type' => Item::TYPE_CATEGORY, 'item_target_value' => '12', 'source_category_id' => 11]);

        $this->beforeSave($this->resource(), $item);

        self::assertNull($item->getData('source_category_id'));
    }

    public function testChangingTheTypeOfAnImportedItemClearsItsSourceCategory(): void
    {
        $item = $this->item(['item_type' => Item::TYPE_CUSTOM, 'item_target_value' => '/sale', 'source_category_id' => 11]);

        $this->beforeSave($this->resource(), $item);

        self::assertNull($item->getData('source_category_id'));
    }

    public function testAnImportedItemThatKeepsItsCategoryKeepsItsSource(): void
    {
        $item = $this->item(['item_type' => Item::TYPE_CATEGORY, 'item_target_value' => ' 11 ', 'source_category_id' => '11']);

        $this->beforeSave($this->resource(), $item);

        self::assertSame(11, (int) $item->getData('source_category_id'));
    }

    public function testATitleLongerThanItsColumnIsRefused(): void
    {
        $this->expectException(LocalizedException::class);
        $this->expectExceptionMessage('Title can be at most 255 characters long.');

        $this->beforeSave($this->resource(), $this->item(['title' => str_repeat('a', 256)]));
    }

    public function testAnEmptyTitleIsStoredAsAnEmptyString(): void
    {
        $item = $this->item(['item_type' => Item::TYPE_CATEGORY, 'item_target_value' => '11', 'title' => null]);

        $this->beforeSave($this->resource(), $item);

        self::assertSame('', $item->getData('title'));
    }

    private function beforeSave(ItemResource $resource, AbstractModel $item): void
    {
        (new \ReflectionMethod(ItemResource::class, '_beforeSave'))->invoke($resource, $item);
    }

    /**
     * @param array<string, mixed> $data
     */
    private function item(array $data): Item
    {
        $item = new class extends Item {
            public function __construct()
            {
            }
        };
        $item->setData($data + ['group_id' => self::GROUP_ID, 'title' => 'Sale', 'item_type' => Item::TYPE_CUSTOM]);

        return $item;
    }

    private function resource(int $parentLevel = 0): ItemResource
    {
        $connection = $this->recordingConnection(
            fn (string $method, array $parts) => $method === 'fetchCol'
                && self::whereValue($parts, 'parent_id = ?') === self::PARENT_ID
                && self::whereValue($parts, 'group_id = ?') === self::GROUP_ID
                    ? $this->children
                    : ($method === 'fetchOne' ? $parentLevel : [])
        );

        return new class ($connection) extends ItemResource {
            public function __construct(private readonly AdapterInterface $testConnection)
            {
            }

            /**
             * @return AdapterInterface
             */
            public function getConnection()
            {
                return $this->testConnection;
            }

            /**
             * @return string
             */
            public function getMainTable()
            {
                return self::TABLE;
            }
        };
    }
}
