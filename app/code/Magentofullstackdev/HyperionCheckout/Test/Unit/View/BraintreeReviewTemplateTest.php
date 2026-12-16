<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\View;

use Magento\Framework\DataObject;
use Magento\Framework\Escaper;
use Magento\Framework\View\LayoutInterface;
use Magento\Paypal\Block\Express\Review;
use Magento\Quote\Model\Quote\Address;
use Magentofullstackdev\HyperionCore\Model\ViewModelRegistry;
use Magentofullstackdev\HyperionCore\ViewModel\FormKey;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * The review pages of the Braintree PayPal and Google Pay buttons: the theme
 * layouts keep the gateway module's blocks, drop its RequireJS and Knockout
 * blocks and keep the page private, and the theme's PayPal review template
 * prints two plain forms posting to the module's routes with the form key.
 *
 * @coversNothing
 */
class BraintreeReviewTemplateTest extends TestCase
{
    private const THEME = '/app/design/frontend/Magentofullstackdev/hyperion';
    private const REMOVED = [
        'page.main.title',
        'paypal_express_review_checkout_head_components',
        'paypal_express_review_head_components',
        'paypal.cart.coupon',
    ];

    /**
     * @return array<string, array{0: string}>
     */
    public static function layoutProvider(): array
    {
        return [
            'PayPal' => ['braintree_paypal_review'],
            'Google Pay' => ['braintree_googlepay_review'],
        ];
    }

    #[DataProvider('layoutProvider')]
    public function testTheLayoutKeepsTheBlocksDropsTheScriptsAndKeepsThePagePrivate(string $handle): void
    {
        $xml = simplexml_load_file($this->theme('/PayPal_Braintree/layout/' . $handle . '.xml'));
        self::assertNotFalse($xml);

        $removed = array_map('strval', $xml->xpath('/page/body/referenceBlock[@remove="true"]/@name') ?: []);
        self::assertEqualsCanonicalizing(self::REMOVED, $removed);
        $template = static fn (string $name): string
            => (string) ($xml->xpath('/page/body/referenceBlock[@name="' . $name . '"]/@template')[0] ?? '');
        self::assertSame('Magento_Theme::messages.phtml', $template('paypal.cart.validationmessages'));
        self::assertSame(
            'Magento_Paypal::express/review/agreements.phtml',
            $template('paypal.express.review.details.agreements')
        );
        self::assertSame([], $xml->xpath('//block[not(@cacheable="false")]') ?: [], 'no block is declared again');
        $private = $xml->xpath('/page/body/referenceContainer[@name="content"]/block[@cacheable="false"]') ?: [];
        self::assertCount(1, $private);
        self::assertSame('', (string) ($private[0]['template'] ?? ''), 'the private block prints nothing');
    }

    public function testTheGooglePayBlockTakesTheThemeTemplateWithoutItsDeadEditLink(): void
    {
        $xml = simplexml_load_file($this->theme('/PayPal_Braintree/layout/braintree_googlepay_review.xml'));
        self::assertNotFalse($xml);

        $block = $xml->xpath('/page/body/referenceBlock[@name="braintree.googlepay.review"]')[0] ?? null;
        self::assertNotNull($block);
        self::assertSame('Magento_Paypal::express/review.phtml', (string) $block['template']);
        $argument = $block->xpath('arguments/argument[@name="payment_editable"]')[0] ?? null;
        self::assertNotNull($argument);
        self::assertSame('false', trim((string) $argument));
    }

    /**
     * The gateway module renders its one click page with the PayPal review handle.
     */
    public function testTheOneClickPageLoadsThePaypalReviewHandle(): void
    {
        $root = defined('BP') ? (string) constant('BP') : '';
        $file = $root . '/vendor/paypal/module-braintree-core/view/frontend/layout/braintree_paypal_oneclick.xml';
        if ($root === '' || !is_file($file)) {
            self::markTestSkipped('The Braintree module is not installed.');
        }
        $xml = simplexml_load_file($file);
        self::assertNotFalse($xml);

        self::assertSame(['braintree_paypal_review'], array_map('strval', $xml->xpath('//update/@handle') ?: []));
    }

    /**
     * @return array<string, array{0: string, 1: bool}>
     */
    public static function routeProvider(): array
    {
        return [
            'PayPal' => ['braintree/paypal', true],
            'Google Pay' => ['braintree/googlepay', false],
        ];
    }

