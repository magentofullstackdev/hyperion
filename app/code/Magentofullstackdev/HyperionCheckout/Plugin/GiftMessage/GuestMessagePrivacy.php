<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Plugin\GiftMessage;

/**
 * Keeps the id of the customer who wrote a gift message out of the guest
 * gift message reads of the web API.
 *
 * `GET /V1/guest-carts/:cartId/gift-message` and `/gift-message/:itemId`
 * (and the SOAP services of the same contracts) answer core's whole message
 * record for anyone who holds the masked cart id. A customer's message
 * carries that customer's id, and a visitor holds such a cart id when the
 * persistent cart restored a customer's cart. Sender, recipient and text are
 * cart content and stay; a guest's message has no customer id, so nothing
 * changes for it.
 *
 * Declared for the `webapi_rest` and `webapi_soap` areas on
 * `Magento\GiftMessage\Api\GuestCartRepositoryInterface` and
 * `GuestItemRepositoryInterface`. Magento_GiftMessage is optional, so no
 * type of it is named here. The answer is a copy: the loaded message is never
 * changed.
 */
class GuestMessagePrivacy
{
    /**
     * The message without its customer id.
     *
     * @param object $subject
     * @param mixed $result `MessageInterface`, or nothing when the cart has no message
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterGet($subject, $result)
    {
        if (!is_object($result) || !method_exists($result, 'setCustomerId')) {
            return $result;
        }
        $message = clone $result;
        $message->setCustomerId(null);

        return $message;
    }
}
