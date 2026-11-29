<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\ViewModel;

use Magento\Catalog\Helper\Product\Compare as CompareHelper;
use Magento\Catalog\Model\Product;
use Magento\Framework\UrlInterface;
use Magentofullstackdev\HyperionCatalog\ViewModel\CompareData;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The compare list data answers an empty list from the session count,
 * without loading the item collection.
 */
class CompareDataTest extends TestCase
{
    public function testAnEmptyListLoadsNoItemCollection(): void
    {
        $helper = $this->createMock(CompareHelper::class);
        $helper->method('getItemCount')->willReturn(0);
        $helper->expects(self::never())->method('getItemCollection');
        $data = new CompareData(
            $helper,
            $this->createStub(UrlInterface::class),
            $this->createStub(LoggerInterface::class)
        );

        self::assertSame([], $data->getCompareProductIds());
        self::assertSame([], $data->getCompareItems());
    }

    public function testAListWithItemsListsTheirIdsAndRecords(): void
    {
        $first = $this->product(5, 'Hero Hoodie', 'https://example.test/hero-hoodie.html');
        $second = $this->product(9, 'Joust Duffle Bag', 'https://example.test/joust-bag.html');
        $helper = $this->createMock(CompareHelper::class);
        $helper->method('getItemCount')->willReturn(2);
        $helper->expects(self::exactly(2))
            ->method('getItemCollection')
            ->willReturn(new \ArrayIterator([$first, $second]));
        $data = new CompareData(
            $helper,
            $this->createStub(UrlInterface::class),
            $this->createStub(LoggerInterface::class)
        );

        self::assertSame([5, 9], $data->getCompareProductIds());
        self::assertSame([
            ['id' => 5, 'name' => 'Hero Hoodie', 'url' => 'https://example.test/hero-hoodie.html'],
            ['id' => 9, 'name' => 'Joust Duffle Bag', 'url' => 'https://example.test/joust-bag.html'],
        ], $data->getCompareItems());
    }

    public function testAFailingCountIsLoggedAndAnswersAnEmptyList(): void
    {
        $helper = $this->createStub(CompareHelper::class);
        $helper->method('getItemCount')->willThrowException(new \RuntimeException('session gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::exactly(2))->method('error');
        $data = new CompareData($helper, $this->createStub(UrlInterface::class), $logger);

        self::assertSame([], $data->getCompareProductIds());
        self::assertSame([], $data->getCompareItems());
    }

    private function product(int $id, string $name, string $url): Product
    {
        $product = $this->createStub(Product::class);
        $product->method('getId')->willReturn($id);
        $product->method('getName')->willReturn($name);
        $product->method('getProductUrl')->willReturn($url);

        return $product;
    }
}
