<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Model\Hyperion;

use Magento\Quote\Api\Data\CartInterface;
use Magento\Quote\Model\Quote;
use Magentofullstackdev\HyperionCheckout\Api\ShippingExtensionValueProviderInterface;
use Magentofullstackdev\HyperionSampleExtension\Model\Carrier\Locker;
use Magentofullstackdev\HyperionSampleExtension\Model\KitPoints;
use Magentofullstackdev\HyperionSampleExtension\Plugin\ShippingInformationManagementPlugin;

/**
 * What the quote already holds for the pickup points kit of the
 * `locker_kit` method: the stored point under the kit's attribute, its
 * summary and the whole point as `state.point`, so a reload shows the chosen
 * point's card without a request to the endpoint.
 */
class LockerKitValue implements ShippingExtensionValueProviderInterface
{
    /**
     * @param KitPoints $kitPoints
     */
    public function __construct(
        private readonly KitPoints $kitPoints
    ) {
    }

    /**
     * @inheritDoc
     */
    public function getValue(CartInterface $quote): ?array
    {
        if (!$quote instanceof Quote || $quote->isVirtual()) {
            return null;
        }
        $address = $quote->getShippingAddress();
        if ((string) $address->getShippingMethod() !== Locker::CODE . '_' . Locker::METHOD_KIT) {
            return null;
        }
        $point = $this->kitPoints->get((string) $address->getData(ShippingInformationManagementPlugin::COLUMN));
        if ($point === null) {
            return null;
        }

        return [
            'address' => [ShippingInformationManagementPlugin::COLUMN => $point['id']],
            'summary' => [
                'label' => (string) __('Your pickup point'),
                'lines' => $this->kitPoints->summaryLines($point),
            ],
            'state' => ['point' => $this->kitPoints->statePoint($point)],
        ];
    }
}
