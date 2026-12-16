<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Plugin\Braintree;

use Magento\Quote\Model\Quote;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedOrder;
use Magentofullstackdev\HyperionCheckout\Plugin\Braintree\WalletOrderOwner;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionCheckout\Plugin\Braintree\WalletOrderOwner
 */
class WalletOrderOwnerTest extends TestCase
{
    public function testTheOrderIsHandedOverBeforeItIsPlaced(): void
    {
        $quote = $this->createStub(Quote::class);
        $order = $this->createMock(RememberedOrder::class);
        $order->expects(self::once())->method('handOver')->with($quote);

        self::assertNull((new WalletOrderOwner($order))->beforeExecute(new \stdClass(), $quote));
    }
}
