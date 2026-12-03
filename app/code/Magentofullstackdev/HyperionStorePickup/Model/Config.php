<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Model;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionStorePickup\Model\Config\Source\DistanceUnit;
use Magentofullstackdev\HyperionStorePickup\Model\Config\Source\NameOnAddress;

/**
 * Typed reads of the in-store pickup settings (`hyperion_checkout/store_pickup/*`)
 * and of the core settings the pickup search relies on (`carriers/instore/*`,
 * the search term delimiter, the default country).
 *
 * Every read takes the store the quote or the order belongs to; settings of
 * website scope are read through the store, which falls back to its website.
 */
class Config
{
    public const XML_PATH_ENABLED = 'hyperion_checkout/store_pickup/enabled';
    public const XML_PATH_SEARCH_LIMIT = 'hyperion_checkout/store_pickup/search_limit';
    public const XML_PATH_NAME_ON_ADDRESS = 'hyperion_checkout/store_pickup/name_on_address';
    public const XML_PATH_SHOW_AVAILABILITY = 'hyperion_checkout/store_pickup/show_availability';
    public const XML_PATH_MAP_ADAPTER = 'hyperion_checkout/store_pickup/map_adapter';
    public const XML_PATH_DIRECTIONS_URL = 'hyperion_checkout/store_pickup/directions_url';
    public const XML_PATH_DISTANCE_UNIT = 'hyperion_checkout/store_pickup/distance_unit';

    public const XML_PATH_CARRIER_ACTIVE = 'carriers/instore/active';
    public const XML_PATH_CARRIER_TITLE = 'carriers/instore/title';
    public const XML_PATH_CARRIER_METHOD_NAME = 'carriers/instore/name';
    public const XML_PATH_CARRIER_PRICE = 'carriers/instore/price';
    public const XML_PATH_SEARCH_RADIUS = 'carriers/instore/search_radius';
    public const XML_PATH_SEARCH_TERM_DELIMITER = 'advanced/in_store_pickup_api/search_term_delimiter';
    public const XML_PATH_DEFAULT_COUNTRY = 'general/country/default';
    public const XML_PATH_LOCALE = 'general/locale/code';

    public const SEARCH_LIMIT_MIN = 1;
    public const SEARCH_LIMIT_MAX = 50;
    public const SEARCH_LIMIT_DEFAULT = 20;
    public const SEARCH_RADIUS_DEFAULT = 200;
    public const MAP_ADAPTER_NONE = 'none';

    /** Locales whose shoppers read distances in miles when the unit is automatic. */
    private const MILES_LOCALES = ['en_US', 'en_GB'];

    /**
     * @param ScopeConfigInterface $scopeConfig
     * @param StoreManagerInterface $storeManager
     */
    public function __construct(
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly StoreManagerInterface $storeManager
    ) {
    }

    /**
     * Whether the Hyperion pickup choice is offered in the checkout.
     *
     * @param int|null $storeId
     * @return bool
     */
    public function isEnabled(?int $storeId = null): bool
    {
        return $this->scopeConfig->isSetFlag(self::XML_PATH_ENABLED, ScopeInterface::SCOPE_STORE, $storeId);
    }

    /**
     * Whether core's In-Store Pickup Delivery carrier is active.
     *
     * @param int|null $storeId
     * @return bool
     */
    public function isCarrierActive(?int $storeId = null): bool
    {
        return $this->scopeConfig->isSetFlag(self::XML_PATH_CARRIER_ACTIVE, ScopeInterface::SCOPE_STORE, $storeId);
    }

    /**
     * Page size of one search, clamped to 1 - 50.
     *
     * @param int|null $storeId
     * @return int
     */
    public function getSearchLimit(?int $storeId = null): int
    {
        $value = $this->value(self::XML_PATH_SEARCH_LIMIT, $storeId);
        if ($value === '' || !is_numeric($value)) {
            return self::SEARCH_LIMIT_DEFAULT;
        }
        return max(self::SEARCH_LIMIT_MIN, min(self::SEARCH_LIMIT_MAX, (int) $value));
    }

    /**
     * `collector` or `store`; an unknown value is `collector`.
     *
     * @param int|null $storeId
     * @return string
     */
    public function getNameOnAddress(?int $storeId = null): string
    {
        return $this->value(self::XML_PATH_NAME_ON_ADDRESS, $storeId) === NameOnAddress::STORE
            ? NameOnAddress::STORE
            : NameOnAddress::COLLECTOR;
    }

    /**
     * Whether each location of a search tells its availability.
     *
     * @param int|null $storeId
     * @return bool
     */
    public function isAvailabilityShown(?int $storeId = null): bool
    {
        return $this->scopeConfig->isSetFlag(self::XML_PATH_SHOW_AVAILABILITY, ScopeInterface::SCOPE_STORE, $storeId);
    }

