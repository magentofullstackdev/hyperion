<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\Controller\Category;

use Magento\Catalog\Api\CategoryRepositoryInterface;
use Magento\Catalog\Helper\Category as CategoryHelper;
use Magento\Catalog\Model\Category;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Registry;
use Magento\Framework\View\Element\AbstractBlock;
use Magento\Framework\View\LayoutInterface;
use Magento\Store\Api\Data\StoreInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCatalog\Controller\Category\Filter;
use Magentofullstackdev\HyperionCatalog\Model\Listing\FragmentResponse;
use Magentofullstackdev\HyperionCatalog\Model\Listing\ToolbarMemory;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentLayoutFactory;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The category grid fragment renders its handle on a fragment layout loaded
 * after the root handle, after the toolbar values were remembered, and hands
 * that layout and its list block to the listing response. A category whose
 * page shows no product list has no grid fragment.
 */
class FilterTest extends TestCase
{
    public function testTheGridIsRenderedFromTheFragmentLayoutOfTheHandleAndTheRootHandle(): void
    {
        $list = $this->createStub(AbstractBlock::class);
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getBlock')->willReturnMap([['category.products.list', $list]]);
        $layouts = $this->createMock(FragmentLayoutFactory::class);
        $layouts->expects(self::once())
            ->method('get')
            ->with('hyperion_catalog_category_filter', [FragmentLayoutFactory::ROOT_HANDLE])
            ->willReturn($layout);
        $answer = $this->createStub(Raw::class);
        $response = $this->createMock(FragmentResponse::class);
        $response->expects(self::once())
            ->method('build')
            ->with($layout, $list, 'catalog.leftnav', 'category-filter', ['cat_c_21'])
            ->willReturn($answer);
        $memory = $this->createMock(ToolbarMemory::class);
        $memory->expects(self::once())->method('remember')->willReturn(false);
        $memory->expects(self::once())->method('applyTo')->with($answer)->willReturn($answer);

        self::assertSame($answer, $this->filter($this->category('PRODUCTS'), $layouts, $response, $memory)->execute());
    }

    /**
     * @return array<string, array{string}>
     */
    public static function listedDisplayModes(): array
    {
        return ['products only' => ['PRODUCTS'], 'static block and products' => ['PRODUCTS_AND_PAGE']];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('listedDisplayModes')]
    public function testACategoryThatListsProductsHasAGrid(string $displayMode): void
    {
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getBlock')->willReturnMap([['category.products.list', $this->createStub(AbstractBlock::class)]]);
        $layouts = $this->createMock(FragmentLayoutFactory::class);
        $layouts->expects(self::once())->method('get')->willReturn($layout);
        $memory = $this->createStub(ToolbarMemory::class);
        $memory->method('applyTo')->willReturnArgument(0);

        $this->filter($this->category($displayMode), $layouts, $this->createStub(FragmentResponse::class), $memory)->execute();
    }

    public function testAStaticBlockOnlyCategoryIsNotFoundWithoutALayout(): void
    {
        $layouts = $this->createMock(FragmentLayoutFactory::class);
        $layouts->expects(self::never())->method('get');
        $memory = $this->createMock(ToolbarMemory::class);
        $memory->expects(self::never())->method('remember');
        $notFound = $this->createMock(Raw::class);
        $notFound->expects(self::once())->method('setHttpResponseCode')->with(404)->willReturnSelf();
        $notFound->method('setContents')->willReturnSelf();

        self::assertSame(
            $notFound,
            $this->filter($this->category('PAGE'), $layouts, $this->createStub(FragmentResponse::class), $memory, $notFound)
                ->execute()
        );
    }

    private function category(string $displayMode): Category
    {
        $category = $this->createStub(Category::class);
        $category->method('getId')->willReturn(21);
        $category->method('getDisplayMode')->willReturn($displayMode);

        return $category;
    }

    private function filter(
        Category $category,
        FragmentLayoutFactory $layouts,
        FragmentResponse $response,
        ToolbarMemory $memory,
        ?Raw $raw = null
    ): Filter {
        $repository = $this->createStub(CategoryRepositoryInterface::class);
        $repository->method('get')->willReturn($category);
        $helper = $this->createStub(CategoryHelper::class);
        $helper->method('canShow')->willReturn(true);
        $request = $this->createStub(RequestInterface::class);
        $request->method('getParam')->willReturnMap([['id', null, '21']]);
        $store = $this->createStub(StoreInterface::class);
        $store->method('getId')->willReturn(1);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willReturn($raw ?? $this->createStub(Raw::class));

        return new Filter(
            $layouts,
            $rawFactory,
            $repository,
            $this->createStub(Registry::class),
            $request,
            $this->createStub(LoggerInterface::class),
            $response,
            $storeManager,
            $helper,
            $memory
        );
    }
}
