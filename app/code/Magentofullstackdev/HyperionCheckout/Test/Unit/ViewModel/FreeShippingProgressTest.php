<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\ViewModel;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Pricing\PriceCurrencyInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magento\Quote\Model\Quote\Address\Rate;
use Magento\Store\Model\Store;
use Magentofullstackdev\HyperionCheckout\ViewModel\FreeShippingProgress;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The compared amount and the threshold are base currency amounts, like the
 * Free Shipping carrier's; only the displayed amounts are converted, once.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\ViewModel\FreeShippingProgress
 */
class FreeShippingProgressTest extends TestCase
{
    /** @var array<string, mixed> configuration path => value */
    private array $config = [];

    /** @var array<string, mixed> shipping address data */
    private array $address = [];

    private bool $virtual = false;
    private int $quoteId = 12;
    private float $currencyRate = 1.0;
    private string $shippingMethod = '';

    /** @var Rate[] */
    private array $rates = [];

    /** @var float[] amounts the converter received */
    private array $converted = [];

    protected function setUp(): void
    {
        $this->config = [
            FreeShippingProgress::CONFIG_BAR => '1',
            FreeShippingProgress::CONFIG_THRESHOLD => '50',
            FreeShippingProgress::CONFIG_BASIS => 'auto',
        ];
        $this->address = ['country_id' => 'DE', 'base_subtotal' => 40.0];
    }

    private function viewModel(?LoggerInterface $logger = null): FreeShippingProgress
    {
        $config = $this->createStub(ScopeConfigInterface::class);
        $config->method('getValue')->willReturnCallback(fn (string $path) => $this->config[$path] ?? null);
        $config->method('isSetFlag')->willReturnCallback(fn (string $path) => (bool) ($this->config[$path] ?? false));

        $address = $this->createStub(Address::class);
        $address->method('getData')->willReturnCallback(fn ($key = '') => $this->address[$key] ?? null);
        $address->method('getCountryId')->willReturnCallback(fn () => $this->address['country_id'] ?? null);
        $address->method('getShippingMethod')->willReturnCallback(fn () => $this->shippingMethod);
        $address->method('getGroupedAllShippingRates')->willReturnCallback(fn () => ['carrier' => $this->rates]);

        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturnCallback(fn () => $this->quoteId);
        $quote->method('getStoreId')->willReturn(1);
        $quote->method('isVirtual')->willReturnCallback(fn () => $this->virtual);
        $quote->method('getShippingAddress')->willReturn($address);
        $quote->method('getStore')->willReturn($this->createStub(Store::class));
        $quote->method('__call')->willReturnCallback(
            static fn (string $method) => $method === 'getQuoteCurrencyCode' ? 'USD' : null
        );
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willReturn($quote);

        $currency = $this->createStub(PriceCurrencyInterface::class);
        $currency->method('convert')->willReturnCallback(function ($amount) {
            $this->converted[] = (float) $amount;
            return round((float) $amount * $this->currencyRate, 2);
        });
        $currency->method('format')->willReturnCallback(
            static fn ($amount): string => '$' . number_format((float) $amount, 2)
        );

        return new FreeShippingProgress($session, $config, $currency, $logger ?? $this->createStub(LoggerInterface::class));
    }

    private function rate(string $code, string $error = ''): Rate
    {
        $rate = $this->createStub(Rate::class);
        $rate->method('__call')->willReturnCallback(
            static fn (string $method) => match ($method) {
                'getCode' => $code,
                'getErrorMessage' => $error,
                default => null,
            }
        );
        return $rate;
    }

    public function testTheBarSettingOffShowsNothing(): void
    {
        $this->config[FreeShippingProgress::CONFIG_BAR] = '0';

        self::assertSame('off', $this->viewModel()->getState()['state']);
    }

    public function testAVirtualQuoteOrAQuoteWithoutIdShowsNothing(): void
    {
        $this->virtual = true;
        self::assertSame('off', $this->viewModel()->getState()['state']);

        $this->virtual = false;
        $this->quoteId = 0;
        self::assertSame('off', $this->viewModel()->getState()['state']);
    }

    public function testTheExplicitThresholdGivesTheRemainingAmountAndThePercent(): void
    {
        self::assertSame(
            ['state' => 'progress', 'remaining' => '$10.00', 'percent' => 80, 'threshold' => '$50.00'],
            $this->viewModel()->getState()
        );
    }

    public function testWithoutAnExplicitThresholdTheActiveCarrierMinimumIsUsed(): void
    {
        $this->config[FreeShippingProgress::CONFIG_THRESHOLD] = '';
        $this->config['carriers/freeshipping/active'] = '1';
        $this->config['carriers/freeshipping/free_shipping_subtotal'] = '100';

        $state = $this->viewModel()->getState();

        self::assertSame('progress', $state['state']);
        self::assertSame('$60.00', $state['remaining']);
        self::assertSame(40, $state['percent']);
    }

    public function testAnInactiveCarrierWithoutAnExplicitThresholdShowsNothing(): void
    {
        $this->config[FreeShippingProgress::CONFIG_THRESHOLD] = '0';
        $this->config['carriers/freeshipping/active'] = '0';
        $this->config['carriers/freeshipping/free_shipping_subtotal'] = '100';

        self::assertSame('off', $this->viewModel()->getState()['state']);
    }

