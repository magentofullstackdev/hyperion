<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\View;

use Magento\Catalog\Block\Product\ProductList\Toolbar;
use Magento\Framework\Escaper;
use Magento\Framework\View\LayoutInterface;
use Magentofullstackdev\HyperionCatalog\ViewModel\Listing;
use Magentofullstackdev\HyperionCore\Model\ViewModelRegistry;
use Magentofullstackdev\HyperionCore\ViewModel\Icon;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * The sort direction control of the listings is drawn as an icon: a label
 * shows its words on hover and keyboard focus, on the page and in the
 * fragment that replaces the grid (both print this template).
 */
class FilterBarTemplateTest extends TestCase
{
    private const TEMPLATE = '/app/design/frontend/Magentofullstackdev/hyperion'
        . '/Magento_Catalog/templates/product/list/filter-bar.phtml';

    /**
     * @return array<string, array{string, string, string}>
     */
    public static function directions(): array
    {
        return [
            'on a page sorted ascending' => ['asc', '', 'Sort Descending'],
            'on a page sorted descending' => ['desc', '', 'Sort Ascending'],
            'with the fragment address of the grid' => ['asc', '/hyperion/category/filter', 'Sort Descending'],
        ];
    }

    #[DataProvider('directions')]
    public function testTheSortDirectionControlShowsItsNameAsALabel(string $dir, string $fragment, string $name): void
    {
        $document = new \DOMDocument();
        $document->loadHTML('<div>' . $this->render($dir, $fragment) . '</div>', LIBXML_NOERROR);
        $links = (new \DOMXPath($document))->query('//a[@data-hyperion-sort-direction]');
        self::assertNotFalse($links);
        self::assertSame(1, $links->length);
        /** @var \DOMElement $link */
        $link = $links->item(0);
        $label = $link->lastElementChild;

        self::assertSame($name, $link->getAttribute('aria-label'));
        self::assertFalse($link->hasAttribute('title'));
        self::assertNotNull($label);
        self::assertTrue($label->hasAttribute('data-hyperion-tooltip'), 'The control has no visible label');
        self::assertSame('true', $label->getAttribute('aria-hidden'));
        self::assertSame($name, $label->textContent);
        // Before the theme stylesheet arrives the label takes no room and does not show.
        $classes = static fn (\DOMElement $element): array => explode(' ', $element->getAttribute('class'));
        self::assertSame([], array_diff(['invisible', 'absolute', 'end-0'], $classes($label)));
        self::assertContains('relative', $classes($link));
    }

    private function render(string $dir, string $fragment): string
    {
        $file = dirname(__DIR__, 7) . self::TEMPLATE;
        if (!is_file($file)) {
            self::markTestSkipped('The Hyperion theme sources are not next to this module.');
        }
        $listing = $this->createStub(Listing::class);
        $listing->method('getStateFragmentUrl')->willReturn($fragment . '?product_list_dir=x');
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getBlock')->willReturn(false);
        $block = $this->createStub(Toolbar::class);
        $block->method('getLayout')->willReturn($layout);
        $block->method('getData')->willReturn([
            'listing' => $listing,
            'grid_id' => 'hyperion-product-grid',
            'fragment_url' => $fragment,
            'sort_options' => ['position' => 'Position'],
            'current_sort' => 'position',
            'current_dir' => $dir,
            'next_dir' => $dir === 'asc' ? 'desc' : 'asc',
            'direction_url' => 'https://shop.test/gear.html',
        ]);
        $icons = $this->createStub(Icon::class);
        $icons->method('render')->willReturn('<svg aria-hidden="true"></svg>');
        $viewModels = $this->createStub(ViewModelRegistry::class);
        $viewModels->method('require')->willReturn($icons);
        $escape = static fn ($value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE);
        $escaper = $this->createStub(Escaper::class);
        $escaper->method('escapeHtml')->willReturnCallback($escape);
        $escaper->method('escapeHtmlAttr')->willReturnCallback($escape);
        $escaper->method('escapeUrl')->willReturnCallback($escape);

        ob_start();
        try {
            (static function (string $file, $block, $escaper, $viewModels): void {
                include $file;
            })($file, $block, $escaper, $viewModels);
        } finally {
            $html = (string) ob_get_clean();
        }

        return $html;
    }
}