    /**
     * The map adapter code, `none` when no map is configured.
     *
     * @param int|null $storeId
     * @return string
     */
    public function getMapAdapter(?int $storeId = null): string
    {
        $value = $this->value(self::XML_PATH_MAP_ADAPTER, $storeId);
        return $value !== '' ? $value : self::MAP_ADAPTER_NONE;
    }

    /**
     * The directions link template with `{lat}` and `{lng}`, null when empty.
     *
     * @param int|null $storeId
     * @return string|null
     */
    public function getDirectionsUrl(?int $storeId = null): ?string
    {
        $value = $this->value(self::XML_PATH_DIRECTIONS_URL, $storeId);
        return $value !== '' ? $value : null;
    }

    /**
     * The directions link of a location, null without a template or coordinates.
     *
     * @param float|null $latitude
     * @param float|null $longitude
     * @param int|null $storeId
     * @return string|null
     */
    public function buildDirectionsUrl(?float $latitude, ?float $longitude, ?int $storeId = null): ?string
    {
        $template = $this->getDirectionsUrl($storeId);
        if ($template === null || $latitude === null || $longitude === null) {
            return null;
        }
        return strtr($template, [
            '{lat}' => rawurlencode((string) $latitude),
            '{lng}' => rawurlencode((string) $longitude),
        ]);
    }

    /**
     * `km` or `mi`; `auto` resolves from the store locale.
     *
     * @param int|null $storeId
     * @return string
     */
    public function getDistanceUnit(?int $storeId = null): string
    {
        $value = $this->value(self::XML_PATH_DISTANCE_UNIT, $storeId);
        if ($value === DistanceUnit::KILOMETERS || $value === DistanceUnit::MILES) {
            return $value;
        }
        return in_array($this->value(self::XML_PATH_LOCALE, $storeId), self::MILES_LOCALES, true)
            ? DistanceUnit::MILES
            : DistanceUnit::KILOMETERS;
    }

    /**
     * Search radius of core's carrier in kilometers.
     *
     * @param int|null $storeId
     * @return int
     */
    public function getSearchRadiusKm(?int $storeId = null): int
    {
        $value = $this->value(self::XML_PATH_SEARCH_RADIUS, $storeId);
        return $value !== '' && is_numeric($value) && (int) $value > 0 ? (int) $value : self::SEARCH_RADIUS_DEFAULT;
    }

    /**
     * The delimiter between term and country in a search term (`20121:IT`).
     *
     * @param int|null $storeId
     * @return string
     */
    public function getSearchTermDelimiter(?int $storeId = null): string
    {
        $value = $this->value(self::XML_PATH_SEARCH_TERM_DELIMITER, $storeId);
        return $value !== '' ? $value : ':';
    }

    /**
     * The store's default country.
     *
     * @param int|null $storeId
     * @return string
     */
    public function getDefaultCountryId(?int $storeId = null): string
    {
        return $this->value(self::XML_PATH_DEFAULT_COUNTRY, $storeId);
    }

    /**
     * Carrier title of core's carrier.
     *
     * @param int|null $storeId
     * @return string
     */
    public function getCarrierTitle(?int $storeId = null): string
    {
        return $this->value(self::XML_PATH_CARRIER_TITLE, $storeId);
    }

    /**
     * Method title of core's carrier.
     *
     * @param int|null $storeId
     * @return string
     */
    public function getMethodTitle(?int $storeId = null): string
    {
        return $this->value(self::XML_PATH_CARRIER_METHOD_NAME, $storeId);
    }

    /**
     * Configured price of core's carrier, in the base currency.
     *
     * @param int|null $storeId
     * @return float
     */
    public function getCarrierPrice(?int $storeId = null): float
    {
        return (float) $this->value(self::XML_PATH_CARRIER_PRICE, $storeId);
    }

    /**
     * Code of the website a store belongs to: the sales channel of the pickup locations.
     *
     * @param int $storeId
     * @return string
     * @throws \Magento\Framework\Exception\LocalizedException
     */
    public function getWebsiteCode(int $storeId): string
    {
        $store = $this->storeManager->getStore($storeId);
        return (string) $this->storeManager->getWebsite((int) $store->getWebsiteId())->getCode();
    }

    /**
     * A trimmed string value.
     *
     * @param string $path
     * @param int|null $storeId
     * @return string
     */
    private function value(string $path, ?int $storeId): string
    {
        return trim((string) $this->scopeConfig->getValue($path, ScopeInterface::SCOPE_STORE, $storeId));
    }
}
