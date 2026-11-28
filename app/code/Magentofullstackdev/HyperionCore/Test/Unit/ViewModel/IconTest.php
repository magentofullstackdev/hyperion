<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\ViewModel;

use Magento\Framework\Escaper;
use Magentofullstackdev\HyperionCore\Block\AssetManifest;
use Magentofullstackdev\HyperionCore\ViewModel\Icon;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * Sprite icons: exact markup for a known name, nothing (logged once) for an
 * unknown or malformed one, escaped classes and attributes, the labeled
 * variant and the attributes a caller cannot set.
 *
 * @covers \Magentofullstackdev\HyperionCore\ViewModel\Icon
 */
class IconTest extends TestCase
{
    public function testAKnownIconPrintsTheDecorativeMarkup(): void
    {
        self::assertSame(
            '<svg class="w-5 h-5" aria-hidden="true" focusable="false"><use href="#hi-cart"/></svg>',
            $this->icon()->render('cart')
        );
    }

    public function testTheClassIsPrintedAsGiven(): void
    {
        self::assertSame(
            '<svg class="size-4 shrink-0" aria-hidden="true" focusable="false"><use href="#hi-arrow-right"/></svg>',
            $this->icon()->render('arrow-right', 'size-4 shrink-0')
        );
    }

    public function testAnEmptyClassPrintsNoClassAttribute(): void
    {
        self::assertSame(
            '<svg aria-hidden="true" focusable="false"><use href="#hi-cart"/></svg>',
            $this->icon()->render('cart', '')
        );
    }

    public function testAnUnknownIconIsEmptyAndLoggedOncePerName(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::exactly(2))
            ->method('warning')
            ->with(self::stringContains('not in the sprite'), self::callback(
                static fn (array $context): bool => in_array($context['icon'] ?? null, ['rocket', 'ghost'], true)
            ));
        $icon = $this->icon($logger);

        self::assertSame('', $icon->render('rocket'));
        self::assertSame('', $icon->render('rocket'), 'a second call for the same name logs nothing');
        self::assertSame('', $icon->render('ghost'));
    }

    /**
     * @return array<string, array{string}>
     */
    public static function malformedNames(): array
    {
        return [
            'upper case' => ['Cart'],
            'a quote' => ['cart"'],
            'a path' => ['../cart'],
            'a leading hyphen' => ['-cart'],
            'a double hyphen' => ['arrow--right'],
            'empty' => [''],
            'an id prefix' => ['#hi-cart'],
        ];
    }

    #[DataProvider('malformedNames')]
    public function testAMalformedNameIsEmptyEvenWhenTheManifestListsIt(string $name): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning');
        $icon = $this->icon($logger, ['cart', $name]);

        self::assertSame('', $icon->render($name));
        self::assertFalse($icon->has($name));
    }

    public function testHasAnswersFromTheSymbolList(): void
    {
        $icon = $this->icon();

        self::assertTrue($icon->has('heart'));
        self::assertFalse($icon->has('rocket'));
    }

    public function testAManifestWithoutIconsKnowsNoIcon(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning');
        $icon = $this->icon($logger, []);

        self::assertFalse($icon->has('cart'));
        self::assertSame('', $icon->render('cart'));
    }

    public function testClassAndAttributeValuesAreEscaped(): void
    {
        self::assertSame(
            '<svg class="w-5&quot; onload=&quot;x" aria-hidden="true" focusable="false"'
            . ' data-tip="&lt;b&gt;&#039;a&#039; &amp; b&lt;/b&gt;"><use href="#hi-cart"/></svg>',
            $this->icon()->render('cart', 'w-5" onload="x', ['data-tip' => "<b>'a' & b</b>"])
        );
    }

    public function testUnsafeOrReservedAttributeNamesAreDroppedAndLogged(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::exactly(7))
            ->method('warning')
            ->with(self::stringContains('attribute refused'), self::anything());

        $html = $this->icon($logger)->render('cart', 'w-5 h-5', [
            'onclick' => 'alert(1)',
            'href' => '#hi-heart',
            'xlink:href' => 'https://example.com/x.svg#a',
            'aria-hidden' => 'false',
            'class' => 'extra',
            'style' => 'color:red',
            'data x' => '1',
            'width' => 20,
        ]);

        self::assertSame(
            '<svg class="w-5 h-5" aria-hidden="true" focusable="false" width="20"><use href="#hi-cart"/></svg>',
            $html
        );
    }

    public function testNullAndFalseValuesAreSkippedAndTruePrintsAnEmptyValue(): void
    {
        self::assertSame(
            '<svg class="w-5 h-5" aria-hidden="true" focusable="false" data-on=""><use href="#hi-cart"/></svg>',
            $this->icon()->render('cart', 'w-5 h-5', ['data-off' => null, 'data-no' => false, 'data-on' => true])
        );
    }

    public function testAnAriaLabelMakesTheIconAnImage(): void
    {
        self::assertSame(
            '<svg class="w-5 h-5" role="img" focusable="false" aria-label="Wish List &amp; more">'
            . '<use href="#hi-heart"/></svg>',
            $this->icon()->render('heart', 'w-5 h-5', ['aria-label' => 'Wish List & more'])
        );
    }

    public function testAnAriaLabelledbyMakesTheIconAnImage(): void
    {
        self::assertSame(
            '<svg class="w-5 h-5" role="img" focusable="false" aria-labelledby="cart-title">'
            . '<use href="#hi-cart"/></svg>',
            $this->icon()->render('cart', 'w-5 h-5', ['aria-labelledby' => 'cart-title'])
        );
    }

    public function testABlankAriaLabelKeepsTheIconDecorative(): void
    {
        self::assertSame(
            '<svg class="w-5 h-5" aria-hidden="true" focusable="false" aria-label=" ">'
            . '<use href="#hi-cart"/></svg>',
            $this->icon()->render('cart', 'w-5 h-5', ['aria-label' => ' '])
        );
    }

    /**
     * @param string[] $symbols
     */
    private function icon(?LoggerInterface $logger = null, array $symbols = ['cart', 'heart', 'arrow-right']): Icon
    {
        $manifest = $this->createStub(AssetManifest::class);
        $manifest->method('getIconSymbols')->willReturn($symbols);

        return new Icon($manifest, new Escaper(), $logger ?? $this->createStub(LoggerInterface::class));
    }
}
