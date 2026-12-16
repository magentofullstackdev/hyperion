<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalogMode\Observer;

use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;
use Magento\Framework\Exception\LocalizedException;
use Magento\Quote\Model\Quote;
use Magentofullstackdev\HyperionCatalogMode\Model\GroupPolicy;
use Psr\Log\LoggerInterface;

/**
 * Last line of the storefront: refuses to turn a quote of a group that may not buy into an order.
 *
 * Observes `sales_model_service_quote_submit_before` in the frontend area only
 * (`etc/frontend/events.xml`), so every storefront controller that places an order is
 * covered, including a gateway route the route guard does not list. The route guard
 * stays the visible answer (a redirect with a message); this is the guarantee behind it.
 *
 * The rule is applied to the group of the QUOTE, the buyer of the order: for a shopper it
 * is the group of the session, and a notification a payment provider sends without the
 * shopper's session is judged by the buyer instead of as a guest.
 *
 * Only the check is fail-open: a failure to evaluate it is logged and lets the order through.
 */
class QuoteSubmitGuard implements ObserverInterface
{
    /**
     * @param GroupPolicy $groupPolicy
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly GroupPolicy $groupPolicy,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @param Observer $observer
     * @return void
     * @throws LocalizedException
     */
    public function execute(Observer $observer): void
    {
        $refusal = null;
        try {
            $quote = $observer->getEvent()->getData('quote');
            if ($quote instanceof Quote && $this->groupPolicy->isRestricted((int) $quote->getCustomerGroupId())) {
                $refusal = $this->groupPolicy->getMessage((int) $quote->getData('customer_id') > 0);
            }
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion catalog mode order check skipped: ' . $e->getMessage());
        }

        if ($refusal !== null) {
            throw new LocalizedException($refusal);
        }
    }
}
