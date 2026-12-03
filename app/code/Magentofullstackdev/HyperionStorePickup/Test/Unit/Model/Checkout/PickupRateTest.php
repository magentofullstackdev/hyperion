<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Test\Unit\Model\Checkout;

use Magento\Quote\Api\Data\CurrencyInterface;
use Magento\Quote\Api\Data\ShippingMethodInterface;
use Magento\Quote\Model\Cart\ShippingMethodConverter;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magento\Quote\Model\Quote\Address\Rate;
use Magento\Quote\Model\Quote\Address\RateFactory;
use Magentofullstackdev\HyperionStorePickup\Model\Checkout\PickupRate;
use Magentofullstackdev\HyperionStorePickup\Model\Config;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionStorePickup\Model\Checkout\PickupRate
 */
class PickupRateTest extends TestCase
{
    public function testTheCollectedRateGoesThroughTheConverterInTheQuoteCurrency(): void
    {
        $collected = $this->createStub(Rate::class);
        $factory = $this->createMock(RateFactory::class);
        $factory->expects(self::never())->method('create');
        $converter = $this->createMock(ShippingMethodConverter::class);
        $converter->expects(self::once())->method('modelToDataObject')
            ->with($collected, 'EUR')
            ->willReturn($this->method(4.4, 4.0, 5.37, 4.4));

        $rate = $this->rate($converter, $factory)->forQuote($this->quote($collected));

        self::assertSame([
            'carrier_code' => 'instore',
            'method_code' => 'pickup',
            'carrier_title' => 'In-Store Pickup Delivery',
            'method_title' => 'Pick in Store',
            'amount' => 4.4,
            'base_amount' => 4.0,
            'price_incl_tax' => 5.37,
            'price_excl_tax' => 4.4,
        ], $rate);
    }

    public function testWithoutACollectedRateTheConfiguredPriceIsConverted(): void
    {
        $built = $this->createMock(Rate::class);
        $built->expects(self::once())->method('addData')->with(self::callback(
            static fn (array $data): bool => $data['code'] === 'instore_pickup' && $data['price'] === 4.0
        ));
        $built->expects(self::once())->method('setAddress');
        $factory = $this->createMock(RateFactory::class);
        $factory->expects(self::once())->method('create')->willReturn($built);
        $converter = $this->createMock(ShippingMethodConverter::class);
        $converter->expects(self::once())->method('modelToDataObject')
            ->with($built, 'EUR')
            ->willReturn($this->method(4.4, 4.0, 4.88, 4.4));

        $rate = $this->rate($converter, $factory)->forQuote($this->quote(false));

        self::assertSame(4.88, $rate['price_incl_tax']);
        self::assertSame(4.0, $rate['base_amount']);
    }

    public function testAPriceThatCannotBeComputedIsZeroAndLogged(): void
    {
        $converter = $this->createMock(ShippingMethodConverter::class);
        $converter->expects(self::once())->method('modelToDataObject')
            ->willThrowException(new \RuntimeException('tax'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        $rate = $this->rate($converter, $this->createStub(RateFactory::class), $logger)
            ->forQuote($this->quote($this->createStub(Rate::class)));

        self::assertSame(0.0, $rate['amount']);
        self::assertSame(0.0, $rate['price_incl_tax']);
        self::assertSame('Pick in Store', $rate['method_title']);
    }

    private function rate(
        ShippingMethodConverter $converter,
        RateFactory $factory,
        ?LoggerInterface $logger = null
    ): PickupRate {
        $config = $this->createStub(Config::class);
        $config->method('getCarrierTitle')->willReturn('In-Store Pickup Delivery');
        $config->method('getMethodTitle')->willReturn('Pick in Store');
        $config->method('getCarrierPrice')->willReturn(4.0);
        return new PickupRate($converter, $factory, $config, $logger ?? $this->createStub(LoggerInterface::class));
    }

    private function quote(Rate|false $collected): Quote
    {
        $address = $this->createStub(Address::class);
        $address->method('getShippingRateByCode')->willReturn($collected);
        $quote = $this->createStub(Quote::class);
        $quote->method('getStoreId')->willReturn(1);
        $quote->method('getShippingAddress')->willReturn($address);
        $currency = $this->createStub(CurrencyInterface::class);
        $currency->method('getQuoteCurrencyCode')->willReturn('EUR');
        $quote->method('getCurrency')->willReturn($currency);
        return $quote;
    }

    private function method(float $amount, float $base, float $incl, float $excl): ShippingMethodInterface
    {
        $method = $this->createStub(ShippingMethodInterface::class);
        $method->method('getCarrierTitle')->willReturn('In-Store Pickup Delivery');
        $method->method('getMethodTitle')->willReturn('Pick in Store');
        $method->method('getAmount')->willReturn($amount);
        $method->method('getBaseAmount')->willReturn($base);
        $method->method('getPriceInclTax')->willReturn($incl);
        $method->method('getPriceExclTax')->willReturn($excl);
        return $method;
    }
}
