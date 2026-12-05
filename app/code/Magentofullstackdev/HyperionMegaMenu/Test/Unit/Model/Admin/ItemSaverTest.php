<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Test\Unit\Model\Admin;

use Magento\Framework\Exception\LocalizedException;
use Magentofullstackdev\HyperionMegaMenu\Model\Admin\ItemSaver;
use Magentofullstackdev\HyperionMegaMenu\Model\Cache\Flusher;
use Magentofullstackdev\HyperionMegaMenu\Model\Item;
use Magentofullstackdev\HyperionMegaMenu\Model\ItemFactory;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\Item as ItemResource;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\ItemStore;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\TransactionRunner;
use Magentofullstackdev\HyperionMegaMenu\Test\Unit\RecordingConnectionTrait;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionMegaMenu\Model\Admin\ItemSaver
 */
class ItemSaverTest extends TestCase
{
    use RecordingConnectionTrait;

    private const GROUP_ID = 5;

    /** @var array<int, array<string, mixed>> the stored items, keyed by id */
    private array $rows = [];

    /** @var array<int, array<string, mixed>> the data of every item handed to the item resource */
    private array $savedItems = [];

    /** @var array<int, array{0: int, 1: int, 2: array<string, mixed>}> every ItemStore::saveValues() call */
    private array $storeWrites = [];

    /** @var array<int, int[]> every ItemResource::deleteItems() call */
    private array $deletedIds = [];

    /** @var array<int, array{0: int, 1: int, 2: int[], 3: int}> every ItemResource::reorder() call */
    private array $reorders = [];

    /** @var string|null an item resource method that throws */
    private ?string $failingResourceMethod = null;

    public function testANewItemInAStoreViewIsSavedOnceAsAnItemOfThatStoreView(): void
    {
        $item = $this->saver()->save(
            ['item_id' => 0, 'group_id' => self::GROUP_ID, 'title' => 'Outlet', 'item_type' => 'custom', 'target_custom' => '/outlet'],
            2
        );

        self::assertCount(1, $this->savedItems, 'one write through the item resource');
        self::assertSame([2], $this->savedItems[0]['store_ids']);
        self::assertSame('/outlet', $this->savedItems[0]['item_target_value']);
        self::assertSame([2], $item->getStoreIds());
        self::assertSame([], $this->storeWrites, 'no store value row for an item the store view owns');
    }

    public function testAStoreViewOverridesTheTargetOfASharedItemWhenUseDefaultIsNotPosted(): void
    {
        $this->rows[9] = $this->row(['item_target_value' => '/default']);

        $this->saver()->save(
            [
                'item_id' => 9,
                'group_id' => self::GROUP_ID,
                'target_custom' => '/store-two',
                'use_default' => ['title' => '1', 'badge_text' => '1', 'badge_color' => '1', 'is_active' => '1'],
            ],
            2
        );

        self::assertSame([], $this->savedItems, 'the shared item itself is not written from a store view');
        self::assertCount(1, $this->storeWrites);
        [$itemId, $storeId, $values] = $this->storeWrites[0];
        self::assertSame(9, $itemId);
        self::assertSame(2, $storeId);
        self::assertSame('/store-two', $values['item_target_value']);
        self::assertNull($values['title']);
        self::assertNull($values['is_active']);
    }

    public function testAStoreViewFallsBackToTheDefaultTargetWhenUseDefaultIsPosted(): void
    {
        $this->rows[9] = $this->row(['item_target_value' => '/default']);

        $this->saver()->save(
            [
                'item_id' => 9,
                'group_id' => self::GROUP_ID,
                'title' => 'Saldi',
                'use_default' => ['item_target_value' => '1'],
            ],
            2
        );

        self::assertCount(1, $this->storeWrites);
        $values = $this->storeWrites[0][2];
        self::assertNull($values['item_target_value']);
        self::assertSame('Saldi', $values['title']);
    }

