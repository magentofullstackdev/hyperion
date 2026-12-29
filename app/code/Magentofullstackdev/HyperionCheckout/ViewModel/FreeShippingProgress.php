<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\ViewModel;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\Pricing\PriceCurrencyInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magento\Store\Model\ScopeInterface;
use Psr\Log\LoggerInterface;

/**
 * How far the cart is from free shipping, for the line of the cart summary
 * and of the mini-cart (`Magento_Checkout::cart/free-shipping.phtml`).
 *
 * Off unless `hyperion/cart/free_shipping_bar` is on. The threshold is
 * `hyperion/cart/free_shipping_threshold` when it is a number above 0, else
 * the minimum order amount of the Free Shipping carrier while that carrier
 * is active (then also off for a destination the carrier does not serve).
 * Both are in the BASE currency, and so is the compared amount, which is
 * what the Free Shipping carrier compares: the subtotal after discounts
 * (including tax when `tax/calculation/price_includes_tax` is on), or that
 * subtotal plus tax with the basis `incl` (`auto` follows the carrier's
 * `tax_including`). Reached also when a cart price rule grants free
 * shipping or the applied method costs nothing. Cart price rules are not
 * inspected for a threshold of their own.
 *
 * Read only: no rate is collected and no total is computed again.
 *
 * @api
 */
class FreeShippingProgress implements ArgumentInterface, ResetAfterRequestInterface
{
    public const CONFIG_BAR = 'hyperion/cart/free_shipping_bar';
    public const CONFIG_THRESHOLD = 'hyperion/cart/free_shipping_threshold';
    public const CONFIG_BASIS = 'hyperion/cart/free_shipping_basis';

    public const STATE_OFF = 'off';
    public const STATE_PROGRESS = 'progress';
    public const STATE_REACHED = 'reached';

    public const BASIS_AUTO = 'auto';
    public const BASIS_EXCL = 'excl';
    public const BASIS_INCL = 'incl';

    private const CARRIER_ACTIVE = 'carriers/freeshipping/active';
    private const CARRIER_SUBTOTAL = 'carriers/freeshipping/free_shipping_subtotal';
    private const CARRIER_TAX_INCLUDING = 'carriers/freeshipping/tax_including';
    private const CARRIER_SPECIFIC = 'carriers/freeshipping/sallowspecific';
    private const CARRIER_COUNTRIES = 'carriers/freeshipping/specificcountry';
    private const PRICE_INCLUDES_TAX = 'tax/calculation/price_includes_tax';

    private const OFF = ['state' => self::STATE_OFF, 'remaining' => '', 'percent' => 0, 'threshold' => ''];

    /** @var array{state: string, remaining: string, percent: int, threshold: string}|null */
    private ?array $state = null;

    /**
     * @param CheckoutSession $checkoutSession
     * @param ScopeConfigInterface $scopeConfig
     * @param PriceCurrencyInterface $priceCurrency
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly CheckoutSession $checkoutSession,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly PriceCurrencyInterface $priceCurrency,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The state of the line, computed once per request.
     *
     * `remaining` and `threshold` are formatted in the quote currency.
     *
     * @return array{state: string, remaining: string, percent: int, threshold: string}
     */
    public function getState(): array
    {
        if ($this->state === null) {
            try {
                $this->state = $this->compute();
            } catch (\Throwable $e) {
                $this->logger->error('Hyperion cart: the free shipping progress is unavailable', ['exception' => $e]);
                $this->state = self::OFF;
            }
        }
        return $this->state;
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->state = null;
    }

    /**
     * @return array{state: string, remaining: string, percent: int, threshold: string}
     */
    private function compute(): array
    {
        $quote = $this->checkoutSession->getQuote();
        $storeId = (int) $quote->getStoreId();
        if (!$this->flag(self::CONFIG_BAR, $storeId) || !$quote->getId() || $quote->isVirtual()) {
            return self::OFF;
        }
        [$threshold, $fromCarrier] = $this->threshold($storeId);
        if ($threshold <= 0.0) {
            return self::OFF;
        }
        $address = $quote->getShippingAddress();
        if ($fromCarrier && $this->isCountryExcluded((string) $address->getCountryId(), $storeId)) {
            return self::OFF;
        }

        $amount = $this->comparedAmount($address, $storeId);
        if ($amount >= $threshold - 0.0001 || $address->getData('free_shipping') || $this->hasFreeMethod($address)) {
            return [
                'state' => self::STATE_REACHED,
                'remaining' => '',
                'percent' => 100,
                'threshold' => $this->display($threshold, $quote),
            ];
        }

        return [
            'state' => self::STATE_PROGRESS,
            'remaining' => $this->display($threshold - $amount, $quote),
            'percent' => max(0, min(99, (int) floor($amount / $threshold * 100))),
            'threshold' => $this->display($threshold, $quote),
        ];
    }

