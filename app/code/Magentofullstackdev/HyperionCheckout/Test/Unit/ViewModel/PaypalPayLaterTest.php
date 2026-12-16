<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\ViewModel;

use Magento\Catalog\Model\ProductTypes\ConfigInterface as ProductTypeConfig;
use Magento\Checkout\Helper\Data as CheckoutHelper;
use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\Serialize\Serializer\Json;
use Magento\Framework\UrlInterface;
use Magento\Payment\Helper\Data as PaymentHelper;
use Magento\Quote\Model\QuoteIdToMaskedQuoteIdInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart;
use Magentofullstackdev\HyperionCheckout\ViewModel\PaypalExpress;
use Magentofullstackdev\HyperionCheckout\ViewModel\PaypalPayLater;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * A Pay Later message gets an amount only in the currency PayPal charges
 * (the base currency of the store): with another display currency the
 * amount on the page is not the amount PayPal would read, so the message
 * shows without one. Core's billing agreement rule still applies.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\ViewModel\PaypalPayLater
 * @covers \Magentofullstackdev\HyperionCheckout\ViewModel\PaypalExpress
 */
class PaypalPayLaterTest extends TestCase
{
    private const PAY_LATER_CONFIG = 'Magento\Paypal\Model\PayLaterConfig';

    protected function setUp(): void
    {
        if (!class_exists(self::PAY_LATER_CONFIG)) {
            self::markTestSkipped('Magento_Paypal is not installed.');
        }
    }

    /**
     * @return array<string, array{0: string, 1: string, 2: bool, 3: bool}>
     */
    public static function currencies(): array
    {
        return [
            'shown in the base currency' => ['USD', 'USD', false, true],
            'shown in another currency' => ['USD', 'EUR', false, false],
            'billing agreements on' => ['USD', 'USD', true, false],
        ];
    }

    #[DataProvider('currencies')]
    public function testTheMessageGetsAnAmountOnlyInTheCurrencyPaypalCharges(
        string $base,
        string $display,
        bool $billingAgreement,
        bool $expected
    ): void {
        $payLater = $this->payLater($base, $display, $billingAgreement);

        self::assertSame($expected, $payLater->canDisplayAmount());
    }

    public function testTheAmountSourceRuleIgnoresTheCurrency(): void
    {
        self::assertTrue($this->payLater('USD', 'EUR', false)->allowsAmount());
        self::assertFalse($this->payLater('USD', 'USD', true)->allowsAmount());
    }

    public function testThePredicateIsSharedWithTheButtonsViewModel(): void
    {
        self::assertTrue($this->express('EUR', 'EUR')->isAmountInPaymentCurrency());
        self::assertFalse($this->express('EUR', 'GBP')->isAmountInPaymentCurrency());
    }

    public function testUnreadableCurrenciesGiveNoAmountAndLog(): void
    {
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willThrowException(new \RuntimeException('no store'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        self::assertFalse($this->express('EUR', 'EUR', $storeManager, $logger)->isAmountInPaymentCurrency());
    }

    private function payLater(string $base, string $display, bool $billingAgreement): PaypalPayLater
    {
        $config = $this->createStub(self::PAY_LATER_CONFIG);
        $config->method('isPPBillingAgreementEnabled')->willReturn($billingAgreement);
        $objectManager = $this->createStub(ObjectManagerInterface::class);
        $objectManager->method('get')->willReturn($config);

        return new PaypalPayLater(
            $this->moduleManager(),
            $objectManager,
            new Json(),
            $this->createStub(LoggerInterface::class),
            $this->express($base, $display)
        );
    }

    private function express(
        string $base,
        string $display,
        ?StoreManagerInterface $storeManager = null,
        ?LoggerInterface $logger = null
    ): PaypalExpress {
        if ($storeManager === null) {
            $store = $this->createStub(Store::class);
            $store->method('getBaseCurrencyCode')->willReturn($base);
            $store->method('getCurrentCurrencyCode')->willReturn($display);
            $storeManager = $this->createStub(StoreManagerInterface::class);
            $storeManager->method('getStore')->willReturn($store);
        }

        return new PaypalExpress(
            $this->moduleManager(),
            $this->createStub(ObjectManagerInterface::class),
            $this->createStub(CheckoutSession::class),
            $this->createStub(CheckoutHelper::class),
            $this->createStub(PaymentHelper::class),
            $this->createStub(ProductTypeConfig::class),
            $this->createStub(HttpContext::class),
            $this->createStub(QuoteIdToMaskedQuoteIdInterface::class),
            $this->createStub(UrlInterface::class),
            new Json(),
            $logger ?? $this->createStub(LoggerInterface::class),
            $storeManager,
            $this->createStub(RememberedCart::class)
        );
    }

    private function moduleManager(): ModuleManager
    {
        $moduleManager = $this->createStub(ModuleManager::class);
        $moduleManager->method('isEnabled')->willReturn(true);
        return $moduleManager;
    }
}
