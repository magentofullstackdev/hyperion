<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Model\Checkout;

use Magento\InventoryInStorePickupShippingApi\Model\IsInStorePickupDeliveryAvailableForCartInterface;
use Magento\Quote\Api\Data\CartInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Item;
use Magentofullstackdev\HyperionCheckout\Api\ExtensionOptionsProviderInterface;
use Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException;
use Magentofullstackdev\HyperionStorePickup\Model\Config;
use Magentofullstackdev\HyperionStorePickup\Model\Payment\PickupRestrictions;

/**
 * Options of the `store-pickup` kit entry (`hyperion_store_pickup` of the
 * shipping extension pool), in camelCase:
 *
 *   available             core's verdict for the cart (carrier active, its validators pass)
 *   websiteCode           the sales channel of the search
 *   delimiter             between term and country in a search term
 *   searchRadiusKm        core's carrier search radius
 *   searchLimit           page size of one search, 1 to 50
 *   defaultCountryId      the store's default country
 *   rate                  the instore_pickup rate, REST shipping method keys
 *   nameOnAddress         `collector` or `store`
 *   showAvailability      whether locations tell their availability
 *   distanceUnit          `km` or `mi`
 *   directionsUrl         link template with `{lat}` and `{lng}`, null when empty
 *   map                   `adapter`, `moduleUrl` (null without a map), `options`
 *   skus                  leaf SKUs of the cart lines with their quantity
 *   blockedPaymentMethods payment method codes not offered in pickup mode
 *
 * The entry is withdrawn (`SkipExtensionException`, no log) when the module
 * setting is off, the quote has no id or is virtual, or core's carrier is
 * inactive: the checkout then shows no pickup at all. The values are printed
 * into the checkout page, which is uncacheable and session bound.
 */
class StorePickupOptions implements ExtensionOptionsProviderInterface
{
    /**
     * @param Config $config
     * @param IsInStorePickupDeliveryAvailableForCartInterface $isAvailableForCart
     * @param PickupRate $pickupRate
     * @param MapOption $mapOption
     * @param PickupRestrictions $pickupRestrictions
     */
    public function __construct(
        private readonly Config $config,
        private readonly IsInStorePickupDeliveryAvailableForCartInterface $isAvailableForCart,
        private readonly PickupRate $pickupRate,
        private readonly MapOption $mapOption,
        private readonly PickupRestrictions $pickupRestrictions
    ) {
    }

    /**
     * @inheritdoc
     *
     * @throws SkipExtensionException when in-store pickup does not apply to the quote
     */
    public function getOptions(CartInterface $quote): array
    {
        $storeId = (int) $quote->getStoreId();
        if (!$this->config->isEnabled($storeId)) {
            throw new SkipExtensionException('In-store pickup is off in the configuration.');
        }
        if (!$quote->getId() || $quote->getIsVirtual()) {
            throw new SkipExtensionException('In-store pickup needs a quote that ships.');
        }
        if (!$this->config->isCarrierActive($storeId)) {
            throw new SkipExtensionException('The In-Store Pickup Delivery carrier is inactive.');
        }

        return [
            'available' => $this->isAvailableForCart->execute((int) $quote->getId()),
            'websiteCode' => $this->config->getWebsiteCode($storeId),
            'delimiter' => $this->config->getSearchTermDelimiter($storeId),
            'searchRadiusKm' => $this->config->getSearchRadiusKm($storeId),
            'searchLimit' => $this->config->getSearchLimit($storeId),
            'defaultCountryId' => $this->config->getDefaultCountryId($storeId),
            'rate' => $this->pickupRate->forQuote($quote),
            'nameOnAddress' => $this->config->getNameOnAddress($storeId),
            'showAvailability' => $this->config->isAvailabilityShown($storeId),
            'distanceUnit' => $this->config->getDistanceUnit($storeId),
            'directionsUrl' => $this->config->getDirectionsUrl($storeId),
            'map' => $this->mapOption->resolve($this->config->getMapAdapter($storeId)),
            'skus' => $this->skus($quote),
            'blockedPaymentMethods' => $this->pickupRestrictions->getBlockedMethods($storeId),
        ];
    }

    /**
     * Leaf SKUs of the visible cart lines (the children of a bundle or a
     * configurable line, virtual lines included) with their total quantity.
     *
     * @param CartInterface $quote
     * @return array<int, array{sku: string, qty: float}>
     */
    private function skus(CartInterface $quote): array
    {
        if (!$quote instanceof Quote) {
            return [];
        }
        $quantities = [];
        foreach ($quote->getAllVisibleItems() as $item) {
            $children = $item->getChildren();
            $leaves = $children !== [] ? $children : [$item];
            foreach ($leaves as $leaf) {
                if (!$leaf instanceof Item) {
                    continue;
                }
                $sku = trim((string) $leaf->getSku());
                if ($sku === '') {
                    continue;
                }
                $qty = $leaf === $item
                    ? (float) $item->getQty()
                    : (float) $leaf->getQty() * (float) $item->getQty();
                $quantities[$sku] = ($quantities[$sku] ?? 0.0) + $qty;
            }
        }
        $skus = [];
        foreach ($quantities as $sku => $qty) {
            $skus[] = ['sku' => (string) $sku, 'qty' => $qty];
        }
        return $skus;
    }
}
