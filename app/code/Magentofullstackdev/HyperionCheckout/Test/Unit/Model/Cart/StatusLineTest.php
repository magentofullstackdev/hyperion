<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Model\Cart;

use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Escaper;
use Magento\Framework\Locale\ResolverInterface as LocaleResolver;
use Magento\Framework\Phrase;
use Magento\Framework\Phrase\RendererInterface;
use Magentofullstackdev\HyperionCheckout\Model\Cart\StatusLine;
use Magentofullstackdev\HyperionCheckout\ViewModel\CartData;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The cart page's status line: an answer for the cart page carries one out
 * of band copy of `#hyperion-cart-status` that states the result (count,
 * subtotal, rates, total, what keeps the cart from the checkout), an
 * answer that reports a failure empties it, and an answer for another page
 * (the mini-cart drawer) carries nothing.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Cart\StatusLine
 */
class StatusLineTest extends TestCase
{
    private ?RendererInterface $previousRenderer = null;

    protected function setUp(): void
    {
        $this->previousRenderer = Phrase::getRenderer();
    }

    protected function tearDown(): void
    {
        if ($this->previousRenderer !== null) {
            Phrase::setRenderer($this->previousRenderer);
        }
    }

    public function testAnAnswerForTheCartPageStatesTheCountAndTheSubtotalInPlace(): void
    {
        $line = $this->statusLine($this->cart(3, '$118.00'))->render(false);

        self::assertSame(
            '<p id="hyperion-cart-status" hx-swap-oob="innerHTML">Cart updated: 3 items, subtotal $118.00.</p>',
            $line
        );
    }

    public function testOneItemIsCountedInTheSingular(): void
    {
        self::assertSame(
            'Cart updated: 1 item, subtotal $20.00.',
            $this->statusLine($this->cart(1, '$20.00'))->sentence()
        );
    }

    public function testOneItemIsCountedInTheSingularWhenTheFormatterHasNoPluralRulesForTheLocale(): void
    {
        self::assertSame(
            'Cart updated: 1 item, subtotal $20.00.',
            $this->statusLine($this->cart(1, '$20.00'), 'hyperion-cart-items', 'xx_XX')->sentence()
        );
    }

    public function testAQuantityWithDecimalsIsCountedAsIs(): void
    {
        self::assertSame(
            'Cart updated: 2.5 items, subtotal $5.00.',
            $this->statusLine($this->cart(2.5, '$5.00'))->sentence()
        );
    }

    public function testTheLastLineRemovedSaysTheCartIsEmpty(): void
    {
        self::assertStringContainsString(
            '>Your cart is empty.</p>',
            $this->statusLine($this->cart(0, '$0.00'))->render(false)
        );
    }

    public function testAQuoteThatCouldNotBeReadLeavesTheLineEmpty(): void
    {
        $cart = $this->cart(0, '');
        $cart->method('hasLoadFailure')->willReturn(true);

        self::assertSame('', $this->statusLine($cart)->sentence());
    }

    public function testAnAnswerThatReportsAFailureEmptiesTheLineSoTheToastSpeaksAlone(): void
    {
        self::assertSame(
            '<p id="hyperion-cart-status" hx-swap-oob="innerHTML"></p>',
            $this->statusLine($this->cart(3, '$118.00'))->render(true)
        );
    }

