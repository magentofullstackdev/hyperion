<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Test\Unit\Setup\Patch\Data;

use Magento\Cms\Api\BlockRepositoryInterface;
use Magento\Cms\Model\Block;
use Magento\Cms\Model\BlockFactory;
use Magento\Cms\Model\ResourceModel\Block\Collection;
use Magento\Cms\Model\ResourceModel\Block\CollectionFactory;
use Magentofullstackdev\HyperionSampleData\Setup\Patch\Data\CreateProductPageBlocks;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class CreateProductPageBlocksTest extends TestCase
{
    /** @var array<int, array<string, mixed>> the data of every block saved */
    private array $saved = [];

    /**
     * @param string[] $existing identifiers that already have a block
     */
    private function collectionFactory(array $existing): CollectionFactory
    {
        $factory = $this->createStub(CollectionFactory::class);
        $factory->method('create')->willReturnCallback(function () use ($existing): Collection {
            $identifier = null;
            $collection = $this->createStub(Collection::class);
            $collection->method('addFieldToFilter')->willReturnCallback(
                function ($field, $value) use (&$identifier, $collection): Collection {
                    $identifier = $value;

                    return $collection;
                }
            );
            $collection->method('getSize')->willReturnCallback(
                static function () use (&$identifier, $existing): int {
                    return in_array($identifier, $existing, true) ? 1 : 0;
                }
            );

            return $collection;
        });

        return $factory;
    }

    private function blockFactory(): BlockFactory
    {
        $factory = $this->createStub(BlockFactory::class);
        $factory->method('create')->willReturnCallback(function (): Block {
            $block = $this->createStub(Block::class);
            $block->method('setData')->willReturnCallback(function ($data) use ($block): Block {
                $this->saved[] = $data;

                return $block;
            });

            return $block;
        });

        return $factory;
    }

    /**
     * @param string[] $existing
     */
    private function patch(array $existing, BlockRepositoryInterface $repository, ?LoggerInterface $logger = null): CreateProductPageBlocks
    {
        return new CreateProductPageBlocks(
            $this->collectionFactory($existing),
            $this->blockFactory(),
            $repository,
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }

    public function testBothBlocksAreCreatedEnabledForEveryStoreView(): void
    {
        $repository = $this->createMock(BlockRepositoryInterface::class);
        $repository->expects(self::exactly(2))->method('save');

        $this->patch([], $repository)->apply();

        self::assertSame(['hyperion_pdp_buybox', 'hyperion_size_guide'], array_column($this->saved, 'identifier'));
        foreach ($this->saved as $data) {
            self::assertSame([0], $data['stores']);
            self::assertSame(1, $data['is_active']);
        }
    }

    public function testTheBuyBoxHasThreeTranslatableLines(): void
    {
        $this->patch([], $this->createStub(BlockRepositoryInterface::class))->apply();

        $content = (string) $this->saved[0]['content'];
        self::assertSame(3, substr_count($content, '<li>{{trans "'));
        self::assertStringContainsString('{{trans "Free returns within 30 days of delivery."}}', $content);
    }

    public function testTheSizeGuideIsATableWithScopedHeadersAndACaption(): void
    {
        $this->patch([], $this->createStub(BlockRepositoryInterface::class))->apply();

        $content = (string) $this->saved[1]['content'];
        self::assertStringContainsString('<caption>{{trans "Body measurements in centimeters"}}</caption>', $content);
        self::assertSame(4, substr_count($content, '<th scope="col">'));
        self::assertSame(6, substr_count($content, '<th scope="row">'));
        self::assertSame(6 * 3, substr_count($content, '<td>'));
        self::assertStringNotContainsString('<h2', $content, 'the dialog prints the heading of the guide');
        self::assertStringNotContainsString('<script', $content);
    }

    public function testAnExistingBlockIsLeftAsItIsAndTheOtherIsStillCreated(): void
    {
        $repository = $this->createMock(BlockRepositoryInterface::class);
        $repository->expects(self::once())->method('save');

        $this->patch(['hyperion_pdp_buybox'], $repository)->apply();

        self::assertSame(['hyperion_size_guide'], array_column($this->saved, 'identifier'));
    }

    public function testNothingIsWrittenWhenBothBlocksExist(): void
    {
        $repository = $this->createMock(BlockRepositoryInterface::class);
        $repository->expects(self::never())->method('save');

        $this->patch(['hyperion_pdp_buybox', 'hyperion_size_guide'], $repository)->apply();

        self::assertSame([], $this->saved);
    }

    public function testAFailureIsLoggedPerBlockAndDoesNotStopTheSetup(): void
    {
        $repository = $this->createStub(BlockRepositoryInterface::class);
        $repository->method('save')->willThrowException(new \RuntimeException('no table'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::exactly(2))->method('error');

        $patch = $this->patch([], $repository, $logger);

        self::assertSame($patch, $patch->apply());
    }
}
