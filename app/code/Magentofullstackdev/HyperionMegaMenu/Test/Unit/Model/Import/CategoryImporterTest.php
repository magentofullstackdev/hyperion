<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Test\Unit\Model\Import;

use Magento\Catalog\Model\ResourceModel\Category\Collection as CategoryCollection;
use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory as CategoryCollectionFactory;
use Magento\Framework\DataObject;
use Magento\Framework\Exception\LocalizedException;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionMegaMenu\Model\Cache\Flusher;
use Magentofullstackdev\HyperionMegaMenu\Model\Group;
use Magentofullstackdev\HyperionMegaMenu\Model\Import\CategoryImporter;
use Magentofullstackdev\HyperionMegaMenu\Model\Item;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\Item as ItemResource;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\TransactionRunner;
use Magentofullstackdev\HyperionMegaMenu\Test\Unit\RecordingConnectionTrait;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionMegaMenu\Model\Import\CategoryImporter
 */
class CategoryImporterTest extends TestCase
{
    use RecordingConnectionTrait;

    private const GROUP_ID = 5;
    private const ROOT_ID = 2;
    private const FIRST_NEW_ITEM_ID = 100;

    /** @var array<int, array<string, string>> the categories of the menu under the root, by level and position */
    private array $categories = [];

    /** @var array<int, array<string, mixed>> the category items the group already has */
    private array $existing = [];

    /** @var array<int, int> highest position per parent item */
    private array $maxPositions = [];

    private int $modelLoads = 0;

    protected function setUp(): void
    {
        $this->categories = [
            $this->category(10, self::ROOT_ID, 2),
            $this->category(11, self::ROOT_ID, 2),
            $this->category(20, 10, 3),
            $this->category(21, 10, 3),
            $this->category(40, 99, 3),
            $this->category(30, 20, 4),
        ];
    }

    public function testAFirstImportInsertsOneBatchPerLevelInOneTransactionAndFlushesOnce(): void
    {
        $flusher = $this->createMock(Flusher::class);
        $flusher->expects(self::once())->method('flushGroup')->with(self::GROUP_ID);

        $created = $this->importer($flusher)->import($this->group());

        self::assertSame(5, $created);
        self::assertSame(['beginTransaction', 'insertMultiple', 'insertMultiple', 'insertMultiple', 'commit'], $this->dbMethods());
        self::assertSame(0, $this->modelLoads, 'no category model is loaded');
        $rows = $this->insertedRows();
        self::assertSame([10, 11, 20, 21, 30], array_keys($rows));
        self::assertSame(['parent_id' => 0, 'level' => 0, 'position' => 0], $this->place($rows[10]));
        self::assertSame(['parent_id' => 0, 'level' => 0, 'position' => 1], $this->place($rows[11]));
        self::assertSame(['parent_id' => self::FIRST_NEW_ITEM_ID, 'level' => 1, 'position' => 0], $this->place($rows[20]));
        self::assertSame(['parent_id' => self::FIRST_NEW_ITEM_ID, 'level' => 1, 'position' => 1], $this->place($rows[21]));
        self::assertSame(['parent_id' => self::FIRST_NEW_ITEM_ID + 2, 'level' => 2, 'position' => 0], $this->place($rows[30]));
    }

    public function testImportedItemsHaveAnEmptyTitleSoTheStorefrontShowsTheLiveCategoryName(): void
    {
        $this->importer()->import($this->group());

        foreach ($this->insertedRows() as $categoryId => $row) {
            self::assertSame('', $row['title']);
            self::assertSame(Item::TYPE_CATEGORY, $row['item_type']);
            self::assertSame((string) $categoryId, $row['item_target_value']);
            self::assertSame($categoryId, $row['source_category_id']);
            self::assertSame(self::GROUP_ID, $row['group_id']);
        }
    }

    public function testACategoryThatAlreadyHasACategoryItemIsNotImportedAgainAndItsChildrenGoUnderThatItem(): void
    {
        $this->existing = [['item_id' => '50', 'item_target_value' => '10', 'level' => '0']];
        $this->maxPositions = [0 => 3];

        $created = $this->importer()->import($this->group());

        self::assertSame(4, $created);
        $rows = $this->insertedRows();
        self::assertArrayNotHasKey(10, $rows);
        self::assertSame(['parent_id' => 0, 'level' => 0, 'position' => 4], $this->place($rows[11]));
        self::assertSame(['parent_id' => 50, 'level' => 1, 'position' => 0], $this->place($rows[20]));
        self::assertSame(['parent_id' => 50, 'level' => 1, 'position' => 1], $this->place($rows[21]));
    }

    public function testChildrenThatWouldGoBelowTheDeepestLevelAreSkipped(): void
    {
        $this->existing = [['item_id' => '50', 'item_target_value' => '10', 'level' => (string) Item::MAX_LEVEL]];

        $created = $this->importer()->import($this->group());

        self::assertSame(1, $created);
        self::assertSame([11], array_keys($this->insertedRows()));
    }

