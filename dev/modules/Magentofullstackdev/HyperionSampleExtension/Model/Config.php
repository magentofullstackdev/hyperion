<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Model;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Store\Model\ScopeInterface;

/**
 * The switches of the sample extension. Every part is inert until the
 * master switch is on, apart from the trace declared in etc/frontend/di.xml
 * (the checkout pool still resolves the kit's map adapter and records its
 * static origin) and the delivery address field, which has a switch of its
 * own so a check can show the field without the rest; markers, the fee, the
 * kit method of the locker carrier and its map adapter have a flag of their
 * own below the master switch.
 */
class Config
{
    public const XML_PATH_ENABLED = 'hyperion_sample_extension/general/enabled';
    public const XML_PATH_MARKERS = 'hyperion_sample_extension/general/markers';
    public const XML_PATH_SAMPLE_FEE = 'hyperion_sample_extension/general/sample_fee';
    public const XML_PATH_LOCKER_KIT = 'hyperion_sample_extension/general/locker_kit';
    public const XML_PATH_LOCKER_KIT_MAP = 'hyperion_sample_extension/general/locker_kit_map';
    public const XML_PATH_DELIVERY_FIELD = 'hyperion_sample_extension/general/delivery_field';

    /**
     * @param ScopeConfigInterface $scopeConfig
     */
    public function __construct(
        private readonly ScopeConfigInterface $scopeConfig
    ) {
    }

    /**
     * Whether the module is switched on for the store.
     *
     * @param int|string|null $storeId
     * @return bool
     */
    public function isEnabled(int|string|null $storeId = null): bool
    {
        return $this->scopeConfig->isSetFlag(self::XML_PATH_ENABLED, ScopeInterface::SCOPE_STORE, $storeId);
    }

    /**
     * Whether the storefront marker blocks render.
     *
     * @param int|string|null $storeId
     * @return bool
     */
    public function areMarkersEnabled(int|string|null $storeId = null): bool
    {
        return $this->isEnabled($storeId)
            && $this->scopeConfig->isSetFlag(self::XML_PATH_MARKERS, ScopeInterface::SCOPE_STORE, $storeId);
    }

    /**
     * Whether the sample fee is collected.
     *
     * @param int|string|null $storeId
     * @return bool
     */
    public function isSampleFeeEnabled(int|string|null $storeId = null): bool
    {
        return $this->isEnabled($storeId)
            && $this->scopeConfig->isSetFlag(self::XML_PATH_SAMPLE_FEE, ScopeInterface::SCOPE_STORE, $storeId);
    }

    /**
     * Whether the carrier offers its second method, `locker_kit`, served by the pickup points kit.
     *
     * @param int|string|null $storeId
     * @return bool
     */
    public function isLockerKitEnabled(int|string|null $storeId = null): bool
    {
        return $this->isEnabled($storeId)
            && $this->scopeConfig->isSetFlag(self::XML_PATH_LOCKER_KIT, ScopeInterface::SCOPE_STORE, $storeId);
    }

    /**
     * Whether the sample map adapter resolves to its module; off, the map adapter pool answers no map for it.
     *
     * @param int|string|null $storeId
     * @return bool
     */
    public function isLockerKitMapEnabled(int|string|null $storeId = null): bool
    {
        return $this->isLockerKitEnabled($storeId)
            && $this->scopeConfig->isSetFlag(self::XML_PATH_LOCKER_KIT_MAP, ScopeInterface::SCOPE_STORE, $storeId);
    }

    /**
     * Whether the optional field of the shipping address shows, whatever the master switch says.
     *
     * @param int|string|null $storeId
     * @return bool
     */
    public function isDeliveryFieldEnabled(int|string|null $storeId = null): bool
    {
        return $this->scopeConfig->isSetFlag(self::XML_PATH_DELIVERY_FIELD, ScopeInterface::SCOPE_STORE, $storeId);
    }
}
