<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Plugin;

use Magento\Framework\DataObject;
use Magento\Quote\Model\Quote\Address;
use Magento\Quote\Model\Quote\Address\ToOrderAddress;
use Magento\Sales\Api\Data\OrderAddressInterface;
use Magentofullstackdev\HyperionSampleExtension\Model\Carrier\Locker;
use Magentofullstackdev\HyperionSampleExtension\Model\Config;
use Magentofullstackdev\HyperionSampleExtension\Model\KitPoints;
use Magentofullstackdev\HyperionSampleExtension\Model\LockerPoints;

/**
 * Copies the pickup point from the quote address to the order address.
 *
 * A `fieldset.xml` entry is not enough: core's converter reads the fieldset
 * into an array, then fills the order address through
 * `DataObjectHelper::populateWithArray()` against OrderAddressInterface,
 * which only calls the interface's setters and drops any other column.
 *
 * The column is copied only when the converted address ships with a method
 * of the locker carrier and holds a point of that method's own list. The
 * shipping information plugin clears the column when another method is
 * saved through the checkout, but a method can also change without that
 * call (the cart's shipping estimator): a point left behind never reaches
 * the order.
 */
class ToOrderAddressPlugin
{
    /**
     * @param Config $config
     * @param LockerPoints $lockerPoints
     * @param KitPoints $kitPoints
     */
    public function __construct(
        private readonly Config $config,
        private readonly LockerPoints $lockerPoints,
        private readonly KitPoints $kitPoints
    ) {
    }

    /**
     * Set the column on the converted address.
     *
     * @param ToOrderAddress $subject
     * @param OrderAddressInterface $result
     * @param Address $object
     * @return OrderAddressInterface
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterConvert(ToOrderAddress $subject, OrderAddressInterface $result, Address $object)
    {
        if (!$this->config->isEnabled() || !$result instanceof DataObject) {
            return $result;
        }
        $lockerId = $object->getData(ShippingInformationManagementPlugin::COLUMN);
        if (is_string($lockerId) && $lockerId !== '' && $this->belongsToMethod($lockerId, $object)) {
            $result->setData(ShippingInformationManagementPlugin::COLUMN, $lockerId);
        }

        return $result;
    }

    /**
     * Whether the point is one of the list of the address's shipping method.
     *
     * @param string $lockerId
     * @param Address $address
     * @return bool
     */
    private function belongsToMethod(string $lockerId, Address $address): bool
    {
        return match ((string) $address->getShippingMethod()) {
            Locker::CODE . '_' . Locker::METHOD => $this->lockerPoints->get($lockerId) !== null,
            Locker::CODE . '_' . Locker::METHOD_KIT => $this->kitPoints->get($lockerId) !== null,
            default => false,
        };
    }
}
