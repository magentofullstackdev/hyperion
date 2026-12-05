<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Test\Unit\Model\ResourceModel;

use Magento\Framework\App\ResourceConnection;
use Magento\Framework\Exception\LocalizedException;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\ItemStore;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\TransactionRunner;
use Magentofullstackdev\HyperionMegaMenu\Test\Unit\RecordingConnectionTrait;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\ItemStore
 */
class ItemStoreTest extends TestCase
{
    use RecordingConnectionTrait;

    /** @var array<string, mixed>|false the stored row the store values are merged into */
    private array|false $row = false;

    public function testSavingStoreValuesWritesOneUpsertInsideATransaction(): void
    {
        $this->itemStore()->saveValues(9, 2, ['title' => 'Saldi', 'position' => '3']);

        self::assertSame(['beginTransaction', 'insertOnDuplicate', 'commit'], $this->dbMethods());
        [$table, $data, $fields] = $this->dbArgs('insertOnDuplicate')[0];
        self::assertSame(ItemStore::TABLE, $table);
        self::assertSame(9, $data['item_id']);
        self::assertSame(2, $data['store_id']);
        self::assertSame('Saldi', $data['title']);
        self::assertSame(3, $data['position']);
        self::assertNull($data['badge_text']);
        self::assertSame(ItemStore::VALUE_COLUMNS, $fields);
    }

    public function testTheGivenValuesAreMergedIntoTheStoredRow(): void
    {
        $this->row = ['title' => 'Saldi', 'badge_text' => 'NEW', 'badge_color' => null, 'item_target_value' => null, 'is_active' => '0', 'position' => '4'];

        $this->itemStore()->saveValues(9, 2, ['badge_text' => null]);

        $data = $this->dbArgs('insertOnDuplicate')[0][1];
        self::assertSame('Saldi', $data['title']);
        self::assertNull($data['badge_text']);
        self::assertSame('0', $data['is_active']);
        self::assertSame('4', $data['position']);
    }

    public function testValuesThatLeaveTheRowEmptyDeleteIt(): void
    {
        $this->row = ['title' => 'Saldi', 'badge_text' => null, 'badge_color' => null, 'item_target_value' => null, 'is_active' => null, 'position' => null];

        $this->itemStore()->saveValues(9, 2, ['title' => '   ']);

        self::assertSame(['beginTransaction', 'delete', 'commit'], $this->dbMethods());
    }

    public function testAFailedWriteRollsBackLogsAndRaisesAMessageTheBuilderShows(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        try {
            $this->itemStore($logger, 'insertOnDuplicate')->saveValues(9, 2, ['title' => 'Saldi']);
            self::fail('A failed write must throw.');
        } catch (LocalizedException $e) {
            self::assertSame('Something went wrong, see the log.', $e->getMessage());
        }

        self::assertSame(['beginTransaction', 'insertOnDuplicate', 'rollBack'], $this->dbMethods());
    }

    public function testATitleLongerThanItsColumnIsRefusedBeforeAnyWrite(): void
    {
        try {
            $this->itemStore()->saveValues(9, 2, ['title' => str_repeat('a', 256)]);
            self::fail('A title longer than 255 characters must be refused.');
        } catch (LocalizedException $e) {
            self::assertSame('Title can be at most 255 characters long.', $e->getMessage());
        }

        self::assertSame([], $this->dbCalls);
    }

    public function testABadgeLongerThanItsColumnIsRefused(): void
    {
        $this->expectException(LocalizedException::class);
        $this->expectExceptionMessage('Badge can be at most 64 characters long.');

        $this->itemStore()->saveValues(9, 2, ['badge_text' => str_repeat('b', 65)]);
    }

    public function testLengthsCountCharactersNotBytes(): void
    {
        $this->itemStore()->saveValues(9, 2, ['title' => str_repeat('é', 255)]);

        self::assertSame(str_repeat('é', 255), $this->dbArgs('insertOnDuplicate')[0][1]['title']);
    }

    public function testAnUnknownBadgeColorMeansTheDefaultColor(): void
    {
        $this->itemStore()->saveValues(9, 2, ['badge_text' => 'SALE', 'badge_color' => 'purple"><script>']);

        $data = $this->dbArgs('insertOnDuplicate')[0][1];
        self::assertSame('SALE', $data['badge_text']);
        self::assertNull($data['badge_color']);
    }

    public function testAKnownBadgeColorAndTheStatusAreStoredNormalized(): void
    {
        $this->itemStore()->saveValues(9, 2, ['badge_color' => 'danger', 'is_active' => '0']);

        $data = $this->dbArgs('insertOnDuplicate')[0][1];
        self::assertSame('danger', $data['badge_color']);
        self::assertSame(0, $data['is_active']);
    }

    public function testClearingPositionsNullsThemAndDropsTheRowsLeftEmpty(): void
    {
        $this->itemStore()->clearPositions([3, 4]);

        self::assertSame(['update', 'delete'], $this->dbMethods());
        [$table, $bind, $where] = $this->dbArgs('update')[0];
        self::assertSame(ItemStore::TABLE, $table);
        self::assertSame(['position' => null], $bind);
        self::assertSame(['item_id IN (?)' => [3, 4]], $where);
        $deleteWhere = $this->dbArgs('delete')[0][1];
        self::assertSame([3, 4], $deleteWhere['item_id IN (?)']);
        foreach (ItemStore::VALUE_COLUMNS as $column) {
            self::assertContains($column . ' IS NULL', $deleteWhere);
        }
    }

    public function testClearingThePositionsOfNoItemWritesNothing(): void
    {
        $this->itemStore()->clearPositions([]);

        self::assertSame([], $this->dbCalls);
    }

    private function itemStore(?LoggerInterface $logger = null, ?string $failOn = null): ItemStore
    {
        $connection = $this->recordingConnection(fn (string $method) => $method === 'fetchRow' ? $this->row : null, $failOn);
        $resource = $this->createStub(ResourceConnection::class);
        $resource->method('getConnection')->willReturn($connection);
        $resource->method('getTableName')->willReturnArgument(0);

        return new ItemStore($resource, new TransactionRunner($logger ?? $this->createStub(LoggerInterface::class)));
    }
}
