<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCustomer\Test\Unit\View;

use Magento\Framework\Escaper;
use Magentofullstackdev\HyperionCore\Model\ViewModelRegistry;
use Magentofullstackdev\HyperionCore\ViewModel\Icon;
use Magentofullstackdev\HyperionCore\ViewModel\StoreOptions;
use Magentofullstackdev\HyperionCustomer\Block\Wishlist\Fragment;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * The header wish list link is named after the count its badge shows.
 */
class WishlistFragmentTemplateTest extends TestCase
{
    private const TEMPLATE = __DIR__ . '/../../../view/frontend/templates/wishlist/fragment.phtml';

    /**
     * @return array<string, array{int, string}>
     */
    public static function countProvider(): array
    {
        return [
            'an empty wish list' => [0, 'My Wish List'],
            'one item' => [1, '1 item in wish list'],
            'several items' => [3, '3 items in wish list'],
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
        $block->method('getItemMap')->willReturn($count > 0 ? array_combine(range(1, $count), range(11, 10 + $count)) : []);
        $block->method('getItemSummaries')->willReturn([]);
        $block->method('getItemCount')->willReturn($count);
        $block->method('isLoggedIn')->willReturn(true);
        $block->method('getWishlistUrl')->willReturn('https://shop.test/wishlist/');

        $storeOptions = $this->createStub(StoreOptions::class);
        $storeOptions->method('isWishlistEnabled')->willReturn(true);
        $icons = $this->createStub(Icon::class);
        $icons->method('render')->willReturn('<svg></svg>');
        $viewModels = $this->createStub(ViewModelRegistry::class);
        $viewModels->method('require')->willReturnMap([
            [Icon::class, $icons],
            [StoreOptions::class, $storeOptions],
        ]);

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
