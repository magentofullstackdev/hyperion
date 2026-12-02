<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\View;

use Magento\Framework\Escaper;
use Magentofullstackdev\HyperionCatalog\Block\Compare\Fragment;
use Magentofullstackdev\HyperionCore\Model\ViewModelRegistry;
use Magentofullstackdev\HyperionCore\ViewModel\Icon;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * The header compare link is named after the count its badge shows.
 */
class CompareFragmentTemplateTest extends TestCase
{
    private const TEMPLATE = __DIR__ . '/../../../view/frontend/templates/compare/fragment.phtml';

    /**
     * @return array<string, array{int, string}>
     */
    public static function countProvider(): array
    {
        return [
            'an empty compare list' => [0, 'Compare products'],
            'one item' => [1, '1 item in compare list'],
            'several items' => [3, '3 items in compare list'],
        ];
    }

    #[DataProvider('countProvider')]
    public function testTheLinkNameAgreesWithTheCount(int $count, string $expected): void
    {
        $html = $this->render($count);

        self::assertMatchesRegularExpression('/aria-label="([^"]*)"/', $html);
        preg_match('/aria-label="([^"]*)"/', $html, $match);
        self::assertSame($expected, $match[1]);
    }

    private function render(int $count): string
    {
        $block = $this->createStub(Fragment::class);
        $block->method('getProductIds')->willReturn($count > 0 ? range(1, $count) : []);
        $block->method('getItems')->willReturn([]);
        $block->method('getItemCount')->willReturn($count);
        $block->method('getCompareUrl')->willReturn('https://shop.test/catalog/product_compare/');

        $icons = $this->createStub(Icon::class);
        $icons->method('render')->willReturn('<svg></svg>');
        $viewModels = $this->createStub(ViewModelRegistry::class);
        $viewModels->method('require')->willReturnMap([[Icon::class, $icons]]);

        $escape = static fn ($value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE);
        $escaper = $this->createStub(Escaper::class);
        $escaper->method('escapeHtmlAttr')->willReturnCallback($escape);
        $escaper->method('escapeUrl')->willReturnCallback($escape);

        ob_start();
        try {
            (static function ($block, $escaper, $viewModels): void {
                include self::TEMPLATE;
            })($block, $escaper, $viewModels);
        } finally {
            $html = (string) ob_get_clean();
        }

        return $html;
    }
}
