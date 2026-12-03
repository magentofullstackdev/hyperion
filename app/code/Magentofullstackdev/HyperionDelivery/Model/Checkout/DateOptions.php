<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model\Checkout;

use Magento\Quote\Api\Data\CartInterface;
use Magento\Quote\Model\Quote;
use Magento\Shipping\Model\Carrier\CarrierInterface;
use Magento\Shipping\Model\Config as ShippingConfig;
use Magentofullstackdev\HyperionCheckout\Api\ExtensionOptionsProviderInterface;
use Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException;
use Magentofullstackdev\HyperionDelivery\Model\Calendar;
use Magentofullstackdev\HyperionDelivery\Model\Clock;
use Magentofullstackdev\HyperionDelivery\Model\Config;
use Magentofullstackdev\HyperionDelivery\Model\MethodMatcher;
use Magentofullstackdev\HyperionDelivery\Model\SlotProvider;
use Psr\Log\LoggerInterface;

/**
 * Options of the `delivery-date` kit: `required`, the selectable `days`
 * (`date`, and `methods`: null for every delivery method, else the
 * `carrier_method` codes the day is offered for) and the time `slots`
 * (`code`, `label`, `weekdays`, `methods` likewise).
 *
 * Computed at page render. With rows in `date/methods` (or slots limited
 * to methods), a pattern is resolved against the allowed methods of the
 * active carriers, the method codes the quote's shipping rates hold and the
 * exact codes of the settings. Skips the entry while the date is off or
 * when no day is selectable at all.
 */
class DateOptions implements ExtensionOptionsProviderInterface
{
    /**
     * @param Config $config
     * @param Calendar $calendar
     * @param SlotProvider $slots
     * @param Clock $clock
     * @param ShippingConfig $shippingConfig
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly Config $config,
        private readonly Calendar $calendar,
        private readonly SlotProvider $slots,
        private readonly Clock $clock,
        private readonly ShippingConfig $shippingConfig,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @inheritDoc
     */
    public function getOptions(CartInterface $quote): array
    {
        $storeId = (int) $quote->getStoreId();
        if (!$this->config->isDateEnabled($storeId)) {
            throw new SkipExtensionException('The delivery date is off.');
        }
        $now = $this->clock->now();
        $rows = $this->config->getMethodRows($storeId);
        $slots = $this->slots->getSlots($storeId);
        $codes = $rows === [] && !$this->slotsNameMethods($slots) ? [] : $this->candidateCodes($quote, $rows, $slots);

        $days = [];
        if ($rows === []) {
            $rule = $this->config->getDefaultMethodRule($storeId);
            foreach ($this->calendar->getDatesForRule($rule, $now, $storeId) as $date) {
                $days[$date] = null;
            }
        } else {
            foreach ($codes as $code) {
                foreach ($this->calendar->getSelectableDates($code, $now, $storeId) as $date) {
                    $days[$date][] = $code;
                }
            }
            ksort($days);
        }
        if ($days === []) {
            throw new SkipExtensionException('No delivery date is selectable.');
        }

        $result = [];
        foreach ($days as $date => $methods) {
            $result[] = ['date' => (string) $date, 'methods' => $methods];
        }
        return [
            'required' => $this->config->isDateRequired($storeId),
            'days' => $result,
            'slots' => array_map(fn (array $slot): array => [
                'code' => $slot['code'],
                'label' => $slot['label'],
                'weekdays' => $slot['weekdays'],
                'methods' => $slot['methods'] === []
                    ? null
                    : array_values(array_filter(
                        $codes,
                        static fn (string $code): bool => MethodMatcher::matchesAny($slot['methods'], $code)
                    )),
            ], $slots),
        ];
    }

    /**
     * Whether a slot is limited to some methods.
     *
     * @param array<int, array{methods: string[]}> $slots
     * @return bool
     */
    private function slotsNameMethods(array $slots): bool
    {
        foreach ($slots as $slot) {
            if ($slot['methods'] !== []) {
                return true;
            }
        }
        return false;
    }

    /**
     * Delivery method codes the patterns are resolved against.
     *
     * @param CartInterface $quote
     * @param array<int, array{pattern: string}> $rows
     * @param array<int, array{methods: string[]}> $slots
     * @return string[]
     */
    private function candidateCodes(CartInterface $quote, array $rows, array $slots): array
    {
        $codes = $this->carrierCodes((int) $quote->getStoreId());
        if ($quote instanceof Quote && !$quote->getIsVirtual()) {
            foreach ($quote->getShippingAddress()->getAllShippingRates() as $rate) {
                $codes[] = (string) $rate->getData('code');
            }
        }
        $patterns = array_column($rows, 'pattern');
        foreach ($slots as $slot) {
            $patterns = array_merge($patterns, $slot['methods']);
        }
        foreach ($patterns as $pattern) {
            if (!str_contains((string) $pattern, '*')) {
                $codes[] = trim((string) $pattern);
            }
        }
        $codes = array_values(array_unique(array_filter($codes, [MethodMatcher::class, 'isDelivery'])));
        sort($codes);
        return $codes;
    }

    /**
     * The `carrier_method` codes of the active carriers' allowed methods.
     *
     * @param int $storeId
     * @return string[]
     */
    private function carrierCodes(int $storeId): array
    {
        $codes = [];
        foreach ($this->shippingConfig->getActiveCarriers($storeId) as $carrierCode => $carrier) {
            if (!$carrier instanceof CarrierInterface) {
                continue;
            }
            try {
                foreach (array_keys((array) $carrier->getAllowedMethods()) as $methodCode) {
                    $codes[] = $carrierCode . '_' . $methodCode;
                }
            } catch (\Throwable $e) {
                $this->logger->warning('Hyperion delivery: the methods of a carrier could not be read', [
                    'carrier' => $carrierCode,
                    'exception' => $e,
                ]);
            }
        }
        return $codes;
    }
}
