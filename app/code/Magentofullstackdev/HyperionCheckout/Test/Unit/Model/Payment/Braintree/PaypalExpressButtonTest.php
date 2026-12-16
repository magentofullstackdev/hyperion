<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Model\Payment\Braintree;

use Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree\ExpressConfig;
use Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree\PaypalExpressButton;
use PHPUnit\Framework\Attributes\DataProvider;
use Psr\Log\LoggerInterface;

/**
 * The Braintree PayPal express button is decided from the configuration
 * only, follows the gateway module's per source switches and order, and its
 * options carry nothing private.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree\PaypalExpressButton
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree\ExpressConfig
 */
class PaypalExpressButtonTest extends ExpressButtonsTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->settings += [
            'payment/braintree_paypal/active' => '1',
            'payment/braintree_paypal/display_on_shopping_cart' => '1',
            'payment/braintree_paypal/skip_order_review_step' => '1',
            'payment/braintree_paypal/send_cart_line_items' => '1',
            'payment/braintree_paypal/contact_preference' => '0',
            'payment/braintree_paypal/merchant_name_override' => 'Luma',
            'payment/braintree_paypal_credit/active' => '1',
            'payment/braintree_paypal_paylater/active' => '1',
        ];
        foreach (['cart', 'productpage', 'checkout'] as $area) {
            foreach (['paypal', 'credit', 'paylater'] as $funding) {
                $prefix = 'payment/braintree_paypal/button_location_' . $area . '_type_' . $funding . '_';
                $this->settings[$prefix . 'show'] = '1';
                $this->settings[$prefix . 'color'] = $funding === 'credit' ? 'darkblue' : 'gold';
                $this->settings[$prefix . 'shape'] = 'pill';
                $this->settings[$prefix . 'label'] = 'buynow';
            }
        }
    }

    public function testTheCartButtonsCarryTheGatewaySettingsAndEveryActiveSourceInTheModuleOrder(): void
    {
        $button = $this->button();

        self::assertTrue($button->isAvailable('cart', null));
        $style = fn (string $color): array => [
            'layout' => 'vertical',
            'color' => $color,
            'shape' => 'pill',
            'label' => 'buynow',
            'height' => 45,
        ];
        self::assertSame([
            'environment' => 'sandbox',
            'currency' => 'USD',
            'locale' => 'en_US',
            'merchantName' => 'Luma',
            'countryCode' => 'US',
            'isGuestAllowed' => true,
            'requireLogin' => false,
            'loginUrl' => 'https://shop.example.com/customer/account/login/',
            'skipReview' => true,
            'shippingCallbackUrl' => 'https://shop.example.com/braintree/shipping/callback/',
            'reviewUrl' => 'https://shop.example.com/braintree/paypal/review/',
            'successUrl' => 'https://shop.example.com/checkout/onepage/success/',
            'sendLineItems' => true,
            'contactPreference' => 'NO_CONTACT_INFO',
            'buyerCountry' => 'US',
            'restUrl' => 'https://shop.example.com/rest/default/',
            'graphqlUrl' => 'https://shop.example.com/graphql',
            'storeCode' => 'default',
            'fundings' => [
                ['funding' => 'paypal', 'style' => $style('gold')],
                ['funding' => 'credit', 'style' => $style('darkblue')],
                ['funding' => 'paylater', 'style' => $style('gold')],
            ],
        ], $button->getOptions('cart', null));
    }

    public function testTheOptionsCarryNoTokenNoSessionValueAndNoCredential(): void
    {
        $button = $this->button();

        foreach (['product', 'cart', 'minicart', 'checkout-top'] as $placement) {
            $this->assertNothingPrivate($button->getOptions($placement, $this->product()));
        }
    }

    public function testTheReservedHeightIsOneButtonPerSourceWithTheSlotGap(): void
    {
        $button = $this->button();

        self::assertSame(151, $button->getReservedHeight('cart', $button->getOptions('cart', null)));
        $this->settings['payment/braintree_paypal_paylater/active'] = '0';
        $this->settings['payment/braintree_paypal_credit/active'] = '0';
        $single = $this->button();
        self::assertSame(45, $single->getReservedHeight('cart', $single->getOptions('cart', null)));
    }

    /**
     * @return array<string, array{0: string, 1: mixed}>
     */
    public static function disabledProvider(): array
    {
        return [
            'PayPal off' => ['payment/braintree_paypal/active', '0'],
            'no review page without the shopping cart switch' => [
                'payment/braintree_paypal/display_on_shopping_cart',
                '0',
            ],
            'unknown environment' => ['payment/braintree/environment', 'staging'],
            'no merchant id' => ['payment/braintree/sandbox_merchant_id', ''],
            'no public key' => ['payment/braintree/sandbox_public_key', null],
            'no private key' => ['payment/braintree/sandbox_private_key', ''],
            'production without its own credentials' => ['payment/braintree/environment', 'production'],
        ];
    }

    #[DataProvider('disabledProvider')]
    public function testNothingIsOfferedWhenTheGatewayIsNotReady(string $path, mixed $value): void
    {
        $this->settings[$path] = $value;
        $button = $this->button();

        foreach (['product', 'cart', 'minicart', 'checkout-top'] as $placement) {
            self::assertFalse($button->isAvailable($placement, $this->product()), $placement);
            self::assertSame([], $button->getOptions($placement, $this->product()));
        }
    }

    /**
     * @return array<string, array{0: string}>
     */
    public static function moduleProvider(): array
    {
        return [
            'gateway module' => ['PayPal_Braintree'],
            'GraphQL' => ['Magento_GraphQl'],
            'gateway GraphQL module' => ['PayPal_BraintreeGraphQl'],
        ];
    }

    #[DataProvider('moduleProvider')]
    public function testNothingIsOfferedWithoutTheModulesTheElementNeeds(string $module): void
    {
        $this->disabledModules = [$module];

        self::assertFalse($this->button()->isAvailable('cart', null));
    }

    public function testTheTopOfTheCheckoutFollowsItsOwnSwitchesAndNeedsThePaypalButton(): void
    {
        $this->settings['payment/braintree_paypal/button_location_checkout_type_credit_show'] = '0';
        $button = $this->button();
        self::assertSame(
            ['paypal', 'paylater'],
            array_column($button->getOptions('checkout-top', null)['fundings'], 'funding')
        );

        $this->settings['payment/braintree_paypal/button_location_checkout_type_paypal_show'] = '0';
        self::assertFalse($this->button()->isAvailable('checkout-top', null));
        self::assertTrue($this->button()->isAvailable('cart', null), 'the cart has its own switches');
    }

    public function testTheCartShowsCreditAndPayLaterAloneWhenThePaypalButtonIsOff(): void
    {
        $this->settings['payment/braintree_paypal/button_location_cart_type_paypal_show'] = '0';

        self::assertSame(
            ['credit', 'paylater'],
            array_column($this->button()->getOptions('minicart', null)['fundings'], 'funding')
        );
    }

    /**
     * @return array<string, array{0: array<string, string>, 1: string[]}>
     */
    public static function creditProvider(): array
    {
        return [
            'United States' => [[], ['paypal', 'credit', 'paylater']],
            'outside the US and the UK' => [['paypal/general/merchant_country' => 'IT'], ['paypal', 'paylater']],
            'UK without the activation code' => [['paypal/general/merchant_country' => 'GB'], ['paypal', 'paylater']],
            'UK with the activation code and the merchant name' => [
                [
                    'paypal/general/merchant_country' => 'GB',
                    'payment/braintree_paypal_credit/uk_activation_code' => '7788',
                    'payment/braintree_paypal_credit/uk_merchant_name' => 'Luma UK',
                ],
                ['paypal', 'credit', 'paylater'],
            ],
            'Credit off' => [['payment/braintree_paypal_credit/active' => '0'], ['paypal', 'paylater']],
            'Pay Later off' => [['payment/braintree_paypal_paylater/active' => '0'], ['paypal', 'credit']],
        ];
    }

    /**
     * @param array<string, string> $settings
     * @param string[] $fundings
     */
    #[DataProvider('creditProvider')]
    public function testCreditAndPayLaterFollowTheGatewayModuleRules(array $settings, array $fundings): void
    {
        $this->settings = $settings + $this->settings;

        foreach (['cart', 'checkout-top'] as $placement) {
            self::assertSame(
                $fundings,
                array_column($this->button()->getOptions($placement, null)['fundings'], 'funding'),
                $placement
            );
        }
    }

    /**
     * @return array<string, array{0: bool, 1: float, 2: bool}>
     */
    public static function productProvider(): array
    {
        return [
            'out of stock' => [false, 42.0, false],
            'free' => [true, 0.0, false],
            'ships nothing' => [true, 42.0, true],
        ];
    }

    #[DataProvider('productProvider')]
    public function testTheProductPageOffersNoButtonForAProductTheModuleWouldNotShowItFor(
        bool $saleable,
        float $price,
        bool $virtual
    ): void {
        $button = $this->button();

        self::assertFalse($button->isAvailable('product', $this->product($saleable, $price, $virtual)));
        self::assertFalse($button->isAvailable('product', null));
        self::assertTrue($button->isAvailable('product', $this->product()));
    }

    public function testTheProductPageNeedsItsPaypalButton(): void
    {
        $this->settings['payment/braintree_paypal/button_location_productpage_type_paypal_show'] = '0';

        self::assertFalse($this->button()->isAvailable('product', $this->product()));
    }

    public function testAGuestOfAStoreWithoutGuestCheckoutIsSentToSignIn(): void
    {
        $this->settings['checkout/options/guest_checkout'] = '0';
        self::assertTrue($this->button()->getOptions('cart', null)['requireLogin']);
        self::assertFalse($this->button()->getOptions('cart', null)['isGuestAllowed']);

        $this->signedIn = true;
        self::assertFalse($this->button()->getOptions('cart', null)['requireLogin']);
    }

    /**
     * @return array<string, array{0: string}>
     */
    public static function privateStoreProvider(): array
    {
        return [
            'plain HTTP' => ['http://shop.example.com/'],
            'local name' => ['https://shop.local/'],
            'test name' => ['https://shop.test/'],
            'localhost' => ['https://localhost/'],
            'private address' => ['https://192.168.1.20/'],
            'loopback address' => ['https://127.0.0.1/'],
            'name without a dot' => ['https://shop/'],
        ];
    }

    #[DataProvider('privateStoreProvider')]
    public function testTheReviewIsKeptWhenTheGatewayCannotReachTheStore(string $baseUrl): void
    {
        $this->baseUrl = $baseUrl;
        $options = $this->button()->getOptions('cart', null);

        self::assertFalse($options['skipReview']);
        self::assertSame('', $options['shippingCallbackUrl']);
    }

    public function testTheReviewIsKeptWhenTheStoreAsksForAgreements(): void
    {
        $this->settings['checkout/options/enable_agreements'] = '1';
        $options = $this->button()->getOptions('cart', null);

        self::assertFalse($options['skipReview']);
        self::assertSame('', $options['shippingCallbackUrl']);
    }

    public function testTheReviewIsKeptWhenTheModuleAsksForIt(): void
    {
        $this->settings['payment/braintree_paypal/skip_order_review_step'] = '0';
        $options = $this->button()->getOptions('cart', null);

        self::assertFalse($options['skipReview']);
        self::assertSame('', $options['shippingCallbackUrl']);
    }

    public function testProductionSendsNoBuyerCountryAndAnUnknownStyleFallsBackToTheModuleDefault(): void
    {
        $this->settings['payment/braintree/environment'] = 'production';
        $this->settings['payment/braintree/merchant_id'] = 'live-merchant';
        $this->settings['payment/braintree/public_key'] = 'live-public';
        $this->settings['payment/braintree/private_key'] = 'live-private';
        $this->settings['payment/braintree_paypal/button_location_cart_type_paypal_color'] = 'purple';
        $this->settings['payment/braintree_paypal/contact_preference'] = '1';
        $options = $this->button()->getOptions('cart', null);

        self::assertSame('production', $options['environment']);
        self::assertSame('', $options['buyerCountry']);
        self::assertSame('gold', $options['fundings'][0]['style']['color']);
        self::assertSame('UPDATE_CONTACT_INFO', $options['contactPreference']);
    }

    public function testAFailureIsLoggedAndOffersNothing(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $button = new PaypalExpressButton($this->failingConfig(), $logger);

        self::assertFalse($button->isAvailable('cart', null));
        self::assertSame([], $button->getOptions('cart', null));
    }

    public function testAnUnknownPlacementOffersNothing(): void
    {
        self::assertFalse($this->button()->isAvailable('footer', null));
    }

    /**
     * @return PaypalExpressButton
     */
    private function button(): PaypalExpressButton
    {
        return new PaypalExpressButton($this->expressConfig(), $this->createStub(LoggerInterface::class));
    }

    /**
     * @return ExpressConfig
     */
    private function failingConfig(): ExpressConfig
    {
        $config = $this->createStub(ExpressConfig::class);
        $config->method('isGatewayReady')->willThrowException(new \RuntimeException('broken'));
        return $config;
    }
}