    /**
     * @return array<string, array{string|false}>
     */
    public static function otherTargets(): array
    {
        return [
            'the mini-cart drawer on another page' => ['hyperion-mini-cart'],
            'no target' => [false],
            'an empty target' => [''],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('otherTargets')]
    public function testAnAnswerForAnotherPageCarriesNoLine(string|false $target): void
    {
        self::assertSame('', $this->statusLine($this->cart(3, '$118.00'), $target)->render(false));
    }

    public function testTheCouponFormIsPartOfTheCartPage(): void
    {
        self::assertStringContainsString(
            'Cart updated: 3 items',
            $this->statusLine($this->cart(3, '$118.00'), 'hyperion-coupon-form')->render(false, false, true)
        );
    }

    public function testAnEstimateAddsTheNumberOfUsableRatesAndTheOrderTotal(): void
    {
        $cart = $this->cart(2, '$40.00', '$52.50');
        $cart->method('getEstimateOutcome')->willReturn(CartData::ESTIMATE_OUTCOME_RATES);
        $cart->method('getShippingRates')->willReturn([
            ['available' => true],
            ['available' => false],
            ['available' => true],
        ]);

        self::assertSame(
            'Cart updated: 2 items, subtotal $40.00. Shipping rates available: 2. Order total: $52.50.',
            $this->statusLine($cart)->sentence(true, true)
        );
    }

    public function testAnEstimateWithoutAnyUsableRateSaysSo(): void
    {
        $cart = $this->cart(2, '$40.00', '$40.00');
        $cart->method('getEstimateOutcome')->willReturn(CartData::ESTIMATE_OUTCOME_EMPTY);
        $cart->method('getShippingRates')->willReturn([['available' => false]]);

        self::assertStringContainsString('Shipping rates available: 0.', $this->statusLine($cart)->sentence(true));
    }

    public function testNoEstimateMeansNoRateCount(): void
    {
        $cart = $this->cart(2, '$40.00');
        $cart->method('getEstimateOutcome')->willReturn(CartData::ESTIMATE_OUTCOME_NONE);

        self::assertSame('Cart updated: 2 items, subtotal $40.00.', $this->statusLine($cart)->sentence(true));
    }

    public function testWhatKeepsTheCartFromTheCheckoutFollowsTheResult(): void
    {
        $cart = $this->cart(1, '$10.00');
        $cart->method('getCheckoutBlocker')->willReturn([
            'reason' => 'minimum_amount',
            'messages' => ['Minimum order amount is $25.00'],
        ]);

        self::assertSame(
            'Cart updated: 1 item, subtotal $10.00. Minimum order amount is $25.00',
            $this->statusLine($cart)->sentence()
        );
    }

    public function testTheSentenceIsEscaped(): void
    {
        $line = $this->statusLine($this->cart(1, '<b>10</b>'))->render(false);

        self::assertStringContainsString('subtotal &lt;b&gt;10&lt;/b&gt;.', $line);
        self::assertStringNotContainsString('<b>', $line);
    }

    public function testAFewFormIsUsedWhereTheCatalogTranslatesIt(): void
    {
        Phrase::setRenderer($this->catalog(['%1 items (few)' => '%1 produkty', '%1 items' => '%1 produktów']));

        self::assertStringContainsString(
            '3 produkty',
            $this->statusLine($this->cart(3, '10 zł'), 'hyperion-cart-items', 'pl_PL')->sentence()
        );
    }

    public function testAnUntranslatedFewFormFallsBackToTheOtherForm(): void
    {
        Phrase::setRenderer($this->catalog(['%1 items' => '%1 produktów']));

        self::assertStringContainsString(
            '3 produktów',
            $this->statusLine($this->cart(3, '10 zł'), 'hyperion-cart-items', 'pl_PL')->sentence()
        );
    }

    /**
     * @param float|int $count
     * @param string $subtotal
     * @param string $grandTotal
     * @return CartData&\PHPUnit\Framework\MockObject\Stub
     */
    private function cart(float|int $count, string $subtotal, string $grandTotal = ''): CartData
    {
        $cart = $this->createStub(CartData::class);
        $cart->method('getItemCount')->willReturn($count);
        $cart->method('getFormattedSubtotal')->willReturn($subtotal);
        $cart->method('getFormattedGrandTotal')->willReturn($grandTotal);

        return $cart;
    }

    private function statusLine(
        CartData $cart,
        string|false $target = 'hyperion-cart-items',
        string $locale = 'en_US'
    ): StatusLine {
        $request = $this->createStub(HttpRequest::class);
        $request->method('getHeader')->willReturnCallback(
            static fn (string $name) => $name === 'HX-Target' ? $target : false
        );
        $localeResolver = $this->createStub(LocaleResolver::class);
        $localeResolver->method('getLocale')->willReturn($locale);

        return new StatusLine(
            $request,
            $cart,
            new Escaper(),
            $localeResolver,
            $this->createStub(LoggerInterface::class)
        );
    }

    /**
     * A phrase renderer that translates the given sources and fills the placeholders.
     *
     * @param array<string, string> $rows
     * @return RendererInterface
     */
    private function catalog(array $rows): RendererInterface
    {
        return new class ($rows) implements RendererInterface {
            /**
             * @param array<string, string> $rows
             */
            public function __construct(private readonly array $rows)
            {
            }

            /**
             * @param string[] $source
             * @param array<int|string, mixed> $arguments
             * @return string
             */
            public function render(array $source, array $arguments)
            {
                $text = (string) end($source);
                $text = $this->rows[$text] ?? $text;
                foreach (array_values($arguments) as $index => $argument) {
                    $text = str_replace('%' . ($index + 1), (string) $argument, $text);
                }

                return $text;
            }
        };
    }
}