    public function testAnImportWithNothingNewWritesAndFlushesNothing(): void
    {
        $this->categories = [$this->category(10, self::ROOT_ID, 2)];
        $this->existing = [['item_id' => '50', 'item_target_value' => '10', 'level' => '0']];
        $flusher = $this->createMock(Flusher::class);
        $flusher->expects(self::never())->method('flushGroup');

        self::assertSame(0, $this->importer($flusher)->import($this->group()));
        self::assertSame([], $this->dbArgs('insertMultiple'));
    }

    public function testAFailedInsertRollsBackLogsAndFlushesNothing(): void
    {
        $flusher = $this->createMock(Flusher::class);
        $flusher->expects(self::never())->method('flushGroup');
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        try {
            $this->importer($flusher, $logger, 'insertMultiple')->import($this->group());
            self::fail('A failed import must throw.');
        } catch (LocalizedException $e) {
            self::assertSame('Something went wrong, see the log.', $e->getMessage());
        }

        self::assertSame(['beginTransaction', 'insertMultiple', 'rollBack'], $this->dbMethods());
    }

    public function testAMissingRootCategoryImportsNothing(): void
    {
        $flusher = $this->createMock(Flusher::class);
        $flusher->expects(self::never())->method('flushGroup');

        self::assertSame(0, $this->importer($flusher, null, null, false)->import($this->group()));
        self::assertSame([], $this->dbCalls);
    }

    /**
     * @return array<string, string>
     */
    private function category(int $id, int $parentId, int $level): array
    {
        return ['entity_id' => (string) $id, 'parent_id' => (string) $parentId, 'level' => (string) $level];
    }

    /**
     * @param array<string, mixed> $row
     * @return array{parent_id: mixed, level: mixed, position: mixed}
     */
    private function place(array $row): array
    {
        return ['parent_id' => $row['parent_id'], 'level' => $row['level'], 'position' => $row['position']];
    }

    /**
     * @return array<int, array<string, mixed>> every inserted row keyed by its category id, in insertion order
     */
    private function insertedRows(): array
    {
        $rows = [];
        foreach ($this->dbArgs('insertMultiple') as [$table, $batch]) {
            self::assertSame(ItemResource::TABLE, $table);
            foreach ($batch as $row) {
                $rows[(int) $row['source_category_id']] = $row;
            }
        }

        return $rows;
    }

    /**
     * The item ids the database gave the inserted rows (consecutive from FIRST_NEW_ITEM_ID), by category id.
     *
     * @param int[] $categoryIds
     * @return array<int, int>
     */
    private function newItemIds(array $categoryIds): array
    {
        $ids = [];
        $next = self::FIRST_NEW_ITEM_ID;
        foreach ($this->insertedRows() as $categoryId => $row) {
            if (in_array($categoryId, $categoryIds, false)) {
                $ids[$categoryId] = $next;
            }
            $next++;
        }

        return $ids;
    }

    private function group(): Group
    {
        $group = new class extends Group {
            public function __construct()
            {
            }
        };
        $group->setData(['root_category_id' => self::ROOT_ID]);
        $group->setId(self::GROUP_ID);

        return $group;
    }

    private function importer(
        ?Flusher $flusher = null,
        ?LoggerInterface $logger = null,
        ?string $failOn = null,
        bool $rootExists = true
    ): CategoryImporter {
        $connection = $this->recordingConnection(function (string $method, array $parts) {
            if (($parts['from'] ?? null) === 'catalog_category_entity') {
                return $this->categories;
            }
            if ($method === 'fetchAll') {
                return $this->existing;
            }
            if ($method === 'fetchPairs') {
                $requested = self::whereValue($parts, 'source_category_id IN (?)');

                return $requested !== null ? $this->newItemIds((array) $requested) : $this->maxPositions;
            }

            return null;
        }, $failOn);

        $collection = $this->createStub(CategoryCollection::class);
        foreach (['setStoreId', 'addAttributeToSelect', 'addIsActiveFilter', 'addAttributeToFilter', 'addPathsFilter',
                     'addLevelFilter', 'addAttributeToSort', 'addIdFilter'] as $method) {
            $collection->method($method)->willReturnSelf();
        }
        $collection->method('getFirstItem')->willReturn(new DataObject(
            $rootExists ? ['entity_id' => self::ROOT_ID, 'path' => '1/' . self::ROOT_ID, 'level' => 1] : []
        ));
        $collection->method('getSelect')->willReturnCallback(
            fn () => $this->recordingSelect(['from' => 'catalog_category_entity'])
        );
        $collection->method('getConnection')->willReturn($connection);
        $collection->method('getItems')->willReturnCallback(function (): array {
            $this->modelLoads++;

            return [];
        });
        $collectionFactory = $this->createStub(CategoryCollectionFactory::class);
        $collectionFactory->method('create')->willReturn($collection);

        $resource = $this->createStub(ItemResource::class);
        $resource->method('getConnection')->willReturn($connection);
        $resource->method('getMainTable')->willReturn(ItemResource::TABLE);

        return new CategoryImporter(
            $collectionFactory,
            $this->createStub(StoreManagerInterface::class),
            $resource,
            $flusher ?? $this->createStub(Flusher::class),
            new TransactionRunner($logger ?? $this->createStub(LoggerInterface::class))
        );
    }
}
