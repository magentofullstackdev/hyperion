<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\View;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\Escaper;
use Magento\Framework\View\Element\Template;
use Magento\Quote\Model\Quote;
use Magentofullstackdev\HyperionCore\Model\ViewModelRegistry;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * The mini-cart badge of the add to cart answer prints the count like the
 * badge of the header: decimals kept, no trailing zeros, empty for an empty
 * cart. Its label carries the same number.
 */
class AddToCartResponseTemplateTest extends TestCase
{
    private const TEMPLATE = __DIR__ . '/../../../view/frontend/templates/product/addtocart-response.phtml';

    /**
     * @return array<string, array{int|float|string, string, string}>
     */
    public static function counts(): array
    {
        return [
            'a whole count' => [3, '3', '3 items in cart'],
            'a decimal count' => [2.5, '2.5', '2.5 items in cart'],
            'half a unit is not an empty cart' => [0.5, '0.5', '0.5 items in cart'],
            'a whole sum as the database gives it' => ['3.0000', '3', '3 items in cart'],
            'a decimal sum as the database gives it' => ['2.5000', '2.5', '2.5 items in cart'],
            'more than two decimals' => [1.999, '2', '2 items in cart'],
            'an empty cart' => [0, '', '0 items in cart'],
        ];
    }

    #[DataProvider('counts')]
    public function testTheBadgeShowsTheCountItIsGiven(int|float|string $count, string $text, string $label): void
    {
        $this->assertBadge($text, $label, $this->render(['item_count' => $count]));
    }

    #[DataProvider('counts')]
    public function testTheBadgeShowsTheQuantityOfTheCartWithoutAGivenCount(
        int|float|string $count,
        string $text,
        string $label
    ): void {
        $quote = $this->createStub(Quote::class);
        $quote->method('getItemsQty')->willReturn($count);
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willReturn($quote);

        $this->assertBadge($text, $label, $this->render(['checkout_session' => $session]));
    }

    private function assertBadge(string $text, string $label, string $html): void
    {
        self::assertSame(
            1,
            preg_match('#<span id="hyperion-mini-cart-count"[^>]*aria-label="([^"]*)"\s+class="([^"]*)">([^<]*)</span>#', $html, $match)
        );
        self::assertSame([$label, $text], [$match[1], $match[3]]);
        self::assertSame($text === '', in_array('hidden', explode(' ', $match[2]), true));
    }

    /**
     * @param array<string, mixed> $data
     */
    private function render(array $data): string
    {
        $data += ['notification_html' => '<toast>', 'message_html' => 'Added', 'is_error' => false];
        $block = $this->createStub(Template::class);
        $block->method('getData')->willReturnCallback(static fn ($key = '') => $data[$key] ?? null);
        $viewModels = $this->createStub(ViewModelRegistry::class);
        $escape = static fn ($value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE);
        $escaper = $this->createStub(Escaper::class);
        $escaper->method('escapeHtml')->willReturnCallback($escape);
        $escaper->method('escapeHtmlAttr')->willReturnCallback($escape);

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