    public function testACountryTheCarrierDoesNotServeShowsNothing(): void
    {
        $this->config[FreeShippingProgress::CONFIG_THRESHOLD] = '';
        $this->config['carriers/freeshipping/active'] = '1';
        $this->config['carriers/freeshipping/free_shipping_subtotal'] = '100';
        $this->config['carriers/freeshipping/sallowspecific'] = '1';
        $this->config['carriers/freeshipping/specificcountry'] = 'US,CA';

        self::assertSame('off', $this->viewModel()->getState()['state']);

        $this->address['country_id'] = 'US';
        self::assertSame('progress', $this->viewModel()->getState()['state']);
    }

    public function testTheExcludingBasisComparesTheSubtotalAfterDiscounts(): void
    {
        $this->config[FreeShippingProgress::CONFIG_BASIS] = 'excl';
        $this->address += ['base_discount_amount' => -5.0, 'base_tax_amount' => 8.0];

        self::assertSame('$15.00', $this->viewModel()->getState()['remaining']);
    }

    public function testTheExcludingBasisReadsTheSubtotalInclTaxWhenCatalogPricesIncludeTax(): void
    {
        $this->config[FreeShippingProgress::CONFIG_BASIS] = 'excl';
        $this->config['tax/calculation/price_includes_tax'] = '1';
        $this->address['base_subtotal_total_incl_tax'] = 47.6;

        self::assertSame(95, $this->viewModel()->getState()['percent']);
    }

    public function testTheIncludingBasisAddsTheTax(): void
    {
        $this->config[FreeShippingProgress::CONFIG_BASIS] = 'incl';
        $this->address += ['base_discount_amount' => -5.0, 'base_tax_amount' => 8.0];

        self::assertSame('$7.00', $this->viewModel()->getState()['remaining']);
    }

    public function testTheAutomaticBasisFollowsTheCarrierTaxSetting(): void
    {
        $this->address['base_tax_amount'] = 8.0;
        self::assertSame('$10.00', $this->viewModel()->getState()['remaining']);

        $this->config['carriers/freeshipping/tax_including'] = '1';
        self::assertSame('$2.00', $this->viewModel()->getState()['remaining']);
    }

    public function testADiscountCanTakeTheCartBelowTheThreshold(): void
    {
        $this->address = ['country_id' => 'DE', 'base_subtotal' => 52.0];
        self::assertSame('reached', $this->viewModel()->getState()['state']);

        $this->address['base_discount_amount'] = -5.2;
        $state = $this->viewModel()->getState();
        self::assertSame('progress', $state['state']);
        self::assertSame('$3.20', $state['remaining']);
    }

    public function testACartRuleGrantingFreeShippingIsReached(): void
    {
        $this->address['free_shipping'] = 1;

        self::assertSame(
            ['state' => 'reached', 'remaining' => '', 'percent' => 100, 'threshold' => '$50.00'],
            $this->viewModel()->getState()
        );
    }

    public function testAnAppliedMethodThatCostsNothingIsReached(): void
    {
        $this->shippingMethod = 'freeshipping_freeshipping';
        $this->address['base_shipping_amount'] = 0.0;
        $this->rates = [$this->rate('freeshipping_freeshipping')];

        self::assertSame('reached', $this->viewModel()->getState()['state']);
    }

    public function testAnAppliedErrorRateIsNotFreeShipping(): void
    {
        $this->shippingMethod = 'flatrate_flatrate';
        $this->rates = [$this->rate('flatrate_flatrate', 'This shipping method is not available.')];

        self::assertSame('progress', $this->viewModel()->getState()['state']);
    }

    public function testTheComparisonIsInTheBaseCurrencyAndTheRemainingAmountIsConvertedOnce(): void
    {
        $this->currencyRate = 1.1;

        $state = $this->viewModel()->getState();

        self::assertSame(80, $state['percent'], 'a base subtotal of 40 against a base threshold of 50');
        self::assertSame('$11.00', $state['remaining'], '10 in the base currency at 1.1');
        self::assertSame([10.0, 50.0], $this->converted, 'each displayed amount is converted once');
    }

    public function testThePercentStaysBelowOneHundredUntilTheThresholdIsReached(): void
    {
        $this->address['base_subtotal'] = 49.999;

        self::assertSame(99, $this->viewModel()->getState()['percent']);

        $this->address['base_subtotal'] = -10.0;
        self::assertSame(0, $this->viewModel()->getState()['percent']);
    }

    public function testAFailureIsLoggedAndShowsNothing(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $config = $this->createStub(ScopeConfigInterface::class);
        $config->method('isSetFlag')->willReturn(true);
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willThrowException(new \RuntimeException('no quote'));

        $viewModel = new FreeShippingProgress(
            $session,
            $config,
            $this->createStub(PriceCurrencyInterface::class),
            $logger
        );

        self::assertSame('off', $viewModel->getState()['state']);
        self::assertSame('off', $viewModel->getState()['state'], 'computed once per request');
    }
}