    /**
     * The threshold in the base currency and whether it is the carrier's.
     *
     * @param int $storeId
     * @return array{0: float, 1: bool}
     */
    private function threshold(int $storeId): array
    {
        $explicit = $this->value(self::CONFIG_THRESHOLD, $storeId);
        if (is_numeric($explicit) && (float) $explicit > 0) {
            return [(float) $explicit, false];
        }
        if (!$this->flag(self::CARRIER_ACTIVE, $storeId)) {
            return [0.0, false];
        }
        $carrier = $this->value(self::CARRIER_SUBTOTAL, $storeId);
        return [is_numeric($carrier) ? (float) $carrier : 0.0, true];
    }

    /**
     * Whether the Free Shipping carrier does not serve the address country.
     *
     * @param string $country
     * @param int $storeId
     * @return bool
     */
    private function isCountryExcluded(string $country, int $storeId): bool
    {
        if ($country === '' || (string) $this->value(self::CARRIER_SPECIFIC, $storeId) !== '1') {
            return false;
        }
        $allowed = array_map('trim', explode(',', (string) $this->value(self::CARRIER_COUNTRIES, $storeId)));
        return !in_array($country, $allowed, true);
    }

    /**
     * The base amount the carrier compares with its threshold, read from the
     * values `Address::requestShippingRates()` puts in the rate request.
     *
     * @param Address $address
     * @param int $storeId
     * @return float
     */
    private function comparedAmount(Address $address, int $storeId): float
    {
        $subtotal = $this->flag(self::PRICE_INCLUDES_TAX, $storeId)
            ? (float) $address->getData('base_subtotal_total_incl_tax')
            : (float) $address->getData('base_subtotal');
        $excl = $subtotal + (float) $address->getData('base_discount_amount');

        $basis = (string) $this->value(self::CONFIG_BASIS, $storeId);
        if ($basis !== self::BASIS_EXCL && $basis !== self::BASIS_INCL) {
            $basis = $this->flag(self::CARRIER_TAX_INCLUDING, $storeId) ? self::BASIS_INCL : self::BASIS_EXCL;
        }
        if ($basis === self::BASIS_EXCL) {
            return $excl;
        }
        // Address::getBaseSubtotalWithDiscount() plus the base tax, as the carrier reads it.
        $incl = (float) $address->getData('base_subtotal')
            + (float) $address->getData('base_discount_amount')
            + (float) $address->getData('base_shipping_discount_amount')
            + (float) $address->getData('base_tax_amount');
        return $incl > 0 ? $incl : $excl;
    }

    /**
     * Whether the applied shipping method costs nothing (a rate the carrier
     * answered with an error costs nothing too, and is not free shipping).
     *
     * @param Address $address
     * @return bool
     */
    private function hasFreeMethod(Address $address): bool
    {
        $method = (string) $address->getShippingMethod();
        if ($method === '' || (float) $address->getData('base_shipping_amount') > 0.0) {
            return false;
        }
        foreach ((array) $address->getGroupedAllShippingRates() as $carrierRates) {
            foreach ($carrierRates as $rate) {
                if ((string) $rate->getCode() === $method) {
                    return (string) $rate->getErrorMessage() === '';
                }
            }
        }
        return false;
    }

    /**
     * A base amount converted once to the quote currency and formatted.
     *
     * @param float $base
     * @param Quote $quote
     * @return string
     */
    private function display(float $base, Quote $quote): string
    {
        $store = $quote->getStore();
        $currency = (string) $quote->getQuoteCurrencyCode() ?: null;
        $converted = (float) $this->priceCurrency->convert($base, $store, $currency);
        return (string) $this->priceCurrency->format(
            $converted,
            false,
            PriceCurrencyInterface::DEFAULT_PRECISION,
            $store,
            $currency
        );
    }

    /**
     * @param string $path
     * @param int $storeId
     * @return mixed
     */
    private function value(string $path, int $storeId): mixed
    {
        return $this->scopeConfig->getValue($path, ScopeInterface::SCOPE_STORE, $storeId ?: null);
    }

    /**
     * @param string $path
     * @param int $storeId
     * @return bool
     */
    private function flag(string $path, int $storeId): bool
    {
        return $this->scopeConfig->isSetFlag($path, ScopeInterface::SCOPE_STORE, $storeId ?: null);
    }
}
