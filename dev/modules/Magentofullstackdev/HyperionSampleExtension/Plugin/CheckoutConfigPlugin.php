<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Plugin;

use Magento\Checkout\Model\CompositeConfigProvider;
use Magentofullstackdev\HyperionSampleExtension\Model\Config;

/**
 * Keeps the address fields of an installed but switched off module out of
 * the checkout: while hyperion_sample_extension/general/enabled is 0 the tax
 * code is removed from checkoutConfig.hyperion.addressFields, and the
 * delivery code while general/delivery_field is 0. The module's other
 * entries skip themselves through their options providers; this list
 * repeats them so the module stays inert whichever way the pool emits them.
 */
class CheckoutConfigPlugin
{
    /**
     * List key in checkoutConfig.hyperion => [key of the entry's name, this module's names].
     */
    private const ENTRIES = [
        'extensions' => ['name', ['hyperion_sample_checkout']],
        'shippingExtensions' => ['id', ['hyperion_sample_locker', 'hyperion_sample_locker_kit']],
        'addressFields' => ['code', ['hyperion_sample_tax_code']],
    ];

    private const DELIVERY_FIELD = ['addressFields' => ['code', ['hyperion_sample_delivery_code']]];

    /**
     * @param Config $config
     */
    public function __construct(
        private readonly Config $config
    ) {
    }

    /**
     * Drop the entries whose switch is off.
     *
     * @param CompositeConfigProvider $subject
     * @param array<string, mixed> $result
     * @return array<string, mixed>
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterGetConfig(CompositeConfigProvider $subject, array $result): array
    {
        if (!isset($result['hyperion']) || !is_array($result['hyperion'])) {
            return $result;
        }
        if (!$this->config->isEnabled()) {
            $result = $this->without($result, self::ENTRIES);
        }
        if (!$this->config->isDeliveryFieldEnabled()) {
            $result = $this->without($result, self::DELIVERY_FIELD);
        }

        return $result;
    }

    /**
     * The configuration without the named entries of its lists.
     *
     * @param array<string, mixed> $result
     * @param array<string, array{string, string[]}> $entries
     * @return array<string, mixed>
     */
    private function without(array $result, array $entries): array
    {
        foreach ($entries as $list => [$key, $names]) {
            if (!isset($result['hyperion'][$list]) || !is_array($result['hyperion'][$list])) {
                continue;
            }
            $result['hyperion'][$list] = array_values(array_filter(
                $result['hyperion'][$list],
                static fn ($entry): bool => !is_array($entry) || !in_array($entry[$key] ?? null, $names, true)
            ));
        }

        return $result;
    }
}
