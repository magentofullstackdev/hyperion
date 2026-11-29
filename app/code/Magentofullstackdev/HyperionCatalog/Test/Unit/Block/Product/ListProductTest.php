<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\Block\Product;

use Magento\Catalog\Model\ResourceModel\Product\Collection;
use Magentofullstackdev\HyperionCatalog\Block\Product\ListProduct;
use PHPUnit\Framework\TestCase;

/**
 * The category grid adds the media gallery of its loaded page (one query) so
 * the tiles can show their second image on hover; the list mode, which shows
 * no hover image, and a failed listing do not.
 */
class ListProductTest extends TestCase
{
    public function testTheGridModeLoadsTheGalleryOfThePage(): void
    {
        $collection = $this->createMock(Collection::class);
        $collection->expects(self::once())->method('addMediaGalleryData')->willReturnSelf();

        $this->addHoverGallery($this->block('grid', $collection));
    }

    public function testTheListModeLoadsNoGallery(): void
    {
        $collection = $this->createMock(Collection::class);
        $collection->expects(self::never())->method('addMediaGalleryData');

        $this->addHoverGallery($this->block('list', $collection));
    }

    public function testAFailedListingLoadsNoGallery(): void
    {
        $collection = $this->createMock(Collection::class);
        $collection->expects(self::never())->method('addMediaGalleryData');
        $block = $this->block('grid', $collection);
        $block->setData('has_error', true);

        $this->addHoverGallery($block);
    }

    private function block(string $mode, Collection $collection): ListProduct
    {
        $block = $this->getMockBuilder(ListProduct::class)
            ->disableOriginalConstructor()
            ->onlyMethods(['getMode', '_getProductCollection'])
            ->getMock();
        $block->expects(self::atMost(1))->method('getMode')->willReturn($mode);
        $block->expects(self::atMost(1))->method('_getProductCollection')->willReturn($collection);

        return $block;
    }

    private function addHoverGallery(ListProduct $block): void
    {
        (new \ReflectionMethod(ListProduct::class, 'addHoverGallery'))->invoke($block);
    }
}
