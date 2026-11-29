<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\Block\Product;

use Magento\Catalog\Model\Product;
use Magento\Cms\Block\Block as CmsBlock;
use Magento\Framework\View\Element\Template;
use Magento\Framework\View\LayoutInterface;
use Magentofullstackdev\HyperionCatalog\Block\Product\View;
use Magentofullstackdev\HyperionCatalog\ViewModel\ProductView;
use PHPUnit\Framework\MockObject\MockObject;
use PHPUnit\Framework\TestCase;

/**
 * The cache tags of the product block cover the CMS content cached inside it.
 *
 * @covers \Magentofullstackdev\HyperionCatalog\Block\Product\View
 */
class ViewTest extends TestCase
{
    /**
     * The layout under the product block: a container holding the buy box CMS
     * block, the swatches template and a nested container with a second CMS block.
     */
    private const TREE = [
        'hyperion.product.view' => ['hyperion.product.info.after_addtocart', 'hyperion.product.swatches'],
        'hyperion.product.info.after_addtocart' => ['hyperion.product.buybox.cms'],
        'hyperion.product.swatches' => [],
        'hyperion.product.buybox.cms' => [],
    ];

    public function testTheBuyBoxBlockTagsJoinTheProductTags(): void
    {
        $block = $this->block(['hyperion.product.buybox.cms' => $this->cmsBlock('hyperion_pdp_buybox')]);

        self::assertSame(['cat_p_14', 'cms_b_hyperion_pdp_buybox'], $block->getIdentities());
    }

    public function testEveryCmsBlockOfTheSubtreeIsTaggedOnce(): void
    {
        $tree = self::TREE;
        $tree['hyperion.product.info.after_addtocart'][] = 'merchant.returns';
        $tree['merchant.returns'] = [];
        $block = $this->block(
            [
                'hyperion.product.buybox.cms' => $this->cmsBlock('hyperion_pdp_buybox'),
                'merchant.returns' => $this->cmsBlock('hyperion_pdp_buybox'),
            ],
            $tree
        );

        self::assertSame(['cat_p_14', 'cms_b_hyperion_pdp_buybox'], $block->getIdentities());
    }

    public function testOtherChildBlocksAddNoTag(): void
    {
        $block = $this->block(['hyperion.product.swatches' => $this->createStub(Template::class)], [
            'hyperion.product.view' => ['hyperion.product.swatches'],
            'hyperion.product.swatches' => [],
        ]);

        self::assertSame(['cat_p_14'], $block->getIdentities());
    }

    public function testTheSizeGuideTagsAreAddedToo(): void
    {
        $productView = $this->createStub(ProductView::class);
        $productView->method('getSizeGuideIdentities')->willReturn(['cms_b_hyperion_size_guide']);
        $block = $this->block(['hyperion.product.buybox.cms' => $this->cmsBlock('hyperion_pdp_buybox')]);
        $block->setData('product_view_view_model', $productView);

        self::assertSame(
            ['cat_p_14', 'cms_b_hyperion_pdp_buybox', 'cms_b_hyperion_size_guide'],
            $block->getIdentities()
        );
    }

    private function cmsBlock(string $identifier): CmsBlock
    {
        $block = $this->createStub(CmsBlock::class);
        $block->method('getIdentities')->willReturn(['cms_b_' . $identifier]);

        return $block;
    }

    /**
     * @param array<string, object> $blocks Layout blocks by name
     * @param array<string, string[]>|null $tree Child names by parent name
     * @return View&MockObject
     */
    private function block(array $blocks, ?array $tree = null): View
    {
        $tree ??= self::TREE;
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getChildNames')->willReturnCallback(static fn (string $name): array => $tree[$name] ?? []);
        $layout->method('getBlock')->willReturnCallback(static fn (string $name) => $blocks[$name] ?? false);
        $product = $this->createStub(Product::class);
        $product->method('getIdentities')->willReturn(['cat_p_14']);

        $block = $this->getMockBuilder(View::class)
            ->disableOriginalConstructor()
            ->onlyMethods(['getLayout', 'getNameInLayout', 'getProduct'])
            ->getMock();
        $block->expects(self::once())->method('getLayout')->willReturn($layout);
        $block->method('getNameInLayout')->willReturn('hyperion.product.view');
        $block->method('getProduct')->willReturn($product);

        return $block;
    }
}
