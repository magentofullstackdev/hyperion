<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Plugin\Checkout;

use Magento\Checkout\Api\GuestPaymentInformationManagementInterface;
use Magento\Checkout\Api\PaymentInformationManagementInterface;
use Magento\Framework\Exception\InputException;
use Magento\Quote\Api\CartRepositoryInterface;
use Magento\Quote\Api\Data\PaymentInterface;
use Magento\Quote\Model\MaskedQuoteIdToQuoteIdInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magentofullstackdev\HyperionDelivery\Model\Calendar;
use Magentofullstackdev\HyperionDelivery\Model\Clock;
use Magentofullstackdev\HyperionDelivery\Model\Config;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryRow;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\QuoteDelivery;
use Magentofullstackdev\HyperionDelivery\Plugin\Checkout\RequireDeliveryOptions;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class RequireDeliveryOptionsTest extends TestCase
{
    private const SELECTABLE = ['2026-12-07', '2026-12-08'];

    public function testAStoredSelectableDateLetsTheOrderThrough(): void
    {
        $plugin = $this->plugin(row: ['delivery_date' => '2026-12-08']);

        self::assertNull($this->placeAsCustomer($plugin));
    }

    public function testAMissingDateRefusesTheOrder(): void
    {
        $this->expectException(InputException::class);
        $this->expectExceptionMessage('Choose a delivery date before placing the order.');
        $this->placeAsCustomer($this->plugin(row: null));
    }

    public function testADateNoLongerSelectableRefusesTheOrder(): void
    {
        $this->expectException(InputException::class);
        $this->placeAsCustomer($this->plugin(row: ['delivery_date' => '2026-12-04']));
    }

    public function testTheGuestCartIdIsUnmasked(): void
    {
        $masked = $this->createMock(MaskedQuoteIdToQuoteIdInterface::class);
        $masked->expects(self::once())->method('execute')->with('masked-abc')->willReturn(42);
        $plugin = $this->plugin(row: null, masked: $masked);

        $this->expectException(InputException::class);
        $plugin->beforeSavePaymentInformationAndPlaceOrder(
            $this->createStub(GuestPaymentInformationManagementInterface::class),
            'masked-abc',
            'guest@example.com',
            $this->createStub(PaymentInterface::class)
        );
    }

    public function testNothingIsRequiredWhileTheSettingIsOff(): void
    {
        self::assertNull($this->placeAsCustomer($this->plugin(row: null, required: false)));
    }

    public function testAVirtualQuoteNeedsNoDate(): void
    {
        self::assertNull($this->placeAsCustomer($this->plugin(row: null, virtual: true)));
    }

    public function testAMethodWithoutSelectableDatesNeedsNoDate(): void
    {
        self::assertNull($this->placeAsCustomer($this->plugin(row: null, selectable: [])));
    }

    public function testAnUnexpectedFailureIsLoggedAndTheOrderGoesOn(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $repository = $this->createStub(CartRepositoryInterface::class);
        $repository->method('getActive')->willThrowException(new \RuntimeException('database gone'));

        $plugin = new RequireDeliveryOptions(
            $this->createStub(Config::class),
            $this->createStub(Calendar::class),
            $this->createStub(Clock::class),
            $this->createStub(QuoteDelivery::class),
            $repository,
            $this->createStub(MaskedQuoteIdToQuoteIdInterface::class),
            $logger
        );

        self::assertNull($this->placeAsCustomer($plugin));
    }

    private function placeAsCustomer(RequireDeliveryOptions $plugin): mixed
    {
        return $plugin->beforeSavePaymentInformationAndPlaceOrder(
            $this->createStub(PaymentInformationManagementInterface::class),
            42,
            $this->createStub(PaymentInterface::class)
        );
    }

    /**
     * @param array<string, mixed>|null $row
     * @param string[] $selectable
     */
    private function plugin(
        ?array $row,
        bool $required = true,
        bool $virtual = false,
        array $selectable = self::SELECTABLE,
        ?MaskedQuoteIdToQuoteIdInterface $masked = null
    ): RequireDeliveryOptions {
        $config = $this->createStub(Config::class);
        $config->method('isDateRequired')->willReturn($required);
        $calendar = $this->createStub(Calendar::class);
        $calendar->method('getSelectableDates')->willReturn($selectable);
        $clock = $this->createStub(Clock::class);
        $clock->method('now')->willReturn(new \DateTimeImmutable('2026-12-03T09:30:00Z'));
        $quoteDelivery = $this->createStub(QuoteDelivery::class);
        $quoteDelivery->method('load')->willReturn($row === null ? null : DeliveryRow::normalize($row));
        $address = $this->createStub(Address::class);
        $address->method('getShippingMethod')->willReturn('flatrate_flatrate');
        $quote = $this->createStub(Quote::class);
        $quote->method('getStoreId')->willReturn(1);
        $quote->method('getIsVirtual')->willReturn($virtual);
        $quote->method('getShippingAddress')->willReturn($address);
        $repository = $this->createStub(CartRepositoryInterface::class);
        $repository->method('getActive')->willReturn($quote);

        return new RequireDeliveryOptions(
            $config,
            $calendar,
            $clock,
            $quoteDelivery,
            $repository,
            $masked ?? $this->createStub(MaskedQuoteIdToQuoteIdInterface::class),
            $this->createStub(LoggerInterface::class)
        );
    }
}
