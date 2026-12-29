<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model;

use Magento\Framework\Api\AbstractSimpleObject;
use Magentofullstackdev\HyperionDelivery\Api\Data\DeliveryOptionsInterface;

/**
 * The delivery preferences of an order (see the interface).
 *
 * @internal Type-hint DeliveryOptionsInterface.
 */
class DeliveryOptions extends AbstractSimpleObject implements DeliveryOptionsInterface
{
    /**
     * @inheritDoc
     */
    public function getDeliveryDate(): ?string
    {
        return $this->string(self::DELIVERY_DATE);
    }

    /**
     * @inheritDoc
     */
    public function setDeliveryDate(?string $date): DeliveryOptionsInterface
    {
        return $this->setData(self::DELIVERY_DATE, $date);
    }

    /**
     * @inheritDoc
     */
    public function getSlotCode(): ?string
    {
        return $this->string(self::SLOT_CODE);
    }

    /**
     * @inheritDoc
     */
    public function setSlotCode(?string $code): DeliveryOptionsInterface
    {
        return $this->setData(self::SLOT_CODE, $code);
    }

    /**
     * @inheritDoc
     */
    public function getSlotLabel(): ?string
    {
        return $this->string(self::SLOT_LABEL);
    }

    /**
     * @inheritDoc
     */
    public function setSlotLabel(?string $label): DeliveryOptionsInterface
    {
        return $this->setData(self::SLOT_LABEL, $label);
    }

    /**
     * @inheritDoc
     */
    public function getCourierNote(): ?string
    {
        return $this->string(self::COURIER_NOTE);
    }

    /**
     * @inheritDoc
     */
    public function setCourierNote(?string $note): DeliveryOptionsInterface
    {
        return $this->setData(self::COURIER_NOTE, $note);
    }

    /**
     * @inheritDoc
     */
    public function getLeaveSafe(): bool
    {
        return (bool) $this->_get(self::LEAVE_SAFE);
    }

    /**
     * @inheritDoc
     */
    public function setLeaveSafe(bool $leaveSafe): DeliveryOptionsInterface
    {
        return $this->setData(self::LEAVE_SAFE, $leaveSafe);
    }

    /**
     * A stored text, null when empty.
     *
     * @param string $key
     * @return string|null
     */
    private function string(string $key): ?string
    {
        $value = $this->_get($key);
        return $value === null || $value === '' ? null : (string) $value;
    }
}
