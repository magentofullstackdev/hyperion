<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Test\Unit\Model\Admin;

use Magento\Catalog\Model\ResourceModel\Category\Collection as CategoryCollection;
use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory as CategoryCollectionFactory;
use Magento\Framework\DataObject;
use Magentofullstackdev\HyperionMegaMenu\Model\Admin\TreeData;
use Magentofullstackdev\HyperionMegaMenu\Model\Item;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\Item\Collection as ItemCollection;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\Item\CollectionFactory as ItemCollectionFactory;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\ItemStore;
use Magentofullstackdev\HyperionMegaMenu\Model\Source\ItemType;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionMegaMenu\Model\Admin\TreeData
 */
class TreeDataTest extends TestCase
{
    private const GROUP_ID = 5;

    /** @var Item[] */
    private array $items = [];

    /** @var array<int, array<string, mixed>> store rows keyed by item id */
    private array $storeRows = [];

    /** @var array<int, array{0: int, 1: int[]}> store id and category ids of every name lookup */
    private array $nameLookups = [];

    protected function setUp(): void
    {
        $this->items = [
            $this->item(1, ['title' => '', 'item_type' => Item::TYPE_CATEGORY, 'item_target_value' => '12']),
            $this->item(2, ['title' => 'Gear', 'item_type' => Item::TYPE_CATEGORY, 'item_target_value' => '13']),
            $this->item(3, ['title' => 'Sale', 'item_type' => Item::TYPE_CUSTOM, 'item_target_value' => '/sale']),
        ];
    }

    public function testACategoryItemWithoutATitleCarriesTheCategoryNameOfTheStoreView(): void
    {
        $nodes = $this->byId($this->treeData()->get(self::GROUP_ID, 2)['nodes']);

        self::assertSame('', $nodes[1]['title']);
        self::assertSame('Damen', $nodes[1]['live_title']);
        self::assertNull($nodes[2]['live_title']);
        self::assertNull($nodes[3]['live_title']);
        self::assertSame([[2, [12]]], $this->nameLookups, 'one lookup, only for the items without a title');
    }

    public function testAStoreTitleWinsOverTheCategoryName(): void
    {
        $this->storeRows = [1 => ['item_id' => 1, 'title' => 'Frauen']];

        $nodes = $this->byId($this->treeData()->get(self::GROUP_ID, 2)['nodes']);

        self::assertSame('Frauen', $nodes[1]['title']);
        self::assertNull($nodes[1]['live_title']);
        self::assertSame([], $this->nameLookups);
    }

    public function testTheTypeBadgeIsTheTranslatableShortLabel(): void
    {
        $nodes = $this->byId($this->treeData()->get(self::GROUP_ID, 0)['nodes']);

        self::assertSame('Category', $nodes[1]['type_label']);
        self::assertSame('URL', $nodes[3]['type_label']);
    }

    public function testTheLabelOfACategoryItemWithoutATitleIsTheCategoryName(): void
    {
        $treeData = $this->treeData();

        self::assertSame('Damen', $treeData->getLabel($this->items[0], 2));
        self::assertSame('Sale', $treeData->getLabel($this->items[2], 2));
    }

    /**
     * @param array<int, array<string, mixed>> $nodes
     * @return array<int, array<string, mixed>>
     */
    private function byId(array $nodes): array
    {
        $byId = [];
        foreach ($nodes as $node) {
            $byId[$node['id']] = $node;
            $byId += $this->byId($node['children']);
        }

        return $byId;
    }

    /**
     * @param array<string, mixed> $data
     */
    private function item(int $id, array $data): Item
    {
        $item = new class extends Item {
            public function __construct()
            {
            }
        };
        $item->setData($data + ['group_id' => self::GROUP_ID, 'parent_id' => 0, 'level' => 0, 'position' => $id, 'is_active' => 1]);
        $item->setId($id);

        return $item;
    }

    private function treeData(): TreeData
    {
        $itemCollection = $this->createStub(ItemCollection::class);
        $itemCollection->method('addGroupFilter')->willReturnSelf();
        $itemCollection->method('getItems')->willReturnCallback(fn (): array => $this->items);
        $itemCollectionFactory = $this->createStub(ItemCollectionFactory::class);
        $itemCollectionFactory->method('create')->willReturn($itemCollection);

        $itemStore = $this->createStub(ItemStore::class);
        $itemStore->method('getRowsForGroup')->willReturnCallback(fn (): array => $this->storeRows);

        $categoryFactory = $this->createStub(CategoryCollectionFactory::class);
        $categoryFactory->method('create')->willReturnCallback(function (): CategoryCollection {
            $storeId = 0;
            $ids = [];
            $collection = $this->createStub(CategoryCollection::class);
            $collection->method('setStoreId')->willReturnCallback(function ($id) use (&$storeId, $collection) {
                $storeId = (int) $id;

                return $collection;
            });
            $collection->method('addAttributeToSelect')->willReturnSelf();
            $collection->method('addIdFilter')->willReturnCallback(function ($filter) use (&$ids, $collection) {
                $ids = array_map('intval', (array) $filter);

                return $collection;
            });
            $collection->method('getItems')->willReturnCallback(function () use (&$storeId, &$ids): array {
                $this->nameLookups[] = [$storeId, $ids];
                $names = [12 => 'Damen', 13 => 'Ausrüstung'];
                $items = [];
                foreach ($ids as $id) {
                    $items[$id] = new DataObject(['entity_id' => (string) $id, 'name' => $names[$id] ?? '']);
                }

                return $items;
            });

            return $collection;
        });

        return new TreeData($itemCollectionFactory, $itemStore, new ItemType(), $categoryFactory);
    }
}
