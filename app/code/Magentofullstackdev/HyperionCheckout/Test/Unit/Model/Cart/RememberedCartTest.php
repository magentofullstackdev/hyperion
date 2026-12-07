<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Model\Cart;

use Magento\Customer\Api\Data\CustomerInterface;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Quote\Api\Data\CartInterface;
use Magento\Quote\Model\Quote;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * A cart that belongs to a customer while the session is not signed in is a
 * remembered cart; a session that cannot be read counts as not signed in.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart
 */
class RememberedCartTest extends TestCase
{
    /**
     * @return array<string, array{int|null, bool, bool}>
     */
    public static function carts(): array
    {
        return [
            'a customer cart, session not signed in' => [7, false, true],
            'a customer cart, session signed in' => [7, true, false],
            'a guest cart' => [null, false, false],
            'a guest cart, customer id zero' => [0, false, false],
        ];
    }

    #[DataProvider('carts')]
    public function testACartIsRememberedOnlyWhenACustomerOwnsItAndTheSessionIsNotSignedIn(
        ?int $customerId,
        bool $signedIn,
        bool $remembered
    ): void {
        $session = $this->createStub(CustomerSession::class);
        $session->method('isLoggedIn')->willReturn($signedIn);
        $quote = $this->createStub(Quote::class);
        $quote->method('getData')->willReturnMap([['customer_id', null, $customerId]]);

        $cart = new RememberedCart($session, $this->createStub(LoggerInterface::class));

        self::assertSame($remembered, $cart->isRemembered($quote));
    }

    public function testACartInterfaceThatIsNotTheQuoteModelIsReadThroughItsCustomer(): void
    {
        $session = $this->createStub(CustomerSession::class);
        $session->method('isLoggedIn')->willReturn(false);
        $customer = $this->createStub(CustomerInterface::class);
        $customer->method('getId')->willReturn(7);
        $quote = $this->createStub(CartInterface::class);
        $quote->method('getCustomer')->willReturn($customer);

        self::assertTrue(
            (new RememberedCart($session, $this->createStub(LoggerInterface::class)))->isRemembered($quote)
        );
    }

    public function testASessionThatCannotBeReadCountsAsRememberedAndIsLogged(): void
    {
        $session = $this->createStub(CustomerSession::class);
        $session->method('isLoggedIn')->willThrowException(new \RuntimeException('session storage down'));
        $quote = $this->createStub(Quote::class);
        $quote->method('getData')->willReturnMap([['customer_id', null, 7]]);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        self::assertTrue((new RememberedCart($session, $logger))->isRemembered($quote));
    }

    public function testAGuestCartDoesNotReadTheSession(): void
    {
        $session = $this->createMock(CustomerSession::class);
        $session->expects(self::never())->method('isLoggedIn');
        $quote = $this->createStub(Quote::class);
        $quote->method('getData')->willReturnMap([['customer_id', null, null]]);

        self::assertFalse(
            (new RememberedCart($session, $this->createStub(LoggerInterface::class)))->isRemembered($quote)
        );
    }
}
