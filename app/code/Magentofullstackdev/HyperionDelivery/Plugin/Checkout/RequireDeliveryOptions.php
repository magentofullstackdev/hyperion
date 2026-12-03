<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Plugin\Checkout;

use Magento\Checkout\Api\GuestPaymentInformationManagementInterface;
use Magento\Framework\Exception\InputException;
use Magento\Quote\Api\CartRepositoryInterface;
use Magento\Quote\Model\MaskedQuoteIdToQuoteIdInterface;
use Magento\Quote\Model\Quote;
use Magentofullstackdev\HyperionDelivery\Model\Calendar;
use Magentofullstackdev\HyperionDelivery\Model\Clock;
use Magentofullstackdev\HyperionDelivery\Model\Config;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\QuoteDelivery;
use Psr\Log\LoggerInterface;

/**
 * Refuses Place Order without a delivery date while the date is required.
 *
 * On the customer and the guest payment information services, the two
 * calls the checkout places orders with: orders created by the admin, by
 * integrations or by wallet flows that start outside the checkout are not
 * affected. The date must still be selectable now (a quote can sit for
 * days). A method outside the date scope, a virtual quote or a method with
 * no selectable date at all needs none. Only the refusal itself escapes;
 * any other failure is logged and the order goes on.
 */
class RequireDeliveryOptions
{
    /**
     * @param Config $config
     * @param Calendar $calendar
     * @param Clock $clock
     * @param QuoteDelivery $quoteDelivery
     * @param CartRepositoryInterface $cartRepository
     * @param MaskedQuoteIdToQuoteIdInterface $maskedQuoteIdToQuoteId
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly Config $config,
        private readonly Calendar $calendar,
        private readonly Clock $clock,
        private readonly QuoteDelivery $quoteDelivery,
        private readonly CartRepositoryInterface $cartRepository,
        private readonly MaskedQuoteIdToQuoteIdInterface $maskedQuoteIdToQuoteId,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Checks the stored date before the order is placed.
     *
     * The other arguments differ between the customer and the guest
     * service and are passed on untouched.
     *
     * @param object $subject
     * @param mixed $cartId real quote id (customer) or masked id (guest)
     * @param mixed ...$arguments
     * @return null
     * @throws InputException
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function beforeSavePaymentInformationAndPlaceOrder(object $subject, $cartId, ...$arguments)
    {
        try {
            $quoteId = $subject instanceof GuestPaymentInformationManagementInterface
                ? (int) $this->maskedQuoteIdToQuoteId->execute((string) $cartId)
                : (int) $cartId;
            $this->check($quoteId);
        } catch (InputException $e) {
            throw $e;
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion delivery: the required delivery date could not be checked', [
                'exception' => $e,
            ]);
        }
        return null;
    }

    /**
     * Throws when the quote needs a date and holds no selectable one.
     *
     * @param int $quoteId
     * @return void
     * @throws InputException
     */
    private function check(int $quoteId): void
    {
        $quote = $this->cartRepository->getActive($quoteId);
        $storeId = (int) $quote->getStoreId();
        if (!$quote instanceof Quote || !$this->config->isDateRequired($storeId) || $quote->getIsVirtual()) {
            return;
        }
        $method = (string) $quote->getShippingAddress()->getShippingMethod();
        $dates = $this->calendar->getSelectableDates($method, $this->clock->now(), $storeId);
        if ($dates === []) {
            return;
        }
        $row = $this->quoteDelivery->load($quoteId);
        $date = $row['delivery_date'] ?? null;
        if ($date === null || !in_array($date, $dates, true)) {
            throw new InputException(__('Choose a delivery date before placing the order.'));
        }
    }
}
