<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Model\Checkout;

use Magento\Quote\Api\Data\CartInterface;
use Magento\Quote\Model\Cart\ShippingMethodConverter;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address\Rate;
use Magento\Quote\Model\Quote\Address\RateFactory;
use Magentofullstackdev\HyperionStorePickup\Model\Config;
use Psr\Log\LoggerInterface;

/**
 * The `instore_pickup` rate of a quote, shaped like a REST shipping method
 * (`carrier_code`, `method_code`, titles, `amount`, `base_amount`,
 * `price_incl_tax`, `price_excl_tax`).
 *
 * Prices go through core's `ShippingMethodConverter` like every rate of the
 * checkout: the base price converted to the quote currency, the tax display
 * of the shipping address. The rate the quote collected wins (it holds the
 * free shipping rules); without one the carrier's configured price is used.
 * When the price cannot be computed the amounts are 0 and the failure is
 * logged.
 */
class PickupRate
{
    public const CARRIER_CODE = 'instore';
    public const METHOD_CODE = 'pickup';
    public const SHIPPING_METHOD = self::CARRIER_CODE . '_' . self::METHOD_CODE;

    /**
     * @param ShippingMethodConverter $shippingMethodConverter
     * @param RateFactory $rateFactory
     * @param Config $config
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ShippingMethodConverter $shippingMethodConverter,
        private readonly RateFactory $rateFactory,
        private readonly Config $config,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The rate of the quote.
     *
     * @param CartInterface $quote
     * @return array{carrier_code: string, method_code: string, carrier_title: string, method_title: string,
     *     amount: float, base_amount: float, price_incl_tax: float, price_excl_tax: float}
     */
    public function forQuote(CartInterface $quote): array
    {
        $storeId = (int) $quote->getStoreId();
        $rate = [
            'carrier_code' => self::CARRIER_CODE,
            'method_code' => self::METHOD_CODE,
            'carrier_title' => $this->config->getCarrierTitle($storeId),
            'method_title' => $this->config->getMethodTitle($storeId),
            'amount' => 0.0,
            'base_amount' => 0.0,
            'price_incl_tax' => 0.0,
            'price_excl_tax' => 0.0,
        ];
        if (!$quote instanceof Quote) {
            return $rate;
        }
        try {
            $address = $quote->getShippingAddress();
            $model = $address->getShippingRateByCode(self::SHIPPING_METHOD);
            if (!$model instanceof Rate) {
                $model = $this->rateFactory->create();
                $model->addData([
                    'code' => self::SHIPPING_METHOD,
                    'carrier' => self::CARRIER_CODE,
                    'method' => self::METHOD_CODE,
                    'carrier_title' => $rate['carrier_title'],
                    'method_title' => $rate['method_title'],
                    'price' => $this->config->getCarrierPrice($storeId),
                ]);
                $model->setAddress($address);
            }
            $method = $this->shippingMethodConverter->modelToDataObject(
                $model,
                (string) $quote->getCurrency()?->getQuoteCurrencyCode()
            );
            return array_replace($rate, [
                'carrier_title' => (string) ($method->getCarrierTitle() ?? $rate['carrier_title']),
                'method_title' => (string) ($method->getMethodTitle() ?? $rate['method_title']),
                'amount' => (float) $method->getAmount(),
                'base_amount' => (float) $method->getBaseAmount(),
                'price_incl_tax' => (float) $method->getPriceInclTax(),
                'price_excl_tax' => (float) $method->getPriceExclTax(),
            ]);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion store pickup: the pickup rate price could not be computed, 0 is shown', [
                'quote_id' => $quote->getId(),
                'exception' => $e,
            ]);
            return $rate;
        }
    }
}
