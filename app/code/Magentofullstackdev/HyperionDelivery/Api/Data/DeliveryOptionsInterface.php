<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Api\Data;

/**
 * The delivery preferences of an order: `extension_attributes.hyperion_delivery`
 * of the order repository and of `GET /V1/orders/:id`.
 *
 * @api
 * @since 0.9.0
 */
interface DeliveryOptionsInterface
{
    public const DELIVERY_DATE = 'delivery_date';
    public const SLOT_CODE = 'slot_code';
    public const SLOT_LABEL = 'slot_label';
    public const COURIER_NOTE = 'courier_note';
    public const LEAVE_SAFE = 'leave_safe';

    /**
     * Requested delivery date, ISO `YYYY-MM-DD`.
     *
     * @return string|null
     */
    public function getDeliveryDate(): ?string;

    /**
     * Set the requested delivery date.
     *
     * @param string|null $date ISO `YYYY-MM-DD`
     * @return $this
     */
    public function setDeliveryDate(?string $date): self;

    /**
     * Code of the requested time slot.
     *
     * @return string|null
     */
    public function getSlotCode(): ?string;

    /**
     * Set the code of the requested time slot.
     *
     * @param string|null $code
     * @return $this
     */
    public function setSlotCode(?string $code): self;

    /**
     * Label of the time slot as the shopper saw it.
     *
     * @return string|null
     */
    public function getSlotLabel(): ?string;

    /**
     * Set the label of the time slot.
     *
     * @param string|null $label
     * @return $this
     */
    public function setSlotLabel(?string $label): self;

    /**
     * The note for the courier, plain text.
     *
     * @return string|null
     */
    public function getCourierNote(): ?string;

    /**
     * Set the note for the courier.
     *
     * @param string|null $note
     * @return $this
     */
    public function setCourierNote(?string $note): self;

    /**
     * Whether the parcel may be left in a safe place.
     *
     * @return bool
     */
    public function getLeaveSafe(): bool;

    /**
     * Set whether the parcel may be left in a safe place.
     *
     * @param bool $leaveSafe
     * @return $this
     */
    public function setLeaveSafe(bool $leaveSafe): self;
}
