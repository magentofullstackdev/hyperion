<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCms\Test\Unit\View;

use Magento\Catalog\Model\ResourceModel\Product\Collection;
use Magento\CatalogWidget\Block\Product\ProductsList;
use Magento\Framework\DataObject;
use Magento\Framework\Escaper;
use Magentofullstackdev\HyperionCore\Model\ViewModelRegistry;
use Magentofullstackdev\HyperionCore\ViewModel\Pricing;
use PHPUnit\Framework\TestCase;

/**
 * A products carousel is a landmark only under the title of its block: the
 * carousels without a title share one name, and two landmarks of the same
 * role and name cannot be told apart in a screen reader's list.
 */
class ProductCarouselTemplateTest extends TestCase
{
    private const TEMPLATE = '/app/design/frontend/Magentofullstackdev/hyperion'
        . '/Magento_CatalogWidget/templates/product/widget/content/grid.phtml';

    public function testACarouselWithATitleIsNamedAfterItAndLeavesTheRoleToTheComponent(): void
    {
        $tag = $this->carouselTag('New arrivals');

        self::assertStringContainsString('label="New arrivals"', $tag);
        self::assertStringNotContainsString('role="', $tag);
    }

    public function testACarouselWithoutATitleIsANamedGroupNotALandmark(): void
    {
        foreach (['', '  '] as $title) {
            $tag = $this->carouselTag($title);

            self::assertStringContainsString(' label="Products"', $tag);
            self::assertStringContainsString(' role="group"', $tag);
        }
    }

    private function carouselTag(string $title): string
    {
        $file = dirname(__DIR__, 7) . self::TEMPLATE;
        if (!is_file($file)) {
            self::markTestSkipped('The Hyperion theme sources are not next to this module.');
        }
        $collection = $this->createStub(Collection::class);
        $collection->method('count')->willReturn(1);
        $collection->method('getItems')->willReturn([new DataObject()]);
        $block = new class ($collection, $title) extends ProductsList {
            public function __construct(private readonly Collection $products, private readonly string $heading)
            {
                $this->setData('hyperion_carousel', true);
            }

            public function getProductCollection(): Collection
            {
                return $this->products;
            }

            public function getTitle(): string
            {
                return $this->heading;
            }

            public function getTemplateFile($template = null): string
            {
                return (string) $template;
            }

            public function fetchView($fileName): string
            {
                return '<article></article>';
            }
        };
        $viewModels = $this->createStub(ViewModelRegistry::class);
        $viewModels->method('require')->willReturn($this->createStub(Pricing::class));
        $escape = static fn ($value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE);
        $escaper = $this->createStub(Escaper::class);
        $escaper->method('escapeHtml')->willReturnCallback($escape);
        $escaper->method('escapeHtmlAttr')->willReturnCallback($escape);

        ob_start();
        try {
            (static function (string $file, $block, $escaper, $viewModels): void {
                include $file;
            })($file, $block, $escaper, $viewModels);
        } finally {
            $html = (string) ob_get_clean();
        }

        self::assertSame(1, preg_match('/<hyperion-carousel[^>]*>/', $html, $match));
        return (string) preg_replace('/\s+/', ' ', $match[0]);
    }
}
