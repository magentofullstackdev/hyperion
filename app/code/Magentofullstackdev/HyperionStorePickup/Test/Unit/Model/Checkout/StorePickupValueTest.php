<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Test\Unit\Model\Checkout;

use Magento\Framework\Reflection\DataObjectProcessor;
use Magento\InventoryInStorePickupApi\Api\Data\PickupLocationInterface;
use Magento\Quote\Api\Data\AddressExtensionInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magentofullstackdev\HyperionStorePickup\Model\Checkout\LocationSerializer;
use Magentofullstackdev\HyperionStorePickup\Model\Checkout\SelectedLocation;
use Magentofullstackdev\HyperionStorePickup\Model\Checkout\StorePickupValue;
use Magentofullstackdev\HyperionStorePickup\Model\Config;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionStorePickup\Model\Checkout\StorePickupValue
 * @covers \Magentofullstackdev\HyperionStorePickup\Model\Checkout\LocationSerializer
 */
class StorePickupValueTest extends TestCase
{
    public function testAQuoteWithoutThePickupMethodHasNoValue(): void
    {
        $selected = $this->createMock(SelectedLocation::class);
        $selected->expects(self::never())->method('get');

        self::assertNull($this->value($selected)->getValue($this->quote('flatrate_flatrate', 'milano')));
    }

    public function testAPickupQuoteWithoutALocationCodeHasNoValue(): void
    {
        $selected = $this->createMock(SelectedLocation::class);
        $selected->expects(self::never())->method('get');

        self::assertNull($this->value($selected)->getValue($this->quote('instore_pickup', null)));
    }

    public function testTheSelectedLocationIsRestored(): void
    {
        $selected = $this->createMock(SelectedLocation::class);
        $selected->expects(self::once())->method('get')->with('milano', 'base')->willReturn($this->location());

        $value = $this->value($selected)->getValue($this->quote('instore_pickup', 'milano'));

        self::assertSame([
            'address' => ['pickup_location_code' => 'milano'],
            'summary' => [
                'label' => 'Pick up at',
                'lines' => ['Store Milano', 'Via Dante 7, Scala B', '20121 Milano'],
            ],
            'state' => [
                'location' => ['pickup_location_code' => 'milano', 'name' => 'Store Milano'],
                'contact' => ['firstname' => 'Anna', 'lastname' => 'Rossi', 'telephone' => '0212345678'],
            ],
        ], $value);
    }

    public function testInStoreModeTheContactIsTheBillingPerson(): void
    {
        $selected = $this->createStub(SelectedLocation::class);
        $selected->method('get')->willReturn($this->location());

        $value = $this->value($selected, 'store')->getValue($this->quote('instore_pickup', 'milano'));

        self::assertSame(
            ['firstname' => 'Bruno', 'lastname' => 'Bianchi', 'telephone' => '0698765432'],
            $value['state']['contact'] ?? null
        );
    }

    public function testADeletedLocationHasNoValue(): void
    {
        $selected = $this->createMock(SelectedLocation::class);
        $selected->expects(self::once())->method('get')->willReturn(null);

        self::assertNull($this->value($selected)->getValue($this->quote('instore_pickup', 'gone')));
    }

    private function value(SelectedLocation $selected, string $nameOnAddress = 'collector'): StorePickupValue
    {
        $config = $this->createStub(Config::class);
        $config->method('getWebsiteCode')->willReturn('base');
        $config->method('getNameOnAddress')->willReturn($nameOnAddress);
        $processor = $this->createStub(DataObjectProcessor::class);
        $processor->method('buildOutputDataArray')->willReturn(
            ['pickup_location_code' => 'milano', 'name' => 'Store Milano']
        );
        return new StorePickupValue($config, $selected, new LocationSerializer($processor));
    }

    private function quote(string $method, ?string $code): Quote
    {
        $extension = $this->createStub(AddressExtensionInterface::class);
        $extension->method('getPickupLocationCode')->willReturn($code);
        $shipping = $this->createStub(Address::class);
        $shipping->method('getShippingMethod')->willReturn($method);
        $shipping->method('getExtensionAttributes')->willReturn($extension);
        $shipping->method('getFirstname')->willReturn('Anna');
        $shipping->method('getLastname')->willReturn('Rossi');
        $shipping->method('getTelephone')->willReturn('0212345678');
        $billing = $this->createStub(Address::class);
        $billing->method('getFirstname')->willReturn('Bruno');
        $billing->method('getLastname')->willReturn('Bianchi');
        $billing->method('getTelephone')->willReturn('0698765432');
        $quote = $this->createStub(Quote::class);
        $quote->method('getStoreId')->willReturn(1);
        $quote->method('getShippingAddress')->willReturn($shipping);
        $quote->method('getBillingAddress')->willReturn($billing);
        return $quote;
    }

    private function location(): PickupLocationInterface
    {
        $location = $this->createStub(PickupLocationInterface::class);
        $location->method('getName')->willReturn('Store Milano');
        $location->method('getStreet')->willReturn("Via Dante 7\nScala B");
        $location->method('getPostcode')->willReturn('20121');
        $location->method('getCity')->willReturn('Milano');
        return $location;
    }
}
