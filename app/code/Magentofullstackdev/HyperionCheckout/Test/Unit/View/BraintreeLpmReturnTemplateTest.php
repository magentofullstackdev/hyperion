<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\View;

use Magento\Framework\Escaper;
use Magento\Framework\View\Element\Template;
use Magentofullstackdev\HyperionCheckout\ViewModel\BraintreeLpmReturn;
use Magentofullstackdev\HyperionCore\Model\ViewModelRegistry;
use PHPUnit\Framework\TestCase;

/**
 * The return page of a Braintree local payment method: the theme layout
 * replaces the gateway module's blocks (a second checkout configuration,
 * RequireJS initializers) by one private block, and its template prints
 * the element, its two live regions present from the first render, the
 * manual agreements unticked and the way back to the checkout.
 *
 * @coversNothing
 */
class BraintreeLpmReturnTemplateTest extends TestCase
{
    private const THEME = '/app/design/frontend/Magentofullstackdev/hyperion/PayPal_Braintree';

    private const MESSAGES = [
        'processing' => 'Processing your order…',
        'ready' => 'Please agree to all the terms and conditions before placing the order.',
        'failed' => 'The payment could not be completed. Please return to checkout and try again.',
        'invalid' => 'Incomplete payment information.',
        'unavailable' => 'This payment cannot be completed here. Please return to checkout.',
    ];

    public function testTheLayoutRemovesTheGatewayBlocksAndAddsOnePrivateBlock(): void
    {
        $xml = simplexml_load_file($this->theme('/layout/braintree_lpm_fallback.xml'));
        self::assertNotFalse($xml);

        $removed = array_map('strval', $xml->xpath('/page/body/referenceBlock[@remove="true"]/@name') ?: []);
        self::assertEqualsCanonicalizing(['braintree.lpm.checkout.root', 'braintree.lpm.fallback'], $removed);
        $blocks = $xml->xpath('/page/body/referenceContainer[@name="content"]/block') ?: [];
        self::assertCount(1, $blocks);
        self::assertSame('PayPal_Braintree::lpm/fallback.phtml', (string) $blocks[0]['template']);
        self::assertSame('false', (string) $blocks[0]['cacheable']);
        self::assertSame('Complete Payment', (string) ($xml->head->title ?? ''));
    }

    public function testAnAvailablePaymentPrintsTheElementWithEmptyLiveRegionsAndAHiddenForm(): void
    {
        $html = $this->render(true, []);

        self::assertStringContainsString('<hyperion-braintree-lpm-return class="block', $html);
        self::assertStringContainsString('data-config="{&quot;unavailable&quot;:false}"', $html);
        self::assertMatchesRegularExpression('#<p data-lpm-status role="status"[^>]*></p>#', $html);
        self::assertMatchesRegularExpression('#<p data-lpm-error role="alert"[^>]*></p>#', $html);
        self::assertStringContainsString('<form data-lpm-form hidden', $html);
        self::assertMatchesRegularExpression('#<button type="submit"\s+data-lpm-submit#', $html);
        self::assertStringContainsString('>Place Order</button>', $html);
        self::assertStringNotContainsString('<fieldset', $html);
        self::assertMatchesRegularExpression('#<a data-lpm-back\s+href="https://shop.test/checkout/"#', $html);
        self::assertStringContainsString('Return to checkout', $html);
        self::assertMatchesRegularExpression('#<noscript>.*without JavaScript.*</noscript>#s', $html);
        self::assertStringNotContainsString('x-magento-init', $html);
        self::assertStringNotContainsString('data-mage-init', $html);
        self::assertStringNotContainsString('<script', $html);
    }

    public function testAnUnavailablePaymentWritesItsSentenceIntoTheErrorLine(): void
    {
        $html = $this->render(false, []);

        self::assertMatchesRegularExpression(
            '#<p data-lpm-error role="alert"[^>]*>This payment cannot be completed here\. Please return to checkout\.</p>#',
            $html
        );
        self::assertMatchesRegularExpression('#<p data-lpm-status role="status"[^>]*></p>#', $html);
    }

    public function testManualAgreementsAreRequiredUntickedCheckboxesWithTheirText(): void
    {
        $html = $this->render(true, [
            ['id' => '5', 'name' => 'Terms', 'checkboxText' => 'I agree <b>now</b>', 'content' => "Line 1\nLine 2", 'isHtml' => false],
            ['id' => '7', 'name' => 'Privacy', 'checkboxText' => 'I accept', 'content' => '<p>Policy</p>', 'isHtml' => true],
        ]);

        self::assertStringContainsString('<legend', $html);
        self::assertSame(2, substr_count($html, 'type="checkbox"'));
        self::assertStringContainsString('name="agreement[5]"', $html);
        self::assertStringContainsString('name="agreement[7]"', $html);
        self::assertSame(2, substr_count($html, ' required'));
        self::assertStringNotContainsString('checked', $html);
        self::assertStringContainsString('I agree &lt;b&gt;now&lt;/b&gt;', $html);
        self::assertStringContainsString("Line 1<br />\nLine 2", $html);
        self::assertStringContainsString('<p>Policy</p>', $html);
        self::assertMatchesRegularExpression('#<label[^>]*>\s*<input type="checkbox"#', $html);
    }

    /**
     * @param array<int, array<string, mixed>> $agreements
     */
    private function render(bool $available, array $agreements): string
    {
        $template = $this->theme('/templates/lpm/fallback.phtml');
        $lpmReturn = $this->createStub(BraintreeLpmReturn::class);
        $lpmReturn->method('isAvailable')->willReturn($available);
        $lpmReturn->method('getManualAgreements')->willReturn($agreements);
        $lpmReturn->method('getMessages')->willReturn(self::MESSAGES);
        $lpmReturn->method('getCheckoutUrl')->willReturn('https://shop.test/checkout/');
        $lpmReturn->method('getConfigJson')->willReturn('{"unavailable":' . ($available ? 'false' : 'true') . '}');
        $viewModels = $this->createStub(ViewModelRegistry::class);
        $viewModels->method('require')->willReturnMap([[BraintreeLpmReturn::class, $lpmReturn]]);
        $escape = static fn ($value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE);
        $escaper = $this->createStub(Escaper::class);
        $escaper->method('escapeHtmlAttr')->willReturnCallback($escape);
        $escaper->method('escapeUrl')->willReturnCallback($escape);
        $escaper->method('escapeHtml')->willReturnCallback($escape);
        $block = $this->createStub(Template::class);

        ob_start();
        try {
            (static function ($block, $escaper, $viewModels, string $template): void {
                include $template;
            })($block, $escaper, $viewModels, $template);
        } finally {
            $html = (string) ob_get_clean();
        }
        return $html;
    }

    /**
     * A file of the theme's PayPal_Braintree directory; the test is skipped
     * where the theme is installed apart from this module.
     */
    private function theme(string $path): string
    {
        $file = dirname(__DIR__, 7) . self::THEME . $path;
        if (!is_file($file)) {
            self::markTestSkipped('The Hyperion theme sources are not next to this module.');
        }
        return $file;
    }
}