    #[DataProvider('routeProvider')]
    public function testThePageIsTwoPlainFormsWithTheFormKeyAndOneHeading(string $route, bool $editable): void
    {
        $html = $this->render($route, $editable);

        self::assertSame(1, substr_count($html, '<h1'));
        self::assertMatchesRegularExpression(
            '#<form method="post"\s+id="hyperion-paypal-shipping-form"\s+action="https://shop\.test/'
            . preg_quote($route, '#') . '/saveShippingMethod/"#',
            $html
        );
        self::assertMatchesRegularExpression(
            '#<form method="post"\s+id="hyperion-paypal-review-form"\s+action="https://shop\.test/'
            . preg_quote($route, '#') . '/placeOrder/"#',
            $html
        );
        self::assertSame(2, substr_count($html, 'name="form_key"'));
        self::assertSame(2, substr_count($html, 'value="SESSIONKEY"'));
        self::assertStringContainsString('name="shipping_method"', $html);
        self::assertStringContainsString('<option value="flatrate_flatrate"', $html);
        self::assertStringContainsString('name="agreement[3]"', $html);
        self::assertStringContainsString('<hyperion-paypal-review', $html);
        self::assertStringNotContainsString('x-magento-init', $html);
        self::assertStringNotContainsString('data-mage-init', $html);
        self::assertStringNotContainsString('<script', $html);
    }

    public function testABlockWhosePaymentIsNotEditableHasNoEditLinks(): void
    {
        $editable = $this->render('braintree/paypal', true);
        $locked = $this->render('braintree/googlepay', false);

        self::assertStringContainsString('/edit/"', $editable);
        self::assertStringContainsString('Edit Payment Information', $editable);
        self::assertStringNotContainsString('/edit/"', $locked);
        self::assertStringNotContainsString('Edit Payment Information', $locked);
    }

    /**
     * @param string $route
     * @param bool $editable
     * @return string
     */
    private function render(string $route, bool $editable): string
    {
        $template = $this->theme('/Magento_Paypal/templates/express/review.phtml');
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getChildName')->willReturn(false);
        $rate = new DataObject(['method_title' => 'Fixed', 'code' => 'flatrate_flatrate']);

        $block = new class ($layout) extends Review {
            /**
             * @param LayoutInterface $testLayout
             */
            public function __construct(private readonly LayoutInterface $testLayout)
            {
                // phpcs:ignore Magento2.CodeAnalysis.EmptyBlock
            }

            /**
             * @inheritDoc
             */
            public function getLayout()
            {
                return $this->testLayout;
            }

            /**
             * @inheritDoc
             */
            public function getShippingAddress()
            {
                $address = (new \ReflectionClass(Address::class))->newInstanceWithoutConstructor();
                $address->setData('firstname', 'Wallet');
                return $address;
            }

            /**
             * @inheritDoc
             */
            public function renderAddress($address)
            {
                return 'Wallet Buyer<br>1 Main St';
            }

            /**
             * @inheritDoc
             */
            public function canEditShippingMethod()
            {
                return true;
            }

            /**
             * @inheritDoc
             */
            public function getCarrierName($carrierCode)
            {
                return 'Flat Rate';
            }

            /**
             * @inheritDoc
             */
            public function renderShippingRateValue(DataObject $rate)
            {
                return (string) $rate->getData('code');
            }

            /**
             * @inheritDoc
             */
            public function renderShippingRateOption($rate, $format = '%s - %s%s', $inclTaxFormat = ' (%s %s)')
            {
                return '<span class="price">$5.00</span>';
            }

            /**
             * @inheritDoc
             */
            public function getEmail()
            {
                return 'wallet@example.com';
            }

            /**
             * @inheritDoc
             */
            public function getChildBlock($alias)
            {
                return false;
            }

            /**
             * @inheritDoc
             */
            public function getChildHtml($alias = '', $useCache = true)
            {
                return $alias === 'agreements' ? '<input type="checkbox" name="agreement[3]" value="1" required>' : '';
            }

            /**
             * @inheritDoc
             */
            public function getUrl($route = '', $params = [])
            {
                return 'https://shop.test/' . $route . '/';
            }
        };
        $block->setData([
            'shipping_rate_groups' => ['flatrate' => [$rate]],
            'shipping_method_submit_url' => 'https://shop.test/' . $route . '/saveShippingMethod/',
            'place_order_url' => 'https://shop.test/' . $route . '/placeOrder/',
            'edit_url' => 'https://shop.test/' . $route . '/edit/',
            'can_edit_shipping_address' => true,
            'payment_method_title' => 'Wallet',
        ]);
        if (!$editable) {
            $block->setData('payment_editable', false);
        }

        $formKey = $this->createStub(FormKey::class);
        $formKey->method('getFormKey')->willReturn('SESSIONKEY');
        $viewModels = $this->createStub(ViewModelRegistry::class);
        $viewModels->method('require')->willReturnMap([[FormKey::class, $formKey]]);
        $escape = static fn ($value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE);
        $escaper = $this->createStub(Escaper::class);
        $escaper->method('escapeHtmlAttr')->willReturnCallback($escape);
        $escaper->method('escapeUrl')->willReturnCallback($escape);
        $escaper->method('escapeHtml')->willReturnCallback(
            static fn ($value, $allowed = null): string => is_array($allowed) ? (string) $value : $escape($value)
        );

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
     * @param string $path
     * @return string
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
