<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Plugin\Checkout;

use Magento\Checkout\Api\Data\PaymentDetailsInterface;
use Magento\Checkout\Api\Data\ShippingInformationExtension;
use Magento\Checkout\Api\Data\ShippingInformationInterface;
use Magento\Checkout\Model\ShippingInformationManagement;
use Magento\Framework\Exception\InputException;
use Magento\Quote\Api\CartRepositoryInterface;
use Magento\Quote\Api\Data\CartInterface;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryOptionsValidator;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryRow;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\QuoteDelivery;
use Magentofullstackdev\HyperionDelivery\Plugin\Checkout\SaveDeliveryOptions;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class SaveDeliveryOptionsTest extends TestCase
{
    public function testTheValuesAreValidatedBeforeTheSave(): void
    {
        $validator = $this->createMock(DeliveryOptionsValidator::class);
        $validator->expects(self::once())->method('validate')
            ->with(42, 'flatrate_flatrate', [
                'hyperion_delivery_date' => '2026-12-07',
                'hyperion_delivery_slot' => 'morning',
                'hyperion_courier_note' => 'Ring twice',
                'hyperion_leave_safe' => true,
            ], 3)
            ->willReturn(DeliveryRow::normalize([]));
        $plugin = $this->plugin($validator, $this->createStub(QuoteDelivery::class));

        self::assertNull($plugin->beforeSaveAddressInformation($this->subject(), '42', $this->information([
            'hyperion_delivery_date' => '2026-12-07',
            'hyperion_delivery_slot' => 'morning',
            'hyperion_courier_note' => 'Ring twice',
            'hyperion_leave_safe' => true,
        ])));
    }

    public function testAnInvalidChoiceRefusesTheSave(): void
    {
        $validator = $this->createStub(DeliveryOptionsValidator::class);
        $validator->method('validate')->willThrowException(new InputException(__('The delivery date is not available. Choose another date.')));
        $plugin = $this->plugin($validator, $this->createStub(QuoteDelivery::class));

        $this->expectException(InputException::class);
        $plugin->beforeSaveAddressInformation($this->subject(), 42, $this->information(['hyperion_delivery_date' => '1999-01-01']));
    }

    public function testAnUnexpectedFailureIsLoggedAndTheSaveGoesOn(): void
    {
        $validator = $this->createStub(DeliveryOptionsValidator::class);
        $validator->method('validate')->willThrowException(new \RuntimeException('config is broken'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $plugin = $this->plugin($validator, $this->createStub(QuoteDelivery::class), $logger);

        self::assertNull($plugin->beforeSaveAddressInformation($this->subject(), 42, $this->information([])));
    }

    public function testTheRowIsWrittenAfterTheSave(): void
    {
        $row = DeliveryRow::normalize(['delivery_date' => '2026-12-07', 'courier_note' => 'Ring twice']);
        $validator = $this->createStub(DeliveryOptionsValidator::class);
        $validator->method('validate')->willReturn($row);
        $quoteDelivery = $this->createMock(QuoteDelivery::class);
        $quoteDelivery->expects(self::once())->method('save')->with(42, $row);
        $quoteDelivery->expects(self::never())->method('delete');
        $result = $this->createStub(PaymentDetailsInterface::class);

        $returned = $this->plugin($validator, $quoteDelivery)
            ->afterSaveAddressInformation($this->subject(), $result, 42, $this->information(['hyperion_delivery_date' => '2026-12-07']));

        self::assertSame($result, $returned);
    }

    public function testTheRowIsDeletedWhenThePayloadHoldsNoPreference(): void
    {
        $validator = $this->createStub(DeliveryOptionsValidator::class);
        $validator->method('validate')->willReturn(DeliveryRow::normalize([]));
        $quoteDelivery = $this->createMock(QuoteDelivery::class);
        $quoteDelivery->expects(self::once())->method('delete')->with(42);
        $quoteDelivery->expects(self::never())->method('save');

        $this->plugin($validator, $quoteDelivery)->afterSaveAddressInformation(
            $this->subject(),
            $this->createStub(PaymentDetailsInterface::class),
            42,
            $this->information(null)
        );
    }

    public function testAWriteFailureIsLoggedAndTheResultReturned(): void
    {
        $validator = $this->createStub(DeliveryOptionsValidator::class);
        $validator->method('validate')->willReturn(DeliveryRow::normalize(['courier_note' => 'Hi']));
        $quoteDelivery = $this->createStub(QuoteDelivery::class);
        $quoteDelivery->method('save')->willThrowException(new \RuntimeException('deadlock'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $result = $this->createStub(PaymentDetailsInterface::class);

        self::assertSame($result, $this->plugin($validator, $quoteDelivery, $logger)
            ->afterSaveAddressInformation($this->subject(), $result, 42, $this->information([])));
    }

    private function plugin(
        DeliveryOptionsValidator $validator,
        QuoteDelivery $quoteDelivery,
        ?LoggerInterface $logger = null
    ): SaveDeliveryOptions {
        $quote = $this->createStub(CartInterface::class);
        $quote->method('getStoreId')->willReturn(3);
        $repository = $this->createStub(CartRepositoryInterface::class);
        $repository->method('getActive')->willReturn($quote);
        return new SaveDeliveryOptions($validator, $quoteDelivery, $repository, $logger ?? $this->createStub(LoggerInterface::class));
    }

    private function subject(): ShippingInformationManagement
    {
        return $this->createStub(ShippingInformationManagement::class);
    }

    /**
     * The shipping information with the four attributes this module declares; the
     * extension double keeps its own values, so it works with or without the
     * compiled extension class.
     *
     * @param array<string, mixed>|null $attributes null: no extension attributes at all
     */
    private function information(?array $attributes): ShippingInformationInterface
    {
        $information = $this->createStub(ShippingInformationInterface::class);
        $information->method('getShippingCarrierCode')->willReturn('flatrate');
        $information->method('getShippingMethodCode')->willReturn('flatrate');
        $information->method('getExtensionAttributes')->willReturn(
            $attributes === null ? null : new class ($attributes) extends ShippingInformationExtension {
                /**
                 * @param array<string, mixed> $values
                 */
                public function __construct(private readonly array $values)
                {
                }

                /**
                 * @return string|null
                 */
                public function getHyperionDeliveryDate()
                {
                    return $this->values['hyperion_delivery_date'] ?? null;
                }

                /**
                 * @return string|null
                 */
                public function getHyperionDeliverySlot()
                {
                    return $this->values['hyperion_delivery_slot'] ?? null;
                }

                /**
                 * @return string|null
                 */
                public function getHyperionCourierNote()
                {
                    return $this->values['hyperion_courier_note'] ?? null;
                }

                /**
                 * @return bool|null
                 */
                public function getHyperionLeaveSafe()
                {
                    return $this->values['hyperion_leave_safe'] ?? null;
                }
            }
        );
        return $information;
    }
}
