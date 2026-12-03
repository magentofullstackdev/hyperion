<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Model\Checkout;

use Magento\Quote\Api\Data\CartInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magentofullstackdev\HyperionCheckout\Api\ShippingExtensionValueProviderInterface;
use Magentofullstackdev\HyperionStorePickup\Model\Config;
use Magentofullstackdev\HyperionStorePickup\Model\Config\Source\NameOnAddress;

/**
 * The pickup choice a quote already holds, so a reload of the checkout shows
 * the selected store without searching again.
 *
 * Null unless the quote's shipping method is `instore_pickup` and its
 * shipping address names a pickup location that still exists. Otherwise:
 *   address  `pickup_location_code`
 *   summary  "Pick up at" and the store's name, street, postcode and city
 *   state    `location` (the record, keyed like the REST search item) and
 *            `contact` (`firstname`, `lastname`, `telephone` of the person
 *            who collects: the shipping address in `collector` mode, the
 *            billing address in `store` mode, where the shipping address
 *            carries the store name)
 */
class StorePickupValue implements ShippingExtensionValueProviderInterface
{
    /**
     * @param Config $config
     * @param SelectedLocation $selectedLocation
     * @param LocationSerializer $locationSerializer
     */
    public function __construct(
        private readonly Config $config,
        private readonly SelectedLocation $selectedLocation,
        private readonly LocationSerializer $locationSerializer
    ) {
    }

    /**
     * @inheritdoc
     */
    public function getValue(CartInterface $quote): ?array
    {
        if (!$quote instanceof Quote) {
            return null;
        }
        $address = $quote->getShippingAddress();
        if ($address->getShippingMethod() !== PickupRate::SHIPPING_METHOD) {
            return null;
        }
        $code = trim((string) $address->getExtensionAttributes()?->getPickupLocationCode());
        if ($code === '') {
            return null;
        }
        $storeId = (int) $quote->getStoreId();
        $location = $this->selectedLocation->get($code, $this->config->getWebsiteCode($storeId));
        if ($location === null) {
            return null;
        }
        $contact = $this->config->getNameOnAddress($storeId) === NameOnAddress::STORE
            ? $quote->getBillingAddress()
            : $address;

        return [
            'address' => ['pickup_location_code' => $code],
            'summary' => [
                'label' => (string) __('Pick up at'),
                'lines' => $this->locationSerializer->summaryLines($location),
            ],
            'state' => [
                'location' => $this->locationSerializer->toArray($location),
                'contact' => $this->contact($contact),
            ],
        ];
    }

    /**
     * @param Address $address
     * @return array{firstname: string, lastname: string, telephone: string}
     */
    private function contact(Address $address): array
    {
        return [
            'firstname' => (string) $address->getFirstname(),
            'lastname' => (string) $address->getLastname(),
            'telephone' => (string) $address->getTelephone(),
        ];
    }
}
