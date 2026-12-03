<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Test\Unit\ViewModel;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Directory\Api\CountryInformationAcquirerInterface;
use Magento\Directory\Api\Data\CountryInformationInterface;
use Magento\Framework\Escaper;
use Magento\InventoryInStorePickupApi\Api\Data\PickupLocationInterface;
use Magento\Sales\Api\Data\OrderExtensionInterface;
use Magento\Sales\Api\OrderRepositoryInterface;
use Magento\Sales\Model\Order;
use Magento\Sales\Model\Order\Address as OrderAddress;
use Magentofullstackdev\HyperionStorePickup\Model\Checkout\SelectedLocation;
use Magentofullstackdev\HyperionStorePickup\Model\Config;
use Magentofullstackdev\HyperionStorePickup\ViewModel\OrderPickup;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionStorePickup\ViewModel\OrderPickup
 */
class OrderPickupTest extends TestCase
{
    public function testAnOrderShippedByAnotherMethodHasNoPickupCard(): void
    {
        $selected = $this->createMock(SelectedLocation::class);
        $selected->expects(self::never())->method('get');
        $repository = $this->createMock(OrderRepositoryInterface::class);
        $repository->expects(self::never())->method('get');

        self::assertNull($this->viewModel($selected, $repository)->getPickup($this->order('flatrate_flatrate', null)));
    }

    public function testAVirtualOrderHasNoPickupCard(): void
    {
        $selected = $this->createMock(SelectedLocation::class);
        $selected->expects(self::never())->method('get');

        self::assertNull($this->viewModel($selected)->getPickup($this->order('instore_pickup', 'milano', true)));
    }

    public function testThePickupLocationOfTheOrderMakesTheCard(): void
    {
        $selected = $this->createMock(SelectedLocation::class);
        $selected->expects(self::once())->method('get')->with('milano', 'base')->willReturn($this->location());
        $escaper = $this->createMock(Escaper::class);
        $escaper->expects(self::once())->method('escapeHtml')
            ->with('<p>Open <script>x</script></p>', OrderPickup::ALLOWED_TAGS)
            ->willReturn('<p>Open </p>');

        $pickup = $this->viewModel($selected, null, $escaper)->getPickup($this->order('instore_pickup', 'milano'));

        self::assertSame([
            'title' => 'Pick up at',
            'name' => 'Store Milano',
            'street' => 'Via Dante 7, Scala B',
            'city' => 'Milano',
            'postcode' => '20121',
            'region' => 'Milano',
            'country' => 'Italy',
            'phone' => '02 1234 5678',
            'description_html' => '<p>Open </p>',
            'directions_url' => 'https://maps.example/45.4642,9.19',
        ], $pickup);
    }

    public function testTheCodeIsReadThroughTheRepositoryWhenTheLoadedOrderLacksIt(): void
    {
        $extension = $this->createStub(OrderExtensionInterface::class);
        $extension->method('getPickupLocationCode')->willReturn('milano');
        $loaded = $this->createStub(Order::class);
        $loaded->method('getExtensionAttributes')->willReturn($extension);
        $repository = $this->createMock(OrderRepositoryInterface::class);
        $repository->expects(self::once())->method('get')->with(42)->willReturn($loaded);
        $selected = $this->createMock(SelectedLocation::class);
        $selected->expects(self::once())->method('get')->with('milano', 'base')->willReturn($this->location());

        $viewModel = $this->viewModel($selected, $repository);
        $order = $this->order('instore_pickup', null);

        $first = $viewModel->getPickup($order);
        // A second card on the same page reads nothing again.
        $second = $viewModel->getPickup($order);
        self::assertNotNull($first);
        self::assertSame('Store Milano', $first['name']);
        self::assertSame($first, $second);
    }

    public function testADeletedLocationFallsBackToTheShippingAddress(): void
    {
        $selected = $this->createMock(SelectedLocation::class);
        $selected->expects(self::once())->method('get')->willReturn(null);

        $pickup = $this->viewModel($selected)->getPickup($this->order('instore_pickup', 'gone'));

        self::assertSame([
            'title' => 'Pick up at',
            'name' => 'Store Milano',
            'street' => 'Via Dante 7',
            'city' => 'Milano',
            'postcode' => '20121',
            'region' => 'Milano',
            'country' => 'Italy',
            'phone' => '',
            'description_html' => '',
            'directions_url' => null,
        ], $pickup);
    }