    public function testAnItemFormPostWithoutCustomerGroupsClearsTheRestriction(): void
    {
        $this->rows[9] = $this->row(['customer_group_ids' => '1,2', 'store_ids' => '3,4']);

        $this->saver()->save(
            ['item_id' => 9, 'group_id' => self::GROUP_ID, 'title' => 'Sale', 'item_type' => 'custom', 'store_ids' => ['3', '4']],
            0
        );

        self::assertCount(1, $this->savedItems);
        self::assertSame([], $this->savedItems[0]['customer_group_ids']);
        self::assertSame(['3', '4'], $this->savedItems[0]['store_ids']);
    }

    public function testADefaultScopePostWithoutStoreViewsClearsTheStoreRestriction(): void
    {
        $this->rows[9] = $this->row(['store_ids' => '3,4']);

        $this->saver()->save(
            ['item_id' => 9, 'group_id' => self::GROUP_ID, 'title' => 'Sale', 'item_type' => 'custom'],
            0
        );

        self::assertCount(1, $this->savedItems);
        self::assertSame([], $this->savedItems[0]['store_ids']);
    }

    public function testAStoreViewSaveOfItsOwnItemKeepsTheOwnership(): void
    {
        $this->rows[9] = $this->row(['store_ids' => '2', 'customer_group_ids' => '1']);

        $this->saver()->save(
            ['item_id' => 9, 'group_id' => self::GROUP_ID, 'title' => 'Outlet', 'item_type' => 'custom'],
            2
        );

        self::assertCount(1, $this->savedItems);
        self::assertSame([2], $this->savedItems[0]['store_ids']);
        self::assertSame([], $this->savedItems[0]['customer_group_ids']);
        self::assertSame([], $this->storeWrites);
    }

    public function testAPostWithoutTheTitleLeavesTheRestrictionsAlone(): void
    {
        $this->rows[9] = $this->row(['store_ids' => '3,4', 'customer_group_ids' => '1,2']);

        $this->saver()->save(['item_id' => 9, 'group_id' => self::GROUP_ID, 'badge_text' => 'NEW'], 0);

        self::assertCount(1, $this->savedItems);
        self::assertSame('3,4', $this->savedItems[0]['store_ids']);
        self::assertSame('1,2', $this->savedItems[0]['customer_group_ids']);
    }

    public function testAnItemOfAnotherMenuIsRefused(): void
    {
        $this->rows[9] = $this->row(['group_id' => 6]);
        $saver = $this->saver();

        try {
            $saver->save(['item_id' => 9, 'group_id' => self::GROUP_ID, 'title' => 'Hijacked', 'item_type' => 'custom'], 0);
            self::fail('The save of an item of another menu must throw.');
        } catch (LocalizedException $e) {
            self::assertSame('The item does not belong to this menu.', $e->getMessage());
        }

        self::assertSame([], $this->savedItems);
        self::assertSame([], $this->storeWrites);
    }

    public function testACategoryItemSavedWithoutATitleKeepsTheTitleEmptyForTheLiveCategoryName(): void
    {
        $this->saver()->save(
            ['item_id' => 0, 'group_id' => self::GROUP_ID, 'title' => '  ', 'item_type' => 'category', 'target_category' => '12'],
            0
        );

        self::assertCount(1, $this->savedItems);
        self::assertSame('', $this->savedItems[0]['title']);
        self::assertSame('12', $this->savedItems[0]['item_target_value']);
    }

    public function testAnItemOfAnotherTypeWithoutATitleIsRefused(): void
    {
        $saver = $this->saver();

        try {
            $saver->save(['item_id' => 0, 'group_id' => self::GROUP_ID, 'title' => '', 'item_type' => 'custom', 'target_custom' => '/sale'], 0);
            self::fail('An item without a title must be refused unless it is a category item.');
        } catch (LocalizedException $e) {
            self::assertSame('The title is required.', $e->getMessage());
        }

        self::assertSame([], $this->savedItems);
    }

