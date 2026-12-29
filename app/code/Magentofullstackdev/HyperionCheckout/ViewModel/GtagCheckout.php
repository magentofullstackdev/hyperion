<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\ViewModel;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Quote\Model\Quote;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use Psr\Log\LoggerInterface;

/**
 * GA4 payloads of the cart page (`view_cart`) and of the checkout page
 * (`begin_checkout`), both from the current quote, and of the success page
 * (`purchase`, the last real order of the session). The three pages render a
 * `cacheable="false"` block, so the session data is live.
 *
 * @api
 */
class GtagCheckout implements ArgumentInterface
{
    /**
     * @param GoogleGtag $gtag
     * @param CheckoutSession $checkoutSession
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly GoogleGtag $gtag,
        private readonly CheckoutSession $checkoutSession,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * JSON of the `view_cart` event, empty when tracking is off or the quote has no item.
     *
     * @return string
     */
    public function getViewCartJson(): string
    {
        return $this->quoteJson(__FUNCTION__, fn (Quote $quote): array => $this->gtag->viewCart($quote));
    }

    /**
     * JSON of the `begin_checkout` event, empty when tracking is off or the quote has no item.
     *
     * @return string
     */
    public function getBeginCheckoutJson(): string
    {
        return $this->quoteJson(__FUNCTION__, fn (Quote $quote): array => $this->gtag->beginCheckout($quote));
    }

    /**
     * The payload built from the session quote as JSON; `''` when tracking is off, the quote has no item
     * or anything throws (logged under the name of the calling getter).
     *
     * @param string $getter
     * @param callable(Quote): array<string, mixed> $build
     * @return string
     */
    private function quoteJson(string $getter, callable $build): string
    {
        if (!$this->gtag->isEnabled()) {
            return '';
        }
        try {
            $quote = $this->checkoutSession->getQuote();
            if (!$quote->getId() || $quote->getItemsCount() < 1) {
                return '';
            }

            return $this->gtag->toJson($build($quote));
        } catch (\Throwable $e) {
            $this->logger->error('GtagCheckout::' . $getter . ' -- ' . $e->getMessage());

            return '';
        }
    }

    /**
     * JSON of the `purchase` event for the last placed order, empty when tracking is off or no order is known.
     *
     * @return string
     */
    public function getPurchaseJson(): string
    {
        if (!$this->gtag->isEnabled()) {
            return '';
        }
        try {
            $order = $this->checkoutSession->getLastRealOrder();
            if (!$order->getId()) {
                return '';
            }

            return $this->gtag->toJson($this->gtag->purchase($order));
        } catch (\Throwable $e) {
            $this->logger->error('GtagCheckout::getPurchaseJson -- ' . $e->getMessage());

            return '';
        }
    }
}
