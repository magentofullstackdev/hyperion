<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Plugin\Checkout;

use Magento\Checkout\Api\Data\PaymentDetailsInterface;
use Magento\Checkout\Api\Data\ShippingInformationInterface;
use Magento\Checkout\Model\ShippingInformationManagement;
use Magento\Framework\Exception\InputException;
use Magento\Quote\Api\CartRepositoryInterface;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryOptionsValidator;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryRow;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\QuoteDelivery;
use Psr\Log\LoggerInterface;

/**
 * Stores the delivery preferences a shipping information save carries.
 *
 * Before the save the values are validated: an invalid choice refuses the
 * whole save with a translated message. After it the quote's row is
 * written, or deleted when the payload holds no preference (a method
 * without options, the pickup, cleared fields). The guest service
 * delegates to this class with the real quote id, so one plugin covers both.
 */
class SaveDeliveryOptions
{
    /**
     * @param DeliveryOptionsValidator $validator
     * @param QuoteDelivery $quoteDelivery
     * @param CartRepositoryInterface $cartRepository
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly DeliveryOptionsValidator $validator,
        private readonly QuoteDelivery $quoteDelivery,
        private readonly CartRepositoryInterface $cartRepository,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Refuses a save that carries a choice the shopper could not have made.
     *
     * @param ShippingInformationManagement $subject
     * @param mixed $cartId
     * @param ShippingInformationInterface $addressInformation
     * @return null
     * @throws InputException
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function beforeSaveAddressInformation(
        ShippingInformationManagement $subject,
        $cartId,
        ShippingInformationInterface $addressInformation
    ) {
        try {
            $this->row((int) $cartId, $addressInformation);
        } catch (InputException $e) {
            throw $e;
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion delivery: the delivery preferences could not be checked', [
                'quote_id' => (int) $cartId,
                'exception' => $e,
            ]);
        }
        return null;
    }

    /**
     * Writes or deletes the quote's row once the shipping information is saved.
     *
     * @param ShippingInformationManagement $subject
     * @param PaymentDetailsInterface $result
     * @param mixed $cartId
     * @param ShippingInformationInterface $addressInformation
     * @return PaymentDetailsInterface
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterSaveAddressInformation(
        ShippingInformationManagement $subject,
        $result,
        $cartId,
        ShippingInformationInterface $addressInformation
    ) {
        $quoteId = (int) $cartId;
        try {
            $row = $this->row($quoteId, $addressInformation);
            if (DeliveryRow::isEmpty($row)) {
                $this->quoteDelivery->delete($quoteId);
            } else {
                $this->quoteDelivery->save($quoteId, $row);
            }
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion delivery: the delivery preferences could not be saved', [
                'quote_id' => $quoteId,
                'exception' => $e,
            ]);
        }
        return $result;
    }

    /**
     * The validated row for the payload.
     *
     * @param int $quoteId
     * @param ShippingInformationInterface $information
     * @return array<string, mixed>
     * @throws InputException
     */
    private function row(int $quoteId, ShippingInformationInterface $information): array
    {
        $method = (string) $information->getShippingCarrierCode()
            . '_' . (string) $information->getShippingMethodCode();
        $storeId = (int) $this->cartRepository->getActive($quoteId)->getStoreId();
        return $this->validator->validate($quoteId, $method, $this->values($information), $storeId);
    }

    /**
     * The four delivery attributes of the payload.
     *
     * @param ShippingInformationInterface $information
     * @return array<string, mixed>
     */
    private function values(ShippingInformationInterface $information): array
    {
        $extension = $information->getExtensionAttributes();
        if ($extension === null) {
            return [];
        }
        return [
            DeliveryOptionsValidator::KEY_DATE => $extension->getHyperionDeliveryDate(),
            DeliveryOptionsValidator::KEY_SLOT => $extension->getHyperionDeliverySlot(),
            DeliveryOptionsValidator::KEY_NOTE => $extension->getHyperionCourierNote(),
            DeliveryOptionsValidator::KEY_LEAVE_SAFE => $extension->getHyperionLeaveSafe(),
        ];
    }
}