    public function testMovingAnItemToAnotherParentRunsInOneTransactionAndFlushesOnce(): void
    {
        $this->rows[7] = $this->row(['title' => 'Women']);
        $this->rows[9] = $this->row();
        $flusher = $this->createMock(Flusher::class);
        $flusher->expects(self::once())->method('flushGroup')->with(self::GROUP_ID);
        $saver = $this->saver($flusher);

        $saver->move($this->loadRow($saver, 9), 7, [9], 0);

        self::assertSame(['beginTransaction', 'commit'], $this->dbMethods());
        self::assertSame(7, $this->savedItems[0]['parent_id']);
        self::assertSame([[self::GROUP_ID, 7, [9], 0]], $this->reorders);
    }

    public function testAFailedMoveRollsBackLogsAndFlushesNothing(): void
    {
        $this->rows[7] = $this->row(['title' => 'Women']);
        $this->rows[9] = $this->row();
        $this->failingResourceMethod = 'reorder';
        $flusher = $this->createMock(Flusher::class);
        $flusher->expects(self::never())->method('flushGroup');
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $saver = $this->saver($flusher, $logger);

        try {
            $saver->move($this->loadRow($saver, 9), 7, [9], 0);
            self::fail('A failed move must throw.');
        } catch (LocalizedException $e) {
            self::assertSame('Something went wrong, see the log.', $e->getMessage());
        }

        self::assertSame(['beginTransaction', 'rollBack'], $this->dbMethods());
    }

    public function testDeletingAnItemRemovesItsSubtreeInOneTransactionAndFlushesOnce(): void
    {
        $this->rows[9] = $this->row();
        $this->rows[10] = $this->row(['parent_id' => 9, 'level' => 1]);
        $this->rows[11] = $this->row(['parent_id' => 10, 'level' => 2]);
        $flusher = $this->createMock(Flusher::class);
        $flusher->expects(self::once())->method('flushGroup')->with(self::GROUP_ID);
        $saver = $this->saver($flusher);

        $saver->delete($this->loadRow($saver, 9), 0);

        self::assertSame(['beginTransaction', 'commit'], $this->dbMethods());
        self::assertCount(1, $this->deletedIds);
        self::assertEqualsCanonicalizing([9, 10, 11], $this->deletedIds[0]);
    }

    public function testAFailedDeleteRollsBackAndFlushesNothing(): void
    {
        $this->rows[9] = $this->row();
        $this->failingResourceMethod = 'deleteItems';
        $flusher = $this->createMock(Flusher::class);
        $flusher->expects(self::never())->method('flushGroup');
        $saver = $this->saver($flusher);

        $this->expectException(LocalizedException::class);
        $this->expectExceptionMessage('Something went wrong, see the log.');
        try {
            $saver->delete($this->loadRow($saver, 9), 0);
        } finally {
            self::assertSame(['beginTransaction', 'rollBack'], $this->dbMethods());
        }
    }

    public function testAStoreViewCannotDeleteItsOwnItemWhenSubItemsOfOtherStoreViewsAreUnderIt(): void
    {
        $this->rows[9] = $this->row(['store_ids' => '2']);
        $this->rows[10] = $this->row(['parent_id' => 9, 'level' => 1]);
        $saver = $this->saver();

        try {
            $saver->delete($this->loadRow($saver, 9), 2);
            self::fail('Deleting shared sub-items from a store view must be refused.');
        } catch (LocalizedException $e) {
            self::assertSame(
                'Other store views show sub-items of this item: delete it from Default Config.',
                $e->getMessage()
            );
        }

        self::assertSame([], $this->deletedIds);
        self::assertSame([], $this->dbCalls);
    }

