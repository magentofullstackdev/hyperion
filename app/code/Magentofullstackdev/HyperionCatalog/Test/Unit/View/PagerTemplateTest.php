<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\View;

use Magento\Catalog\Block\Product\ListProduct;
use Magento\Catalog\Block\Product\ProductList\Toolbar;
use Magento\Catalog\Block\Product\Widget\Html\Pager as WidgetPager;
use Magento\Catalog\Model\Category;
use Magento\Catalog\Model\Layer;
use Magento\Catalog\Model\Layer\State;
use Magento\Catalog\Model\ResourceModel\Product\Collection;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Escaper;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\LayoutInterface;
use Magento\Search\Model\QueryFactory;
use Magento\Theme\Block\Html\Pager;
use Magentofullstackdev\HyperionCatalog\Model\FilterGuard;
use Magentofullstackdev\HyperionCatalog\Model\InfiniteScroll;
use Magentofullstackdev\HyperionCatalog\Model\Listing\ListingUrl;
use Magentofullstackdev\HyperionCatalog\ViewModel\Listing;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\Model\ViewModelRegistry;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * On a category page only the pager of the listing swaps the product grid;
 * the pager of a product widget prints plain links with the address core
 * built for it.
 */
class PagerTemplateTest extends TestCase
{
    private const TEMPLATE
        = '/app/design/frontend/Magentofullstackdev/hyperion/Magento_Theme/templates/html/pager.phtml';
    private const CATEGORY = 'https://shop.test/gear/bags.html';

    public function testThePagerOfTheListingSwapsTheGrid(): void
    {
        $html = $this->render(Pager::class, true, self::CATEGORY . '?p=');

        self::assertStringContainsString('hx-target="#hyperion-product-grid"', $html);
        self::assertStringContainsString('hx-get="', $html);
    }

    public function testThePagerOfAWidgetPrintsPlainLinksWithTheAddressCoreBuilt(): void
    {
        $html = $this->render(WidgetPager::class, false, 'https://shop.test/widget/page/?np=');

        self::assertStringNotContainsString('hx-', $html);
        preg_match_all('/href="([^"]*)"/', $html, $links);
        self::assertSame(
            ['https://shop.test/widget/page/?np=1', 'https://shop.test/widget/page/?np=3'],
            array_values(array_unique($links[1]))
        );
    }

    /**
     * Page 2 of 3 of a pager on a category page.
     *
     * @param class-string<Pager> $class
     */
    private function render(string $class, bool $inToolbar, string $url): string
    {
        $file = dirname(__DIR__, 7) . self::TEMPLATE;
        if (!is_file($file)) {
            self::markTestSkipped('The Hyperion theme sources are not next to this module.');
        }
        $state = $this->createStub(State::class);
        $state->method('getFilters')->willReturn([]);
        $category = $this->createStub(Category::class);
        $category->method('getId')->willReturn(4);
        $category->method('getUrl')->willReturn(self::CATEGORY);
        $layer = $this->createStub(Layer::class);
        $layer->method('getState')->willReturn($state);
        $layer->method('getCurrentCategory')->willReturn($category);
        $list = $this->createStub(ListProduct::class);
        $list->method('getLayer')->willReturn($layer);
        $toolbar = $this->createStub(Toolbar::class);
        $toolbar->method('getParentBlock')->willReturn($list);
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getBlock')->willReturnCallback(
            static fn ($name) => $name === 'category.products.list' ? $list : false
        );

        $pager = $this->createStub($class);
        $pager->method('getLayout')->willReturn($layout);
        $pager->method('getParentBlock')->willReturn($inToolbar ? $toolbar : false);
        $pager->method('getCollection')->willReturn($this->createStub(Collection::class));
        $pager->method('getTotalNum')->willReturn(30);
        $pager->method('getCurrentPage')->willReturn(2);
        $pager->method('getLastPageNum')->willReturn(3);
        $pager->method('getFramePages')->willReturn([1, 2, 3]);
        $pager->method('getPreviousPageUrl')->willReturn($url . '1');
        $pager->method('getNextPageUrl')->willReturn($url . '3');
        $pager->method('getPageUrl')->willReturnCallback(static fn ($page): string => $url . $page);

        $viewModels = $this->createStub(ViewModelRegistry::class);
        $viewModels->method('require')->willReturnMap([[Listing::class, $this->listing()]]);
        $escape = static fn ($value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE);
        $escaper = $this->createStub(Escaper::class);
        $escaper->method('escapeHtml')->willReturnCallback($escape);
        $escaper->method('escapeHtmlAttr')->willReturnCallback($escape);
        $escaper->method('escapeUrl')->willReturnCallback($escape);

        ob_start();
        try {
            (static function (string $file, $block, $escaper, $viewModels): void {
                include $file;
            })($file, $pager, $escaper, $viewModels);
        } finally {
            $html = (string) ob_get_clean();
        }

        return $html;
    }

    private function listing(): Listing
    {
        $logger = $this->createStub(LoggerInterface::class);
        $urlBuilder = $this->createStub(UrlInterface::class);
        $urlBuilder->method('getUrl')->willReturnCallback(
            static fn (?string $route = null, ?array $params = null): string
                => 'https://shop.test/' . $route . '/?' . http_build_query($params['_query'] ?? [])
        );

        return new Listing(
            $this->createStub(RequestInterface::class),
            new ListingUrl($urlBuilder, $this->createStub(QueryFactory::class), $logger),
            $this->createStub(InfiniteScroll::class),
            $logger,
            $this->createStub(FilterGuard::class),
            new DegradedResponse()
        );
    }
}
