<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Model\Payment\Braintree;

use Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree\ExpressConfig;
use Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree\GooglePayExpressButton;
use PHPUnit\Framework\Attributes\DataProvider;
use Psr\Log\LoggerInterface;

/**
 * The Braintree Google Pay express button is decided from the configuration
 * only, follows the gateway module's placement switches, and its options
 * carry nothing private.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree\GooglePayExpressButton
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree\ExpressConfig
 */
class GooglePayExpressButtonTest extends ExpressButtonsTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->settings += [
            'payment/braintree_googlepay/active' => '1',
            'payment/braintree_googlepay/display_on_pdp' => '1',
            'payment/braintree_googlepay/display_on_cart' => '1',
            'payment/braintree_googlepay/display_on_shipping' => '1',
            'payment/braintree_googlepay/merchant_id' => 'BCR2DN4T',
            'payment/braintree_googlepay/cctypes' => 'VISA, MASTERCARD,,AMEX',
            'payment/braintree_googlepay/btn_color' => '1',
            'payment/braintree_googlepay/skip_order_review_step' => '1',
        ];
    }

    public function testTheCartButtonCarriesTheGatewaySettings(): void
    {
        $button = $this->button();

        self::assertTrue($button->isAvailable('cart', null));
        self::assertSame([
            'environment' => 'TEST',
            'currency' => 'USD',
            'countryCode' => 'US',
            'merchantId' => 'BCR2DN4T',
            'merchantName' => 'Luma Store',
            'cardTypes' => ['VISA', 'MASTERCARD', 'AMEX'],
            'buttonColor' => 'black',
            'buttonType' => 'buy',
            'skipReview' => true,
            'reviewUrl' => 'https://shop.example.com/braintree/googlepay/review/',
            'successUrl' => 'https://shop.example.com/checkout/onepage/success/',
            'restUrl' => 'https://shop.example.com/rest/default/',
            'graphqlUrl' => 'https://shop.example.com/graphql',
            'storeCode' => 'default',
            'threeDSecure' => null,
            'requireLogin' => false,
            'loginUrl' => 'https://shop.example.com/customer/account/login/',
            'priceIncludesTax' => false,
        ], $button->getOptions('cart', null));
        self::assertSame(45, $button->getReservedHeight('cart', $button->getOptions('cart', null)));
    }

    public function testTheOptionsCarryNoTokenNoSessionValueAndNoCredential(): void
    {
        $this->settings['payment/braintree/verify_3dsecure'] = '1';
        $button = $this->button();

        foreach (['product', 'cart', 'minicart', 'checkout-top'] as $placement) {
            $options = $button->getOptions($placement, $this->product());
            $this->assertNothingPrivate($options);
            self::assertSame('', $options['threeDSecure']['ipAddress'], 'the address of the visitor who filled the cache');
        }
    }

    public function testThreeDSecureCarriesTheCardGatewaySettings(): void
    {
        $this->settings += [
            'payment/braintree/verify_3dsecure' => '1',
            'payment/braintree/always_request_3ds' => '1',
            'payment/braintree/threshold_amount' => '25.5',
            'payment/braintree/verify_all_countries' => '1',
            'payment/braintree/verify_specific_countries' => 'US,GB',
            'payment/braintree_cc_vault/cvv' => '1',
        ];

        self::assertSame([
            'enabled' => true,
            'challengeRequested' => true,
            'thresholdAmount' => 25.5,
            'specificCountries' => ['US', 'GB'],
            'useCvvVault' => true,
            'ipAddress' => '',
        ], $this->button()->getOptions('cart', null)['threeDSecure']);

        $this->settings['payment/braintree/verify_all_countries'] = '0';
        self::assertSame([], $this->button()->getOptions('cart', null)['threeDSecure']['specificCountries']);
    }

    /**
     * @return array<string, array{0: string, 1: string}>
     */
    public static function switchProvider(): array
    {
        return [
            'product page' => ['display_on_pdp', 'product'],
            'cart' => ['display_on_cart', 'cart'],
            'mini-cart' => ['display_on_cart', 'minicart'],
            'top of the checkout' => ['display_on_shipping', 'checkout-top'],
        ];
    }

    #[DataProvider('switchProvider')]
    public function testEachPlacementFollowsItsOwnSwitch(string $switch, string $placement): void
    {
        $this->settings['payment/braintree_googlepay/' . $switch] = '0';
        $button = $this->button();

        self::assertFalse($button->isAvailable($placement, $this->product()));
        foreach (array_diff(['product', 'cart', 'minicart', 'checkout-top'], [$placement]) as $other) {
            if (($other === 'cart' || $other === 'minicart') && $switch === 'display_on_cart') {
                continue;
            }
            self::assertTrue($button->isAvailable($other, $this->product()), $other);
        }
    }

    /**
     * @return array<string, array{0: string, 1: mixed}>
     */
    public static function disabledProvider(): array
    {
        return [
            'Google Pay off' => ['payment/braintree_googlepay/active', '0'],
            'unknown environment' => ['payment/braintree/environment', ''],
            'no merchant id' => ['payment/braintree/sandbox_merchant_id', ''],
        ];
    }

    #[DataProvider('disabledProvider')]
    public function testNothingIsOfferedWhenTheGatewayIsNotReady(string $path, mixed $value): void
    {
        $this->settings[$path] = $value;

        self::assertFalse($this->button()->isAvailable('cart', null));
    }

    public function testNothingIsOfferedWithoutTheGatewayGraphqlModule(): void
    {
        $this->disabledModules = ['PayPal_BraintreeGraphQl'];

        self::assertFalse($this->button()->isAvailable('cart', null));
    }

    public function testTheProductPageNeedsASaleablePricedProductAndAcceptsOneThatShipsNothing(): void
    {
        $button = $this->button();

        self::assertTrue($button->isAvailable('product', $this->product(true, 9.0, true)));
        self::assertFalse($button->isAvailable('product', $this->product(false)));
        self::assertFalse($button->isAvailable('product', $this->product(true, 0.0)));
        self::assertFalse($button->isAvailable('product', null));
    }

    public function testProductionAndAWhiteButtonAndAPrivateStore(): void
    {
        $this->settings['payment/braintree/environment'] = 'production';
        $this->settings['payment/braintree/merchant_id'] = 'live-merchant';
        $this->settings['payment/braintree/public_key'] = 'live-public';
        $this->settings['payment/braintree/private_key'] = 'live-private';
        $this->settings['payment/braintree_googlepay/btn_color'] = '0';
        $this->settings['tax/calculation/price_includes_tax'] = '1';
        $this->baseUrl = 'https://shop.local/';
        $options = $this->button()->getOptions('cart', null);

        self::assertSame('PRODUCTION', $options['environment']);
        self::assertSame('white', $options['buttonColor']);
        self::assertFalse($options['skipReview']);
        self::assertTrue($options['priceIncludesTax']);
    }

    public function testTheReviewIsKeptWhenTheStoreAsksForAgreements(): void
    {
        $this->settings['checkout/options/enable_agreements'] = '1';

        self::assertFalse($this->button()->getOptions('cart', null)['skipReview']);
    }

    public function testAGuestOfAStoreWithoutGuestCheckoutIsSentToSignIn(): void
    {
        $this->settings['checkout/options/guest_checkout'] = '0';

        self::assertTrue($this->button()->getOptions('cart', null)['requireLogin']);
    }

    public function testAFailureIsLoggedAndOffersNothing(): void
    {
        $config = $this->createStub(ExpressConfig::class);
        $config->method('isGatewayReady')->willThrowException(new \RuntimeException('broken'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $button = new GooglePayExpressButton($config, $logger);

        self::assertFalse($button->isAvailable('cart', null));
        self::assertSame([], $button->getOptions('cart', null));
    }

    /**
     * @return GooglePayExpressButton
     */
    private function button(): GooglePayExpressButton
    {
        return new GooglePayExpressButton($this->expressConfig(), $this->createStub(LoggerInterface::class));
    }
}
