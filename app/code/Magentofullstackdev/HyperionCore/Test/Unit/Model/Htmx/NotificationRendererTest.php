<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Htmx;

use Magento\Framework\Escaper;
use Magento\Framework\Translate\InlineInterface;
use Magento\Framework\ZendEscaper;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRenderer;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use PHPUnit\Framework\TestCase;

/**
 * The `#hyperion-notification` toast: tones, timer, out of band swap and the
 * optional action link. The toast is never a live region itself: the page
 * announces it through its persistent regions, `data-tone` tells how.
 */
class NotificationRendererTest extends TestCase
{
    public function testASuccessToastCarriesItsToneAndClosesAfterThreeAndAHalfSeconds(): void
    {
        $html = $this->renderer()->render('Added.');

        self::assertStringContainsString('id="hyperion-notification"', $html);
        self::assertStringContainsString('data-hyperion-notification', $html);
        self::assertStringContainsString('data-tone="success"', $html);
        self::assertStringContainsString('auto-close="3500"', $html);
        self::assertStringContainsString('close-label="Dismiss&#x20;notification"', $html);
        self::assertStringContainsString('<p class="font-medium">Added.</p>', $html);
        self::assertStringNotContainsString('hx-swap-oob', $html);
        self::assertStringNotContainsString('data-hyperion-notification-action', $html);
    }

    public function testAnErrorToastCarriesTheErrorToneAndStaysEightSeconds(): void
    {
        $html = $this->renderer()->render('Refused.', NotificationRendererInterface::TONE_ERROR);

        self::assertStringContainsString('data-tone="error"', $html);
        self::assertStringContainsString('auto-close="8000"', $html);
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('tones')]
    public function testNoToneMakesTheToastALiveRegion(string $tone, string $expected): void
    {
        foreach ([false, true] as $oob) {
            $html = $this->renderer()->render('Text', $tone, $oob, ['label' => 'View cart', 'url' => '/cart']);

            self::assertStringContainsString('data-tone="' . $expected . '"', $html);
            self::assertStringNotContainsString('role=', $html);
            self::assertStringNotContainsString('aria-live', $html);
        }
    }

    /**
     * @return array<string, array{0: string, 1: string}>
     */
    public static function tones(): array
    {
        return [
            'success' => [NotificationRendererInterface::TONE_SUCCESS, 'success'],
            'error' => [NotificationRendererInterface::TONE_ERROR, 'error'],
            'warning' => [NotificationRendererInterface::TONE_WARNING, 'warning'],
            'info' => [NotificationRendererInterface::TONE_INFO, 'info'],
            'an unknown tone reads as success' => ['danger" onclick="x', 'success'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('tones')]
    public function testOnlyTheKnownTonesReachTheToneAttribute(string $tone, string $expected): void
    {
        $html = $this->renderer()->render('Text', $tone);

        self::assertStringContainsString('data-tone="' . $expected . '"', $html);
        self::assertStringNotContainsString('onclick', $html);
    }

    public function testAnOutOfBandToastCarriesTheSwapAttribute(): void
    {
        self::assertStringContainsString('hx-swap-oob="outerHTML"', $this->renderer()->render('Text', 'success', true));
    }

    public function testAnEmptyMessageGivesTheHiddenPlaceholder(): void
    {
        $html = $this->renderer()->render('  ', NotificationRendererInterface::TONE_ERROR, true, ['label' => 'View cart', 'url' => '/cart']);

        self::assertSame(
            '<hyperion-notification id="hyperion-notification" data-hyperion-notification hx-swap-oob="outerHTML"'
            . ' auto-close="0" hidden></hyperion-notification>',
            $html
        );
    }

    public function testThePlaceholderInTheMainSwapIsNoLiveRegionEither(): void
    {
        self::assertSame(
            '<hyperion-notification id="hyperion-notification" data-hyperion-notification'
            . ' auto-close="0" hidden></hyperion-notification>',
            $this->renderer()->renderPlaceholder()
        );
    }

    public function testAnActionIsARealLinkAfterTheMessageAndKeepsTheToastSixSeconds(): void
    {
        $html = $this->renderer()->render(
            'Added.',
            NotificationRendererInterface::TONE_SUCCESS,
            false,
            ['label' => 'View cart', 'url' => 'https://shop.test/checkout/cart/']
        );

        self::assertStringContainsString(
            '<p class="font-medium">Added.</p><a data-hyperion-notification-action href="https://shop.test/checkout/cart/">View cart</a></hyperion-notification>',
            $html
        );
        self::assertStringContainsString('auto-close="6000"', $html);
    }

    public function testTheActionLabelAndUrlAreEscaped(): void
    {
        $html = $this->renderer()->render(
            'Added.',
            NotificationRendererInterface::TONE_SUCCESS,
            false,
            ['label' => '<b>Cart</b> & more', 'url' => 'https://shop.test/cart?a=1&b="2"']
        );

        self::assertStringContainsString('>&lt;b&gt;Cart&lt;/b&gt; &amp; more</a>', $html);
        self::assertStringNotContainsString('"2"', $html);
    }

    /**
     * @return array<string, array{0: array<string, string>}>
     */
    public static function incompleteActions(): array
    {
        return [
            'no label' => [['label' => ' ', 'url' => '/checkout/cart/']],
            'no url' => [['label' => 'View cart', 'url' => '']],
        ];
    }

    /**
     * @param array{label: string, url: string} $action
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('incompleteActions')]
    public function testAnIncompleteActionIsLeftOut(array $action): void
    {
        $html = $this->renderer()->render('Added.', NotificationRendererInterface::TONE_SUCCESS, false, $action);

        self::assertStringNotContainsString('data-hyperion-notification-action', $html);
        self::assertStringContainsString('auto-close="3500"', $html);
    }

    private function renderer(): NotificationRenderer
    {
        // The helpers Escaper would fetch from the object manager: the attribute escaper of
        // escapeHtmlAttr() and the inline translator of escapeUrl().
        $escaper = new Escaper();
        (new \ReflectionProperty(Escaper::class, 'escaper'))->setValue($escaper, new ZendEscaper());
        (new \ReflectionProperty(Escaper::class, 'translateInline'))->setValue(
            $escaper,
            $this->createStub(InlineInterface::class)
        );

        return new NotificationRenderer($escaper);
    }
}
