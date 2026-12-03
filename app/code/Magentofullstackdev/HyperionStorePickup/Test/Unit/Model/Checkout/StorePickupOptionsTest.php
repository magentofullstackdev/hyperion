<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Test\Unit\Model\Checkout;

use Magento\InventoryInStorePickupShippingApi\Model\IsInStorePickupDeliveryAvailableForCartInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Item;
use Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException;
use Magentofullstackdev\HyperionStorePickup\Model\Checkout\MapOption;
use Magentofullstackdev\HyperionStorePickup\Model\Checkout\PickupRate;
use Magentofullstackdev\HyperionStorePickup\Model\Checkout\StorePickupOptions;
use Magentofullstackdev\HyperionStorePickup\Model\Config;
use Magentofullstackdev\HyperionStorePickup\Model\Payment\PickupRestrictions;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionStorePickup\Model\Checkout\StorePickupOptions
 */
class StorePickupOptionsTest extends TestCase
{
    private const RATE = [
        'carrier_code' => 'instore',
        'method_code' => 'pickup',
        'carrier_title' => 'In-Store Pickup Delivery',
        'method_title' => 'Pick in Store',
        'amount' => 4.4,
        'base_amount' => 4.0,
        'price_incl_tax' => 5.37,
        'price_excl_tax' => 4.4,
    ];

    /**
     * @return array<string, array{0: bool, 1: bool, 2: int|null, 3: bool}>
     */
    public static function notApplicable(): array
    {
        return [
            'module setting off' => [false, true, 7, false],
            'carrier inactive' => [true, false, 7, false],
            'quote without id' => [true, true, null, false],
            'virtual quote' => [true, true, 7, true],
        ];
    }

    #[DataProvider('notApplicable')]
    public function testTheEntryIsWithdrawnWhenPickupDoesNotApply(
        bool $enabled,
        bool $carrierActive,
        ?int $quoteId,
        bool $virtual
    ): void {
        $available = $this->createMock(IsInStorePickupDeliveryAvailableForCartInterface::class);
        $available->expects(self::never())->method('execute');
        $options = $this->options($this->config($enabled, $carrierActive), $available);

        $this->expectException(SkipExtensionException::class);
        $options->getOptions($this->quote($quoteId, $virtual, []));
    }

    public function testAnUnavailableCartKeepsTheEntryWithAvailableFalse(): void
    {
        $available = $this->createMock(IsInStorePickupDeliveryAvailableForCartInterface::class);
        $available->expects(self::once())->method('execute')->with(7)->willReturn(false);

        $result = $this->options($this->config(), $available)->getOptions($this->quote(7, false, []));

        self::assertFalse($result['available']);
    }

    public function testAnAvailableCartGetsEveryOption(): void
    {
        $available = $this->createMock(IsInStorePickupDeliveryAvailableForCartInterface::class);
        $available->expects(self::once())->method('execute')->with(7)->willReturn(true);

        $simple = $this->item('24-MB01', 2.0, []);
        $bundle = $this->item('24-BUNDLE', 3.0, [$this->item('24-WG01', 2.0, []), $this->item('24-MB01', 1.0, [])]);
        $virtual = $this->item('VIRTUAL-1', 1.0, []);
        $result = $this->options($this->config(), $available)->getOptions(
            $this->quote(7, false, [$simple, $bundle, $virtual])
        );

        $map = $result['map'];
        unset($result['map']);
        self::assertSame([
            'available' => true,
            'websiteCode' => 'base',
            'delimiter' => ':',
            'searchRadiusKm' => 200,
            'searchLimit' => 20,
            'defaultCountryId' => 'IT',
            'rate' => self::RATE,
            'nameOnAddress' => 'collector',
            'showAvailability' => true,
            'distanceUnit' => 'km',
            'directionsUrl' => 'https://maps.example/?q={lat},{lng}',
            'skus' => [
                ['sku' => '24-MB01', 'qty' => 5.0],
                ['sku' => '24-WG01', 'qty' => 6.0],
                ['sku' => 'VIRTUAL-1', 'qty' => 1.0],
            ],
            'blockedPaymentMethods' => ['paypal_express'],
        ], $result);
        self::assertSame('none', $map['adapter']);
        self::assertNull($map['moduleUrl']);
        self::assertSame('{}', json_encode($map['options']));
    }

    private function options(Config $config, IsInStorePickupDeliveryAvailableForCartInterface $available): StorePickupOptions
    {
        $rate = $this->createStub(PickupRate::class);
        $rate->method('forQuote')->willReturn(self::RATE);
        $map = $this->createStub(MapOption::class);
        $map->method('resolve')->willReturn(['adapter' => 'none', 'moduleUrl' => null, 'options' => new \stdClass()]);
        $restrictions = $this->createStub(PickupRestrictions::class);
        $restrictions->method('getBlockedMethods')->willReturn(['paypal_express']);
        return new StorePickupOptions($config, $available, $rate, $map, $restrictions);
    }

    private function config(bool $enabled = true, bool $carrierActive = true): Config
    {
        $config = $this->createStub(Config::class);
        $config->method('isEnabled')->willReturn($enabled);
        $config->method('isCarrierActive')->willReturn($carrierActive);
        $config->method('getWebsiteCode')->willReturn('base');
        $config->method('getSearchTermDelimiter')->willReturn(':');
        $config->method('getSearchRadiusKm')->willReturn(200);
        $config->method('getSearchLimit')->willReturn(20);
        $config->method('getDefaultCountryId')->willReturn('IT');
        $config->method('getNameOnAddress')->willReturn('collector');
        $config->method('isAvailabilityShown')->willReturn(true);
        $config->method('getDistanceUnit')->willReturn('km');
        $config->method('getDirectionsUrl')->willReturn('https://maps.example/?q={lat},{lng}');
        $config->method('getMapAdapter')->willReturn('none');
        return $config;
    }

    /**
     * @param Item[] $items
     */
    private function quote(?int $id, bool $virtual, array $items): Quote
    {
        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturn($id);
        $quote->method('getIsVirtual')->willReturn($virtual);
        $quote->method('getStoreId')->willReturn(1);
        $quote->method('getAllVisibleItems')->willReturn($items);
        return $quote;
    }

    /**
     * @param Item[] $children
     */
    private function item(string $sku, float $qty, array $children): Item
    {
        $item = $this->createStub(Item::class);
        $item->method('getSku')->willReturn($sku);
        $item->method('getQty')->willReturn($qty);
        $item->method('getChildren')->willReturn($children);
        return $item;
    }
}