    public function testAStoreViewDeletesItsOwnItemWithItsOwnSubItems(): void
    {
        $this->rows[9] = $this->row(['store_ids' => '2']);
        $this->rows[10] = $this->row(['parent_id' => 9, 'level' => 1, 'store_ids' => '2']);
        $saver = $this->saver();

        $saver->delete($this->loadRow($saver, 9), 2);

        self::assertCount(1, $this->deletedIds);
        self::assertEqualsCanonicalizing([9, 10], $this->deletedIds[0]);
    }

    /**
     * @param array<string, mixed> $overrides
     * @return array<string, mixed>
     */
    private function row(array $overrides = []): array
    {
        return $overrides + [
            'group_id' => self::GROUP_ID,
            'parent_id' => 0,
            'level' => 0,
            'position' => 0,
            'title' => 'Sale',
            'is_active' => 1,
            'item_type' => 'custom',
            'item_target_value' => '/sale',
            'customer_group_ids' => null,
            'store_ids' => null,
        ];
    }

    private function loadRow(ItemSaver $saver, int $id): Item
    {
        $item = $saver->load($id);
        self::assertNotNull($item);

        return $item;
    }

    /**
     * @return int[] the item and its descendants in the stored rows
     */
    private function subtree(int $itemId): array
    {
        $ids = [$itemId];
        foreach ($this->rows as $id => $row) {
            if ((int) $row['parent_id'] === $itemId) {
                $ids = array_merge($ids, $this->subtree($id));
            }
        }

        return $ids;
    }

    private function saver(?Flusher $flusher = null, ?LoggerInterface $logger = null): ItemSaver
    {
        $factory = $this->createStub(ItemFactory::class);
        $factory->method('create')->willReturnCallback(static fn (): Item => new class extends Item {
            public function __construct()
            {
            }
        });

        $fail = function (string $method): void {
            if ($this->failingResourceMethod === $method) {
                throw new \RuntimeException('Lock wait timeout exceeded');
            }
        };
        $resource = $this->createStub(ItemResource::class);
        $resource->method('getConnection')->willReturn($this->recordingConnection(static fn () => null));
        $resource->method('load')->willReturnCallback(function (Item $item, $id) use ($resource) {
            if (isset($this->rows[(int) $id])) {
                $item->setData($this->rows[(int) $id] + ['item_id' => (int) $id]);
                $item->setId((int) $id);
            }

            return $resource;
        });
        $resource->method('getNextPosition')->willReturn(0);
        $resource->method('save')->willReturnCallback(function (Item $item) use ($resource) {
            $this->savedItems[] = $item->getData();

            return $resource;
        });
        $resource->method('getSubtreeIds')->willReturnCallback(fn (int $itemId): array => $this->subtree($itemId));
        $resource->method('getLevelOf')->willReturnCallback(fn (int $itemId): int => (int) ($this->rows[$itemId]['level'] ?? 0));
        $resource->method('getStoreIdsOf')->willReturnCallback(function (array $ids): array {
            $storeIds = [];
            foreach ($ids as $id) {
                $storeIds[$id] = $this->rows[$id]['store_ids'] ?? null;
            }

            return $storeIds;
        });
        $resource->method('deleteItems')->willReturnCallback(function (array $ids) use ($fail): void {
            $fail('deleteItems');
            $this->deletedIds[] = $ids;
        });
        $resource->method('reorder')->willReturnCallback(
            function (int $groupId, int $parentId, array $order, int $storeId) use ($fail): void {
                $fail('reorder');
                $this->reorders[] = [$groupId, $parentId, $order, $storeId];
            }
        );

        $itemStore = $this->createStub(ItemStore::class);
        $itemStore->method('saveValues')->willReturnCallback(function (int $itemId, int $storeId, array $values): void {
            $this->storeWrites[] = [$itemId, $storeId, $values];
        });

        return new ItemSaver(
            $factory,
            $resource,
            $itemStore,
            $flusher ?? $this->createStub(Flusher::class),
            new TransactionRunner($logger ?? $this->createStub(LoggerInterface::class))
        );
    }
}
