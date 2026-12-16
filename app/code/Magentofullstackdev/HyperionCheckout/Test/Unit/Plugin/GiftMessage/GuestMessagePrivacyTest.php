<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Plugin\GiftMessage;

use Magento\Framework\DataObject;
use Magentofullstackdev\HyperionCheckout\Plugin\GiftMessage\GuestMessagePrivacy;
use PHPUnit\Framework\TestCase;

/**
 * A guest read of a gift message answers the message, never the id of the customer who wrote it.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Plugin\GiftMessage\GuestMessagePrivacy
 */
class GuestMessagePrivacyTest extends TestCase
{
    private function message(?int $customerId): DataObject
    {
        return new class (['customer_id' => $customerId, 'sender' => 'Jane', 'message' => 'Enjoy']) extends DataObject {
            /**
             * @param int|null $id
             * @return $this
             */
            public function setCustomerId(?int $id): self
            {
                return $this->setData('customer_id', $id);
            }
        };
    }

    public function testTheCustomerIdIsRemovedFromACopy(): void
    {
        $message = $this->message(7);

        $answer = (new GuestMessagePrivacy())->afterGet(new \stdClass(), $message);

        self::assertNull($answer->getData('customer_id'));
        self::assertSame('Jane', $answer->getData('sender'));
        self::assertSame('Enjoy', $answer->getData('message'));
        self::assertSame(7, $message->getData('customer_id'), 'the loaded message is not changed');
    }

    public function testACartWithoutAMessageKeepsCoresAnswer(): void
    {
        self::assertNull((new GuestMessagePrivacy())->afterGet(new \stdClass(), null));
        self::assertSame([], (new GuestMessagePrivacy())->afterGet(new \stdClass(), []));
    }
}