    public function testAFailureIsLoggedAndFallsBackToTheShippingAddress(): void
    {
        $selected = $this->createMock(SelectedLocation::class);
        $selected->expects(self::once())->method('get')->willThrowException(new \RuntimeException('msi'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        $pickup = $this->viewModel($selected, null, null, $logger)->getPickup($this->order('instore_pickup', 'milano'));

        self::assertSame('Via Dante 7', $pickup['street'] ?? null);
    }

    public function testTheSuccessPageReadsTheLastOrder(): void
    {
        $selected = $this->createMock(SelectedLocation::class);
        $selected->expects(self::once())->method('get')->willReturn($this->location());
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getLastRealOrder')->willReturn($this->order('instore_pickup', 'milano'));

        $pickup = $this->viewModel($selected, null, null, null, $session)->getLastOrderPickup();

        self::assertSame('Store Milano', $pickup['name'] ?? null);
    }

    private function viewModel(
        SelectedLocation $selected,
        ?OrderRepositoryInterface $repository = null,
        ?Escaper $escaper = null,
        ?LoggerInterface $logger = null,
        ?CheckoutSession $session = null
    ): OrderPickup {
        $config = $this->createStub(Config::class);
        $config->method('getWebsiteCode')->willReturn('base');
        $config->method('buildDirectionsUrl')->willReturnCallback(
            static fn (?float $lat, ?float $lng): ?string => $lat !== null && $lng !== null
                ? 'https://maps.example/' . $lat . ',' . $lng
                : null
        );
        $country = $this->createStub(CountryInformationInterface::class);
        $country->method('getFullNameLocale')->willReturn('Italy');
        $countries = $this->createStub(CountryInformationAcquirerInterface::class);
        $countries->method('getCountryInfo')->willReturn($country);
        return new OrderPickup(
            $selected,
            $repository ?? $this->createStub(OrderRepositoryInterface::class),
            $config,
            $countries,
            $escaper ?? $this->createStub(Escaper::class),
            $session ?? $this->createStub(CheckoutSession::class),
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }

    private function order(string $method, ?string $code, bool $virtual = false): Order
    {
        $extension = $this->createStub(OrderExtensionInterface::class);
        $extension->method('getPickupLocationCode')->willReturn($code);
        $address = $this->createStub(OrderAddress::class);
        $address->method('getCompany')->willReturn('Store Milano');
        $address->method('getStreet')->willReturn(['Via Dante 7']);
        $address->method('getCity')->willReturn('Milano');
        $address->method('getPostcode')->willReturn('20121');
        $address->method('getRegion')->willReturn('Milano');
        $address->method('getCountryId')->willReturn('IT');
        $order = $this->createStub(Order::class);
        $order->method('getEntityId')->willReturn(42);
        $order->method('getStoreId')->willReturn(1);
        $order->method('getIsVirtual')->willReturn($virtual);
        $order->method('getShippingMethod')->willReturn($method);
        $order->method('getExtensionAttributes')->willReturn($extension);
        $order->method('getShippingAddress')->willReturn($address);
        return $order;
    }

    private function location(): PickupLocationInterface
    {
        $location = $this->createStub(PickupLocationInterface::class);
        $location->method('getName')->willReturn('Store Milano');
        $location->method('getStreet')->willReturn("Via Dante 7\nScala B");
        $location->method('getCity')->willReturn('Milano');
        $location->method('getPostcode')->willReturn('20121');
        $location->method('getRegion')->willReturn('Milano');
        $location->method('getCountryId')->willReturn('IT');
        $location->method('getPhone')->willReturn('02 1234 5678');
        $location->method('getDescription')->willReturn('<p>Open <script>x</script></p>');
        $location->method('getLatitude')->willReturn(45.4642);
        $location->method('getLongitude')->willReturn(9.19);
        return $location;
    }
}
