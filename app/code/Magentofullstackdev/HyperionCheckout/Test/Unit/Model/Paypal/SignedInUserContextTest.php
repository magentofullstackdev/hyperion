<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Model\Paypal;

use Magento\Authorization\Model\UserContextInterface;
use Magento\Customer\Model\Session as CustomerSession;
use Magentofullstackdev\HyperionCheckout\Model\Paypal\SignedInUserContext;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Paypal\SignedInUserContext
 */
class SignedInUserContextTest extends TestCase
{
    private function context(bool $signedIn): SignedInUserContext
    {
        $session = $this->createStub(CustomerSession::class);
        $session->method('isLoggedIn')->willReturn($signedIn);
        $session->method('getCustomerId')->willReturn('7');

        return new SignedInUserContext($session);
    }

    public function testASignedInCustomerIsTheUser(): void
    {
        self::assertSame(7, $this->context(true)->getUserId());
        self::assertSame(UserContextInterface::USER_TYPE_CUSTOMER, $this->context(true)->getUserType());
    }

    public function testACustomerWhoIsOnlyRememberedIsAGuest(): void
    {
        self::assertNull($this->context(false)->getUserId());
        self::assertSame(UserContextInterface::USER_TYPE_GUEST, $this->context(false)->getUserType());
    }
}
