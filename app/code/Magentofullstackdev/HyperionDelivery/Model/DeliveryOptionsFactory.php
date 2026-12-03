<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model;

use Magento\Framework\ObjectManagerInterface;
use Magentofullstackdev\HyperionDelivery\Api\Data\DeliveryOptionsInterface;

/**
 * Creates the order's delivery preferences object through the interface,
 * so a preference declared for it is honored.
 */
class DeliveryOptionsFactory
{
    /**
     * @param ObjectManagerInterface $objectManager
     */
    public function __construct(private readonly ObjectManagerInterface $objectManager)
    {
    }

    /**
     * A new object, filled from a delivery row when one is given.
     *
     * @param array<string, mixed> $row
     * @return DeliveryOptionsInterface
     */
    public function create(array $row = []): DeliveryOptionsInterface
    {
        /** @var DeliveryOptionsInterface $options */
        $options = $this->objectManager->create(DeliveryOptionsInterface::class);
        if ($row !== []) {
            $row = DeliveryRow::normalize($row);
            $options->setDeliveryDate($row['delivery_date'])
                ->setSlotCode($row['slot_code'])
                ->setSlotLabel($row['slot_label'])
                ->setCourierNote($row['courier_note'])
                ->setLeaveSafe((bool) $row['leave_safe']);
        }
        return $options;
    }
}
